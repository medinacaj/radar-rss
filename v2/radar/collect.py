"""Recolecta, combina con lo anterior y escribe los JSON del sitio.

Uso: python -m radar.collect --out <carpeta> [--state <archivo>]
"""
from __future__ import annotations

import argparse
import json
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit

from . import net, v1
from .descubrir import investigate
from .feeds import write_feeds
from .parse import InvalidFeed, fold, iso, parse_feed
from .topics import tag

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / 'sources' / 'catalogo.json'
DAYS, MAX_ARTICLES, LATEST = 45, 5000, 300
RESEARCH, RESEARCH_DAYS, RESEARCH_RESERVE = '11 - Investigación y Gestión', 730, 200
MAX_PAUSE = timedelta(hours=24)


def load(path: Path, default):
    try:
        return json.loads(Path(path).read_text('utf-8'))
    except (OSError, ValueError):
        return default


def save(path: Path, value) -> None:
    temporary = Path(path).with_suffix('.tmp')
    temporary.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), 'utf-8')
    temporary.replace(path)


def when(text: str | None) -> datetime | None:
    try:
        return datetime.fromisoformat(text.replace('Z', '+00:00')) if text else None
    except ValueError:
        return None


def pause(failures: int, retry_after: str | None, now: datetime) -> datetime:
    """Espera propia de cada fuente: 1, 2, 4… hasta 24 h, o lo que pida el servidor."""
    wait = min(MAX_PAUSE, timedelta(hours=2 ** min(failures - 1, 5)))
    if retry_after:
        try:
            asked = (timedelta(seconds=int(retry_after)) if retry_after.strip().isdecimal()
                     else parsedate_to_datetime(retry_after) - now)
            wait = max(wait, min(asked, timedelta(days=7)))
        except (ValueError, TypeError, OverflowError):
            pass
    return now + wait


def read_source(source: dict, previous: dict, now: datetime, fetch) -> tuple[list[dict], dict]:
    state = dict(previous)
    until = when(state.get('retry_at'))
    if until and until > now:
        return [], {**state, 'result': 'pausa'}
    try:
        reply = fetch(source['url'], etag=state.get('etag'), modified=state.get('modified'))
        if reply.status == 304:
            return [], {**state, 'result': 'sin_cambios', 'checked_at': iso(now), 'ok_at': iso(now),
                        'failures': 0, 'retry_at': None, 'error': None}
        links = set(state.get('links') or [])
        items = parse_feed(reply.body, source, now, links=links)
        latest = max((i['published_at'] for i in items if i['published_at']), default=None)
        return items, {
            'result': 'ok' if items else 'vacia', 'checked_at': iso(now), 'ok_at': iso(now),
            'failures': 0, 'retry_at': None, 'error': None, 'latest': latest or state.get('latest'),
            'etag': reply.headers.get('etag'), 'modified': reply.headers.get('last-modified'),
            'links': sorted(links)[:80],
        }
    except (net.FetchError, InvalidFeed) as exc:
        error, asked = str(exc), getattr(exc, 'retry_after', None)
    except Exception as exc:  # Un documento extraño no puede detener la edición.
        error, asked = f'Error al interpretar: {type(exc).__name__}', None
    failures = int(state.get('failures') or 0) + 1
    return [], {**state, 'result': 'error', 'error': error, 'checked_at': iso(now),
                'failures': failures, 'retry_at': iso(pause(failures, asked, now))}


def headline(title: str) -> str:
    return ' '.join(re.findall(r'[a-z]+|[+\-−]?\d+(?:[.,:/-]\d+)*|[%$€£]', fold(title)))


def stamp(item: dict) -> str:
    return item.get('published_at') or item['first_seen_at']


def group(items: list[dict]) -> list[dict]:
    """Une el mismo titular literal de medios distintos en 24 h. Ante la duda, no une."""
    leads, output = defaultdict(list), []
    for item in items:
        item['also_in'] = []
        key = headline(item['title'])
        match = None
        if len(key.split()) >= 5:
            match = next((lead for lead in leads[key]
                          if abs(when(stamp(lead)) - when(stamp(item))) <= timedelta(hours=24)
                          and item['publisher'] not in {lead['publisher'], *(a['publisher'] for a in lead['also_in'])}), None)
        if match:
            match['also_in'].append({k: item[k] for k in ('id', 'url', 'title', 'publisher', 'source_id',
                                                          'category', 'published_at')})
        else:
            leads[key].append(item)
            output.append(item)
    return output


def retain(items: list[dict], now: datetime) -> list[dict]:
    def fresh(item):
        days = RESEARCH_DAYS if item['category'] == RESEARCH else DAYS
        return stamp(item) >= iso(now - timedelta(days=days))
    kept = sorted(filter(fresh, items), key=lambda i: (stamp(i), i['id']), reverse=True)
    if len(kept) <= MAX_ARTICLES:
        return kept
    reserved = {i['id'] for i in [i for i in kept if i['category'] == RESEARCH][:RESEARCH_RESERVE]}
    room = MAX_ARTICLES - len(reserved)
    chosen = reserved | {i['id'] for i in [i for i in kept if i['id'] not in reserved][:room]}
    return [i for i in kept if i['id'] in chosen]


