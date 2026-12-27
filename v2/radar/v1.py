"""Herramientas de la v1 que la v2 sigue usando tal cual, con sus propias pruebas en /tests.

Se reutilizan en lugar de reescribirse: temas en alza, imagen original de la noticia
y validación de fuentes descubiertas.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.append(str(REPO / 'scripts'))

from auto_sources import RejectedFeed, validate_feed  # noqa: E402
from collect import publisher_content_type, recover_missing_images  # noqa: E402
from insights import trending_topics  # noqa: E402
from safe_publisher import publisher_key  # noqa: E402

__all__ = ['RejectedFeed', 'policy', 'publisher_content_type', 'publisher_key', 'images', 'trends', 'validate_feed']


def policy() -> dict:
    return json.loads((REPO / 'sources' / 'discovery-policy.json').read_text('utf-8'))['categories']


def _rows(articles: list[dict]) -> list[dict]:
    return [{**a, 'source_ids': [a['source_id']]} for a in articles]


def trends(articles: list[dict], sources: list[dict], now) -> dict:
    result = trending_topics(_rows(articles), now, limit=40, source_catalog=[{**s, 'is_radar': False} for s in sources])
    # Un nombre propio orienta; una palabra común suelta («jefe», «muerte») no dice de qué se habla.
    return {**result, 'topics': [t for t in result['topics'] if t['label'] != t['label'].lower()][:10]}


def images(articles: list[dict], sources: list[dict], now) -> int:
    """Busca la imagen que publica el propio medio para noticias recientes sin foto.
    Respeta robots.txt, 36 páginas por ciclo y 2 por medio."""
    rows = _rows(articles)
    catalog = [{'id': s['id'], 'url': s['url'], 'is_auto': s.get('auto', False),
                'website': s['site'] if '://' in s['site'] else f"https://{s['site']}"} for s in sources]
    result = recover_missing_images(rows, now, catalog)
    for article, row in zip(articles, rows):
        if row.get('image_checked_at'):
            article.update(image=row.get('image'), image_checked_at=row['image_checked_at'])
    return result['recovered']
