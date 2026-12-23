#!/usr/bin/env python3
"""Check repaired seed against an original seed JSON, without mutating anything."""
import sys, json, collections
from pathlib import Path
if len(sys.argv)!=3:raise SystemExit('Usage: python scripts/verify-content-cleanup.py BEFORE.json AFTER.json')
before=json.loads(Path(sys.argv[1]).read_text('utf8'));after=json.loads(Path(sys.argv[2]).read_text('utf8'))
changed=collections.Counter();old_types=collections.Counter();new_types=collections.Counter();issues=[]
for coll in ('posts','products','services','pages'):
 old_entries={e['slug']:e for e in before['content'][coll]}
 new_entries={e['slug']:e for e in after['content'][coll]}
 if set(old_entries)!=set(new_entries):issues.append(f'{coll}: entry slugs differ')
 for slug,entry in old_entries.items():
  a=(entry.get('data') or {}).get('content',[]) or []
  b=(new_entries.get(slug,{}).get('data') or {}).get('content',[]) or []
  if len(a)!=len(b):changed[coll]+=1
  for block in a:old_types[block['_type']]+=1
  for block in b:new_types[block['_type']]+=1
  # zero non-whitespace character loss in textual blocks
  def plain(blocks):return ''.join(x.get('text','') for b in blocks if b['_type']=='block' for x in b.get('children',[]) if x.get('_type')=='span')
  if ''.join(plain(a).split())!=''.join(plain(b).split()):issues.append(f'{coll}/{slug}: lost or added text')
  nonsci={'block','drbulja_equation'}
  def assets(blocks):return [(b['_type'],b.get('_key'),b.get('figureKey'),b.get('rows'),b.get('tableRows'),b.get('items')) for b in blocks if b['_type'] not in nonsci]
  if assets(a)!=assets(b):issues.append(f'{coll}/{slug}: asset/table/feature changed')
  if entry['data'].get('content_html') != new_entries[slug]['data'].get('content_html'):
   issues.append(f'{coll}/{slug}: original HTML changed')
  if entry['data'].get('scientific_figures') != new_entries[slug]['data'].get('scientific_figures'):
   issues.append(f'{coll}/{slug}: figure map changed')
print('Modified entries:',dict(changed))
print('Original block types:',dict(old_types))
print('Repaired block types:',dict(new_types))
print('Unintended changes:',len(issues))
for issue in issues[:30]:print('FAIL',issue)
if issues:sys.exit(1)