def collect(catalog: dict, out: Path, state_path: Path, *, now: datetime | None = None,
            fetch=net.fetch, workers: int = 12, explore: bool = False) -> dict:
    """Con `explore` también busca fuentes nuevas e imágenes, que visitan páginas de los medios."""
    now = now or datetime.now(timezone.utc)
    out.mkdir(parents=True, exist_ok=True)
    memory = load(state_path, {})
    auto = memory.get('auto', {})
    if explore:
        auto = investigate(auto, catalog, memory.get('sources', {}), now)
    found = [s for s in auto.get('sources', []) if s['url'] not in {k['url'] for k in catalog['sources']}]
    catalog = {**catalog, 'sources': catalog['sources'] + found}
    sources = {s['id']: s for s in catalog['sources']}
    states = {k: v for k, v in memory.get('sources', {}).items() if k in sources}
    articles = {a['id']: a for a in memory.get('articles', []) if a.get('source_id') in sources}

    by_host = defaultdict(list)
    for source in catalog['sources']:
        by_host[urlsplit(source['url']).hostname].append(source)

    def read_host(batch):  # Un solo hilo por servidor: nunca dos peticiones a la vez al mismo medio.
        return [(s['id'], *read_source(s, states.get(s['id'], {}), now, fetch)) for s in batch]

    with ThreadPoolExecutor(workers) as pool:
        for results in pool.map(read_host, by_host.values()):
            for key, items, state in results:
                states[key] = state
                for item in items:
                    known = articles.get(item['id'])
                    if known:
                        if known['source_id'] != key:
                            continue  # La misma noticia en dos canales del medio: gana el primero.
                        item['first_seen_at'] = known['first_seen_at']
                        if not item['image'] and known.get('image_checked_at'):
                            item.update(image=known.get('image'), image_checked_at=known['image_checked_at'])
                    articles[item['id']] = item

    kept = retain(list(articles.values()), now)
    if explore:
        print(v1.images(kept, catalog['sources'], now), 'imágenes recuperadas del sitio del medio')
    save(state_path, {'sources': states, 'articles': kept, 'auto': auto})
    save(out / 'tendencias.json', {**v1.trends(kept, catalog['sources'], now), 'generated_at': iso(now)})
    public = group([{k: v for k, v in item.items() if k != 'image_checked_at'} for item in kept])
    tag(public, catalog['topics'])
    # Sin fecha del medio no se sabe si es nueva: va al final, no a la portada.
    public.sort(key=lambda item: item['published_at'] or '', reverse=True)

    counts = defaultdict(int)
    for item in public:
        for key in {item['source_id'], *(a['source_id'] for a in item['also_in'])}:
            counts[key] += 1
    generated = iso(now)
    report = [{**{k: s[k] for k in ('id', 'name', 'category', 'site', 'url')}, 'auto': s.get('auto', False), 'replaces': s.get('replaces', []), 'articles': counts[s['id']],
               **{k: states[s['id']].get(k) for k in ('result', 'error', 'ok_at', 'latest', 'failures', 'retry_at')}}
              for s in catalog['sources']]
    topics = [{**{k: t[k] for k in ('id', 'name', 'category')}, 'articles': sum(t['id'] in i['topics'] for i in public)}
              for t in catalog['topics']]
    totals = defaultdict(int)
    for row in report:
        totals[row['result']] += 1
        if row['error']:  # También en pausa: conserva el motivo del último intento.
            reason = f"[{row['result']}] {row['name'][:57]} · motivo: {str(row['error'])[:200]}"
            print(' '.join(reason.split()), flush=True)  # En una sola línea, aunque el motivo traiga saltos.
    save(out / 'archivo.json', {'generated_at': generated, 'articles': public})
    save(out / 'fuentes.json', {'generated_at': generated, 'sources': report, 'topics': topics,
                                'totals': totals, 'pending': len(catalog['pending']),
                                'discovery': {k: auto.get(k) for k in ('checked_at', 'last', 'sources')}})
    write_feeds(out.parent / 'feeds', public, list(dict.fromkeys(s['category'] for s in catalog['sources'])), now)
    # La portada se escribe al final: su fecha anuncia una edición completa.
    save(out / 'noticias.json', {'generated_at': generated, 'total': len(public), 'articles': public[:LATEST]})
    return {'articles': len(public), **totals}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT / 'web' / 'data')
    parser.add_argument('--state', type=Path, default=ROOT / '.estado.json')
    options = parser.parse_args()
    catalog = json.loads(CATALOG.read_text('utf-8'))
    result = collect(catalog, options.out, options.state, explore=True)
    print(json.dumps(result, ensure_ascii=False))
    if not result['articles'] or not result.get('ok', 0) + result.get('sin_cambios', 0):
        raise SystemExit('Ninguna fuente respondió: no se debe publicar como edición nueva.')


if __name__ == '__main__':
    main()
