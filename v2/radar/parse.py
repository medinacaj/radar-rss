"""Convierte RSS/Atom en noticias. Los identificadores coinciden con los de la v1
para que las guardadas y leídas del navegador sigan sirviendo."""
from __future__ import annotations

import re
import unicodedata
from calendar import timegm
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from html.parser import HTMLParser
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import feedparser

from .net import safe_url
from .v1 import publisher_content_type

PREFIX = re.compile(r'^\s*[A-ZÁÉÍÓÚÑ]+\s*[—–-]\s*')


class InvalidFeed(ValueError):
    pass


def iso(value: datetime | None) -> str | None:
    return value.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ') if value else None


def fold(text: str) -> str:
    return ''.join(c for c in unicodedata.normalize('NFKD', text.casefold()) if not unicodedata.combining(c))


def article_id(link: str) -> str:
    p = urlsplit(link)
    query = [(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True)
             if not (k.lower().startswith('utm_') or k.lower() in ('fbclid', 'gclid'))]
    clean = urlunsplit((p.scheme, p.netloc.lower(), p.path.rstrip('/') or '/', urlencode(query), ''))
    return sha256(clean.encode()).hexdigest()[:20]


class _Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self.image, self.skip, self.links = [], None, 0, set()

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.skip += 1
        elif tag == 'img' and not self.image:
            attrs = dict(attrs)
            self.image = safe_url(attrs.get('src')) or safe_url(attrs.get('data-src'))
        elif tag == 'a' and safe_url(dict(attrs).get('href')):
            self.links.add((urlsplit(dict(attrs)['href'].strip()).hostname or '').removeprefix('www.'))

    def handle_endtag(self, tag):
        if tag in ('script', 'style') and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def plain(html: str | None, links: set | None = None) -> tuple[str, str | None]:
    parser = _Text()
    parser.feed(html or '')
    parser.close()
    if links is not None:
        links |= parser.links
    return re.sub(r'\s+', ' ', ' '.join(parser.parts)).strip(), parser.image


def _shorten(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[:limit].rsplit(' ', 1)[0].rstrip(' ,;:') + '…'


def _date(entry) -> datetime | None:
    for key in ('published_parsed', 'updated_parsed', 'created_parsed'):
        if entry.get(key):
            try:
                return datetime.fromtimestamp(timegm(entry[key]), timezone.utc)
            except (ValueError, OverflowError, TypeError):
                pass
    return None


def _image(entry, embedded: str | None) -> str | None:
    for key in ('media_content', 'media_thumbnail', 'enclosures'):
        for part in entry.get(key) or []:
            url = safe_url(part.get('url') or part.get('href'))
            kind = f"{part.get('medium', '')} {part.get('type', '')}".strip().lower()
            if url and (kind.startswith('image') or key == 'media_thumbnail' or (key == 'media_content' and not kind)):
                return url
    return embedded


def parse_feed(raw: bytes, source: dict, now: datetime, limit: int = 50,
               links: set | None = None) -> list[dict]:
    """En `links` se anotan los sitios que enlaza el medio: pistas para descubrir fuentes."""
    feed = feedparser.parse(raw)
    if not feed.get('version') or (feed.get('bozo') and not feed.entries):
        raise InvalidFeed('La respuesta no es RSS ni Atom')
    items = []
    for entry in feed.entries:
        link, title = safe_url(entry.get('link')), plain(entry.get('title'))[0]
        if not link or not title:
            continue
        date = _date(entry)
        if date and date > now + timedelta(days=1):
            date = None  # Una fecha futura no es fiable: se trata como desconocida.
        summary, image = '', None
        for html in [entry.get('summary'), *[c.get('value') for c in entry.get('content') or []]]:
            text, found = plain(html, links)
            image = image or found
            for credit in ('The post', 'La entrada', 'El cargo'):  # Firma que WordPress añade al extracto.
                text = text.partition(f'{credit} {title[:25]}')[0].rstrip()
            if not summary and text and fold(text) != fold(title):
                summary = text
        kind = publisher_content_type(entry).get('content_type')  # Solo si el medio lo declara.
        items.append({
            'id': article_id(link), 'title': _shorten(title, 250), 'url': link,
            'summary': _shorten(summary, 280), 'image': _image(entry, image),
            'published_at': iso(date), 'first_seen_at': iso(now),
            'publisher': PREFIX.sub('', source['name']).split(' | ')[0].strip(),
            'source_id': source['id'], 'category': source['category'],
            **({'type': kind} if kind else {}),
        })
    items.sort(key=lambda item: item['published_at'] or '', reverse=True)
    return items[:limit]
