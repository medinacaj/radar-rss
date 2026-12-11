import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import collect
from check_public_health import assess_sections
from rss_backoff import DEFAULT_PAUSE_SECONDS, ProviderBackoff, ProviderPaused, parse_until
from validate_data import public_feed_guard

NOW = datetime(2026, 12, 4, 3, tzinfo=timezone.utc)
GOOGLE = 'https://news.google.com/rss/search?q='
RSS = b'<rss version="2.0"><channel><title>Direct</title><item><title>Actualizacion de prueba</title><link>https://direct.example/post</link></item></channel></rss>'


def http429(url, retry_after=None):
    return collect.requests.HTTPError('429', response=SimpleNamespace(
        status_code=429, headers={} if retry_after is None else {'Retry-After': retry_after}, url=url))


class ProviderTests(unittest.TestCase):
    def test_radar_retains_recent_entries_even_when_feed_orders_by_relevance(self):
        source = {'id': 'radar-id', 'name': 'RADAR — ElevenLabs', 'url': GOOGLE + 'elevenlabs',
                  'category': '01 - Inteligencia Artificial', 'is_radar': True}
        posts = (
            ('Relevante pero antigua', NOW - timedelta(days=10)),
            ('Versión previa', NOW - timedelta(days=3)),
            ('Nueva herramienta de vídeo', NOW - timedelta(hours=2)),
        )
        records = ''.join(
            f'<item><title>{title}</title><link>https://example.com/article-{index}</link>'
            f'<pubDate>{format_datetime(stamp)}</pubDate></item>'
            for index, (title, stamp) in enumerate(posts)
        )
        rss = f'<rss version="2.0"><channel><title>Radar</title>{records}</channel></rss>'.encode()
        items, state = collect.get_one(source, NOW, 2, fetch=lambda _: rss)
        self.assertEqual([item['title'] for item in items], ['Nueva herramienta de vídeo', 'Versión previa'])
        self.assertEqual(state['latest_processed_at'], collect.iso(posts[-1][1]))

        direct = {**source, 'url': 'https://example.com/feed/', 'is_radar': False}
        items, _ = collect.get_one(direct, NOW, 2, fetch=lambda _: rss)
        self.assertEqual([item['title'] for item in items], ['Relevante pero antigua', 'Versión previa'])

    def test_retry_after_supports_seconds_http_date_missing_and_invalid(self):
        self.assertEqual(parse_until("900", NOW), NOW + timedelta(seconds=900))
        self.assertEqual(parse_until(format_datetime(NOW + timedelta(hours=2), usegmt=True), NOW),
                         NOW + timedelta(hours=2))
        for invalid in (None, "not a date", "-100"):
            self.assertEqual(parse_until(invalid, NOW), NOW + timedelta(seconds=DEFAULT_PAUSE_SECONDS))
        self.assertGreater(parse_until("9999999999999999999999", NOW), NOW + timedelta(days=10000))
        self.assertGreater(parse_until("0", NOW), NOW)

    def test_expiry_takes_effect_next_cycle_and_only_for_registered_host(self):
        a, b = GOOGLE + 'one', GOOGLE + 'two'
        direct = 'https://direct.example/rss'
        now = NOW
        clock = lambda: now
        first = ProviderBackoff([a, b, direct], {}, clock)
        with self.assertRaises(ProviderPaused) as observed:
            first.fetch(a, lambda url: (_ for _ in ()).throw(http429(url, "120")))
        self.assertTrue(observed.exception.attempted)
        now += timedelta(minutes=3)
        with self.assertRaises(ProviderPaused) as deferred:
            first.fetch(b, lambda _: self.fail("should not issue more requests within this cycle"))
        self.assertFalse(deferred.exception.attempted)
        snapshot = first.snapshot()
        self.assertEqual(set(snapshot), {'news.google.com'})
        still_paused = ProviderBackoff([a, b, direct], {**snapshot, 'unknown.example': '2040-01-01T00:00:00Z'},
                                        lambda: NOW + timedelta(seconds=30))
        with self.assertRaises(ProviderPaused):
            still_paused.fetch(a, lambda _: self.fail("retry before deadline"))
        self.assertEqual(still_paused.fetch(direct, lambda _: b'ok'), b'ok')
        after = ProviderBackoff([a, b, direct], snapshot, clock)
        self.assertEqual(after.fetch(b, lambda _: b'ok'), b'ok')

    def test_redirect_cannot_access_an_already_paused_provider(self):
        google = GOOGLE + 'one'
        direct = 'https://direct.example/rss'
        until = collect.iso(NOW + timedelta(hours=1))
        limiter = ProviderBackoff([google, direct], {'news.google.com': until}, lambda: NOW)
        response = SimpleNamespace(status_code=302, headers={'Location': google}, close=lambda: None)
        with patch.object(collect, "is_public_host", return_value=True), \
             patch.object(collect.requests, "get", return_value=response) as get:
            with self.assertRaises(ProviderPaused) as error:
                limiter.fetch(direct, collect.get_feed)
        self.assertEqual(error.exception.host, 'news.google.com')
        self.assertFalse(error.exception.attempted)
        self.assertEqual([call.args[0] for call in get.call_args_list], [direct])

    def test_collect_concurrent_directs_survive_and_cached_radar_is_preserved(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            out = base / 'data'; out.mkdir()
            opml = base / 'feeds.opml'
            urls = [GOOGLE + str(i) for i in range(80)] + ['https://direct.example/rss']
            opml.write_text('<opml><body><outline text="Test">'+''.join(
                f'<outline text="Source{i}" xmlUrl="{url}" />' for i, url in enumerate(urls))+'</outline></body></opml>')
            existing = collect.parse_opml(opml)[0]
            prior = collect.make_item({'title':'Guardada de referencia', 'link':'https://news.google.com/rss/articles/example'},
                                      existing, NOW - timedelta(hours=1))
            collect.write_json(out/'articles.json', {'items':[prior]})
            collect.write_json(out/'status.json', {'feeds':[{'id': existing['id'],
                                                              'last_success_at':collect.iso(NOW - timedelta(hours=1))}]})
            requests = []
            def reader(url):
                requests.append(url)
                if url.startswith(GOOGLE):
                    raise http429(url,"1800")
                return RSS
            clock = NOW
            def run():
                with patch.object(collect, 'NOW', side_effect=lambda: clock), \
                    patch.object(collect, '_get_feed_once', side_effect=reader), redirect_stdout(io.StringIO()):
                    collect.collect(opml, out, 45, 8, 10)
                return json.loads((out/'status.json').read_text())
            first = run()
            self.assertCountEqual(requests, [urls[-1], urls[0]])
            self.assertEqual(first['errors'], 80)
            kinds = [x['diagnostics'][0] for x in first['feeds'] if 'diagnostics' in x]
            self.assertEqual(sum(x['kind']=='rate_limited' for x in kinds), 1)
            self.assertEqual(sum(x['kind']=='rate_limited_deferred' for x in kinds), 79)
            self.assertNotIn('http_status', kinds[1])
            self.assertEqual(first['feeds'][0]['last_success_at'], collect.iso(NOW - timedelta(hours=1)))
            self.assertEqual(first['feeds'][0]['published_count'], 1)
            self.assertEqual(set(x['id'] for x in json.loads((out/'articles.json').read_text())['items']),
                             {prior['id'], collect.make_item({'title':'Actualizacion de prueba',
                                                             'link':'https://direct.example/post'},
                                                            collect.parse_opml(opml)[-1], NOW)['id']})
            clock += timedelta(minutes=10)
            requests.clear()
            second = run()
            self.assertEqual(requests, [urls[-1]])
            self.assertEqual(second['errors'], 80)
            self.assertEqual(second['rate_limits'], first['rate_limits'])
            self.assertEqual(second['google_news_last_limited_id'], existing['id'])

            clock += timedelta(minutes=21)
            requests.clear()
            third = run()
            self.assertCountEqual(requests, [urls[-1], urls[1]])
            self.assertEqual(third['feeds'][1]['diagnostics'][0]['kind'], 'rate_limited')
            self.assertEqual(third['feeds'][0]['diagnostics'][0]['kind'], 'rate_limited_deferred')
            self.assertEqual([row['id'] for row in third['feeds']], [row['id'] for row in first['feeds']])

    def test_recovers_retry_position_from_existing_public_status(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / 'data'
            out.mkdir()
            opml = Path(temp) / 'feeds.opml'
            first, second = GOOGLE + 'first', GOOGLE + 'second'
            opml.write_text(
                '<opml><body><outline text="Test">'
                f'<outline text="First" xmlUrl="{first}" />'
                f'<outline text="Second" xmlUrl="{second}" />'
                '</outline></body></opml>'
            )
            past = collect.iso(NOW - timedelta(hours=1))
            collect.write_json(out / 'status.json', {
                'checked_at': past, 'rate_limits': {'news.google.com': past},
                'feeds': [{'id': collect.parse_opml(opml)[0]['id'], 'diagnostics': [
                    {'kind': 'rate_limited', 'provider': 'news.google.com', 'http_status': 429},
                ]}],
            })
            with patch.object(collect, 'NOW', return_value=NOW), \
                 patch.object(collect, '_get_feed_once', side_effect=lambda url: (_ for _ in ()).throw(http429(url))) as fetch, \
                 redirect_stdout(io.StringIO()):
                collect.collect(opml, out, 45, 2, 10)
            fetch.assert_called_once_with(second)


class ScopeTests(unittest.TestCase):
    def snapshot(self):
        checked = collect.iso(NOW)
        until = collect.iso(NOW + timedelta(hours=1))
        sources = [{'id':f'r{i}', 'url':GOOGLE+str(i), 'is_radar':True} for i in range(8)] + [
            {'id':f'd{i}', 'url':f'https://direct{i}.example/feed', 'is_radar':False} for i in range(3)]
        feeds = [{'id':f'r{i}', 'state':'error', 'name':f'Radar{i}', 'diagnostics':[
            {'kind':'rate_limited_deferred' if i else 'rate_limited', 'provider':'news.google.com',
             'retry_not_before':until, **({} if i else {'http_status':429})}]} for i in range(8)] + [
            {'id':f'd{i}', 'state':'ok', 'count':3, 'last_success_at':checked} for i in range(3)]
        return sources, {'checked_at': checked, 'rate_limits': {'news.google.com':until}, 'feeds':feeds}

    def test_large_correlated_pause_does_not_imply_site_failure(self):
        sources, status = self.snapshot()
        self.assertEqual(public_feed_guard(sources, status), (8, 8))
        site, rss = assess_sections({'generated_at':status['checked_at'], 'total_articles':5000}, status, NOW)
        self.assertEqual(site, [])
        self.assertIn(
            '8 fuentes RSS contabilizadas para la alerta (umbral 5): '
            '1 con fallo registrado tras un intento, 7 diferidas sin intento, '
            '0 sin diagnóstico concluyente.', rss,
        )
        self.assertIn('news.google.com: 1 respuestas HTTP 429, 7 consultas en pausa sin solicitar.', rss)

    def test_guard_still_rejects_widespread_independent_errors_and_stale_directs(self):
        sources, status = self.snapshot()
        for feed in status['feeds'][-2:]:
            feed['state'] = 'error'
        with self.assertRaisesRegex(ValueError, 'independent RSS errors'):
            public_feed_guard(sources, status)
        sources, status = self.snapshot()
        status['feeds'][-1]['last_success_at'] = collect.iso(NOW - timedelta(hours=1))
        with self.assertRaisesRegex(ValueError, 'not enough|without enough'):
            public_feed_guard(sources, status)
        sources, status = self.snapshot()
        status['rate_limits'] = {}
        with self.assertRaisesRegex(ValueError, 'independent RSS errors'):
            public_feed_guard(sources, status)

    def test_wrong_provider_cannot_claim_a_known_pause(self):
        sources, status = self.snapshot()
        for row in sources[:8]:
            row['url'] = 'https://different.example/rss'
        with self.assertRaisesRegex(ValueError, 'independent RSS errors'):
            public_feed_guard(sources, status)
