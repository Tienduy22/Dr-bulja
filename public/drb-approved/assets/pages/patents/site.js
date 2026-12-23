/* Server-side locale dictionary generated from the same source as the visible page. */
const drbUi=(english)=>{const root=document.querySelector('.drb-approved[data-ui-copy]');if(!root)return english;try{return (JSON.parse(root.dataset.uiCopy||'{}'))[english]||english}catch{return english}};
'use strict';
// Filter all published patent records supplied by the approved archive route.
const nav=document.getElementById('main-nav');
const toggle=document.getElementById('menu-toggle');
function closeMenu(){if(!nav||!toggle)return;nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label',drbUi("Open navigation"))}
if(nav&&toggle){
 toggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?drbUi("Close navigation"):drbUi("Open navigation"))});
 nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));
}
window.addEventListener('resize',()=>{if(innerWidth>1060)closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});

const allEntries=[...document.querySelectorAll('.patent-entry')];
const yearGroups=[...document.querySelectorAll('.year-group')];
const yearButtons=[...document.querySelectorAll('[data-year-filter]')];
const statusButtons=[...document.querySelectorAll('[data-status-filter]')];
const searchInput=document.getElementById('patent-search');
const clearFilters=document.getElementById('clear-filters');
const results=document.getElementById('result-count');
const emptyState=document.getElementById('empty-state');
const moreButton=document.getElementById('show-more');
const state={search:'',year:'all',status:'all',limit:8};
function normalize(s){return(s||'').toLocaleLowerCase('en').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()}
function update(){
 const filtered=allEntries.filter(entry=>
  (state.status==='all'||entry.dataset.status===state.status)&&
  (state.year==='all'||entry.dataset.year===state.year)&&
  (!state.search||normalize(entry.dataset.search).includes(state.search))
 );
 const activeFilter=state.status!=='all'||state.year!=='all'||!!state.search;
 const cap=activeFilter?Infinity:state.limit;
 const visible=new Set(filtered.slice(0,cap));
 allEntries.forEach(entry=>{
  entry.hidden=!visible.has(entry);
  if(entry.hidden&&entry.open)entry.open=false;
 });
 yearGroups.forEach(group=>{group.hidden=![...group.querySelectorAll('.patent-entry')].some(entry=>!entry.hidden)});
 results.textContent=`${drbUi("Showing")} ${visible.size} ${drbUi("of")} ${filtered.length} ${drbUi("matching patent records")}`;
 emptyState.hidden=filtered.length!==0;
 moreButton.hidden=activeFilter||visible.size>=filtered.length;
 yearButtons.forEach(b=>{const selected=b.dataset.yearFilter===state.year;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))});
 statusButtons.forEach(b=>{const selected=b.dataset.statusFilter===state.status;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected))});
}
searchInput.addEventListener('input',e=>{state.search=normalize(e.target.value);state.limit=8;update()});
statusButtons.forEach(b=>b.addEventListener('click',()=>{state.status=b.dataset.statusFilter;state.limit=8;update()}));
yearButtons.forEach(b=>b.addEventListener('click',()=>{state.year=b.dataset.yearFilter;state.limit=8;update()}));
moreButton.addEventListener('click',()=>{state.limit+=8;update()});
clearFilters.addEventListener('click',()=>{state.search='';state.status='all';state.year='all';state.limit=8;searchInput.value='';update()});
// Keep only one dossier open. Load real figure URLs only on demand.
function prepareFigure(entry){
 const img=entry.querySelector('.figure-button img');
 if(!img||img.src)return;
 img.onerror=()=>{const mat=img.closest('.figure-mat');const button=mat.querySelector('.figure-button');button.hidden=true;mat.querySelector('.figure-error').hidden=false};
 if(img.dataset.src)img.src=img.dataset.src;
}
allEntries.forEach(entry=>entry.addEventListener('toggle',()=>{
 if(entry.open){allEntries.forEach(other=>{if(other!==entry&&other.open)other.open=false});prepareFigure(entry)}
}));
update();
allEntries.filter(e=>e.open).forEach(prepareFigure);
// Original figure modal with zoom and keyboard close.
const dialog=document.getElementById('figure-dialog');
const modalImg=document.getElementById('dialog-image');
const modalCaption=document.getElementById('dialog-caption');
let lastTrigger=null,zoom=1;
function changeZoom(v){zoom=Math.max(.5,Math.min(2.5,v));modalImg.style.transform=`scale(${zoom})`;document.getElementById('zoom-level').textContent=Math.round(zoom*100)+'%'}
document.querySelectorAll('.figure-button').forEach(button=>button.addEventListener('click',()=>{
 if(typeof dialog.showModal!=='function')return;
 lastTrigger=button;
 modalImg.src=button.dataset.src;
 modalImg.alt=button.dataset.alt||drbUi("Original patent figure");
 modalCaption.textContent=button.dataset.alt||drbUi("Original patent figure");
 changeZoom(1);dialog.showModal();document.getElementById('dialog-close').focus();
}));
document.getElementById('dialog-close').addEventListener('click',()=>dialog.close());
document.getElementById('zoom-in').addEventListener('click',()=>changeZoom(zoom+.25));
document.getElementById('zoom-out').addEventListener('click',()=>changeZoom(zoom-.25));
document.getElementById('zoom-reset').addEventListener('click',()=>changeZoom(1));
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>{modalImg.src='';lastTrigger?.focus()});
