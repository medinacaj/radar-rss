"""Búsqueda automática de fuentes, sin Google Noticias.

Cada 48 h revisa por turnos los medios del catálogo que aún no tienen feed y los
sitios que enlazan al menos dos de nuestras fuentes. Respeta robots.txt, no insiste
ante 401/403/429 y solo acepta un feed cuyas noticias enlazan al propio medio y son
recientes. Lo aceptado es una comprobación técnica, no un aval editorial.
"""
from __future__ import annotations

import json
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from protego import Protego

from .net import AGENT, FetchError, fetch, safe_url
from .parse import InvalidFeed, iso, parse_feed
from .v1 import RejectedFeed, policy, publisher_key, validate_feed

EVERY = timedelta(hours=48)
RETRY = timedelta(days=30)
PENDING_PER_RUN, LINKED_PER_RUN, MAX_NEW, MAX_AUTO, MAX_FAILURES = 12, 8, 5, 60, 12
# Redes sociales, tiendas y servicios: se enlazan mucho y no son medios.
NOT_MEDIA = {'facebook.com', 'twitter.com', 'x.com', 'youtube.com', 'youtu.be', 'instagram.com', 'tiktok.com', 'linkedin.com',
             't.me', 'telegram.me', 'whatsapp.com', 'wa.me', 'google.com', 'goo.gl', 'bit.ly', 't.co', 'wikipedia.org',
             'wikimedia.org', 'github.com', 'apple.com', 'amazon.com', 'amazon.es', 'microsoft.com', 'spotify.com', 'reddit.com',
             'wordpress.org', 'wordpress.com', 'gravatar.com', 'wp.com', 'wp.me', 'doi.org', 'pinterest.com', 'threads.net',
             'bsky.app', 'medium.com', 'archive.org', 'creativecommons.org', 'feedburner.com', 'flickr.com', 'amzn.to'}
COMMON = ('feed/', 'rss', 'rss.xml', 'feed.xml', 'arc/outboundfeeds/rss/?outputType=xml')
HINTS = json.loads((Path(__file__).resolve().parent.parent / 'sources' / 'pistas.json').read_text('utf-8'))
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


def judge(body: bytes, host: str, now: datetime, rule: dict | None = None) -> dict:
    items = parse_feed(body, {'id': '', 'name': host, 'category': ''}, now)
    root = '.'.join(host.split('.')[-2:]) if len(host.split('.')[-2]) > 3 else host
    own = sum((urlsplit(i['url']).hostname or '').endswith(root) for i in items)
    latest = max((i['published_at'] for i in items if i['published_at']), default=None)
    good = len(items) >= 3 and own >= len(items) * .8 and latest and latest >= iso(now - timedelta(days=60))
    if good and rule:  # Medio que nadie eligió: además debe publicar en español y sobre la categoría.
        try:
            validate_feed(body, rule, host, now)
        except RejectedFeed as exc:
            return {'entries': len(items), 'accepted': False, 'reason': str(exc)}
    return {'entries': len(items), 'own_links': own, 'latest': latest, 'accepted': bool(good),
            'sample': [i['title'][:90] for i in items[:2]]}


def discover(row: dict) -> dict:
    site, now = row['site'], datetime.now(timezone.utc)
    home = f'https://{site}/'
    host = urlsplit(home).hostname
    result = {'site': site, 'names': row.get('names', []), 'accepted': False, 'tried': []}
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
                verdict = judge(reply.body, host, now, row.get('rule'))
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
                verdict = judge(reply.body, host, now, row.get('rule'))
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


def candidates(auto: dict, catalog: dict, states: dict, now: datetime) -> tuple[list[dict], int]:
    """Los medios pendientes por turnos y los sitios más enlazados que aún no conocemos."""
    known = {publisher_key(urlsplit(s['url']).hostname or '') for s in catalog['sources']}
    pending, cursor = catalog['pending'], int(auto.get('cursor') or 0)
    turn = [pending[(cursor + n) % len(pending)] for n in range(min(PENDING_PER_RUN, len(pending)))]
    category = {s['id']: s['category'] for s in catalog['sources']}
    votes: dict[str, Counter] = defaultdict(Counter)
    for key, state in states.items():
        for host in state.get('links') or []:
            votes[host][category.get(key)] += 1
    waiting = {row['site'].split('/')[0].removeprefix('www.') for row in pending}
    tried, rules = auto.get('tried', {}), policy()
    linked = []
    for host, count in sorted(votes.items(), key=lambda pair: (-pair[1].total(), pair[0])):
        main = count.most_common(1)[0][0]
        if (count.total() < 2 or publisher_key(host) in known | NOT_MEDIA or host in waiting or main not in rules
                or tried.get(host, '') > iso(now - RETRY)):
            continue
        linked.append({'site': host, 'category': main, 'rule': rules[main]})
        if len(linked) == LINKED_PER_RUN:
            break
    return turn + linked, (cursor + len(turn)) % max(1, len(pending))


def investigate(auto: dict, catalog: dict, states: dict, now: datetime, probe=discover) -> dict:
    """Devuelve el registro al día: {'checked_at', 'cursor', 'tried', 'sources', 'last'}."""
    sources = [s for s in auto.get('sources', []) if (states.get(s['id'], {}).get('failures') or 0) < MAX_FAILURES]
    auto = {**auto, 'sources': sources}
    if (auto.get('checked_at') or '') > iso(now - EVERY):
        return auto
    rows, cursor = candidates(auto, catalog, states, now)
    tried = {host: at for host, at in auto.get('tried', {}).items() if at > iso(now - RETRY)}
    with ThreadPoolExecutor(10) as pool:
        results = list(pool.map(probe, rows))
    urls, added = {s['url'] for s in catalog['sources']}, 0
    for row, found in zip(rows, results):
        if row.get('rule'):
            tried[row['site']] = iso(now)
        if not found['accepted'] or found['url'] in urls or added == MAX_NEW or len(sources) >= MAX_AUTO:
            continue
        name = (row.get('names') or [row['site']])[0].split('—')[-1].strip()
        sources.append({'id': sha256(found['url'].encode()).hexdigest()[:16], 'name': f'AUTO — {name}', 'category': row['category'],
                        'url': found['url'], 'site': f"https://{row['site']}", 'auto': True, 'added_at': iso(now)})
        urls.add(found['url'])
        added += 1
    return {**auto, 'sources': sources, 'checked_at': iso(now), 'cursor': cursor, 'tried': tried,
            'last': {'checked': len(rows), 'added': added}}
