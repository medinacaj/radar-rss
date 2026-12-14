#!/usr/bin/env python3
"""Check the public GitHub Pages publication without downloading RSS feeds."""
from __future__ import annotations
import json
import os
import sys
from datetime import datetime, timezone
from urllib.request import Request, urlopen
from site_config import DATA_URL

BASE = DATA_URL
STALE_HOURS = 4  # Same freshness threshold as the website.
MAX_ERRORS = 5
FEED_STATES = frozenset({"ok", "empty", "stale", "error"})
RSS_REASONS = {
    "access_restricted": "acceso restringido",
    "payment_required": "pago requerido",
    "rate_limited": "límite de solicitudes",
    "rate_limited_deferred": "consulta diferida por pausa",
    "not_found": "fuente no encontrada",
    "upstream_error": "error del servidor de origen",
    "http_error": "error HTTP",
    "timeout": "tiempo de espera agotado",
    "network_error": "error de conexión",
    "invalid_feed": "RSS/Atom inválido",
    "other": "otro error",
}

def read_json(name: str) -> dict:
    request = Request(BASE + name, headers={"User-Agent": "RadarRSS-HealthWatch/1.0", "Cache-Control": "no-cache"})
    with urlopen(request, timeout=20) as response:
        payload = response.read(2_000_001)
        if len(payload) > 2_000_000:
            raise ValueError(f"Respuesta demasiado grande: {name}")
    doc = json.loads(payload)
    if not isinstance(doc, dict):
        raise ValueError(f"JSON inválido: {name}")
    return doc

def diagnostic_outcome(feed: dict) -> str:
    """Classify for display only; the alert still counts every state=error."""
    entries = feed.get("diagnostics")
    if not isinstance(entries, list) or not entries:
        return "unknown"
    kinds = [entry.get("kind") if isinstance(entry, dict) else None for entry in entries]
    if all(kind == "rate_limited_deferred" for kind in kinds):
        return "deferred"
    if any(isinstance(kind, str) and kind in RSS_REASONS and kind != "rate_limited_deferred"
           for kind in kinds):
        return "attempted"
    return "unknown"


