import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / 'tools')]
from migrar import build  # noqa: E402
from radar import collect as C  # noqa: E402
from radar.descubrir import investigate, judge  # noqa: E402
from radar.semilla import convert  # noqa: E402
from radar.vigilar import assess  # noqa: E402
from radar.net import FetchError, Response, safe_url  # noqa: E402
from radar.parse import InvalidFeed, article_id, parse_feed  # noqa: E402
from radar.topics import compile_query, document  # noqa: E402

NOW = datetime(2026, 12, 27, 12, tzinfo=timezone.utc)


def rss(*entries):
    body = ''.join(f'<item><title>{t}</title><link>{u}</link><pubDate>{d:%a, %d %b %Y %H:%M:%S} GMT</pubDate>'
                   f'<description><![CDATA[{s}]]></description></item>' for t, u, d, s in entries)
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>{body}</channel></rss>'.encode()


def source(key, host, category='02 - Tecnología'):
    return {'id': key, 'name': f'MEDIO — {key} | Sección', 'category': category, 'url': f'https://{host}/feed', 'site': host}


def matches(query, title, summary=''):
    return compile_query(query)(document({'title': title, 'summary': summary}))


class Topics(unittest.TestCase):
    def test_boolean_syntax(self):
        q = '("Mistral AI" OR "Le Chat") (IA OR modelo)'
        self.assertTrue(matches(q, 'Mistral AI lanza un modelo'))
        self.assertFalse(matches(q, 'Mistral AI abre oficina'))
        self.assertTrue(matches('Venezuela (empresas OR comercio) -site:x.com when:30d', 'Empresas en Venezuela'))
        self.assertFalse(matches('Chile -fútbol', 'Chile gana en el futbol'))

    def test_words_accents_and_acronyms(self):
        self.assertTrue(matches('"computación cuántica"', 'Avance en COMPUTACION CUANTICA'))
        self.assertFalse(matches('Meta', 'Metales al alza'))
        self.assertTrue(matches('IA', 'La IA avanza'))
        self.assertFalse(matches('IA', 'quando ia embora'))

    def test_intitle_only_reads_title(self):
        self.assertTrue(matches('intitle:Israel OR intitle:"Oriente Medio"', 'Israel y sus vecinos'))
        self.assertFalse(matches('intitle:Chile', 'Noticias', 'Chile'))

    def test_query_without_conditions_is_rejected(self):
        for query in ('site:x.com', '(a OR site:x.com', ''):
            with self.assertRaises(ValueError):
                compile_query(query)


class Parse(unittest.TestCase):
    def test_id_is_compatible_with_v1_and_ignores_tracking(self):
        self.assertEqual(article_id('https://A.cl/n/?utm_source=x'), article_id('https://a.cl/n'))
        self.assertEqual(article_id('https://a.cl/n'), '%s' % __import__('hashlib').sha256(b'https://a.cl/n').hexdigest()[:20])

    def test_html_is_reduced_to_text_and_bad_links_are_dropped(self):
        raw = rss(('Uno', 'https://a.cl/1', NOW, '<script>x()</script><b>Texto</b> <img src="https://a.cl/i.jpg">'),
                  ('Dos', 'javascript:alert(1)', NOW, ''))
        items = parse_feed(raw, source('a', 'a.cl'), NOW)
        self.assertEqual([(i['summary'], i['image'], i['publisher']) for i in items], [('Texto', 'https://a.cl/i.jpg', 'a')])

    def test_future_date_is_unknown_and_html_is_not_a_feed(self):
        items = parse_feed(rss(('Uno', 'https://a.cl/1', NOW + timedelta(days=9), '')), source('a', 'a.cl'), NOW)
        self.assertIsNone(items[0]['published_at'])
        with self.assertRaises(InvalidFeed):
            parse_feed(b'<html><body>Acceso denegado</body></html>', source('a', 'a.cl'), NOW)

    def test_private_destinations(self):
        for url in ('http://127.0.0.1/', 'https://localhost/x', 'https://u:p@a.cl/', 'file:///etc/passwd', 'https://x.internal'):
            self.assertIsNone(safe_url(url))


