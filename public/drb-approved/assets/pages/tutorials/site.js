/* Server-side locale dictionary generated from the same source as the visible page. */
const drbUi=(english)=>{const root=document.querySelector('.drb-approved[data-ui-copy]');if(!root)return english;try{return (JSON.parse(root.dataset.uiCopy||'{}'))[english]||english}catch{return english}};
(() => {
'use strict';
const toggle=document.querySelector('.menu-toggle');
const nav=document.getElementById('site-nav');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
function setMenu(open){if(!toggle || !nav)return;nav.classList.toggle('open',open);toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?drbUi("Close navigation"):drbUi("Open navigation"));}
if(toggle&&nav){toggle.addEventListener('click',()=>setMenu(!nav.classList.contains('open')));nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));document.addEventListener('click',e=>{if(!nav.contains(e.target)&&!toggle.contains(e.target))setMenu(false)});}
const chapters=[...document.querySelectorAll('[data-chapter-nav]')];
if('IntersectionObserver' in window){const sections=[...document.querySelectorAll('.guide-row')];const observer=new IntersectionObserver(entries=>{const visible=entries.filter(x=>x.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(!visible)return;chapters.forEach(a=>a.classList.toggle('is-current',a.getAttribute('href')==='#'+visible.target.id));},{threshold:[0.1,0.2,0.4],rootMargin:'-14% 0px -51% 0px'});sections.forEach(s=>observer.observe(s));}
const dialog=document.getElementById('figure-dialog');const dialogImage=document.getElementById('dialog-img');const dialogCaption=document.getElementById('dialog-caption');const dialogSource=document.getElementById('dialog-source');const dialogError=document.querySelector('.dialog-img-error');let previousFocus=null;
function close(){if(!dialog || dialog.getAttribute('aria-hidden')==='true')return;dialog.setAttribute('aria-hidden','true');dialogImage.removeAttribute('src');dialogImage.alt='';document.body.style.overflow='';previousFocus?.focus();previousFocus=null;}
function open(button){if(!dialog)return;previousFocus=button;const src=button.dataset.image||'';const caption=button.dataset.caption||drbUi("Original technical figure");const source=button.dataset.source||'https://drbulja.com/tutorials/';dialogCaption.textContent=caption;dialogSource.href=source;dialogImage.alt=caption;dialogImage.src=src;dialogImage.hidden=false;dialogError.hidden=true;dialog.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';dialog.querySelector('.dialog-close').focus();}
document.querySelectorAll('.figure-zoom').forEach(button=>button.addEventListener('click',()=>open(button)));
document.querySelectorAll('[data-close-dialog]').forEach(el=>el.addEventListener('click',close));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(dialog.getAttribute('aria-hidden')==='false'){e.preventDefault();close()}else setMenu(false)}if(e.key==='Tab'&&dialog.getAttribute('aria-hidden')==='false'){const closeBtn=dialog.querySelector('.dialog-close');const sourceLink=dialogSource;const focus=[closeBtn,sourceLink];const ix=focus.indexOf(document.activeElement);if(e.shiftKey&&ix===0){e.preventDefault();sourceLink.focus()}else if(!e.shiftKey&&ix===1){e.preventDefault();closeBtn.focus()}}});
dialogImage.addEventListener('error',()=>{dialogImage.hidden=true;dialogError.hidden=false});
})();