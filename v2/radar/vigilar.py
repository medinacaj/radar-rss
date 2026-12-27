"""Comprueba el sitio publicado.

Uso: python -m radar.vigilar <dirección del sitio> [--edition <fecha exacta>]
"""
from __future__ import annotations

import argparse
import os
import time
from datetime import datetime, timedelta, timezone

import requests

STALE = timedelta(hours=12)  # GitHub ha llegado a espaciar el cron horario unas 10 h.
MAX_FAILING = .2             # Los fallos sueltos son normales; se avisa si es general.


def assess(news: dict, state: dict, now: datetime) -> list[str]:
    problems = []
    age = now - datetime.fromisoformat(news['generated_at'].replace('Z', '+00:00'))
    if age > STALE:
        problems.append(f'La última edición tiene {age.total_seconds() / 3600:.1f} h (límite {STALE.total_seconds() / 3600:.0f} h).')
    if not news['articles']:
        problems.append('La edición no tiene noticias.')
    if state['generated_at'] != news['generated_at']:
        problems.append('Noticias y estado de fuentes son de ediciones distintas.')
    failing = [s for s in state['sources'] if s['failures']]
    if len(failing) > MAX_FAILING * len(state['sources']):
        problems.append(f"Fallan {len(failing)} de {len(state['sources'])} fuentes.")
        problems += [f"- {s['name']}: {s['error']}" for s in failing[:15]]
    return problems


def read(site: str, name: str) -> dict:
    reply = requests.get(f"{site.rstrip('/')}/data/{name}?t={time.time_ns()}", timeout=30)
    reply.raise_for_status()
    return reply.json()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site')
    parser.add_argument('--edition', help='Espera hasta ver publicada esta edición')
    options = parser.parse_args()
    problems = []
    for attempt in range(10 if options.edition else 2):
        if attempt:
            time.sleep(12)
        try:
            news, state = read(options.site, 'noticias.json'), read(options.site, 'fuentes.json')
            if options.edition and news['generated_at'] != options.edition:
                problems = [f"Se ve la edición {news['generated_at']}, no {options.edition}."]
                continue
            problems = [] if options.edition else assess(news, state, datetime.now(timezone.utc))
            failing = sum(bool(s['failures']) for s in state['sources'])
            print(f"Edición {news['generated_at']}: {news['total']} noticias, {len(state['sources']) - failing} de "
                  f"{len(state['sources'])} fuentes al día.")
            break
        except (requests.RequestException, ValueError, KeyError) as exc:
            problems = [f'No se pudo leer el sitio: {type(exc).__name__}: {str(exc)[:160]}']
    if os.environ.get('DEPLOY_CONCLUSION') in ('failure', 'timed_out'):
        problems.append('La última publicación terminó con error.')
    print('\n'.join(problems))
    raise SystemExit(bool(problems))


if __name__ == '__main__':
    main()
