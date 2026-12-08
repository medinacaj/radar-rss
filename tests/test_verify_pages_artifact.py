import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from scripts.verify_pages_artifact import REQUIRED, compare


class VerifyPagesArtifactTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.temp.cleanup)
        cls.root = Path(cls.temp.name)
        cls.repo = cls.root / "repo"
        cls.repo.mkdir()

        def git(*args):
            return subprocess.check_output(["git", "-C", str(cls.repo), *args])

        git("init", "-q")
        cls.web = cls.repo / "web"
        (cls.web / "nested").mkdir(parents=True)
        (cls.web / "data").mkdir()
        for name in REQUIRED | {"nested/styling.css", ".nojekyll"}:
            (cls.web / name).write_text(f"new {name}")
        (cls.web / "data/articles.json").write_text("[]")
        git("add", ".")
        git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
            "commit", "-qm", "Frontend and example data")
        cls.revision = git("rev-parse", "HEAD").decode().strip()

    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=self.root)
        self.addCleanup(tmp.cleanup)
        self.artifact = Path(tmp.name) / "artifact"
        shutil.copytree(self.web, self.artifact)

    def verify(self):
        return compare(self.repo, self.revision, self.artifact)

    def test_exact_frontend_with_generated_data(self):
        (self.artifact / "data/articles.json").write_text('[{"synthetic":true}]')
        (self.artifact / "data/status.json").write_text(json.dumps({"ok": True}))
        (self.artifact / "feeds").mkdir()
        (self.artifact / "feeds/mas-cubierto.xml").write_text("<rss/>")
        self.assertEqual(self.verify(), 7)

    def test_mixed_revision_rejected(self):
        (self.artifact / "library.js").write_text("old library")
        with self.assertRaisesRegex(ValueError, "differ from revision: library.js"):
            self.verify()

    def test_missing_script_rejected(self):
        (self.artifact / "features.js").unlink()
        with self.assertRaisesRegex(ValueError, "Missing frontend.*features.js"):
            self.verify()

    def test_untracked_frontend_rejected(self):
        (self.artifact / "nested/legacy.css").touch()
        with self.assertRaisesRegex(ValueError, "Unexpected frontend file: nested/legacy.css"):
            self.verify()

    def test_script_in_generated_directory_rejected(self):
        (self.artifact / "data/app.js").touch()
        with self.assertRaisesRegex(ValueError, "Unexpected frontend file: data/app.js"):
            self.verify()

    def test_nested_css_tampering_rejected(self):
        (self.artifact / "nested/styling.css").write_text("old style")
        with self.assertRaisesRegex(ValueError, "differ from revision: nested/styling.css"):
            self.verify()

    def test_symlink_not_followed_even_under_data(self):
        (self.artifact / "data/shortcut.json").symlink_to(self.web / "data/articles.json")
        with self.assertRaisesRegex(ValueError, "Nonregular artifact entry: data/shortcut.json"):
            self.verify()

    def test_committed_revision_must_include_critical_entries(self):
        subprocess.run(["git", "-C", str(self.repo), "branch", "without-worker", self.revision],
                       check=True)
        alt = self.root / "alternate"
        subprocess.run(["git", "-C", str(self.repo), "worktree", "add", "-q", str(alt),
                        "without-worker"], check=True)
        subprocess.run(["git", "-C", str(alt), "rm", "-q", "web/sw.js"], check=True)
        subprocess.run(["git", "-C", str(alt), "-c", "user.name=Fixture",
                        "-c", "user.email=fixture@example.invalid",
                        "commit", "-qm", "No worker"], check=True)
        with self.assertRaisesRegex(ValueError, "Missing critical entries in revision: sw.js"):
            compare(self.repo, "without-worker", self.artifact)
