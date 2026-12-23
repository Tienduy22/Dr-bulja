#!/usr/bin/env python3
"""One-time deterministic migration: preserve content_html as a rollback snapshot.
Converts source HTML to edit-friendly PT blocks; exceptional scientific blocks are
structured (equations/tables/media) and NOT interpreted as arbitrary HTML.
"""
from bs4 import BeautifulSoup, NavigableString, Tag
from html import unescape
import json, re, pathlib, collections
ROOT=pathlib.Path(__file__).resolve().parents[1]
SEED=ROOT/'seed/seed.json'
report=collections.Counter(); issues=[]
J=json.loads(SEED.read_text())
HEADINGS={f'h{i}' for i in range(1,7)}
INLINE={'strong','b','em','i','u','s','del','code','sup','sub','span','a','small'}
MATH_RX=re.compile(r'(\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?\$\$|\\begin\{(?:equation|align|gather|multline)\*?\}[\s\S]*?\\end\{(?:equation|align|gather|multline)\*?\})')
count=0

def key():
 global count;count+=1;return f'drbpt{count:09x}'
def span(text, marks=None):
 return {'_type':'span','_key':key(),'text':text,**({'marks':marks} if marks else {})}
def styleblock(text,style='normal',marks=None,extra=None):
 return {'_type':'block','_key':key(),'style':style,'markDefs':[], 'children':[span(text,marks)], **(extra or {})}

def inline_children(node,marks=(),defs=None):
 if isinstance(node,NavigableString):
  t=str(node);return [span(t,list(marks))] if t else []
 if not isinstance(node,Tag):return []
 m=list(marks)
 tag=node.name.lower()
 if tag in ('b','strong') or (tag=='span' and 'font-weight: 700' in node.get('style','')):m.append('strong')
 elif tag in ('i','em'):m.append('em')
 elif tag=='u':m.append('underline')
 elif tag in ('code',):m.append('code')
 elif tag in ('s','del'):m.append('strike-through')
 elif tag in ('sup',):m.append('sup')
 elif tag in ('sub',):m.append('sub')
 elif tag=='a' and node.get('href'):
  href=node.get('href','').strip()
  if href.startswith(('/','#','https://','http://','mailto:')):
   mk=key();defs.append({'_key':mk,'_type':'link','href':href});m.append(mk)
 if tag=='br':return [span('\n',m)]
 out=[]
 for child in node.children:out+=inline_children(child,tuple(dict.fromkeys(m)),defs)
 return out

def txtblock(node,style='normal',extra=None):
 defs=[];children=[]
 for child in node.children: children+=inline_children(child,(),defs)
 if not children or not ''.join(x['text'] for x in children).strip():return []
 return [{'_type':'block','_key':key(),'style':style,'markDefs':defs,'children':children,**(extra or {})}]

def extract_latex(s):
 s=s.strip()
 if s.startswith('\\[') and s.endswith('\\]'):return s[2:-2].strip(),'display'
 if s.startswith('\\(') and s.endswith('\\)'):return s[2:-2].strip(),'inline'
 if s.startswith('$$') and s.endswith('$$'):return s[2:-2].strip(),'display'
 return s,'display'

