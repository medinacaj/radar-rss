"""Offline feed fallback regressions: source identity and failures stay transparent."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from types import SimpleNamespace
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import collect
from audit_feeds import audit

NOW = datetime(2026, 11, 11, tzinfo=timezone.utc)
RSS = b"""<rss version="2.0"><channel><title>Publisher</title>
<item><title>Noticia verificada</title><link>https://publisher.example/item</link>
<description>Breve sin inventar contenido.</description>
<pubDate>Wed, 11 Nov 2026 05:00:00 GMT</pubDate></item>
</channel></rss>"""


class FeedFallbackTests(TestCase):
    def test_catalog_keeps_original_source_ids(self):
        sources = collect.parse_opml(ROOT / "sources/feeds.opml")
        by_name = {s["name"]: s for s in sources}
        expected = {
            "MEDIO — El Androide Libre": (
                "https://www.elespanol.com/rss/elandroidelibre/",
                "https://feeds.feedburner.com/elandroidelibre",
            ),
            "MEDIO — Revista Emprendedores": (
                "https://emprendedores.es/feed/",
                "https://www.emprendedores.es/feed/",
            ),
            "MEDIO — Revista Venezolana de Gerencia": (
                "https://produccioncientificaluz.org/index.php/rvg/gateway/plugin/WebFeedGatewayPlugin/atom",
                "https://produccioncientifica.luz.edu.ve/index.php/rvg/gateway/plugin/WebFeedGatewayPlugin/rss",
            ),
        }
        for name, (primary, alternate) in expected.items():
            with self.subTest(name=name):
                source = by_name[name]
                self.assertEqual(source["url"], primary)
                self.assertNotIn("fallback_url", source)
                self.assertEqual(collect.FEED_FALLBACKS[primary], alternate)
                self.assertEqual(source["id"], sha256(primary.encode()).hexdigest()[:16])
        self.assertEqual(audit(ROOT / "sources/feeds.opml")["problem_count"], 0)

    def collect_mcpro_pair(self, response):
        urls = ('https://www.muycomputerpro.com/feed/', 'https://www.muycomputerpro.com/feed')
        names = ('MEDIO — MuyComputerPRO | Informática profesional', 'MEDIO — MuyComputerPRO')
        with TemporaryDirectory() as temp:
            root = Path(temp)
            opml = root / 'catalog.opml'
            opml.write_text('<opml><body><outline text="02 - Tecnología">' + ''.join(
                f'<outline text="{name}" xmlUrl="{url}" htmlUrl="https://www.muycomputerpro.com/"/>'
                for name, url in zip(names, urls, strict=True)
            ) + '</outline></body></opml>', encoding='utf-8')
            out = root / 'publication'
            out.mkdir()
            with patch.object(collect, "get_feed", return_value=response) as fetch, \
                 patch.object(collect, "NOW", return_value=NOW.replace(hour=12)):
                collect.collect(opml, out, 45, 2, 12)
            feeds = json.loads((out / 'status.json').read_text())['feeds']
            items = json.loads((out / 'latest.json').read_text())['items']
            return urls, feeds, items, [call.args[0] for call in fetch.call_args_list]

    def test_verified_mcpro_alias_shares_valid_response_but_preserves_both_ids(self):
        urls, feeds, items, requested = self.collect_mcpro_pair(RSS.replace(b'https://publisher.example/item', b'https://www.muycomputerpro.com/noticia'))
        ids = {sha256(url.encode()).hexdigest()[:16] for url in urls}
        self.assertEqual(requested, [urls[0]])
        self.assertEqual({feed['id'] for feed in feeds}, ids)
        self.assertEqual([feed['state'] for feed in feeds], ['ok', 'ok'])
        self.assertEqual(len(items), 1)
        self.assertEqual(set(items[0]['source_ids']), ids)
        self.assertEqual(items[0]['coverage'], 1)

    def test_verified_mcpro_alias_does_not_share_invalid_payload(self):
        urls, feeds, items, requested = self.collect_mcpro_pair(b'<html>not RSS</html>')
        self.assertEqual(requested, list(urls))
        self.assertEqual([feed['state'] for feed in feeds], ['error', 'error'])
        self.assertEqual([feed['diagnostics'][0]['kind'] for feed in feeds], ['invalid_feed', 'invalid_feed'])
        self.assertEqual(items, [])

    def test_primary_success_does_not_request_alternate(self):
        source = {"id": "stable", "name": "Publisher", "category": "Technology",
                  "url": "https://www.elespanol.com/rss/elandroidelibre/",
                  "is_radar": False}
        with patch.object(collect, "get_feed", return_value=RSS) as get:
            items, status = collect.get_one(source, NOW, 10)
        self.assertEqual(status["state"], "ok")
        self.assertNotIn("fallback_used", status)
        self.assertEqual(items[0]["source_ids"], ["stable"])
        get.assert_called_once_with(source["url"])

    def test_fallback_works_without_changing_identity_or_hiding_primary_error(self):
        source = {"id": "stable", "name": "Publisher", "category": "Technology",
                  "url": "https://www.elespanol.com/rss/elandroidelibre/",
                  "is_radar": False}
        with patch.object(collect, "get_feed", side_effect=[
            collect.requests.HTTPError("404 Not Found"), RSS
        ]) as get:
            items, status = collect.get_one(source, NOW, 10)
        self.assertEqual(status["state"], "ok")
        self.assertTrue(status["fallback_used"])
        self.assertIn("404", status["primary_error"])
        self.assertEqual(items[0]["source_ids"], ["stable"])
        self.assertEqual(get.call_count, 2)
        self.assertEqual(get.call_args.args[0], collect.FEED_FALLBACKS[source["url"]])

    def test_both_failures_remain_visible_and_trigger_alert(self):
        source = {"id": "stable", "name": "Publisher", "category": "Technology",
                  "url": "https://www.elespanol.com/rss/elandroidelibre/",
                  "is_radar": False}
        with patch.object(collect, "get_feed", side_effect=[
            collect.requests.HTTPError("404 Not Found"),
            collect.requests.HTTPError("403 Forbidden")
        ]):
            items, status = collect.get_one(source, NOW, 10)
        self.assertEqual(items, [])
        self.assertEqual(status["state"], "error")
        self.assertIn("404", status["error"])
        self.assertIn("403", status["error"])
        self.assertNotIn("fallback_used", status)

    def test_explicit_denial_never_attempts_alternate_and_keeps_original_diagnosis(self):
        source = {"id": "stable", "name": "Publisher", "category": "Business",
                  "url": "https://emprendedores.es/feed/", "is_radar": False}
        for code, reason in ((401, "access_restricted"), (402, "payment_required"),
                             (403, "access_restricted"), (429, "rate_limited")):
            with self.subTest(code=code):
                error = collect.requests.HTTPError(str(code), response=SimpleNamespace(status_code=code))
                with patch.object(collect, "get_feed", side_effect=error) as fetch:
                    items, status = collect.get_one(source, NOW, 10)
                fetch.assert_called_once_with(source["url"])
                self.assertEqual(items, [])
                self.assertEqual(status["id"], "stable")
                self.assertEqual(status["state"], "error")
                self.assertIn(str(code), status["error"])
                self.assertEqual(status["diagnostics"], [{"kind": reason, "http_status": code}])

    def test_non_feed_xml_is_not_a_successfully_empty_feed(self):
        source = {"id": "stable", "name": "Publisher", "category": "Technology",
                  "url": "https://publisher.example/rss", "is_radar": False}
        for raw in (b"<html><body>Unavailable</body></html>", b"<response><item>not news</item></response>",
                    b"<rss><channel><bad></channel>"):
            with self.subTest(raw=raw), patch.object(collect, "get_feed", return_value=raw):
                items, status = collect.get_one(source, NOW, 10)
                self.assertEqual(items, [])
                self.assertEqual(status["state"], "error")
                self.assertIsNone(status["last_success_at"])
                self.assertEqual(status["diagnostics"], [{"kind": "invalid_feed"}])
        empty_feeds = (b'<rss version="2.0"><channel><title>Empty</title></channel></rss>',
                       b'<feed xmlns="http://www.w3.org/2005/Atom"><title>Empty</title></feed>')
        for raw in empty_feeds:
            with self.subTest(raw=raw), patch.object(collect, "get_feed", return_value=raw):
                items, status = collect.get_one(source, NOW, 10)
                self.assertEqual(items, [])
                self.assertEqual(status["state"], "empty")
                self.assertEqual(status["last_success_at"], collect.iso(NOW))
                self.assertNotIn("diagnostics", status)

    def test_failure_kind_distinguishes_network_timeout_from_other_http_status(self):
        self.assertEqual(collect.failure_kind(collect.requests.ConnectTimeout()), ("timeout", None))
        self.assertEqual(collect.failure_kind(collect.requests.ConnectionError()), ("network_error", None))
        for status, category in ((410, "not_found"), (503, "upstream_error")):
            error = collect.requests.HTTPError(response=SimpleNamespace(status_code=status))
            self.assertEqual(collect.failure_kind(error), (category, status))

    def test_unlisted_source_still_reports_error_without_fetching_another_host(self):
        source = {"id": "stable", "name": "Publisher", "category": "Technology",
                  "url": "https://publisher.example/rss", "is_radar": False}
        with patch.object(collect, "get_feed", side_effect=collect.requests.HTTPError("403 Forbidden")) as get:
            items, status = collect.get_one(source, NOW, 10)
        self.assertEqual(items, [])
        self.assertEqual(status["state"], "error")
        get.assert_called_once_with(source["url"])


if __name__ == "__main__":
    import unittest
    unittest.main()
