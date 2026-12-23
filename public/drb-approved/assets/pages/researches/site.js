/* Server-side locale dictionary generated from the same source as the visible page. */
const drbUi=(english)=>{const root=document.querySelector('.drb-approved[data-ui-copy]');if(!root)return english;try{return (JSON.parse(root.dataset.uiCopy||'{}'))[english]||english}catch{return english}};
(() => {
'use strict';
const $ = id => document.getElementById(id);
const grid = $('researchGrid');if(!grid)return;
const all = Array.from(grid.querySelectorAll('.research-card'));
const filters=$('topicFilters'),search=$('researchSearch'), sort=$('sortSelect');
const summary=$('resultSummary'),pageSummary=$('pageSummary'),pageButtons=$('pageButtons'),empty=$('emptyState');
const reset=$('resetFilters');const pageSize=9;let page=1,topic='All',mode='grid';
const norm=s=>String(s||'').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const menu=$('mainNav'),toggle=$('menuToggle');
function closeMenu(){menu?.classList.remove('open');toggle?.setAttribute('aria-expanded','false');}
toggle?.addEventListener('click',()=>{const on=menu?.classList.toggle('open');toggle.setAttribute('aria-expanded',String(!!on));});
menu?.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function render(){
 const q=norm(search?.value.trim()||'');
 let rows=all.filter(card=>(topic==='All'||card.dataset.topic===topic)&&(!q||norm(card.dataset.title+' '+card.textContent).includes(q)));
 const modeSort=sort?.value||'newest';
 rows.sort((a,b)=>modeSort==='title'?(a.dataset.title||'').localeCompare(b.dataset.title||''):modeSort==='oldest'?(a.dataset.date||'').localeCompare(b.dataset.date||''):(b.dataset.date||'').localeCompare(a.dataset.date||''));
 const pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,pages);
 const visible=rows.slice((page-1)*pageSize,page*pageSize);
 all.forEach(card=>card.hidden=true);visible.forEach(card=>{card.hidden=false;grid.append(card);});
 grid.classList.toggle('list-view',mode==='list');grid.hidden=!rows.length;
 if(empty)empty.hidden=!!rows.length;
 if(summary)summary.textContent=`${rows.length} ${drbUi("research")} ${drbUi(rows.length===1?"record":"records")} ${drbUi("in the research archive")}`;
 if(pageSummary)pageSummary.textContent=rows.length?`${(page-1)*pageSize+1}–${Math.min(page*pageSize,rows.length)} / ${rows.length}`:drbUi("No records");
 if(reset)reset.hidden=!q&&topic==='All'&&modeSort==='newest';
 if(pageButtons){pageButtons.replaceChildren();for(let i=1;i<=pages;i++){
   const b=document.createElement('button');b.type='button';b.textContent=String(i);b.dataset.page=String(i);
   if(i===page){b.className='active';b.setAttribute('aria-current','page');}
   b.addEventListener('click',()=>{page=i;render();$('archive-heading')?.scrollIntoView({behavior:reduce?'auto':'smooth'});});pageButtons.append(b);
 }}
}
filters?.addEventListener('click',e=>{const b=e.target.closest('button[data-topic]');if(!b)return;topic=b.dataset.topic;page=1;
 filters.querySelectorAll('button').forEach(btn=>{const yes=btn===b;btn.classList.toggle('active',yes);btn.setAttribute('aria-pressed',String(yes));});render();});
search?.addEventListener('input',()=>{page=1;render();});sort?.addEventListener('change',()=>{page=1;render();});
for(const m of ['grid','list'])$(m+'View')?.addEventListener('click',()=>{mode=m;for(const n of ['grid','list']){$(n+'View')?.classList.toggle('active',n===m);$(n+'View')?.setAttribute('aria-pressed',String(n===m));}render();});
function clear(){topic='All';page=1;if(search)search.value='';if(sort)sort.value='newest';filters?.querySelectorAll('button').forEach(b=>{const yes=b.dataset.topic==='All';b.classList.toggle('active',yes);b.setAttribute('aria-pressed',String(yes));});render();}
reset?.addEventListener('click',clear);$('emptyReset')?.addEventListener('click',clear);
$('headSearch')?.addEventListener('click',()=>{$('archive')?.scrollIntoView({behavior:reduce?'auto':'smooth'});search?.focus({preventScroll:true});});
const modal=$('figureLightbox'),image=$('lightboxImage'),label=$('lightboxTitle'),source=$('lightboxOriginal');let opener,zoom=1;
function setZoom(v){zoom=Math.max(.5,Math.min(2.5,v));if(image)image.style.transform=`scale(${zoom})`;if($('zoomAmount'))$('zoomAmount').textContent=Math.round(zoom*100)+'%';}
grid.addEventListener('click',e=>{const b=e.target.closest('[data-figure]');if(!b||!modal)return;opener=b;const url=b.dataset.figure;if(!url)return;image.src=url;label.textContent=b.dataset.figureTitle||'';source.href=b.dataset.figureSource||'/researches/';setZoom(1);modal.classList.add('open');modal.setAttribute('aria-hidden','false');$('lightboxClose')?.focus();});
function close(){modal?.classList.remove('open');modal?.setAttribute('aria-hidden','true');image?.removeAttribute('src');opener?.focus();}
$('lightboxClose')?.addEventListener('click',close);modal?.addEventListener('click',e=>{if(e.target===modal)close();});$('zoomIn')?.addEventListener('click',()=>setZoom(zoom+.25));$('zoomOut')?.addEventListener('click',()=>setZoom(zoom-.25));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();closeMenu();}});
const track=$('readingTrack');window.addEventListener('scroll',()=>{if(!track)return;const max=document.documentElement.scrollHeight-innerHeight;track.style.width=(max>0?100*scrollY/max:0)+'%';},{passive:true});
render();
})();
