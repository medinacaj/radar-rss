"""Package the existing public generation for frontend-only deployments."""
from __future__ import annotations

import json
import re
import shutil
import sys
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from xml.etree import ElementTree

from insights import feed_slug
from site_config import SITE_URL
from validate_data import MAX_ARTICLES, check


def download(path: str) -> bytes:
    limit = 20_000_000 if path == 'data/articles.json' else 2_000_000
    request = Request(SITE_URL + path, headers={
        'User-Agent': 'RadarRSS-FrontendPublish/1.0',
        'Cache-Control': 'no-cache',
    })
    with urlopen(request, timeout=15) as response:
        payload = response.read(limit + 1)
    if len(payload) > limit:
        raise ValueError('Publicación demasiado grande: ' + path)
    return payload


def archive_paths(meta: dict) -> list[str]:
    names = meta.get('archive_files')
    if (meta.get('version') != 2 or not isinstance(names, list)
            or len(names) > (MAX_ARTICLES + 299) // 300
            or any(not isinstance(name, str) or not re.fullmatch(r'archive-[0-9]{2}\.json', name) for name in names)
            or len(names) != len(set(names))):
        raise ValueError('Manifiesto de archivo publicado inválido')
    return names


def reuse(web: Path, fetch=download) -> str:
    """Validate a complete snapshot before copying any data into the build."""
    with TemporaryDirectory() as tmp:
        stage = Path(tmp)
        (stage / 'data').mkdir()
        (stage / 'feeds').mkdir()

        def copy(path: str) -> bytes:
            body = fetch(path)
            (stage / path).write_bytes(body)
            return body

        original = copy('data/meta.json')
        meta = json.loads(original)
        archives = archive_paths(meta)
        stamp = meta['generated_at']
        generation = datetime.fromisoformat(stamp)
        if generation.tzinfo is None:
            raise ValueError('La fecha de generación publicada carece de zona horaria')
        catalog = json.loads(copy('data/sources.json'))
        categories = catalog['categories']
        if not isinstance(categories, list) or not categories or any(not isinstance(name, str) or not name.strip() for name in categories):
            raise ValueError('Carpetas publicadas inválidas')
        data_names = ('articles.json', 'latest.json', 'status.json', 'events.json', 'discovered-sources.json', *archives)
        for name in data_names:
            copy('data/' + name)
        trends = json.loads(copy('data/trends.json'))
        # Tendencias conserva los microsegundos de la misma ejecución.
        if datetime.fromisoformat(trends['generated_at']).replace(microsecond=0) != generation:
            raise ValueError('Las tendencias pertenecen a otra generación')

        for slug in dict.fromkeys(('mas-cubierto', *(feed_slug(name) for name in categories))):
            channel = ElementTree.fromstring(copy(f'feeds/{slug}.xml')).find('channel')
            built = channel.findtext('lastBuildDate') if channel is not None else None
            if not built or parsedate_to_datetime(built) != generation:
                raise ValueError(f'El RSS {slug} pertenece a otra generación')

        if fetch('data/meta.json') != original:
            raise ValueError('La generación pública cambió durante la copia')
        check(stage / 'data')
        shutil.copytree(stage, web, dirs_exist_ok=True)
        return stamp


if __name__ == '__main__':
    try:
        reused = reuse(Path(sys.argv[1] if len(sys.argv) > 1 else 'web'))
    except (OSError, ValueError, KeyError, TypeError, ElementTree.ParseError) as error:
        sys.exit(f'No se pudo reutilizar la edición de Pages: {error}')
    print(f'Generación reutilizada sin recopilar fuentes: {reused}')
