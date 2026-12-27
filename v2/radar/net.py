"""Descarga acotada de documentos públicos. Un fallo afecta solo a su fuente."""
from __future__ import annotations

import ipaddress
import socket
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlsplit

import requests

AGENT = 'Mozilla/5.0 (compatible; RadarRSS/2.0; +https://github.com/medinacaj/radar-rss)'
HEADERS = {
    'User-Agent': AGENT,
    'Accept': 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.6',
    'Accept-Language': 'es-CL,es;q=0.9,en;q=0.7',
}
MAX_BYTES = 8_000_000
MAX_REDIRECTS = 5


class FetchError(Exception):
    def __init__(self, kind: str, detail: str, status: int | None = None, retry_after: str | None = None):
        super().__init__(detail)
        self.kind, self.status, self.retry_after = kind, status, retry_after


@dataclass
class Response:
    status: int
    url: str
    body: bytes = b''
    headers: dict = field(default_factory=dict)


def safe_url(url: str | None) -> str | None:
    """Solo direcciones HTTP(S) públicas, sin credenciales ni caracteres de control."""
    if not isinstance(url, str):
        return None
    value = url.strip()
    if not value or any(c.isspace() or ord(c) < 32 or c in '\\\x7f' for c in value):
        return None
    try:
        parts = urlsplit(value)
        _ = parts.port
        host = (parts.hostname or '').lower().rstrip('.')
        if parts.scheme.lower() not in ('http', 'https') or not host or parts.username or parts.password:
            return None
        if host == 'localhost' or host.endswith(('.local', '.internal', '.localhost')):
            return None
        try:
            if not ipaddress.ip_address(host).is_global:
                return None
        except ValueError:
            pass
        return value
    except ValueError:
        return None


def resolves_public(host: str) -> bool:
    try:
        rows = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
        return bool(rows) and all(ipaddress.ip_address(row[4][0]).is_global for row in rows)
    except (OSError, ValueError):
        return False


def fetch(url: str, *, etag: str | None = None, modified: str | None = None,
          max_bytes: int = MAX_BYTES) -> Response:
    """GET con redirecciones revisadas. 304 se devuelve; el resto de errores se lanza."""
    headers = dict(HEADERS)
    if etag:
        headers['If-None-Match'] = etag
    if modified:
        headers['If-Modified-Since'] = modified
    target = url
    try:
        for _ in range(MAX_REDIRECTS + 1):
            if not safe_url(target):
                raise FetchError('destino', 'Destino no público')
            if not resolves_public(urlsplit(target).hostname or ''):
                raise FetchError('dns', 'El dominio no resuelve a una dirección pública')
            with requests.get(target, headers=headers, stream=True, timeout=(6, 15),
                              allow_redirects=False) as reply:
                code = reply.status_code
                if code in (301, 302, 303, 307, 308) and reply.headers.get('Location'):
                    target = urljoin(target, reply.headers['Location'])
                    continue
                if code == 304:
                    return Response(304, target, headers=dict(reply.headers))
                if code != 200:
                    raise FetchError('http', f'HTTP {code}', code, reply.headers.get('Retry-After'))
                body = bytearray()
                for part in reply.iter_content(32_768):
                    body += part
                    if len(body) > max_bytes:
                        raise FetchError('tamano', 'Documento demasiado grande')
                return Response(200, target, bytes(body), {k.lower(): v for k, v in reply.headers.items()})
        raise FetchError('redireccion', 'Demasiadas redirecciones')
    except requests.Timeout as exc:
        raise FetchError('tiempo', 'Tiempo de espera agotado') from exc
    except requests.RequestException as exc:
        raise FetchError('red', type(exc).__name__) from exc