class Collect(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.out, self.state = Path(self.dir.name) / 'data', Path(self.dir.name) / 'estado.json'
        self.catalog = {'sources': [source('a', 'a.cl'), source('b', 'b.cl')], 'pending': [],
                        'topics': [{'id': 't', 'name': 'T', 'category': 'x', 'query': 'cuántica'}]}
        self.calls = []

    def run_at(self, now, answers):
        def fetch(url, etag=None, modified=None):
            self.calls.append((url, etag))
            answer = answers[url.split('/')[2]]
            if isinstance(answer, Exception):
                raise answer
            return answer
        C.collect(self.catalog, self.out, self.state, now=now, fetch=fetch)
        rows = {r['id']: r for r in json.loads((self.out / 'fuentes.json').read_text())['sources']}
        return json.loads((self.out / 'noticias.json').read_text())['articles'], rows

    def test_one_limited_source_does_not_stop_the_rest(self):
        good = Response(200, '', rss(('Nota cuántica', 'https://b.cl/1', NOW, '')), {'etag': 'v1'})
        items, rows = self.run_at(NOW, {'a.cl': FetchError('http', 'HTTP 429', 429, '7200'), 'b.cl': good})
        self.assertEqual([(i['id'], i['topics']) for i in items], [(article_id('https://b.cl/1'), ['t'])])
        self.assertEqual((rows['a']['result'], rows['b']['result']), ('error', 'ok'))
        self.assertEqual(rows['a']['retry_at'], '2026-12-27T14:00:00Z')

        # Una hora después: la limitada espera; la otra pregunta con ETag y conserva su noticia.
        self.calls.clear()
        items, rows = self.run_at(NOW + timedelta(hours=1), {'b.cl': Response(304, '')})
        self.assertEqual(self.calls, [('https://b.cl/feed', 'v1')])
        self.assertEqual((len(items), rows['a']['result'], rows['b']['result']), (1, 'pausa', 'sin_cambios'))

        # Al recuperarse vuelve a la normalidad.
        _, rows = self.run_at(NOW + timedelta(hours=3), {'a.cl': good, 'b.cl': Response(304, '')})
        self.assertEqual((rows['a']['result'], rows['a']['failures']), ('ok', 0))

    def test_log_tells_why_each_source_fails(self):
        good = Response(200, '', rss(('Nota', 'https://b.cl/1', NOW, '')))
        steps = [(NOW, FetchError('http', 'HTTP 429\n::error::x', 429, '7200')), (NOW + timedelta(hours=1), None),
                 (NOW + timedelta(hours=3), good)]
        logs = []
        for now, answer in steps:
            with redirect_stdout(io.StringIO()) as log:
                self.run_at(now, {'a.cl': answer, 'b.cl': good})
            logs.append(log.getvalue())
        line = 'MEDIO — a | Sección · motivo: HTTP 429 ::error::x\n'
        self.assertEqual(logs, [f'[error] {line}', f'[pausa] {line}', ''])

    def test_same_headline_groups_only_across_publishers(self):
        text = 'Banco Central sube la tasa a 5,5% en diciembre'
        items, _ = self.run_at(NOW, {
            'a.cl': Response(200, '', rss((text, 'https://a.cl/1', NOW, ''))),
            'b.cl': Response(200, '', rss((text, 'https://b.cl/1', NOW - timedelta(hours=2), ''),
                                          (text.replace('5,5', '5,7'), 'https://b.cl/2', NOW, '')))})
        self.assertEqual(sorted(len(i['also_in']) for i in items), [0, 1])

    def test_undated_items_go_last(self):
        undated = rss(('Sin fecha', 'https://a.cl/1', NOW, '')).replace(b'pubDate', b'otra')
        items, _ = self.run_at(NOW, {'a.cl': Response(200, '', undated),
                                     'b.cl': Response(200, '', rss(('Con fecha', 'https://b.cl/1', NOW - timedelta(days=9), '')))})
        self.assertEqual([i['title'] for i in items], ['Con fecha', 'Sin fecha'])

    def test_public_feeds_keep_their_addresses(self):
        self.run_at(NOW, {'a.cl': Response(200, '', rss(('Uno &amp; dos', 'https://a.cl/1', NOW, ''))),
                          'b.cl': Response(200, '', rss(('Otra', 'https://b.cl/1', NOW, '')))})
        folder = self.out.parent / 'feeds'
        self.assertEqual({p.name for p in folder.iterdir()}, {'mas-cubierto.xml', 'tecnologia.xml'})
        items = parse_feed((folder / 'tecnologia.xml').read_bytes(), source('z', 'z.cl'), NOW)
        self.assertEqual({i['title'] for i in items}, {'Uno & dos', 'Otra'})

    def test_seed_from_v1_keeps_only_direct_sources(self):
        base = {'id': 'x', 'title': 'T', 'first_seen_at': C.iso(NOW), 'published_at': C.iso(NOW), 'publisher': 'P'}
        rows = convert({'items': [{**base, 'url': 'https://a.cl/1', 'source_ids': ['viejo', 'a']},
                                  {**base, 'url': 'https://news.google.com/x', 'source_ids': ['a']},
                                  {**base, 'url': 'https://c.cl/1', 'source_ids': ['viejo']}]},
                       {s['id']: s for s in self.catalog['sources']})
        self.assertEqual([(r['url'], r['source_id']) for r in rows], [('https://a.cl/1', 'a')])

    def test_monitor_ignores_isolated_failures(self):
        def check(failing, hours):
            stamp = C.iso(NOW - timedelta(hours=hours))
            feeds = [{'name': 'n', 'error': 'e', 'failures': int(n < failing)} for n in range(10)]
            return len(assess({'generated_at': stamp, 'articles': [1]}, {'generated_at': stamp, 'sources': feeds}, NOW))
        self.assertEqual((check(2, 11), check(0, 13)), (0, 1))
        self.assertGreater(check(3, 1), 0)

    def test_retention(self):
        def item(n, days, category='02 - Tecnología'):
            return {'id': str(n), 'category': category, 'published_at': C.iso(NOW - timedelta(days=days)), 'first_seen_at': C.iso(NOW)}
        kept = C.retain([item(1, 44), item(2, 46), item(3, 700, C.RESEARCH), item(4, 740, C.RESEARCH)], NOW)
        self.assertEqual([i['id'] for i in kept], ['1', '3'])
        many = C.retain([item(n, 1) for n in range(6000)] + [item('r', 600, C.RESEARCH)], NOW)
        self.assertEqual((len(many), many[-1]['id']), (C.MAX_ARTICLES, 'r'))

    def test_pause_grows_and_is_capped(self):
        hours = [(C.pause(n, None, NOW) - NOW).total_seconds() / 3600 for n in (1, 2, 3, 9)]
        self.assertEqual(hours, [1, 2, 4, 24])


class Catalog(unittest.TestCase):
    def test_published_catalog_is_current_and_has_no_google(self):
        catalog = json.loads((ROOT / 'sources' / 'catalogo.json').read_text('utf-8'))
        self.assertEqual(catalog, build())
        self.assertFalse([s for s in catalog['sources'] if 'news.google.' in s['url']])
        self.assertEqual(len({s['id'] for s in catalog['sources']}), len(catalog['sources']))
        for topic in catalog['topics']:
            compile_query(topic['query'])


class Tools(unittest.TestCase):
    """Herramientas recuperadas de la v1: descubrimiento, tipo editorial, imágenes y temas en alza."""

    def catalog(self):
        return {'sources': [source('a', 'a.cl'), source('b', 'b.cl')], 'topics': [],
                'pending': [{'site': 'nuevo.cl', 'category': '04 - Chile', 'names': ['RADAR — Diario Nuevo']}]}

    def test_discovery_adds_pending_and_linked_media_every_48_hours(self):
        states = {'a': {'links': ['enlazado.cl', 'facebook.com', 'solo.cl']}, 'b': {'links': ['enlazado.cl', 'facebook.com', 'a.cl']}}
        asked = []

        def probe(row):
            asked.append(row['site'])
            return {'accepted': True, 'url': f"https://{row['site']}/feed"}
        auto = investigate({}, self.catalog(), states, NOW, probe)
        self.assertEqual(asked, ['nuevo.cl', 'enlazado.cl'])
        self.assertEqual([(s['name'], s['category'], s['auto']) for s in auto['sources']],
                         [('AUTO — Diario Nuevo', '04 - Chile', True), ('AUTO — enlazado.cl', '02 - Tecnología', True)])
        investigate(auto, self.catalog(), states, NOW + timedelta(hours=47), probe)
        self.assertEqual(len(asked), 2)
        failing = {auto['sources'][0]['id']: {'failures': 12}}
        self.assertEqual(len(investigate(auto, self.catalog(), failing, NOW, probe)['sources']), 1)

    def test_wordpress_signature_is_not_part_of_the_excerpt(self):
        xml = ('<rss version="2.0"><channel><item><title>Una noticia de prueba larga</title><link>https://a.cl/1</link>'
               '<description>El extracto. The post Una noticia de prueba larga appeared first on A.</description></item></channel></rss>')
        self.assertEqual(parse_feed(xml.encode(), source('a', 'a.cl'), NOW)[0]['summary'], 'El extracto.')

    def test_unknown_media_must_match_the_category_in_spanish(self):
        rule = {'terms': ['tecnologia']}
        titles = ['La tecnología que llega a las escuelas de la región', 'Una nueva tecnología para el agua en el norte',
                  'El futuro de la tecnología en los hospitales']
        good = rss(*[(t, f'https://m.cl/{n}', NOW, '') for n, t in enumerate(titles)])
        other = rss(*[(f'Resultados de la liga y el partido número {n}', f'https://m.cl/{n}', NOW, '') for n in range(4)])
        self.assertTrue(judge(good, 'm.cl', NOW, rule)['accepted'])
        self.assertFalse(judge(other, 'm.cl', NOW, rule)['accepted'])
        self.assertTrue(judge(other, 'm.cl', NOW)['accepted'])

    def test_discovered_sources_are_collected_and_published(self):
        with tempfile.TemporaryDirectory() as folder:
            out, state = Path(folder, 'data'), Path(folder, 'state.json')
            C.save(state, {'auto': {'checked_at': '2026-12-27T00:00:00Z', 'sources': [
                {**source('n', 'n.cl'), 'name': 'AUTO — Nuevo', 'auto': True}]}})
            body = rss(('Una noticia', 'https://n.cl/1', NOW, 'Lee <a href="https://www.otro.cl/x">otro</a>'))
            C.collect(self.catalog(), out, state, now=NOW, fetch=lambda url, **_: Response(200, url, body))
            report = json.loads((out / 'fuentes.json').read_text())
            self.assertIn(('n', True), [(s['id'], s['auto']) for s in report['sources']])
            self.assertEqual(json.loads(state.read_text())['sources']['n']['links'], ['otro.cl'])
            self.assertEqual(json.loads((out / 'tendencias.json').read_text())['topics'], [])

    def test_recovered_image_survives_the_next_reading(self):
        with tempfile.TemporaryDirectory() as folder:
            out, state = Path(folder, 'data'), Path(folder, 'state.json')
            body = rss(('Una noticia', 'https://a.cl/1', NOW, ''))
            run = lambda: C.collect(self.catalog(), out, state, now=NOW, fetch=lambda url, **_: Response(200, url, body))  # noqa: E731
            run()
            memory = json.loads(state.read_text())
            memory['articles'][0].update(image='https://a.cl/f.jpg', image_checked_at='2026-12-27T11:00:00Z')
            C.save(state, memory)
            run()
            item = json.loads((out / 'archivo.json').read_text())['articles'][0]
            self.assertEqual(item['image'], 'https://a.cl/f.jpg')
            self.assertNotIn('image_checked_at', item)

    def test_type_is_only_what_the_publisher_declares(self):
        raw = rss(('Columna', 'https://a.cl/1', NOW, ''), ('Otra', 'https://a.cl/2', NOW, ''))
        raw = raw.replace(b'<title>Columna</title>', '<title>Columna</title><category>Opinión</category>'.encode())
        self.assertEqual([i.get('type') for i in parse_feed(raw, source('a', 'a.cl'), NOW)], ['opinion', None])


if __name__ == '__main__':
    unittest.main()
