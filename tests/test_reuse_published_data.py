import json
from datetime import datetime
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

from collect import publish_partitioned
from insights import write_feeds
from reuse_published_data import reuse


STAMP = '2026-12-11T00:04:49Z'
OTHER = '2026-12-11T05:04:49Z'


class ReusePublishedDataTests(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.root = Path(workspace.name)
        source = self.root / 'published'
        data = source / 'data'
        data.mkdir(parents=True)
        self.web = self.root / 'web'
        self.web.mkdir()
        (self.web / 'index.html').write_text('new shell')
        items = [{'id': f'article-{n}', 'source_ids': ['catalog-1'], 'categories': ['01 - Mis RSS']}
                 for n in range(305)]
        sources = [{'id': 'catalog-1', 'category': '01 - Mis RSS', 'url': 'https://example.com/rss'}]
        publish_partitioned(data, items, STAMP)
        meta = json.loads((data / 'meta.json').read_bytes())
        docs = {
            'meta.json': dict(meta, events_version=1),
            'articles.json': {'generated_at': STAMP, 'items': items},
            'sources.json': {'sources': sources, 'categories': ['01 - Mis RSS']},
            'status.json': {'checked_at': STAMP, 'feeds': [{'id': 'catalog-1', 'state': 'ok'}]},
            'events.json': {'version': 1, 'generated_at': STAMP, 'horizon_days': 90,
                            'items': [], 'sources': [], 'pending': []},
            'trends.json': {'generated_at': STAMP.replace('Z', '.284621Z'), 'topics': []},
            'discovered-sources.json': {'version': 1, 'sources': []},
        }
        for name, doc in docs.items():
            (data / name).write_text(json.dumps(doc))
        write_feeds(source / 'feeds', items, sources, datetime.fromisoformat(STAMP))
        self.files = {p.relative_to(source).as_posix(): p.read_bytes()
                      for p in source.rglob('*') if p.is_file()}

    def test_copies_exact_data_and_rss_leaving_frontend_in_place(self):
        self.assertEqual(reuse(self.web, self.files.__getitem__), STAMP)
        for path, content in self.files.items():
            self.assertEqual((self.web / path).read_bytes(), content, path)
        self.assertEqual((self.web / 'index.html').read_text(), 'new shell')

    def test_rejects_mixed_data_and_rss_before_copy(self):
        for path in ('data/archive-01.json', 'data/trends.json', 'feeds/mis-rss.xml'):
            with self.subTest(path=path):
                files = dict(self.files)
                files[path] = files[path].replace(STAMP.encode(), OTHER.encode()).replace(b'00:04:49', b'05:04:49')
                with self.assertRaises(ValueError):
                    reuse(self.web, files.__getitem__)
                self.assertFalse((self.web / 'data').exists())

    def test_manifest_cannot_request_other_paths(self):
        meta = json.loads(self.files['data/meta.json'])
        meta['archive_files'] = ['archive-01/../../other.json']
        self.files['data/meta.json'] = json.dumps(meta).encode()
        with self.assertRaisesRegex(ValueError, 'Manifiesto'):
            reuse(self.web, self.files.__getitem__)

    def test_declines_copy_if_published_manifest_changes(self):
        last_manifest = json.loads(self.files['data/meta.json'])
        last_manifest['generated_at'] = OTHER
        visits = 0

        def fetch(path):
            nonlocal visits
            if path == 'data/meta.json':
                visits += 1
                if visits == 2:
                    return json.dumps(last_manifest).encode()
            return self.files[path]

        with self.assertRaisesRegex(ValueError, 'cambió durante'):
            reuse(self.web, fetch)
        self.assertFalse((self.web / 'data').exists())
