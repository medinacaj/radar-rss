from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from check_public_revision import REQUIRED, verify


class PublicRevisionTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = Path(temp.name)
        self.git('init', '-q')
        web = self.repo / 'web'
        web.mkdir()
        self.files = {path: path.encode() for path in REQUIRED | {'styles.css', 'agenda.js'}}
        for path, body in self.files.items():
            (web / path).write_bytes(body)
        (web / 'data').mkdir()
        (web / 'data/meta.json').write_text('{}')
        self.git('add', '.')
        self.git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture')

    def git(self, *args):
        return subprocess.check_output(['git', '-C', str(self.repo), *args])

    def test_exact_bytes_ignore_generated_data_and_worktree(self):
        (self.repo / 'web/app.js').write_text('uncommitted')
        sha, count = verify(self.repo, 'HEAD', self.files.__getitem__)
        self.assertEqual(sha, self.git('rev-parse', 'HEAD').decode().strip())
        self.assertEqual(count, len(self.files))

    def test_stale_worker_and_javascript_rejected(self):
        files = dict(self.files, **{'sw.js': b'old', 'app.js': b'old'})
        with self.assertRaisesRegex(ValueError, r'(?s)app.js: bytes differ.*sw.js: bytes differ'):
            verify(self.repo, 'HEAD', files.__getitem__)

    def test_failed_download_rejected(self):
        def fetch(path):
            if path == 'index.html':
                raise OSError('offline')
            return self.files[path]
        with self.assertRaisesRegex(ValueError, 'index.html: offline'):
            verify(self.repo, 'HEAD', fetch)

    def test_missing_committed_worker_rejected_before_fetch(self):
        self.git('rm', 'web/sw.js')
        self.git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'remove')
        with self.assertRaisesRegex(ValueError, 'Missing required files: sw.js'):
            verify(self.repo, 'HEAD', lambda path: self.fail('unexpected fetch'))


if __name__ == '__main__':
    unittest.main()
