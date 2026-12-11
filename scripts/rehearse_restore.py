"""Rebuild a static Radar RSS site from a public backup without fetching feeds."""
import argparse
import json
import shutil
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from collect import publish_partitioned, write_json
from insights import trending_topics, write_feeds
from validate_data import check
from validate_restore import validate

BACKUP_FILES = ('articles.json', 'sources.json', 'status.json', 'meta.json',
                'events.json', 'discovered-sources.json')


def read_object(filename: Path) -> dict:
    if filename.stat().st_size > 25_000_000:
        raise ValueError(f'Archivo de respaldo excesivo: {filename.name}')
    document = json.loads(filename.read_bytes())
    if not isinstance(document, dict):
        raise ValueError(f'Documento de respaldo inválido: {filename.name}')
    return document


def rebuild(backup: Path, frontend: Path, output: Path) -> str:
    if output.exists():
        raise ValueError('El directorio del ensayo ya existe')
    validate(backup)
    meta = read_object(backup / 'meta.json')
    if meta.get('version') != 2 or meta.get('events_version') != 1:
        raise ValueError('El ensayo completo requiere un respaldo con manifiesto y Agenda')
    timestamp = datetime.fromisoformat(meta['generated_at'])
    if timestamp.tzinfo is None:
        raise ValueError('El respaldo carece de zona horaria')

    articles = read_object(backup / 'articles.json')['items']
    sources = read_object(backup / 'sources.json')['sources']
    statuses = read_object(backup / 'status.json')['feeds']
    discovered = read_object(backup / 'discovered-sources.json')
    if not isinstance(discovered.get('sources'), list):
        raise ValueError('Registro AUTO inválido en el respaldo')
    catalog_ids = {row['id'] for row in sources}
    status_ids = {row['id'] for row in statuses}
    if catalog_ids != status_ids or len(catalog_ids) != len(sources) or len(status_ids) != len(statuses):
        raise ValueError('El catálogo y los estados RSS del respaldo no coinciden')

    with TemporaryDirectory(dir=output.parent) as temporary:
        site = Path(temporary) / 'site'
        shutil.copytree(frontend, site)
        data = site / 'data'
        data.mkdir(exist_ok=True)
        publish_partitioned(data, articles, meta['generated_at'])
        rebuilt = read_object(data / 'meta.json')
        if any(meta.get(key) != value for key, value in rebuilt.items()):
            raise ValueError('El manifiesto no coincide con el archivo reconstruido')
        for name in BACKUP_FILES:
            shutil.copyfile(backup / name, data / name)
        write_json(data / 'trends.json', trending_topics(articles, timestamp, source_catalog=sources))
        write_feeds(site / 'feeds', articles, sources, timestamp)
        check(data)
        site.replace(output)
    return meta['generated_at']


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('backup', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--frontend', type=Path, default=Path('web'))
    args = parser.parse_args()
    try:
        generation = rebuild(args.backup, args.frontend, args.output)
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f'Ensayo rechazado: {error}\n')
    print(f'Edición reconstruida con su generación original: {generation}')
