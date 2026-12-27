"""RSS de salida en las mismas direcciones de la v1 (feeds/<categoría>.xml)."""
from __future__ import annotations

import re
from datetime import datetime, timedelta
from email.utils import format_datetime
from pathlib import Path
from urllib.parse import quote
from xml.sax.saxutils import escape

from .parse import fold

SITE = 'https://medinacaj.github.io/radar-rss/'


def slug(category: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', fold(re.sub(r'^\d+\s*-\s*', '', category))).strip('-')


def _date(item: dict) -> datetime:
    return datetime.fromisoformat((item['published_at'] or item['first_seen_at']).replace('Z', '+00:00'))


def _rss(title: str, description: str, link: str, items: list[dict], now: datetime) -> str:
    rows = ''.join(
        f"<item><title>{escape(i['title'])}</title><link>{escape(i['url'])}</link>"
        f"<guid isPermaLink=\"false\">radar-{i['id']}</guid><description>{escape(i.get('summary') or '')}</description>"
        f"<source url=\"{SITE}\">{escape(i['publisher'])}</source><pubDate>{format_datetime(_date(i))}</pubDate></item>"
        for i in items)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>'
            f'<title>{escape(title)}</title><link>{escape(link)}</link><description>{escape(description)}</description>'
            f'<language>es</language><lastBuildDate>{format_datetime(now)}</lastBuildDate><ttl>60</ttl>{rows}</channel></rss>\n')


def write_feeds(folder: Path, articles: list[dict], categories: list[str], now: datetime) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    recent = [a for a in articles if a['also_in'] and _date(a) >= now - timedelta(hours=48)]
    files = {'mas-cubierto': _rss('Radar RSS · Lo más cubierto', 'Historias publicadas por más medios en las últimas 48 horas.',
                                  SITE, sorted(recent, key=lambda a: -len(a['also_in']))[:30], now)}
    for category in categories:
        name = re.sub(r'^\d+\s*-\s*', '', category)
        files[slug(category)] = _rss(f'Radar RSS · {name}', f'Noticias recientes de {name}.',
                                     f'{SITE}#/categoria/{quote(category)}',
                                     [a for a in articles if a['category'] == category][:50], now)
    for name, text in files.items():
        (folder / f'{name}.xml').write_text(re.sub('[\x00-\x08\x0b\x0c\x0e-\x1f]', '', text), 'utf-8')
