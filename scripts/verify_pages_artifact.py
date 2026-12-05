"""Compare the Pages frontend bundle with the revision chosen by the workflow.

Generated data/ JSON and feeds/ XML are outside the committed frontend.
"""
import argparse
from pathlib import Path
import stat
import subprocess

REQUIRED = {"index.html", "app.js", "library.js", "features.js", "sw.js"}


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])


def generated(path):
    parent, _, name = path.partition("/")
    return "/" not in name and (
        (parent == "data" and name.endswith(".json"))
        or (parent == "feeds" and name.endswith(".xml"))
    )


def compare(repo, revision, artifact):
    expected = {}
    for entry in git(repo, "ls-tree", "-rz", revision, "--", "web").split(b"\0"):
        if not entry:
            continue
        meta, name = entry.split(b"\t", 1)
        path = name.decode("utf-8").removeprefix("web/")
        if generated(path):
            continue
        mode, kind, oid = meta.split()
        if kind != b"blob" or mode not in {b"100644", b"100755"}:
            raise ValueError(f"Unsupported committed frontend entry: {path}")
        expected[path] = oid.decode("ascii")
    if missing := REQUIRED - expected.keys():
        raise ValueError(f"Missing critical entries in revision: {', '.join(sorted(missing))}")
    if artifact.is_symlink() or not artifact.is_dir():
        raise ValueError("Invalid artifact root")
    actual = set()

    def visit(folder):
        for item in folder.iterdir():
            path = item.relative_to(artifact).as_posix()
            mode = item.lstat().st_mode
            if not (stat.S_ISREG(mode) or stat.S_ISDIR(mode)):
                raise ValueError(f"Nonregular artifact entry: {path}")
            if stat.S_ISDIR(mode):
                visit(item)
            elif generated(path):
                continue
            else:
                actual.add(path)
                if path not in expected:
                    raise ValueError(f"Unexpected frontend file: {path}")
                if item.read_bytes() != git(repo, "cat-file", "blob", expected[path]):
                    raise ValueError(f"Frontend bytes differ from revision: {path}")

    visit(artifact)
    if missing := expected.keys() - actual:
        raise ValueError(f"Missing frontend files in artifact: {', '.join(sorted(missing))}")
    return len(actual)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--repo", type=Path, default=Path("."))
    args = parser.parse_args()
    try:
        count = compare(args.repo, args.revision, args.artifact)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"Pages artifact rejected: {exc}\n")
    print(f"Pages artifact verified against {args.revision}: {count} frontend files")


if __name__ == "__main__":
    main()
