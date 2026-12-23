/* Server-side locale dictionary generated from the same source as the visible page. */
const drbUi=(english)=>{const root=document.querySelector('.drb-approved[data-ui-copy]');if(!root)return english;try{return (JSON.parse(root.dataset.uiCopy||'{}'))[english]||english}catch{return english}};
(() => {
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('#site-nav');
  if(toggle && nav){
    const close = () => {nav.classList.remove('is-open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label',drbUi("Open navigation"));};
    toggle.addEventListener('click', () => {const opened = toggle.getAttribute('aria-expanded') === 'true';if(opened){close();} else{nav.classList.add('is-open');toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label',drbUi("Close navigation"));}});
    nav.addEventListener('click', e => {if(e.target.closest('a')) close();});
    document.addEventListener('keydown', e=>{if(e.key==='Escape' && toggle.getAttribute('aria-expanded') === 'true'){close();toggle.focus();}});
    document.addEventListener('pointerdown',e=>{if(nav.classList.contains('is-open') && !e.target.closest('.site-header'))close();});
    window.addEventListener('resize',()=>{if(window.innerWidth>1040)close();});
  }
  document.querySelectorAll('img[data-source-image]').forEach(img => {
    const showFallback = () => img.closest('.entry-figure')?.classList.add('figure-error');
    img.addEventListener('error', showFallback);
    if(img.complete && img.naturalWidth===0)showFallback();
  });
})();
