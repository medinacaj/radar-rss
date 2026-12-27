"""Temas: las antiguas búsquedas de Google Noticias, resueltas sobre las noticias propias.

Admite la sintaxis que ya usaba el catálogo: frases entre comillas, OR, paréntesis,
exclusiones con «-» e «intitle:». «site:» y «when:» no filtran: el catálogo ya elige
los medios y la retención ya limita la antigüedad.
"""
from __future__ import annotations

import re

from .parse import fold

TOKEN = re.compile(r'\(|\)|-?(?:intitle:)?"[^"]*"|[^\s()]+')


def _term(text: str):
    negative = text.startswith('-') and len(text) > 1
    text = text[1:] if negative else text
    in_title = text.lower().startswith('intitle:')
    text = (text[len('intitle:'):] if in_title else text).strip('"').strip()
    if not text or re.match(r'(site|when):', text, re.I):
        return None
    # Siglas cortas (IA, AI, XR, GPU) exigen mayúsculas para no confundirse con palabras.
    acronym = text.isupper() and text.isalpha() and len(text) <= 3
    pattern = re.compile(r'(?<!\w)' + r'\s+'.join(re.escape(w) for w in (text if acronym else fold(text)).split())
                         + r'(?!\w)')

    def test(doc):
        hit = bool(pattern.search(doc[('raw_' if acronym else '') + ('title' if in_title else 'all')]))
        return hit != negative
    return test


def compile_query(query: str):
    tokens, pos = TOKEN.findall(query), 0

    def any_of():
        nonlocal pos
        options, free = [], False
        while True:
            node = all_of()
            free = free or node is None  # Una alternativa sin condición acepta todo.
            options.append(node)
            if pos < len(tokens) and tokens[pos] == 'OR':
                pos += 1
                continue
            break
        return None if free else (lambda doc: any(o(doc) for o in options))

    def all_of():
        nonlocal pos
        parts = []
        while pos < len(tokens) and tokens[pos] not in (')', 'OR'):
            token = tokens[pos]
            pos += 1
            if token == '(':
                node = any_of()
                pos += 1
            else:
                node = _term(token)
            if node:
                parts.append(node)
        return (lambda doc: all(p(doc) for p in parts)) if parts else None

    test = any_of()
    if test is None or pos < len(tokens):
        raise ValueError(f'Consulta sin condiciones o mal formada: {query}')
    return test


def document(item: dict) -> dict:
    raw = f"{item['title']} \n {item.get('summary') or ''}"
    return {'raw_title': item['title'], 'raw_all': raw, 'title': fold(item['title']), 'all': fold(raw)}


def tag(items: list[dict], topics: list[dict]) -> None:
    compiled = [(topic['id'], compile_query(topic['query'])) for topic in topics]
    for item in items:
        doc = document(item)
        item['topics'] = [key for key, test in compiled if test(doc)]
