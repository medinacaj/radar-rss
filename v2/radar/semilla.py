"""Recupera las noticias ya publicadas cuando no hay estado guardado entre ciclos.

Uso: python -m radar.semilla <dirección del sitio> [--state <archivo>]
Entiende el sitio v2 (archivo.json) y el v1 (articles.json, solo fuentes directas).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import requests

from .collect import CATALOG, ROOT, save
from .net import AGENT, safe_url

FIELDS = ('id', 'title', 'url', 'summary', 'image', 'published_at', 'first_seen_at', 'publisher', 'type')


def convert(document: dict, sources: dict) -> list[dict]:
    items = []
    for item in document.get('articles') or document.get('items') or []:
        source = sources.get(item.get('source_id') or next((k for k in item.get('source_ids', []) if k in sources), None))
        if source and safe_url(item.get('url')) and 'news.google.' not in item['url'] and item.get('first_seen_at'):
            items.append({**{k: item.get(k) for k in FIELDS}, 'source_id': source['id'], 'category': source['category']})
    return items


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site')
    parser.add_argument('--state', type=Path, default=ROOT / '.estado.json')
    options = parser.parse_args()
    if options.state.exists():
        print('Ya hay estado guardado: no hace falta recuperar.')
        return
    sources = {s['id']: s for s in json.loads(CATALOG.read_text('utf-8'))['sources']}
    for name in ('archivo.json', 'articles.json'):
        reply = requests.get(f"{options.site.rstrip('/')}/data/{name}", headers={'User-Agent': AGENT}, timeout=60)
        if reply.status_code == 404:
            continue
        reply.raise_for_status()
        found = requests.get(f"{options.site.rstrip('/')}/data/fuentes.json", headers={'User-Agent': AGENT}, timeout=60)
        auto = found.json().get('discovery') or {} if found.ok else {}
        sources |= {s['id']: s for s in auto.get('sources') or []}
        items = convert(reply.json(), sources)
        save(options.state, {'sources': {}, 'articles': items, 'auto': {k: v for k, v in auto.items() if v}})
        print(f'{len(items)} noticias recuperadas de {name}')
        return
    print('::warning::No hay noticias publicadas que recuperar; se empieza de cero.')


if __name__ == '__main__':
    main()
