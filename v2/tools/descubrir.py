"""Busca el feed oficial de cada medio pendiente y anota la evidencia.

Uso: python tools/descubrir.py   (desde v2/)
Respeta robots.txt, no insiste ante 401/403/429 y solo acepta un feed cuyas
noticias enlazan al propio medio y son recientes. Escribe sources/descubrimiento.json;
no cambia el catálogo: el resultado se revisa antes de pasarlo a verificadas.json.
"""
from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from protego import Protego

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from radar.net import AGENT, FetchError, fetch, safe_url  # noqa: E402
from radar.parse import InvalidFeed, iso, parse_feed  # noqa: E402

COMMON = ('feed/', 'rss', 'rss.xml', 'feed.xml', 'arc/outboundfeeds/rss/?outputType=xml')
HINTS = json.loads((ROOT / 'sources' / 'pistas.json').read_text('utf-8'))
BLOCKED = {401, 402, 403, 429}


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.feeds = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if (tag == 'link' and 'alternate' in (a.get('rel') or '').lower() and a.get('href')
                and any(k in (a.get('type') or '').lower() for k in ('rss', 'atom'))
                and 'comment' not in f"{a.get('title')} {a['href']}".lower()):
            self.feeds.append(a['href'])


def judge(body: bytes, host: str, now: datetime) -> dict:
    items = parse_feed(body, {'id': '', 'name': host, 'category': ''}, now)
    root = '.'.join(host.split('.')[-2:]) if len(host.split('.')[-2]) > 3 else host
    own = sum((urlsplit(i['url']).hostname or '').endswith(root) for i in items)
    latest = max((i['published_at'] for i in items if i['published_at']), default=None)
    good = len(items) >= 3 and own >= len(items) * .8 and latest and latest >= iso(now - timedelta(days=60))
    return {'entries': len(items), 'own_links': own, 'latest': latest, 'accepted': bool(good),
            'sample': [i['title'][:90] for i in items[:2]]}


def discover(row: dict) -> dict:
    site, now = row['site'], datetime.now(timezone.utc)
    home = f'https://{site}/'
    host = urlsplit(home).hostname
    result = {'site': site, 'names': row['names'], 'accepted': False, 'tried': []}
    try:
        for url in HINTS.get(site, []):  # Direcciones conocidas: se comprueban igual que las demás.
            try:
                robots = fetch(urljoin(url, '/robots.txt'), max_bytes=500_000).body.decode('utf-8', 'replace')
            except FetchError as exc:
                robots = '' if exc.status in (404, 410) else 'User-agent: *\nDisallow: /'
            if not Protego.parse(robots).can_fetch(url, AGENT):
                result['tried'].append([url, 'robots'])
                continue
            try:
                reply = fetch(url)
                verdict = judge(reply.body, host, now)
                if verdict['accepted']:
                    return {**result, **verdict, 'url': url}
                result['tried'].append([url, verdict])
            except (FetchError, InvalidFeed) as exc:
                result['tried'].append([url, str(exc)])
        try:
            rules = Protego.parse(fetch(f'https://{host}/robots.txt', max_bytes=500_000).body.decode('utf-8', 'replace'))
        except FetchError as exc:
            if exc.status not in (404, 410):
                return {**result, 'reason': f'robots.txt: {exc}'}
            rules = Protego.parse('')
        candidates = []
        bases = [home] if '/' not in site else [home, f'https://{host}/']
        for base in bases:
            if not rules.can_fetch(base, AGENT):
                result['tried'].append([base, 'robots'])
                continue
            try:
                page = fetch(base, max_bytes=3_000_000)
                parser = Links()
                parser.feed(page.body.decode('utf-8', 'replace'))
                candidates += [urljoin(page.url, href) for href in parser.feeds[:4]]
            except FetchError as exc:
                result['tried'].append([base, str(exc)])
                if exc.status in BLOCKED:
                    return {**result, 'reason': f'acceso denegado ({exc})'}
        candidates += [urljoin(base, path) for base in dict.fromkeys([f'https://{host}/', home]) for path in COMMON]
        for url in list(dict.fromkeys(candidates))[:10]:
            if not safe_url(url) or not rules.can_fetch(url, AGENT):
                result['tried'].append([url, 'robots'])
                continue
            time.sleep(1)
            try:
                reply = fetch(url)
                verdict = judge(reply.body, host, now)
                if verdict['accepted']:
                    return {**result, **verdict, 'url': reply.url}
                result['tried'].append([url, verdict])
            except InvalidFeed:
                result['tried'].append([url, 'no es un feed'])
            except FetchError as exc:
                result['tried'].append([url, str(exc)])
                if exc.status in (429,):
                    break
        return {**result, 'reason': 'sin feed válido'}
    except Exception as exc:
        return {**result, 'reason': f'{type(exc).__name__}: {str(exc)[:120]}'}


if __name__ == '__main__':
    pending = json.loads((ROOT / 'sources' / 'catalogo.json').read_text('utf-8'))['pending']
    with ThreadPoolExecutor(24) as pool:
        rows = list(pool.map(discover, pending))
    (ROOT / 'sources' / 'descubrimiento.json').write_text(json.dumps(
        {'checked_at': iso(datetime.now(timezone.utc)), 'sites': rows}, ensure_ascii=False, indent=1) + '\n', 'utf-8')
    print(f"{sum(r['accepted'] for r in rows)} de {len(rows)} medios con feed oficial comprobado")
