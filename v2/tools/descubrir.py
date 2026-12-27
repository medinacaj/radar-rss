"""Busca de una vez el feed oficial de todos los medios pendientes y anota la evidencia.

Uso: python tools/descubrir.py   (desde v2/)
Escribe sources/descubrimiento.json; no cambia el catálogo: el resultado se revisa
antes de pasarlo a verificadas.json. La revisión periódica está en radar/descubrir.py.
"""
from __future__ import annotations

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from radar.descubrir import discover  # noqa: E402
from radar.parse import iso  # noqa: E402

if __name__ == '__main__':
    pending = json.loads((ROOT / 'sources' / 'catalogo.json').read_text('utf-8'))['pending']
    with ThreadPoolExecutor(24) as pool:
        rows = list(pool.map(discover, pending))
    (ROOT / 'sources' / 'descubrimiento.json').write_text(json.dumps(
        {'checked_at': iso(datetime.now(timezone.utc)), 'sites': rows}, ensure_ascii=False, indent=1) + '\n', 'utf-8')
    print(f"{sum(r['accepted'] for r in rows)} de {len(rows)} medios con feed oficial comprobado")
