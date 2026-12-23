#!/usr/bin/env python3
"""One-time, revision-safe migration of reviewed scientific formula/table figures.

The EmDash seed is NOT a runtime source. This tool patches *live* content_html
only when the exact keyed source figure remains, retaining the original live
<img> tag and all edited surrounding prose. No Media/upload/seed reset.

Requires Python 3.10+, EmDash CLI credentials and an explicitly chosen URL.
All reports/backups are stored outside the source tree.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIGURE_ANY = re.compile(r'<figure\b[^>]*>.*?</figure\s*>', re.I | re.S)
FIGURE = re.compile(r'<figure\b[^>]*\bclass=["\']converted-science["\'][^>]*>.*?</figure\s*>', re.I | re.S)
IMG = re.compile(r'<img\b[^>]*>', re.I | re.S)
KEY = re.compile(r'\bdata-emdash-figure-key\s*=\s*(["\'])(figure-[a-f0-9]{20})\1', re.I)
PLACEHOLDER = '<img data-emdash-reviewed-source-placeholder="1">'


def keyed_img(fragment: str):
    for match in IMG.finditer(fragment):
        key = KEY.search(match.group())
        if key:
            yield key.group(2), match.group()


def block_templates(html: str) -> dict[str, str]:
    result = {}
    for match in FIGURE.finditer(html):
        fragment = match.group()
        imgs = list(keyed_img(fragment))
        if len(imgs) != 1 or '<details' not in fragment or 'source-image-fallback' not in fragment:
            raise ValueError('Invalid reviewed science figure: expected exactly one original img in details')
        key, original_img = imgs[0]
        if key in result:
            raise ValueError('Duplicate reviewed figure key ' + key)
        result[key] = fragment.replace(original_img, PLACEHOLDER, 1)
    return result


def expected_entries(seed_path: Path):
    seed = json.loads(seed_path.read_text(encoding='utf-8-sig'))
    result = {}
    for collection, entries in seed.get('content', {}).items():
        for entry in entries:
            html = entry.get('data', {}).get('content_html', '') or ''
            blocks = block_templates(html)
            if blocks:
                name = (collection, entry['slug'])
                if name in result:
                    raise ValueError('Duplicate entry ' + str(name))
                # Targeted body images must exist exactly once, even if hidden in details.
                for key in blocks:
                    if sum(k == key for k, _ in keyed_img(html)) != 1:
                        raise ValueError(f'{name}: inconsistent image key {key}')
                result[name] = blocks
    return result


def apply_to_html(html: str, templates: dict[str, str]):
    """Return (locally-revised HTML, new count, existing count); fail closed."""
    current = block_templates(html)
    # Refuse to wrap an already-modified figure with another <figure>, even
    # when an editor changed/removed our converter class.
    for outer in FIGURE_ANY.finditer(html):
        fragment = outer.group()
        if 'source-image-fallback' not in fragment: continue
        for key, _image in keyed_img(fragment):
            if key in templates and key not in current:
                raise ValueError(f'Existing scientific source disclosure has altered markup: {key}; manual merge required')
    missing = set(templates) - {key for key, _ in keyed_img(html)}
    if missing:
        raise ValueError(f'Missing live keyed figures: {sorted(missing)[:5]}')
    already = 0
    pending = {}
    for key, required in templates.items():
        if key in current:
            if current[key] != required:
                raise ValueError(f'Existing converted figure differs from reviewed original: {key}; manual merge required')
            already += 1
        else:
            pending[key] = required
    if not pending:
        return html, 0, already
    # The original <img> may point to an EmDash Media URL rather than Drive.
    # Preserve it byte-for-byte, including editor alt text and figure key.
    found = Counter()
    def replace(match):
        tag = match.group()
        m = KEY.search(tag)
        if not m or m.group(2) not in pending:
            return tag
        key = m.group(2)
        found[key] += 1
        return pending[key].replace(PLACEHOLDER, tag)
    new_html = IMG.sub(replace, html)
    if set(found) != set(pending) or any(v != 1 for v in found.values()):
        raise ValueError(f'Figure identity mismatch, expected {len(pending)}, actual {dict(found)}')
    # The change is only a wrapper; original image tags survive byte-for-byte.
    if list(keyed_img(new_html)) != list(keyed_img(html)):
        raise ValueError('Original keyed Media tags changed; refusing update')
    if len(list(IMG.finditer(new_html))) != len(list(IMG.finditer(html))):
        raise ValueError('Image occurrence count changed; refusing update')
    revised = block_templates(new_html)
    if not set(templates).issubset(revised) or any(revised[k] != value for k, value in templates.items()):
        raise ValueError('Reviewed science template validation failed')
    return new_html, len(pending), already


def unwrap(value):
    for _ in range(4):
        if not isinstance(value, dict): break
        if isinstance(value.get('item'), dict): value = value['item']
        elif isinstance(value.get('data'), dict) and not any(k in value for k in ('id', 'slug', '_rev')):
            value = value['data']
        else: break
    return value


def unwrap_list(value):
    if isinstance(value, list): return value, None
    for _ in range(4):
        if not isinstance(value, dict): break
        for name in ('items', 'entries', 'results', 'content'):
            if isinstance(value.get(name), list):
                pag = value.get('pagination') if isinstance(value.get('pagination'), dict) else {}
                return value[name], value.get('nextCursor') or value.get('next_cursor') or pag.get('nextCursor')
        if isinstance(value.get('data'), list):
            return value['data'], value.get('nextCursor') or value.get('next_cursor')
        if isinstance(value.get('data'), dict): value = value['data']
        else: break
    raise ValueError('Cannot parse EmDash content-list response; refusing to update')


def cli(command: list[str], target: str, args: list[str]):
    result = subprocess.run(command + args + ['--url', target, '--json'], cwd=ROOT, text=True,
                            capture_output=True, encoding='utf-8', errors='replace', timeout=120)
    if result.returncode:
        raise RuntimeError(f'EmDash CLI failed: {args[:3]}: {(result.stderr or result.stdout)[-650:]}')
    try: value = json.loads(result.stdout.lstrip('\ufeff'))
    except json.JSONDecodeError as exc:
        raise RuntimeError(f'CLI response was not JSON for {args[:3]}') from exc
    if isinstance(value, dict) and value.get('error'):
        raise RuntimeError(f'EmDash error for {args[:3]}: {str(value["error"])[:300]}')
    return value


def resolve_ids(command: list[str], target: str, names):
    id_map = {}
    for col in sorted({c for c, _ in names}):
        cursor = None
        seen = set()
        while True:
            args = ['content', 'list', col, '--status', 'published', '--limit', '100']
            if cursor: args.extend(['--cursor', cursor])
            records, cursor2 = unwrap_list(cli(command, target, args))
            for record in records:
                item = unwrap(record)
                if isinstance(item, dict) and isinstance(item.get('id'), str) and isinstance(item.get('slug'), str):
                    key = (col, item['slug'])
                    if key in id_map and id_map[key] != item['id']:
                        raise ValueError(f'Ambiguous slug {key}')
                    id_map[key] = item['id']
            if not cursor2:break
            if not isinstance(cursor2, str) or cursor2 in seen: raise ValueError(f'Invalid pagination in {col}')
            seen.add(cursor2);cursor = cursor2
    missing = set(names) - set(id_map)
    if missing: raise ValueError(f'Published content not found in Admin: {sorted(missing)[:8]}')
    return id_map


def atomic_json(path: Path, content):
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(content, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    tmp.replace(path)


def main():
    p = argparse.ArgumentParser(description='Revision-safe migration of 51 reviewed scientific images to HTML/LaTeX')
    p.add_argument('phase', choices=['inventory', 'probe', 'apply', 'verify'])
    p.add_argument('--seed', type=Path, default=ROOT / 'seed' / 'seed.json')
    p.add_argument('--url', default='')
    p.add_argument('--confirm-target', default='')
    p.add_argument('--emdash-command', default='pnpm exec emdash')
    p.add_argument('--work-dir', type=Path)
    a = p.parse_args()
    expected = expected_entries(a.seed)
    count = sum(map(len, expected.values()))
    if count != 51 or len(expected) != 12:
        p.error(f'Seed unexpectedly has {count} reviewed figures across {len(expected)} entries; expected 51/12')
    if a.phase == 'inventory':
        print(f'PASS: {count} reviewed figure positions in {len(expected)} live content entries; Hero images untouched')
        for (coll,slug),blocks in expected.items():print(coll,slug,len(blocks))
        return 0
    if not a.url or not re.fullmatch(r'https?://[^/]+', a.url):
        p.error('Specify an explicit --url origin without trailing slash or path')
    if not a.url.startswith('https://') and not re.fullmatch(r'http://(localhost|127\.0\.0\.1)(:\d+)?', a.url):
        p.error('Nonlocal target must use HTTPS')
    if a.phase == 'apply' and a.confirm_target != a.url:
        p.error('--confirm-target must equal --url exactly for writes')
    if a.phase == 'apply' and not a.work_dir:
        p.error('Apply requires --work-dir for backups (outside source tree)')
    if a.work_dir and a.work_dir.resolve().is_relative_to(ROOT.resolve()):
        p.error('--work-dir must be outside source tree')
    cmd = a.emdash_command.split()
    ids = resolve_ids(cmd, a.url, expected)
    report = {'target':a.url,'phase':a.phase,'entries':[], 'status':'INCOMPLETE'}
    staged = []
    # Preflight ALL entries and create backups BEFORE performing the first write.
    for (col,slug),templates in expected.items():
        item = unwrap(cli(cmd, a.url, ['content','get',col,ids[(col,slug)],'--raw']))
        if item.get('id') != ids[(col,slug)] or item.get('slug',slug) != slug:
            raise ValueError(f'Content ID/slug mismatch: {col}/{slug}')
        if item.get('status') != 'published' or item.get('hasDraft') or item.get('has_draft'):
            raise ValueError(f'Entry is draft/unpublished/has pending draft: {col}/{slug}')
        if not isinstance(item.get('data'),dict) or not isinstance(item['data'].get('content_html'),str):
            raise ValueError(f'Missing content_html for {col}/{slug}')
        original = item['data']['content_html']
        rewritten, pending, existing = apply_to_html(original, templates)
        detail={'collection':col,'slug':slug,'id':item['id'],'pending':pending,'existing':existing,'expected':len(templates)}
        report['entries'].append(detail)
        staged.append((col,slug,item,original,rewritten,pending,detail))
        if pending and a.phase == 'apply' and not isinstance(item.get('_rev'),str):
            raise ValueError(f'Missing optimistic-lock _rev: {col}/{slug}')
    if a.phase == 'verify' and any(x[5] for x in staged):
        report['status']='INCOMPLETE'
    else: report['status']='PASS'
    if a.phase == 'probe':
        print(f'PROBE PASS (READ ONLY): {sum(x[5] for x in staged)} new replacements pending across {len(expected)} entries')
        return 0
    if a.phase == 'verify':
        print(f'VERIFY {report["status"]}: {sum(x[6]["existing"] for x in staged)}/{count} already converted')
        if a.work_dir:
            a.work_dir.mkdir(parents=True,exist_ok=True)
            atomic_json(a.work_dir/'formula-verify-report.json',report)
        return 0 if report['status']=='PASS' else 1
    assert a.phase == 'apply'
    work = a.work_dir.resolve();work.mkdir(parents=True,exist_ok=True)
    for col,slug,item,old,revised,n,detail in staged:
        if not n: continue
        backup=work/f'formula-backup-{col}-{hashlib.sha256(slug.encode()).hexdigest()[:12]}.json'
        if backup.exists():
            existing=json.loads(backup.read_text(encoding='utf-8'))
            if existing.get('id')!=item['id'] or existing.get('target')!=a.url:
                raise ValueError(f'Backup belongs to another target or content ID: {backup}')
        else:
            atomic_json(backup,{'target':a.url,'collection':col,'slug':slug,'id':item['id'],
                                'rev':item['_rev'],'content_html':old})
    # The optimistic revision check prevents accidental overwriting of editor changes.
    for col,slug,item,old,revised,n,detail in staged:
        if not n: detail['status']='ALREADY';continue
        payload = work/f'formula-payload-{col}-{hashlib.sha256(slug.encode()).hexdigest()[:12]}.json'
        atomic_json(payload,{'content_html':revised})
        try:
            cli(cmd,a.url,['content','update',col,item['id'],'--rev',item['_rev'],'--file',str(payload)])
            check = unwrap(cli(cmd,a.url,['content','get',col,item['id'],'--raw']))
            if check.get('data',{}).get('content_html')!=revised:
                raise RuntimeError('Read-back failed: saved content does not match patched HTML')
            detail['status']='UPDATED'
            print(f'UPDATED {col}/{slug}: {n} scientific figures')
        except Exception as exc:
            detail['status']='FAILED';detail['reason']=str(exc)
            print(f'FAILED {col}/{slug}: {exc}',file=sys.stderr)
        finally:atomic_json(work/'formula-apply-report.json',report)
    report['status']='PASS' if all(x.get('status') in ('UPDATED','ALREADY') for x in report['entries']) else 'INCOMPLETE'
    atomic_json(work/'formula-apply-report.json',report)
    print(f'APPLY {report["status"]}: {sum(x.get("status")=="UPDATED" for x in report["entries"])} content entries updated. Run verify.')
    return 0 if report['status']=='PASS' else 1

if __name__ == '__main__':
    raise SystemExit(main())