def assess_sections(meta: dict, status: dict, now: datetime, deploy_conclusion: str = "") -> tuple[list[str], list[str]]:
    site, rss = [], []
    if deploy_conclusion and deploy_conclusion not in ("success", "skipped", "cancelled", "neutral"):
        site.append(f"Última ejecución de publicación: {deploy_conclusion}")
    generated = meta.get("generated_at")
    checked = status.get("checked_at")
    try:
        created = datetime.fromisoformat(str(generated).replace("Z", "+00:00"))
        measured = datetime.fromisoformat(str(checked).replace("Z", "+00:00"))
        if created.tzinfo is None or measured.tzinfo is None:
            raise ValueError("Date without timezone")
    except (ValueError, TypeError):
        site.append("La fecha de actualización del sitio no es válida.")
        return site, rss
    if created != measured:
        site.append("Noticias y diagnóstico RSS no corresponden a la misma generación.")
    for key, dt in (("Noticias", created), ("Diagnóstico RSS", measured)):
        age = (now - dt).total_seconds() / 3600
        if age > STALE_HOURS:
            site.append(f"{key} sin actualizar hace {age:.1f} h (límite {STALE_HOURS} h)")
        elif age < -2:
            site.append(f"{key}: fecha futura incoherente ({age:.1f} h)")
    feeds = status.get("feeds")
    if not isinstance(feeds, list) or not feeds:
        rss.append("Estado RSS sin listado de fuentes.")
    else:
        malformed = sum(
            not isinstance(feed, dict)
            or not isinstance(feed.get("state"), str)
            or feed["state"] not in FEED_STATES
            for feed in feeds
        )
        if malformed:
            rss.append(f"{malformed} entradas RSS sin estado válido.")
        failures = [feed for feed in feeds if isinstance(feed, dict) and feed.get("state") == "error"]
        if len(failures) >= MAX_ERRORS:
            classified = [(diagnostic_outcome(feed), feed) for feed in failures]
            deferred = sum(outcome == "deferred" for outcome, _ in classified)
            attempted = sum(outcome == "attempted" for outcome, _ in classified)
            unknown = len(failures) - deferred - attempted
            rss.append(
                f"{len(failures)} fuentes RSS contabilizadas para la alerta (umbral {MAX_ERRORS}): "
                f"{attempted} con fallo registrado tras un intento, {deferred} diferidas sin intento, "
                f"{unknown} sin diagnóstico concluyente."
            )
            provider_rates = {}
            for feed in failures:
                entries = feed.get("diagnostics")
                last = entries[-1] if isinstance(entries, list) and entries else None
                if not isinstance(last, dict):
                    continue
                host, kind = last.get("provider"), last.get("kind")
                if not isinstance(host, str) or not host or len(host) > 100:
                    continue
                if not all(c in "abcdefghijklmnopqrstuvwxyz0123456789.-" for c in host):
                    continue
                count = provider_rates.setdefault(host, [0, 0])
                if kind == "rate_limited":
                    count[0] += 1
                elif kind == "rate_limited_deferred":
                    count[1] += 1
            for host, (actual, deferred) in sorted(provider_rates.items())[:10]:
                if actual or deferred:
                    rss.append(f"{host}: {actual} respuestas HTTP 429, {deferred} consultas en pausa sin solicitar.")
            if len(failures) > 12:
                rss.append(f"Se muestran 12 casos; el estado público registra las {len(failures)} fuentes afectadas.")
            # Actionable diagnostics, not just a count. Limit size and remove
            # line breaks so remote error text cannot inject issue content.
            samples = [feed for outcome, feed in classified if outcome != "deferred"]
            samples.extend(feed for outcome, feed in classified if outcome == "deferred")
            for feed in samples[:12]:
                name = str(feed.get("name") or feed.get("id") or "Fuente sin nombre")
                cause = str(feed.get("error") or "sin detalle")
                clean = lambda value, limit: " ".join(value.split())[:limit]
                kinds = feed.get("diagnostics")
                labels = []
                if isinstance(kinds, list):
                    for info in kinds[:2]:
                        kind = info.get("kind") if isinstance(info, dict) else None
                        if isinstance(kind, str) and kind in RSS_REASONS:
                            labels.append(RSS_REASONS[kind])
                detail = f" [{'; '.join(labels)}]" if labels else ""
                rss.append(f"  {clean(name, 70)}{detail}: {clean(cause, 130)}")
    if type(meta.get("total_articles")) is not int or meta["total_articles"] < 50:
        site.append("Historial público vacío o incompleto.")
    return site, rss

def assess(meta: dict, status: dict, now: datetime, deploy_conclusion: str = "") -> list[str]:
    site, rss = assess_sections(meta, status, now, deploy_conclusion)
    return site + rss

def main() -> int:
    try:
        now = datetime.now(timezone.utc)
        meta, status = read_json("meta.json"), read_json("status.json")
        site, rss = assess_sections(meta, status, now, os.getenv("DEPLOY_CONCLUSION", ""))
    except Exception as exc:
        site, rss = [f"No se pudo verificar el sitio público: {type(exc).__name__}: {exc}"], []
    if site or rss:
        print("ALERTA RADARRSS")
        print("\n**Publicación de noticias:** " + ("requiere revisión" if site else "disponible, vigente y coherente"))
        for alert in site:
            print("- " + alert)
        if rss:
            print("\n**Cobertura de fuentes RSS:** requiere revisión; esta sección no acredita por sí sola una caída del sitio.")
            for alert in rss:
                print("- " + alert)
        return 1
    print("OK RADARRSS: noticia reciente, historial válido y menos de cinco RSS en estado de error")
    return 0

if __name__ == "__main__":
    sys.exit(main())
