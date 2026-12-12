#!/usr/bin/env python3
"""Check the exact public frontend revision without crawling RSS or using Actions."""
import argparse
import hashlib
from pathlib import Path
import subprocess
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

SITE = 'https://medinacaj.github.io/radar-rss/'
LIMIT = 8_000_000
REQUIRED = {'index.html', 'app.js', 'library.js', 'features.js', 'sw.js', 'manifest.webmanifest'}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def download(path):
    request = Request(SITE + quote(path, safe='/'), headers={
        'User-Agent': 'RadarRSS-RevisionCheck/1.0', 'Cache-Control': 'no-cache',
    })
    with build_opener(NoRedirect()).open(request, timeout=15) as response:
        body = response.read(LIMIT + 1)
    if len(body) > LIMIT:
        raise ValueError(f'Public resource exceeds limit: {path}')
    return body


def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args])


def verify(repo, revision, fetch=download):
    sha = git(repo, 'rev-parse', '--verify', revision + '^{commit}').decode().strip()
    listing = git(repo, 'ls-tree', '-rz', sha, '--', 'web')
    expected = {}
    for entry in listing.split(b'\0'):
        if not entry:
            continue
        meta, raw = entry.split(b'\t', 1)
        path = raw.decode().removeprefix('web/')
        if '/' in path or not (path in REQUIRED or path.endswith(('.js', '.css'))):
            continue
        mode, kind, oid = meta.split()
        if kind != b'blob' or mode not in {b'100644', b'100755'}:
            raise ValueError(f'Invalid frontend entry: {path}')
        expected[path] = oid.decode()
    if missing := REQUIRED - expected.keys():
        raise ValueError('Missing required files: ' + ', '.join(sorted(missing)))
    failures = []
    for path, oid in sorted(expected.items()):
        try:
            public = fetch(path)
            committed = git(repo, 'cat-file', 'blob', oid)
            if hashlib.sha256(public).digest() != hashlib.sha256(committed).digest():
                failures.append(f'{path}: bytes differ')
        except (OSError, ValueError) as error:
            failures.append(f'{path}: {error}')
    if failures:
        raise ValueError('\n'.join(failures))
    return sha, len(expected)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path('.'))
    parser.add_argument('--revision', required=True)
    args = parser.parse_args()
    try:
        sha, count = verify(args.repo, args.revision)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'Public revision NOT verified: {error}\n')
    print(f'Public frontend verified: {sha}; {count} files (not data freshness)')


if __name__ == '__main__':
    main()
