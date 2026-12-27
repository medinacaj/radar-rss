"""Genera el catálogo v2 a partir del OPML actual, sin modificarlo.

Uso: python tools/migrar.py   (desde v2/)
- Fuente directa      -> se conserva con su mismo ID.
- Búsqueda por tema   -> tema local, sin consultar a Google.
- Búsqueda de un medio-> feed oficial si está en verificadas.json; si no, pendiente.
"""
from __future__ import annotations

import json
import re
import sys
import xml.etree.ElementTree as ET
from hashlib import sha256
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from radar.topics import compile_query  # noqa: E402


def digest(url: str) -> str:
    return sha256(url.encode()).hexdigest()[:16]


def migrate(opml: Path, verified: dict, wording: dict) -> dict:
    """`wording` reescribe las búsquedas que solo tenían sentido con el buscador de Google."""
    sources, topics, pending, dropped, urls = [], [], {}, [], {}
    folders = ET.parse(opml).getroot().find('body').findall('outline')
    rows = [(folder.get('text'), node) for folder in folders for node in folder.iter('outline') if node.get('xmlUrl')]

    def add(name, category, url, site, replaces=None):
        key = url.rstrip('/')
        if key in urls:
            if replaces:
                urls[key].setdefault('replaces', []).append(replaces)
            else:
                dropped.append({'name': name, 'reason': f"mismo feed que «{urls[key]['name']}»"})
            return
        row = {'id': digest(url), 'name': name, 'category': category, 'url': url, 'site': site}
        if replaces:
            row['replaces'] = [replaces]
        urls[key] = row
        sources.append(row)

    for category, node in rows:
        if urlsplit(node.get('xmlUrl')).hostname != 'news.google.com':
            add(node.get('text'), category, node.get('xmlUrl'), node.get('htmlUrl') or '')
    direct = {(urlsplit(s['site']).hostname or '').removeprefix('www.') for s in sources}
    for category, node in rows:
        url, name = node.get('xmlUrl'), node.get('text')
        if urlsplit(url).hostname != 'news.google.com':
            continue
        query = parse_qs(urlsplit(url).query).get('q', [''])[0]
        sites = re.findall(r'(?<!-)site:([^\s)]+)', query)
        hosts = {s.split('/')[0].removeprefix('www.') for s in sites}
        if not query:
            dropped.append({'name': name, 'reason': 'portada genérica de Google: la cubre la categoría'})
        elif len(hosts) == 1:
            site = sites[0].rstrip('/')
            if site in verified:
                add(re.sub(r'^(RADAR|REGIONAL|MEDIO) — ', 'MEDIO — ', name), category, verified[site]['url'],
                    'https://' + site, replaces=digest(url))
            elif site == next(iter(hosts)) and site in direct:
                dropped.append({'name': name, 'reason': 'el medio ya tiene feed directo en el catálogo'})
            else:
                pending.setdefault(site, {'site': site, 'category': category, 'names': []})['names'].append(name)
        else:
            short = re.sub(r'^[A-ZÁÉÍÓÚÑ]+ — ', '', name)
            query = wording.get(short, query)
            compile_query(query)  # Falla aquí si una consulta no se puede traducir.
            topics.append({'id': digest(url), 'name': short, 'category': category, 'query': query})
    return {'sources': sources, 'topics': topics, 'pending': list(pending.values()), 'dropped': dropped}


def build() -> dict:
    verified, wording = (json.loads((ROOT / 'sources' / name).read_text('utf-8'))
                         for name in ('verificadas.json', 'temas.json'))
    return migrate(ROOT.parent / 'sources' / 'feeds.opml', verified, wording)


if __name__ == '__main__':
    catalog = build()
    (ROOT / 'sources' / 'catalogo.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + '\n', 'utf-8')
    print({key: len(value) for key, value in catalog.items()})