def convert(source, figures, coll, slug):
 known={f.get('key') for f in (figures or []) if isinstance(f,dict)}
 soup=BeautifulSoup(source,'html.parser'); out=[]; local=collections.Counter()
 def emit_image(img, caption=''):
  fk=img.get('data-emdash-figure-key','')
  if fk in known:
   out.append({'_type':'drbulja_figure','_key':key(),'figureKey':fk,'alt':img.get('alt',''),'caption':caption.strip()});local['figures']+=1
  else:
   local['missing_media']+=1
   issues.append(f'{coll}/{slug}: image lacking a valid CMS figure key: {img.get("alt","")[:70]}')
 def emit_table(t):
  rows=[]
  for tr in t.select('tr'):
   row=[]
   for cell in tr.find_all(['th','td'],recursive=False):
    row.append({'text':cell.get_text(' ',strip=True),'header':cell.name=='th','colspan':int(cell.get('colspan','1')) if str(cell.get('colspan','1')).isdigit() else 1})
   if row:rows.append(row)
  if rows:out.append({'_type':'drbulja_table','_key':key(),'rows':rows});local['tables']+=1
 def emit_text(s,style='normal',extra=None):
  if not s.strip():return
  parts=MATH_RX.split(s)
  for part in parts:
   if not part.strip():continue
   if MATH_RX.fullmatch(part):
    latex,display=extract_latex(part)
    out.append({'_type':'drbulja_equation','_key':key(),'latex':latex,'display':display});local['equations']+=1
   else:out.append(styleblock(unescape(part).strip(),style,extra=extra))
 def walk(parent,depth=0):
  if depth>35:return
  for node in parent.children:
   if isinstance(node,NavigableString):
    s=str(node)
    if s.strip():
     for chunk in re.split(r'\n\s*\n',s):emit_text(chunk)
    continue
   if not isinstance(node,Tag):continue
   name=node.name.lower()
   if name in ('script','style','iframe','form','noscript'):continue
   if node.get('class') and 'source-image-fallback' in node.get('class',[]):
    # Preserve source media only if no preceding usable illustration.
    continue
   if name=='div' and 'main-features' in node.get('class',[]):
    heading=node.find('h2',recursive=False)
    if heading:
     feature_items=[]
     for group in node.find_all('div',recursive=False):
      for cell in group.find_all('div',recursive=False):
       image=cell.find('img')
       content=cell.get_text(' ',strip=True)
       if not content:continue
       figure_key=image.get('data-emdash-figure-key','') if image else ''
       feature_items.append({'text':content,'figureKey':figure_key})
     if feature_items:
      out.append({'_type':'drbulja_features','_key':key(),'heading':heading.get_text(' ',strip=True),'items':feature_items})
      local['featureGroups']+=1
      continue
    # Some migrated WordPress rows wrap an inner Main features block.
    walk(node,depth+1);continue
   if name=='div' and 'resources' in node.get('class',[]):
    resources=[]
    for anchor in node.find_all('a',recursive=False):
     img=anchor.find('img')
     if not img:continue
     url=anchor.get('href','')
     if url.startswith('https://drbulja.com/'):
      url='/'+url.split('https://drbulja.com/',1)[1].lstrip('/')
     if not (url.startswith('/') and not url.startswith('//')):continue
     resources.append({'figureKey':img.get('data-emdash-figure-key',''),'label':img.get('alt',''),'href':url})
    if resources:
     out.append({'_type':'drbulja_resources','_key':key(),'items':resources})
     local['resourceGroups']+=1;continue
   if name=='figure':
    if 'converted-science' in node.get('class',[]):
     # Source scientific image is the verifiable fallback for a generated formula;
     # never claim an unverified conversion to LaTeX.
     equation=node.select_one('.drbulja-scientific-equation')
     if equation and MATH_RX.search(equation.get_text(' ',strip=True)):
      emit_text(equation.get_text(' ',strip=True));continue
     img=node.select_one('img[data-emdash-figure-key]')
     if img:emit_image(img,node.get_text(' ',strip=True));continue
    img=node.select_one('img[data-emdash-figure-key]')
    if img:emit_image(img,(node.select_one('figcaption') or {}).get_text(' ',strip=True) if node.select_one('figcaption') else '');continue
    walk(node,depth+1);continue
   if name=='img':emit_image(node);continue
   if name=='table':emit_table(node);continue
   if name in HEADINGS:
    # Don't rewrite strong / italic heading into plain text
    out.extend(txtblock(node,name));local['headings']+=1;continue
   if name in ('ul','ol'):
    kind='bullet' if name=='ul' else 'number'
    for li in node.find_all('li',recursive=False):
     out.extend(txtblock(li,'normal',{'listItem':kind,'level':1}));local['listItems']+=1
    continue
   if name in ('p','blockquote','pre'):
    raw=node.get_text('',strip=False)
    if MATH_RX.search(raw):
     emit_text(raw,'blockquote' if name=='blockquote' else 'normal')
    else:
     out.extend(txtblock(node,'blockquote' if name=='blockquote' else 'normal'))
    continue
   if name in ('br','hr'):continue
   if name in ('span','strong','em','b','i','a'):
    out.extend(txtblock(node));continue
   walk(node,depth+1)
 walk(soup)
 # Blank and malformed source may produce no blocks, but the archive HTML remains as rollback.
 return out,local
for c in J['collections']:
 if c['slug'] not in ('pages','posts','products','services'):continue
 fields=c['fields']
 if not any(f['slug']=='content' for f in fields):
  at=next((i+1 for i,f in enumerate(fields) if f['slug']=='content_html'),len(fields))
  fields.insert(at,{'slug':'content','label':'Content (Rich Text)','type':'portableText','searchable':True})
 for item in J['content'][c['slug']]:
  data=item.get('data') or {}; src=data.get('content_html') or ''
  if not src:continue
  blocks,local=convert(src,data.get('scientific_figures',[]),c['slug'],item.get('slug',item.get('id','?')))
  if blocks:data['content']=blocks
  report['converted']+=1
  report['blocks']+=len(blocks)
  report.update(local)
SEED.write_text(json.dumps(J,ensure_ascii=False,indent=2)+'\n')
(ROOT/'MIGRATION-PORTABLE-TEXT-REPORT.json').write_text(json.dumps({'counts':report,'warnings':issues},indent=2,ensure_ascii=False)+'\n')
print(dict(report),'warnings',len(issues))
