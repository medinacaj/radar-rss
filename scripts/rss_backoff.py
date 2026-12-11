"""Conservative per-provider scheduling for the curated RSS collector."""
from __future__ import annotations

from collections import deque
from concurrent.futures import FIRST_COMPLETED, wait
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from threading import Lock
from urllib.parse import urlsplit

import requests

DEFAULT_PAUSE_SECONDS = 3600
MIN_PAUSE_SECONDS = 60
GOOGLE_NEWS = "news.google.com"
_active_backoff = ContextVar("active_rss_backoff", default=None)


def check_provider_pause(url):
    # The same guard applies to each redirect hop before performing HTTP.
    backoff = _active_backoff.get()
    if backoff is not None:
        backoff.ensure_available(provider(url))



def provider(url: str) -> str:
    return (urlsplit(url).hostname or "").lower().rstrip(".")


def parse_until(value: str | None, now: datetime) -> datetime:
    value = value.strip() if isinstance(value, str) else ""
    if value.isascii() and value.isdecimal():
        # A very large server request is not rounded down to a shorter wait.
        seconds = int(value) if len(value) <= 18 else 10**18
        seconds = max(MIN_PAUSE_SECONDS, seconds)
        try:
            return now + timedelta(seconds=seconds)
        except OverflowError:
            return datetime.max.replace(tzinfo=timezone.utc)
    if value:
        try:
            limit = parsedate_to_datetime(value)
            if limit.tzinfo is not None:
                return max(now + timedelta(seconds=MIN_PAUSE_SECONDS), limit.astimezone(timezone.utc))
        except (ValueError, TypeError, OverflowError, IndexError):
            pass
    return now + timedelta(seconds=DEFAULT_PAUSE_SECONDS)


class ProviderPaused(Exception):
    def __init__(self, host: str, until: datetime, attempted: bool):
        self.host, self.until, self.attempted = host, until, attempted
        stamp = until.isoformat().replace("+00:00", "Z")
        detail = "HTTP 429 del proveedor" if attempted else "Consulta no realizada por pausa del proveedor"
        super().__init__(f"{detail} {host}; próximo intento no antes de {stamp}")


class ProviderBackoff:
    def __init__(self, urls, previous, clock):
        self._clock = clock
        self._deadlines = {}
        self._locks = {provider(url): Lock() for url in urls if provider(url)}
        self._guard = Lock()
        now = clock()
        if isinstance(previous, dict):
            for host in self._locks:
                stamp = previous.get(host)
                if not isinstance(stamp, str) or len(stamp) > 40:
                    continue
                try:
                    limit = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
                    if limit.tzinfo and limit > now:
                        self._deadlines[host] = limit.astimezone(timezone.utc)
                except (ValueError, OverflowError):
                    continue

    def ensure_available(self, host):
        with self._guard:
            limit = self._deadlines.get(host)
        if limit is not None:
            raise ProviderPaused(host, limit, attempted=False)

    def fetch(self, url, send):
        host = provider(url)
        with self._locks[host]:
            self.ensure_available(host)
            token = _active_backoff.set(self)
            try:
                return send(url)
            except requests.HTTPError as error:
                response = error.response
                if response is None or response.status_code != 429:
                    raise
                limit = parse_until(getattr(response, "headers", {}).get("Retry-After"), self._clock())
                # Keep the configured origin paused even if its request redirected.
                # Pause the final origin for other redirects in this cycle too.
                final_url = getattr(response, "url", None)
                final_host = provider(final_url) if isinstance(final_url, str) else ""
                with self._guard:
                    for affected in {host, final_host} - {""}:
                        existing = self._deadlines.get(affected)
                        self._deadlines[affected] = max(existing, limit) if existing is not None else limit
                    limit = self._deadlines[host]
                raise ProviderPaused(host, limit, attempted=True) from error
            finally:
                _active_backoff.reset(token)

    def snapshot(self):
        # Keep evidence of pauses applied in this cycle even if the deadline
        # passed during collection. The next cycle ignores expired deadlines.
        with self._guard:
            return {host: until.isoformat().replace("+00:00", "Z")
                    for host, until in sorted(self._deadlines.items())}


def provider_jobs(pool, sources, workers, fetch, *, google_after=None):
    """At most one scheduled job per configured provider, without blocking a
    queue of worker threads on the same host. Start direct sources first.
    After a Google pause, continue its queue after the last blocked source."""
    groups = {}
    for source in sources:
        groups.setdefault(provider(source["url"]), deque()).append(source)
    google = groups.get(GOOGLE_NEWS, ())
    for index, source in enumerate(google):
        if source["id"] == google_after:
            google.rotate(-(index + 1))
            break
    available = deque(sorted(groups, key=lambda host: host == GOOGLE_NEWS))
    in_flight = {}
    while available or in_flight:
        while available and len(in_flight) < workers:
            host = available.popleft()
            source = groups[host].popleft()
            in_flight[pool.submit(fetch, source)] = (host, source)
        done, _ = wait(in_flight, return_when=FIRST_COMPLETED)
        for task in done:
            host, source = in_flight.pop(task)
            if groups[host]:
                available.append(host)
            yield source, task.result()
