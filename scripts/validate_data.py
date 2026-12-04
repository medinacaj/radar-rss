#!/usr/bin/env python3
"""Validate article consistency before publishing on GitHub Pages."""
import json
import sys
from pathlib import Path
from datetime import datetime
from urllib.parse import urlsplit

MAX_FAILED_SHARE=0.4
MAX_ARTICLES=5000

MIN_FRESH_DIRECT_PROVIDERS=3


def public_feed_guard(sources, status):
    """A known provider pause is not independent evidence of a platform outage."""
    feeds = status.get('feeds')
    if not isinstance(feeds, list) or not feeds:
        raise ValueError('RSS status or sources absent')
    catalog = {f.get('id'): f for f in sources if isinstance(f, dict) and isinstance(f.get('id'), str)}
    limits = status.get('rate_limits')
    def host_for(feed):
        url = catalog.get(feed.get('id'), {}).get('url')
        return (urlsplit(url).hostname or '').lower().rstrip('.') if isinstance(url, str) else ''
    def limited(feed):
        if not isinstance(limits, dict):
            return False
        host = host_for(feed)
        until = limits.get(host)
        if not host or not isinstance(until, str):
            return False
        try:
            if datetime.fromisoformat(until) <= datetime.fromisoformat(status.get('checked_at', '')):
                return False
        except (ValueError, TypeError, OverflowError):
            return False
        diagnostics = feed.get('diagnostics')
        if not isinstance(diagnostics, list) or not diagnostics or not isinstance(diagnostics[-1], dict):
            return False
        last = diagnostics[-1]
        return (last.get('provider') == host and last.get('retry_not_before') == until and
                (last.get('kind') == 'rate_limited_deferred' or
                 (last.get('kind') == 'rate_limited' and last.get('http_status') == 429)))
    failures = [f for f in feeds if isinstance(f, dict) and f.get('state') == 'error']
    paused = sum(limited(f) for f in failures)
    checked = len(feeds) - paused
    failed = len(failures) - paused
    if not checked or failed / checked > MAX_FAILED_SHARE:
        raise ValueError(f'Too many independent RSS errors: {failed}/{checked}; keeping previous deploy')
    if paused and len(failures) / len(feeds) > MAX_FAILED_SHARE:
        fresh_direct = {host_for(f) for f in feeds if isinstance(f, dict) and f.get('state') == 'ok'
                        and f.get('last_success_at') and f['last_success_at'] == status.get('checked_at')
                        and isinstance(f.get('count'), int) and f['count'] > 0
                        and catalog.get(f.get('id'), {}).get('is_radar') is False
                        and host_for(f) not in ('', 'news.google.com')}
        if len(fresh_direct) < MIN_FRESH_DIRECT_PROVIDERS:
            raise ValueError('Provider pause without enough independent fresh direct feeds; keeping previous deploy')
    return len(failures), paused


def check(root):
    def load(name):
        d=json.loads((root/name).read_text(encoding='utf8'))
        if not isinstance(d,dict):
            raise ValueError('Invalid document: '+name)
        return d
    full=load('articles.json')
    meta=load('meta.json')
    latest=load('latest.json')
    ids=[x.get('id') for x in full.get('items',[]) if isinstance(x,dict)]
    if not 50<=len(ids)<=MAX_ARTICLES or len(ids)!=len(set(ids)):
        raise ValueError('History empty, duplicate, or oversized')
    joined=list(latest.get('items',[]))
    names=meta.get('archive_files')
    if not isinstance(names,list) or len(joined)>300:
        raise ValueError('Invalid latest or manifest')
    for name in names:
        if not isinstance(name,str) or not name.startswith('archive-') or not name.endswith('.json'):
            raise ValueError('Unsafe manifest path')
        part=load(name)
        if part.get('generated_at')!=meta.get('generated_at') or not isinstance(part.get('items'),list) or len(part['items'])>300:
            raise ValueError('Bad shard: '+name)
        joined.extend(part['items'])
    if [x.get('id') for x in joined]!=ids or len(ids)!=meta.get('total_articles'):
        raise ValueError('Shard content differs from archive')
    if full.get('generated_at')!=meta.get('generated_at') or latest.get('generated_at')!=meta.get('generated_at'):
        raise ValueError('Timestamps do not match')
    trends=load('trends.json')
    if not isinstance(trends.get('topics'),list):
        raise ValueError('trends.json without topics list')
    feed_dir=root.parent/'feeds'
    if not (feed_dir/'mas-cubierto.xml').is_file():
        raise ValueError('Output RSS feeds missing')
    status=load('status.json')
    sources=load('sources.json').get('sources')
    if not isinstance(sources,list) or not sources:
        raise ValueError('RSS status or sources absent')
    if status.get('checked_at',meta.get('generated_at')) != meta.get('generated_at'):
        raise ValueError('RSS status generation differs from news')
    failed, paused = public_feed_guard(sources, status)
    if meta.get('events_version') != 1:
        raise ValueError('Agenda manifest absent')
    from events import validate_document
    agenda = validate_document(load('events.json'))
    if agenda['generated_at'] != meta['generated_at']:
        raise ValueError('Agenda generation differs from news')
    print('Agenda validated:', len(agenda['items']), 'events', len(agenda['pending']), 'pending')
    print('JSON validated:' ,len(ids),'articles',len(names),'archive shards',failed,'RSS errors, including',paused,'correlated provider limits')

if __name__=='__main__':
    check(Path(sys.argv[1] if len(sys.argv)>1 else 'web/data'))
