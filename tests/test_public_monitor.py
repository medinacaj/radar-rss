"""Offline regression tests for the Pages health monitor."""
import sys
import io
from contextlib import redirect_stdout
from unittest.mock import patch
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import check_public_health
from check_public_health import assess, MAX_ERRORS, STALE_HOURS

NOW = datetime(2026, 10, 18, 13, tzinfo=timezone.utc)
def docs(age=1, errors=0):
    stamp = (NOW - timedelta(hours=age)).isoformat().replace("+00:00", "Z")
    return ({"generated_at": stamp, "total_articles": 2300},
            {"checked_at": stamp,
             "feeds": [{"state": "error" if i < errors else "ok"} for i in range(150)]})

class MonitorTests(unittest.TestCase):
    def test_accepts_normal_publication(self):
        self.assertEqual(assess(*docs(), NOW, "success"), [])
        self.assertEqual(assess(*docs(errors=MAX_ERRORS - 1), NOW), [])

    def test_collection_delay_threshold_matches_web_and_is_not_a_feed_failure(self):
        for age in (3.99, 4):
            with self.subTest(age=age):
                self.assertEqual(check_public_health.assess_sections(*docs(age=age), NOW), ([], []))
        site, rss = check_public_health.assess_sections(*docs(age=4.25), NOW)
        self.assertTrue(any("Noticias sin actualizar" in alert and "límite 4 h" in alert
                            for alert in site), site)
        self.assertEqual(rss, [])

    def test_alerts_for_staleness_and_errors(self):
        reports = assess(*docs(age=STALE_HOURS + 1, errors=MAX_ERRORS), NOW)
        self.assertTrue(any("sin actualizar" in x for x in reports), reports)
        self.assertTrue(any("fuentes RSS" in x for x in reports), reports)

    def test_alert_output_does_not_report_a_site_outage_for_feed_health(self):
        meta, status = docs(errors=MAX_ERRORS)
        summary = io.StringIO()
        with patch.object(check_public_health, "datetime") as dt, \
             patch.object(check_public_health, "read_json", side_effect=[meta, status]), \
             redirect_stdout(summary):
            dt.fromisoformat.side_effect = datetime.fromisoformat
            dt.now.return_value = NOW
            self.assertEqual(check_public_health.main(), 1)
        self.assertIn("Publicación de noticias:** disponible, vigente y coherente", summary.getvalue())
        self.assertIn("Cobertura de fuentes RSS:** requiere revisión", summary.getvalue())
        self.assertIn("5 fuentes RSS contabilizadas para la alerta", summary.getvalue())

    def test_report_separates_214_flagged_feeds_without_changing_trigger(self):
        meta, status = docs()
        deferred = {"kind": "rate_limited_deferred", "provider": "news.google.com"}
        actual = {"kind": "rate_limited", "provider": "news.google.com", "http_status": 429}
        status["feeds"] = (
            [{"state": "error", "diagnostics": [deferred]}] * 206
            + [{"state": "error", "name": "Google con 429", "diagnostics": [actual]}]
            + [{"state": "error", "name": "Fallo de fuente", "diagnostics": [{"kind": "timeout"}]}] * 7
        )
        reports = assess(meta, status, NOW)
        self.assertIn("214 fuentes RSS contabilizadas para la alerta (umbral 5): "
                      "8 con fallo registrado tras un intento, 206 diferidas sin intento, "
                      "0 sin diagnóstico concluyente.", reports)
        self.assertIn("news.google.com: 1 respuestas HTTP 429, 206 consultas en pausa sin solicitar.", reports)
        self.assertTrue(any("Google con 429" in line for line in reports[3:11]))
        self.assertTrue(any("Fallo de fuente" in line for line in reports[3:11]))
        self.assertEqual(len(reports[3:]), 12)

    def test_deferred_only_still_counts_at_the_same_alert_threshold(self):
        deferred = {"state": "error", "diagnostics": [{"kind": "rate_limited_deferred"}]}
        for count, expected in ((MAX_ERRORS - 1, 0), (MAX_ERRORS, 1)):
            with self.subTest(count=count):
                meta, status = docs()
                status["feeds"] = [deferred] * count + [{"state": "ok"}]
                summary = io.StringIO()
                with patch.object(check_public_health, "datetime") as dt, \
                     patch.object(check_public_health, "read_json", side_effect=[meta, status]), \
                     redirect_stdout(summary):
                    dt.fromisoformat.side_effect = datetime.fromisoformat
                    dt.now.return_value = NOW
                    self.assertEqual(check_public_health.main(), expected)
                if expected:
                    self.assertIn("0 con fallo registrado tras un intento, 5 diferidas sin intento", summary.getvalue())

    def test_legacy_malformed_and_mixed_attempts_are_not_mislabeled_as_deferred(self):
        meta, status = docs(errors=MAX_ERRORS)
        deferred = {"kind": "rate_limited_deferred"}
        status["feeds"][0]["diagnostics"] = [{"kind": "timeout"}, deferred]
        status["feeds"][1]["diagnostics"] = [{"kind": ["malformed"]}, deferred]
        status["feeds"][2]["diagnostics"] = [None]
        status["feeds"][3]["diagnostics"] = [deferred]
        # Fifth entry is a legacy record with no diagnostics.
        reports = assess(meta, status, NOW)
        self.assertIn("1 con fallo registrado tras un intento, 1 diferidas sin intento, "
                      "3 sin diagnóstico concluyente.", reports[0])

    def test_names_and_causes_are_reported_without_injected_newlines(self):
        meta, status = docs(errors=MAX_ERRORS)
        status["feeds"][0].update(name="Fuente Prueba", error="HTTP 403\nALERTA falsa")
        alerts = assess(meta, status, NOW)
        self.assertTrue(any("Fuente Prueba: HTTP 403 ALERTA falsa" in x for x in alerts), alerts)
        self.assertTrue(any("fuentes RSS contabilizadas para la alerta" in x for x in alerts), alerts)
        self.assertEqual(len(alerts), MAX_ERRORS + 1, alerts)

    def test_traces_each_attempt_without_hiding_the_original_error(self):
        meta, status = docs(errors=MAX_ERRORS)
        status["feeds"][0].update(name="Medio", error="HTTP 404 | HTML",
                                 diagnostics=[{"kind": "not_found"}, {"kind": "invalid_feed"}])
        status["feeds"][1]["diagnostics"] = [{"kind": ["malformed"]}]
        reports = assess(meta, status, NOW)
        self.assertEqual(len(reports), MAX_ERRORS + 1)
        self.assertIn("  Medio [fuente no encontrada; RSS/Atom inválido]: HTTP 404 | HTML", reports)

    def test_fresh_but_mismatched_generations_are_not_marked_healthy(self):
        meta, status = docs()
        status["checked_at"] = (NOW - timedelta(hours=2)).isoformat()
        self.assertEqual(assess(meta, status, NOW), [
            "Noticias y diagnóstico RSS no corresponden a la misma generación."
        ])
        # Same instant, different timezone syntax is a valid generation.
        status["checked_at"] = (NOW - timedelta(hours=1)).astimezone(timezone(timedelta(hours=-3))).isoformat()
        self.assertEqual(assess(meta, status, NOW), [])

    def test_superseded_deploy_does_not_trigger_false_alarm(self):
        self.assertEqual(assess(*docs(), NOW, 'cancelled'), [])
        self.assertEqual(assess(*docs(), NOW, 'skipped'), [])

    def test_alerts_when_latest_deploy_fails(self):
        self.assertTrue(any("failure" in x for x in assess(*docs(), NOW, "failure")))

    def test_rejects_malformed_feed_status_without_crashing(self):
        for malformed in (None, "unexpected", {}, {"state": ""}, {"state": None}):
            with self.subTest(malformed=malformed):
                meta, status = docs()
                status["feeds"][0] = malformed
                reports = assess(meta, status, NOW)
                self.assertTrue(any("sin estado válido" in x for x in reports), reports)

    def test_unknown_feed_state_is_reported_without_changing_error_threshold(self):
        meta, status = docs(errors=MAX_ERRORS - 1)
        status["feeds"][-1]["state"] = "unexpected"
        site, rss = check_public_health.assess_sections(meta, status, NOW)
        self.assertEqual(site, [])
        self.assertEqual(rss, ["1 entradas RSS sin estado válido."])

    def test_all_emitted_feed_states_are_valid(self):
        meta, status = docs()
        status["feeds"] = [{"state": state} for state in ("ok", "empty", "stale", "error")]
        self.assertEqual(check_public_health.assess_sections(meta, status, NOW), ([], []))

    def test_rejects_boolean_article_count(self):
        meta, status = docs()
        meta["total_articles"] = True
        self.assertTrue(any("Historial público" in x for x in assess(meta, status, NOW)))

    def test_rejects_missing_or_inconsistent_metadata(self):
        meta, status = docs()
        del meta["generated_at"]
        self.assertTrue(assess(meta, status, NOW))
        meta, status = docs()
        status["feeds"] = []
        self.assertTrue(assess(meta, status, NOW))

if __name__ == "__main__":
    unittest.main()
