/* Server-side locale dictionary generated from the same source as the visible page. */
const drbUi=(english)=>{const root=document.querySelector('.drb-approved[data-ui-copy]');if(!root)return english;try{return (JSON.parse(root.dataset.uiCopy||'{}'))[english]||english}catch{return english}};
'use strict';
// Workshop text and scientific figures are sourced from Dr Bulja's six original articles.
// Never synthesize replacement measurements or figures if a source image fails to load.
const sessions = Array.from(document.querySelectorAll('.session-tab')).map(tab => ({
  title: tab.dataset.workTitle || '',
  group: tab.querySelector('.session-tab-body small')?.textContent?.trim() || drbUi("WORKSHOP"),
  date: tab.dataset.workDate || '',
  description: tab.dataset.workDesc || '',
  url: tab.dataset.workUrl || '/workshops/',
  image: tab.dataset.workImage || '',
  caption: tab.dataset.workTitle || '',
  alt: tab.dataset.workTitle || drbUi("Original workshop image")
}));

const tabs = Array.from(document.querySelectorAll('.session-tab'));
const title = document.getElementById('stage-title');
const desc = document.getElementById('stage-description');
const eyebrow = document.getElementById('stage-eyebrow');
const dateEl = document.getElementById('stage-date');
const imageEl = document.getElementById('stage-image');
const captionEl = document.getElementById('stage-caption');
const stageLink = document.getElementById('stage-link');
const stageFigure = document.getElementById('stage-figure');
const unavailable = document.getElementById('stage-unavailable');
const unavailableLink = document.getElementById('unavailable-link');
const stagePanel = document.getElementById('session-view');
let activeIndex = 0;
let imageRequest = 0;
let lastTrigger = null;

function activateSession(index, keyboardFocus = false) {
  if (!Number.isInteger(index) || index < 0 || index >= sessions.length) return;
  activeIndex = index;
  const s = sessions[index];
  for (const [i, tab] of tabs.entries()) {
    const isActive = i === index;
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    if (isActive && keyboardFocus) tab.focus();
  }
  stagePanel.setAttribute('aria-labelledby', `session-tab-${index}`);
  title.textContent = s.title;
  desc.textContent = s.description;
  eyebrow.textContent = `${drbUi("SESSION")} ${String(index+1).padStart(2,'0')} / ${s.group}`;
  dateEl.textContent = s.date;
  captionEl.textContent = s.caption;
  stageLink.href = s.url;
  unavailableLink.href = s.url;
  unavailable.hidden = true;
  imageEl.hidden = false;
  stageFigure.classList.add('is-loading');
  const thisRequest = ++imageRequest;
  // Set the original image URL unchanged. Never replace with a synthetic image.
  imageEl.onload = () => {
    if (thisRequest !== imageRequest) return;
    imageEl.hidden = false;
    unavailable.hidden = true;
    stageFigure.classList.remove('is-loading');
  };
  imageEl.onerror = () => {
    if (thisRequest !== imageRequest) return;
    imageEl.hidden = true;
    unavailable.hidden = false;
    stageFigure.classList.remove('is-loading');
  };
  imageEl.alt = s.alt;
  if(!s.image){imageEl.removeAttribute('src');imageEl.hidden=true;unavailable.hidden=false;stageFigure.classList.remove('is-loading');return;}
  imageEl.src = s.image;
  if (imageEl.complete) {
    if (imageEl.naturalWidth > 0) imageEl.onload();
    else imageEl.onerror();
  }
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => activateSession(i));
  tab.addEventListener('keydown', (event) => {
    let next = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (i + 1) % tabs.length;
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== null) { event.preventDefault(); activateSession(next, true); }
  });
});

