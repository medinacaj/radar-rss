"""Keep the advertised refresh cadence aligned with the actual scheduler.

The browser checks published snapshots; it does not fetch external RSS feeds.
No live network calls or credentials are necessary for these tests.
"""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


class RefreshContractTests(unittest.TestCase):
    def test_hourly_collector_cadence_is_consistent(self):
        workflow = (ROOT / ".github/workflows/deploy.yml").read_text(encoding="utf-8")
        app = (ROOT / "web/app.js").read_text(encoding="utf-8")
        html = (ROOT / "web/index.html").read_text(encoding="utf-8")
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        crons = re.findall(r"(?m)^\s*- cron:\s*[\"']([^\"']+)[\"']", workflow)
        self.assertEqual(crons, [], "La v1 solo se publica a mano: la v2 tiene su propio ciclo")
        self.assertNotIn("  push:", workflow)
        self.assertIn("cada hora", app)
        self.assertIn("cada hora", html)
        self.assertIn("cada hora", readme)
        self.assertNotIn("cada tres horas", readme)

    def test_refresh_checks_published_snapshot_not_feed_sources(self):
        app = (ROOT / "web/app.js").read_text(encoding="utf-8")
        html = (ROOT / "web/index.html").read_text(encoding="utf-8")
        self.assertIn("dataFetch('./data/meta.json?check='+Date.now()", app)
        self.assertIn("no inicia una nueva recopilación RSS", html)
        self.assertIn("Última recopilación:", app)

    def test_frontend_push_reuses_pages_without_external_collection(self):
        workflow = (ROOT / ".github/workflows/deploy.yml").read_text(encoding="utf-8")
        steps = workflow.split("      - name:")
        for script in ("source_discovery.py --recover-published", "collect.py --opml", "collect_events.py --catalog"):
            step = next(step for step in steps if script in step)
            self.assertIn("if: github.event_name != 'push'", step)
        reuse = next(step for step in steps if "scripts/reuse_published_data.py" in step)
        self.assertIn("if: github.event_name == 'push'", reuse)


if __name__ == "__main__":
    unittest.main()
