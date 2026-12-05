#!/usr/bin/env python3
"""Validate a downloaded public-data backup before manual recovery.

Never trust downloaded artifact content simply because it originated in Actions.
Validate core snapshot consistency while accepting older backups without a manifest.
"""
from __future__ import annotations
import json
import sys
from pathlib import Path

MAX_ITEMS=5000

def validate(folder: Path) -> dict:
    files={}
    for name in ("articles.json","status.json"):
        file=folder/name
        if not file.is_file() or file.stat().st_size>25_000_000:
            raise ValueError("Respaldo ausente o excesivo: "+name)
        doc=json.loads(file.read_text(encoding="utf-8"))
        if not isinstance(doc,dict):
            raise ValueError("Estructura inválida: "+name)
        files[name]=doc
    articles=files["articles.json"].get("items")
    feeds=files["status.json"].get("feeds")
    if not isinstance(articles,list) or not 50<=len(articles)<=MAX_ITEMS:
        raise ValueError("Cantidad de noticias fuera del rango esperado")
    ids=[item.get("id") for item in articles if isinstance(item,dict)]
    if len(ids)!=len(articles) or any(not isinstance(i,str) or not i for i in ids) or len(set(ids))!=len(ids):
        raise ValueError("Noticias con identificadores inválidos o duplicados")
    if not isinstance(feeds,list) or len(feeds)<2:
        raise ValueError("El respaldo no contiene suficientes estados RSS")
    generated = files["articles.json"].get("generated_at")
    if not isinstance(generated, str) or not generated.strip():
        raise ValueError("Fecha de generación inexistente")
    result = {"articles":len(articles),"feeds":len(feeds)}
    manifest = folder / 'meta.json'
    meta = json.loads(manifest.read_text(encoding='utf-8')) if manifest.is_file() else {}
    if not isinstance(meta, dict):
        raise ValueError('Manifiesto inválido')
    if meta.get('version') == 2:
        if meta.get('generated_at') != generated:
            raise ValueError('Manifiesto de otra generación')
        if type(meta.get('total_articles')) is not int or meta['total_articles'] != len(articles):
            raise ValueError('Manifiesto con recuento de noticias inconsistente')
        if files['status.json'].get('checked_at') != generated:
            raise ValueError('Estados RSS de otra generación o sin fecha')
    agenda = folder / 'events.json'
    if meta.get('events_version') == 1 and not agenda.is_file():
        raise ValueError('Respaldo sin agenda requerida')
    if agenda.is_file():
        from events import validate_document
        if agenda.stat().st_size > 10_000_000:
            raise ValueError('Agenda excesiva')
        doc = validate_document(json.loads(agenda.read_text(encoding='utf-8')))
        if doc['generated_at'] != generated:
            raise ValueError('Agenda de otra generación')
        result['events'] = len(doc['items'])
    return result

if __name__=="__main__":
    if len(sys.argv)!=2:
        sys.exit("Uso: python scripts/validate_restore.py CARPETA")
    try:
        print("Respaldo validado:",validate(Path(sys.argv[1])))
    except Exception as error:
        sys.exit("Respaldo rechazado: "+str(error))