const mobileNavButton = document.getElementById('menu-toggle');
const mobileNav = document.getElementById('main-nav');
const closeMenu = () => {mobileNav.classList.remove('is-open');mobileNavButton.setAttribute('aria-expanded','false');mobileNavButton.setAttribute('aria-label',drbUi("Open navigation"));};
mobileNavButton.addEventListener('click', () => {
  const opening = !mobileNav.classList.contains('is-open');
  mobileNav.classList.toggle('is-open', opening);
  mobileNavButton.setAttribute('aria-expanded', String(opening));
  mobileNavButton.setAttribute('aria-label', opening ? drbUi("Close navigation") : drbUi("Open navigation"));
});
mobileNav.addEventListener('click', event => {if(event.target.closest('a')) closeMenu();});
document.addEventListener('keydown', event => {if(event.key === 'Escape') closeMenu();});
window.addEventListener('resize', () => {if(window.innerWidth > 1060) closeMenu();});

// Image viewer opens originals at their source resolution, with caption + zoom controls.
const dialog = document.getElementById('figure-dialog');
const dialogImage = document.getElementById('dialog-image');
const dialogCaption = document.getElementById('dialog-caption');
const dialogViewport = document.querySelector('.dialog-image-viewport');
let zoom = 1;
function setZoom(value) {zoom = Math.max(.5, Math.min(3, value));dialogImage.style.transform = `scale(${zoom})`;document.getElementById('zoom-reset').textContent = `${Math.round(zoom*100)}%`; dialogViewport.classList.toggle('is-zoomed',zoom>1);}
function openViewer(url,caption,alt,trigger) {
  if (!url || typeof dialog.showModal !== 'function') return;
  lastTrigger = trigger;
  dialogImage.src = url;
  dialogImage.alt = alt || drbUi("Original scientific figure");
  dialogCaption.textContent = caption || drbUi("Original figure from Dr Bulja");
  setZoom(1);
  dialog.showModal();
  document.getElementById('dialog-close').focus();
}
document.querySelector('.figure-expand')?.addEventListener('click', event => {
  if (!unavailable?.hidden) return;
  const s = sessions[activeIndex];
  openViewer(s.image,s.caption,s.alt,event.currentTarget);
});
document.querySelectorAll('.process-image').forEach(button => {
  const contained = button.querySelector('img');
  const handleOriginalUnavailable = () => {
    button.classList.add('source-unavailable');
    button.setAttribute('aria-label',drbUi("Open original article to inspect its scientific figures"));
    button.setAttribute('title',drbUi("Original image did not load; open the source article"));
    if(!button.querySelector('.source-unavailable-message')) {
      const note=document.createElement('span');
      note.className='source-unavailable-message';
      note.textContent=drbUi("Original figure unavailable in this preview · Open source article ↗");
      button.appendChild(note);
    }
  };
  contained?.addEventListener('error',handleOriginalUnavailable);
  if(contained?.complete && !contained.naturalWidth) handleOriginalUnavailable();
  button.addEventListener('click', () => {
    if(button.tagName==='A') return;
    if(button.classList.contains('source-unavailable')) {
      window.open(button.closest('a')?.href || '/workshops/','_blank','noopener');
      return;
    }
    openViewer(contained?.currentSrc||contained?.src, contained?.alt,contained?.alt || '',button);
  });
});
document.getElementById('dialog-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click', event => {if (event.target === dialog) dialog.close();});
dialog.addEventListener('close', () => {dialogImage.removeAttribute('src');if(lastTrigger) lastTrigger.focus();});
document.getElementById('zoom-in').addEventListener('click',()=>setZoom(zoom+.25));
document.getElementById('zoom-out').addEventListener('click',()=>setZoom(zoom-.25));
document.getElementById('zoom-reset').addEventListener('click',()=>setZoom(1));
document.getElementById('year').textContent = new Date().getFullYear();
// Enforce fallback for initial image if it fails before the first interaction.
imageEl.addEventListener('error',()=>{if(activeIndex === 0 && !imageEl.naturalWidth) {imageEl.hidden=true;unavailable.hidden=false;stageFigure.classList.remove('is-loading');}});
if (imageEl.complete && !imageEl.naturalWidth) {imageEl.hidden=true;unavailable.hidden=false;}
