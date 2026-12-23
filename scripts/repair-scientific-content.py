#!/usr/bin/env python3
"""Conservative, provenance-checked fix for split inline Portable Text blocks.
Original HTML remains unchanged. Operates on seed only; never touches D1.
"""
import json,re,sys,html,collections,copy,pathlib
from bs4 import BeautifulSoup, NavigableString, Tag
ROOT=pathlib.Path(__file__).resolve().parents[1]
SEED=ROOT/'seed/seed.json'
REPORT=ROOT/'reports/content-cleanup-report.json'
BLOCK_CONTEXT={'p','li','h1','h2','h3','h4','h5','h6','blockquote','pre','figcaption','td','th'}
NO_CONTENT={'script','style','noscript'}
WS=re.compile(r'\s+')
def norm(t):return WS.sub(' ',html.unescape(t).replace('\xa0',' ')).strip()

def source_stream(source):
 soup=BeautifulSoup(source,'html.parser')
 chars=[];groups=[];marks=[];break_count=0
 # original source phrase fragments in adjacent inline spans MUST be part of one paragraph
 for node in soup.descendants:
  if not isinstance(node,NavigableString):continue
  ps=list(node.parents)
  if any(isinstance(p,Tag) and p.name in NO_CONTENT for p in ps):continue
  ctx=next((p for p in ps if isinstance(p,Tag) and p.name in BLOCK_CONTEXT),None)
  if ctx is None:
   ctx=next((p for p in ps if isinstance(p,Tag) and p.name in {'div','section','article','figure','ul','ol'}),soup)
  mark=tuple(n for n in ('sub','sup') if any(isinstance(p,Tag) and p.name==n for p in ps))
  raw=html.unescape(str(node)).replace('\xa0',' ')
  for m in re.finditer(r'\n\s*\n',raw):break_count+=1
  # split loose text on paragraph gaps (each piece gets distinct group)
  pieces=re.split(r'(\n\s*\n)',raw)
  for piece in pieces:
   if re.fullmatch(r'\n\s*\n',piece or ''):
    break_count+=1
    for c in piece:chars.append(c);groups.append((id(ctx),break_count));marks.append(mark)
   else:
    for c in piece:chars.append(c);groups.append((id(ctx),break_count));marks.append(mark)
 st=[];g=[];mk=[]
 for c,gid,m in zip(chars,groups,marks):
  if c.isspace():
   if st and st[-1]==' ':continue
   st.append(' ')
  else:st.append(c)
  g.append(gid);mk.append(m)
 return ''.join(st),g,mk

def run(entry,collection,stats,review):
 data=entry.get('data') or {};blocks=data.get('content')
 if not isinstance(blocks,list) or not data.get('content_html'):return
 stream,groups,marks=source_stream(data['content_html']);cursor=0; mapping={}
 for ix,block in enumerate(blocks):
  if block.get('_type')!='block':continue
  body=norm(''.join(x.get('text','') for x in block.get('children',[]) if x.get('_type')=='span'))
  if not body:continue
  pos=stream.find(body,cursor)
  if pos<0:
   # Deliberately do not align to earlier duplicate text or cross figures/equations
   stats['unmapped']+=1
   continue
  if pos-cursor>20000:
   stats['long_gap']+=1
  en=pos+len(body)
  mapping[ix]=(pos,en,groups[pos],groups[en-1],set(m for marks_at_char in marks[pos:en] for m in marks_at_char))
  cursor=en
 # set clearly justified marks on spans that were extracted from original <sup>/<sub>
 for ix,(start,end,ga,gb,srcmarks) in mapping.items():
  block=blocks[ix]
  if ga!=gb or len(srcmarks)!=1:continue
  children=block.get('children') or []
  if len(children)!=1 or children[0].get('marks'):continue
  # Every nonspace character is inside the same original mark
  needed=next(iter(srcmarks))
  if all(needed in marks[p] for p in range(start,end) if not stream[p].isspace()):
   children[0]['marks']=[needed]
   stats['restored_marks']+=1
 # join only neighboring paragraph blocks from same contiguous HTML context
 new=[];i=0
 while i<len(blocks):
  b=blocks[i]
  if b.get('_type')!='block' or b.get('style','normal')!='normal' or b.get('listItem') or i not in mapping:
   new.append(b);i+=1;continue
  j=i+1
  while j<len(blocks):
   c=blocks[j]
   if c.get('_type')!='block' or c.get('style','normal')!='normal' or c.get('listItem') or j not in mapping:break
   prev=mapping[j-1];curr=mapping[j]
   # must be in the SAME source container and segment of original HTML
   if prev[3]!=curr[2] or prev[1]>curr[0] or curr[0]-prev[1]>5:break
   # no intervening text, only whitespace; don't merge across actual paragraph-break
   gap=stream[prev[1]:curr[0]]
   if gap.strip():break
   # mark as continuation if likely source inline split, including standalone subscript
   j+=1
  if j==i+1:new.append(b);i+=1;continue
  combined=copy.deepcopy(b)
  merged_text=[]
  for k in range(i,j):
   combined.setdefault('markDefs',[]).extend(copy.deepcopy(blocks[k].get('markDefs',[])) if k!=i else [])
   if k>i:
    prev=mapping[k-1];cur=mapping[k]
    gap=stream[prev[1]:cur[0]]
    # if source had one space between spans, preserve it, but avoid extra space
    if gap and combined['children'] and blocks[k].get('children'):
     last=combined['children'][-1]['text'];first=blocks[k]['children'][0]['text']
     if not last.endswith((' ','\n')) and not first.startswith((' ','\n')):
      combined['children'].append({'_type':'span','_key':f"{combined['_key']}-gap{k}",'text':' '})
    combined['children'].extend(copy.deepcopy(blocks[k].get('children',[])))
  stats['merged_blocks']+=j-i-1;stats['merged_groups']+=1
  # Preserve all text and marks exactly via spans, including whitespace
  new.append(combined);i=j
 data['content']=new

if __name__=='__main__':
 inp=json.loads(SEED.read_text('utf-8'));stats=collections.Counter();review=[]
 for coll in ['posts','products','services','pages']:
  for e in inp['content'][coll]:run(e,coll,stats,review)
 REPORT.parent.mkdir(exist_ok=True)
 REPORT.write_text(json.dumps({'stats':dict(stats),'review':review},ensure_ascii=False,indent=2),'utf-8')
 if '--apply' in sys.argv:
  SEED.write_text(json.dumps(inp,ensure_ascii=False,indent=2)+'\n','utf-8')
 print(stats)
