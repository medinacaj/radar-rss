"""Safe offline recovery checks for public Radar RSS snapshots."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from collect import publish_partitioned
from rehearse_restore import BACKUP_FILES, rebuild
from validate_restore import validate

class SnapshotRecoveryTests(unittest.TestCase):
    def make(self,folder,duplicate=False):
        articles=[{"id":f"art-{i}","title":f"Titular {i}"} for i in range(50)]
        if duplicate:articles[-1]["id"]=articles[0]["id"]
        (folder/"articles.json").write_text(json.dumps({"generated_at":"2026-10-18T00:00:00Z","items":articles}))
        (folder/"status.json").write_text(json.dumps({"feeds":[{"state":"ok"},{"state":"ok"}]}))
    def test_accepts_valid_snapshot(self):
        with tempfile.TemporaryDirectory() as d:
            self.make(Path(d))
            self.assertEqual(validate(Path(d))["articles"],50)
    def test_agenda_is_validated_when_present_and_legacy_backups_still_work(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            self.make(root)
            agenda = {'version': 1, 'generated_at': '2026-10-18T00:00:00Z', 'horizon_days': 90,
                      'items': [], 'pending': [], 'sources': []}
            (root/'events.json').write_text(json.dumps(agenda))
            self.assertEqual(validate(root)['events'], 0)
            agenda['horizon_days'] = 10
            (root/'events.json').write_text(json.dumps(agenda))
            with self.assertRaises(ValueError):validate(root)

    def test_manifest_requiring_agenda_cannot_restore_without_it(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            self.make(root)
            (root/'meta.json').write_text(json.dumps({'events_version': 1}))
            with self.assertRaises(ValueError):validate(root)

    def test_checks_versioned_manifest_matches_snapshot(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            self.make(root)
            expected = '2026-10-18T00:00:00Z'
            status = {'version': 1, 'checked_at': expected,
                      'feeds': [{'state': 'ok'}, {'state': 'ok'}]}
            (root / 'status.json').write_text(json.dumps(status))
            meta = {'version': 2, 'generated_at': expected, 'total_articles': 50}
            (root / 'meta.json').write_text(json.dumps(meta))
            self.assertEqual(validate(root)['feeds'], 2)

            for changes in ({'generated_at': '2026-10-17T00:00:00Z'},
                            {'total_articles': 51}, {'total_articles': None}):
                with self.subTest(changes=changes):
                    (root / 'meta.json').write_text(json.dumps({**meta, **changes}))
                    with self.assertRaisesRegex(ValueError, 'Manifiesto'):
                        validate(root)

            (root / 'meta.json').write_text(json.dumps(meta))
            status['checked_at'] = '2026-10-17T00:00:00Z'
            (root / 'status.json').write_text(json.dumps(status))
            with self.assertRaisesRegex(ValueError, 'Estados RSS'):
                validate(root)

    def test_rejects_repeated_ids(self):
        with tempfile.TemporaryDirectory() as d:
            self.make(Path(d),duplicate=True)
            with self.assertRaises(ValueError):validate(Path(d))
    def test_rejects_missing_file(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError):validate(Path(d))

    def test_rebuilds_an_isolated_site_from_a_public_snapshot(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            backup, frontend, restored = (root / name for name in ('backup', 'web', 'rehearsal'))
            backup.mkdir()
            frontend.mkdir()
            shell = frontend / 'index.html'
            shell.write_text('<title>Radar RSS</title>')
            self.make(backup)
            articles = json.loads((backup / 'articles.json').read_bytes())
            generated = articles['generated_at']
            publish_partitioned(backup, articles['items'], generated)
            meta = json.loads((backup / 'meta.json').read_bytes())
            sources = [{'id': source_id, 'category': '01 - IA', 'url': f'https://example.com/{source_id}.xml'}
                       for source_id in ('a', 'b')]
            status = {'checked_at': generated, 'feeds': [
                {'id': row['id'], 'state': 'ok'} for row in sources
            ]}
            documents = {
                'meta.json': dict(meta, events_version=1),
                'sources.json': {'sources': sources, 'categories': ['01 - IA']},
                'status.json': status,
                'events.json': {'version': 1, 'generated_at': generated, 'horizon_days': 90,
                                'items': [], 'pending': [], 'sources': []},
                'discovered-sources.json': {'version': 1, 'sources': []},
            }
            for name, doc in documents.items():
                (backup / name).write_text(json.dumps(doc))

            self.assertEqual(rebuild(backup, frontend, restored), generated)
            self.assertEqual((restored / 'index.html').read_bytes(), shell.read_bytes())
            for name in BACKUP_FILES:
                self.assertEqual((restored / 'data' / name).read_bytes(), (backup / name).read_bytes())
            self.assertTrue((restored / 'feeds' / 'ia.xml').is_file())
            self.assertFalse((frontend / 'data').exists())

            status['feeds'][1]['id'] = 'other'
            (backup / 'status.json').write_text(json.dumps(status))
            rejected = root / 'rejected'
            with self.assertRaisesRegex(ValueError, 'catálogo y los estados RSS'):
                rebuild(backup, frontend, rejected)
            self.assertFalse(rejected.exists())
if __name__=="__main__":unittest.main()
