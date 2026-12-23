(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const homeLabels = $('.drb-approved-homepage')?.dataset || {};
  const localized = (key, fallback) => homeLabels[key] || fallback;

  // Navigation: a compact, accessible menu that closes on Escape or breakpoint change.
  const mobileToggle = $('#mobile-toggle');
  const mobileNav = $('#mobile-nav');
  function setMenu(open) {
    if (!mobileToggle || !mobileNav) return;
    mobileNav.hidden = !open;
    mobileToggle.setAttribute('aria-expanded', String(open));
    mobileToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  mobileToggle?.addEventListener('click', () => setMenu(mobileNav.hidden));
  $$('#mobile-nav a').forEach(link => link.addEventListener('click', () => setMenu(false)));
  window.addEventListener('resize', () => { if (window.innerWidth > 1180) setMenu(false); }, {passive:true});
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  // A restrained progress line, never used as fictitious research data.
  const meter = $('#reading-bar');
  let meterScheduled = false;
  function updateMeter() {
    const available = document.documentElement.scrollHeight - innerHeight;
    const percent = available > 0 ? Math.max(0, Math.min(100, (scrollY / available) * 100)) : 0;
    if (meter) meter.style.width = percent.toFixed(2) + '%';
    meterScheduled = false;
  }
  window.addEventListener('scroll', () => { if (!meterScheduled) { meterScheduled = true; requestAnimationFrame(updateMeter); } }, {passive:true});
  window.addEventListener('resize', updateMeter, {passive:true});
  updateMeter();

  // Always display the actual original file first. The mirror endpoints are only
  // transport fallbacks for that exact file: no creative or AI figure generation.
  const figureLoadVersions = new WeakMap();
  const sourcePhotos = new Map();
  function imageEndpoints(url) {
    if (/^assets\//.test(url)) return [url];
    try {
      const u = new URL(url, location.href);
      if (u.hostname === 'drbulja.com' && u.pathname.startsWith('/wp-content/uploads/')) {
        const path = u.pathname;
        return [url,
          'https://i0.wp.com/drbulja.com' + path,
          'https://images.weserv.nl/?url=' + encodeURIComponent('drbulja.com' + path)
        ];
      }
    } catch (_) {}
    return [url];
  }
  function displaySourceFigure(img, frame, url, alt) {
    if (!img || !frame) return;
    const token = (figureLoadVersions.get(img) || 0) + 1;
    // Keep the figure slot recoverable when the first article/product has no
    // cover. A later selection can now reuse the same <img> element.
    if (!url) {
      figureLoadVersions.set(img, token);
      frame.classList.remove('is-loaded');
      frame.classList.add('image-unavailable');
      img.removeAttribute('src');
      return;
    }
    figureLoadVersions.set(img, token);
    frame.classList.remove('image-unavailable');
    frame.classList.remove('is-loaded');
    img.alt = alt || img.alt;
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.loading = 'eager';
    const links = imageEndpoints(url);
    let attemptIndex = 0, watchdog;
    function tryNext() {
      if (figureLoadVersions.get(img) !== token) return;
      clearTimeout(watchdog);
      if (attemptIndex >= links.length) {
        frame.classList.add('image-unavailable');
        return;
      }
      const candidate = links[attemptIndex++];
      img.onload = () => {
        if (figureLoadVersions.get(img) !== token) return;
        clearTimeout(watchdog);
        if (img.naturalWidth > 0) frame.classList.add('is-loaded');
        else tryNext();
      };
      img.onerror = () => { if (figureLoadVersions.get(img) === token) tryNext(); };
      img.src = candidate;
      if (img.complete && img.naturalWidth > 0) { clearTimeout(watchdog);frame.classList.add('is-loaded'); return; }
      watchdog = setTimeout(() => {
        if (figureLoadVersions.get(img) === token && !frame.classList.contains('is-loaded')) tryNext();
      }, attemptIndex === 1 ? 4500 : 3500);
    }
    tryNext();
  }
  $$('img[data-original-figure], .knowledge-image img').forEach(img => {
    const frame = img.closest('.patent-figure-frame, .knowledge-image');
    if (frame) displaySourceFigure(img, frame, img.getAttribute('src'), img.alt);
  });

  // 02 — Scientific Scroll Story: both explicit selection and restrained scroll interaction.
  const stories = $$('.story-entry').map(entry => ({
    image: entry.dataset.image || '',
    alt: entry.querySelector('.story-head')?.textContent?.trim() || localized('scientificFigureAlt', 'Original research figure'),
    title: entry.querySelector('.story-head')?.textContent?.trim() || '',
    href: entry.dataset.href || localized('researchHref', '/researches/')
  }));
  const storyEntries = $$('.story-entry');
  const storyStage = $('#story-stage');
  const storyFrame = $('.scientific-figure-container');
  const storyImage = $('#story-image');
  let currentStory = -1;
  let lastStoryManualScroll = -10000;
  let storyTransitionTimeout;
  function selectStory(index, initiatedByUser = false) {
    const count = stories.length;
    if (!count) return;
    const i = (index + count) % count;
    if (i === currentStory) return;
    currentStory = i;
    if (initiatedByUser) lastStoryManualScroll = window.scrollY;
    storyEntries.forEach((entry, n) => {
      const selected = n === i;
      entry.classList.toggle('is-selected', selected);
      entry.setAttribute('aria-pressed', String(selected));
    });
    const data = stories[i];
    if (storyStage) storyStage.classList.add('is-switching');
    clearTimeout(storyTransitionTimeout);
    storyTransitionTimeout = setTimeout(() => storyStage?.classList.remove('is-switching'), reduceMotion ? 0 : 190);
    displaySourceFigure(storyImage, storyFrame, data.image, data.alt);
    if ($('#story-count')) $('#story-count').textContent = localized('figurePrefix', 'FIG.') + ' ' + String(i + 1).padStart(2, '0') + ' / ' + String(stories.length).padStart(2, '0');
    if ($('#story-selected-title')) $('#story-selected-title').textContent = data.title;
  }
  storyEntries.forEach(entry => entry.addEventListener('click', () => {
    selectStory(Number(entry.dataset.story), true);
    if (window.innerWidth <= 900 && storyStage) storyStage.scrollIntoView({behavior: reduceMotion ? 'auto' : 'smooth', block: 'center'});
  }));
  $('#story-prev')?.addEventListener('click', () => selectStory(currentStory - 1, true));
  $('#story-next')?.addEventListener('click', () => selectStory(currentStory + 1, true));
  if(stories.length) selectStory(0);
  // Editorial title-only research rows change figure only on explicit selection.
  // This avoids unintended selection changes while the visitor scrolls.

  // 04 — Product choice: images and scientific specifications always update as one unit.
  const devices = $$('.device-choice').map(choice => ({
    eyebrow: localized('deviceEyebrow', 'ORIGINAL ENGINEERING RECORD'),
    name: choice.dataset.title || choice.textContent.trim(),
    summary: choice.dataset.description || choice.dataset.title || '',
    specs: [],
    image: choice.dataset.image || '',
    alt: choice.dataset.title || localized('deviceOriginalAlt', 'Original engineering figure'),
    href: choice.dataset.href || localized('productsHref', '/products/'),
    short: choice.dataset.title || ''
  }));
  const deviceImage = $('#device-image');
  const deviceFrame = $('.device-image-shell');
  const deviceDisplay = $('#device-display');
  const choices = $$('.device-choice');
  let activeDevice = -1;
  let signalTimeout;
  function selectDevice(index) {
    if (!devices.length) return;
    const i = (index + devices.length) % devices.length;
    if (i === activeDevice) return;
    activeDevice = i;
    const d = devices[i];
    if ($('#device-eyebrow')) $('#device-eyebrow').textContent = d.eyebrow;
    if ($('#device-name')) $('#device-name').textContent = d.name;
    if ($('#device-summary')) $('#device-summary').textContent = d.summary;
    if ($('#device-id')) $('#device-id').textContent = localized('productPrefix', 'PRODUCT') + ' ' + String(i + 1).padStart(2, '0') + ' / ' + String(devices.length).padStart(2,'0');
    if ($('#device-specs')) $('#device-specs').replaceChildren(...d.specs.map(spec => {
      const div = document.createElement('div'), strong = document.createElement('strong'), small = document.createElement('small');
      strong.textContent = spec[0]; small.textContent = spec[1]; div.append(strong, small); return div;
    }));
    if ($('#device-link')) $('#device-link').href = d.href;
    if ($('#device-fallback-title')) $('#device-fallback-title').textContent = d.short;
    if ($('#device-fallback-link')) $('#device-fallback-link').href = d.href;
    displaySourceFigure(deviceImage, deviceFrame, d.image, d.alt);
    choices.forEach((choice, n) => {
      choice.classList.toggle('is-selected', n === i);
      choice.setAttribute('aria-pressed', String(n === i));
    });
    if (!reduceMotion && deviceDisplay) {
      deviceDisplay.classList.remove('is-animating');
      void deviceDisplay.offsetWidth;
      deviceDisplay.classList.add('is-animating');
      clearTimeout(signalTimeout);
      signalTimeout = setTimeout(() => deviceDisplay.classList.remove('is-animating'), 700);
    }
  }
  choices.forEach(choice => choice.addEventListener('click', () => selectDevice(Number(choice.dataset.device))));
  if(devices.length) selectDevice(0);

  // Patent lightbox uses the original source image; Escape and click outside close it.
  const patentDialog = $('#patent-dialog');
  $('#open-patent-figure')?.addEventListener('click', () => patentDialog?.showModal());
  $('#close-patent-figure')?.addEventListener('click', () => patentDialog?.close());
  patentDialog?.addEventListener('click', event => { if (event.target === patentDialog) patentDialog.close(); });

  // Search only demonstrably existing content and routes; never offer fictional pages.
  const searchEntries = Array.from(new Map(
    $$('a[href]', $('.drb-approved') || document)
      .filter(a => a.href && a.textContent.trim() && !a.href.startsWith('mailto:'))
      .map(a => [a.href, {title:a.textContent.trim(), href:a.href}])
  ).values());
  const searchDialog = $('#search-dialog');
  const searchInput = $('#site-search');
  const results = $('#search-results');
  let opener = null;
  function renderSearch() {
    if (!results || !searchInput) return;
    const term = searchInput.value.trim().toLocaleLowerCase();
    const matched = searchEntries.filter(e => e.title.toLocaleLowerCase().includes(term)).slice(0, 8);
    results.replaceChildren();
    if (!matched.length) { const p = document.createElement('p'); p.textContent = localized('searchEmpty', 'No matching featured content. Try RF, filter or patent.'); results.append(p); return; }
    matched.forEach(row => {
      const a = document.createElement('a'); a.href = row.href;
      const span = document.createElement('span'); span.textContent = '↗';
      a.append(document.createTextNode(row.title), span);
      results.append(a);
    });
  }
  $('#open-search')?.addEventListener('click', event => { opener = event.currentTarget; searchDialog?.showModal(); if (searchInput) {searchInput.value='';renderSearch();searchInput.focus();} });
  searchInput?.addEventListener('input', renderSearch);
  searchDialog?.addEventListener('close', () => opener?.focus());
  searchDialog?.addEventListener('click', event => { if (event.target === searchDialog) searchDialog.close(); });

  // No backend exists in this static demo. Both forms transparently hand off to the
  // user's email client. We never display a fake "message sent" / "subscribed" state.
  const contactForm = $('#contact-form');
  contactForm?.addEventListener('submit', e => {
    e.preventDefault();
    if (!contactForm.checkValidity()) {contactForm.reportValidity(); return;}
    const name = $('#name').value.trim();
    const phone = $('#phone').value.trim();
    const email = $('#email').value.trim();
    const message = $('#message').value.trim();
    const consent = $('#consent').checked ? 'Yes' : 'No';
    const body = `Name: ${name}\nPhone: ${phone || 'Not provided'}\nEmail: ${email}\nEmail notification opt-in: ${consent}\n\nMessage:\n${message}`;
    const subject = `RF engineering inquiry from ${name}`;
    const note = $('#contact-note');
    if (note) note.textContent = 'Your email app will open with a prepared message. Please send it to complete your inquiry.';
    window.location.href = 'mailto:contact@drbulja.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  });
  const newsletterForm = $('#newsletter-form');
  newsletterForm?.addEventListener('submit', e => {
    e.preventDefault();
    if (!newsletterForm.checkValidity()) {newsletterForm.reportValidity(); return;}
    const addr = $('#newsletter-email').value.trim();
    const note = $('#newsletter-note');
    if (note) note.textContent = 'Your email app will open. Send the prepared request to ask about updates; this is not an automatic subscription.';
    window.location.href = 'mailto:contact@drbulja.com?subject=' + encodeURIComponent('Scientific journal email updates request') + '&body=' + encodeURIComponent('Please advise on email updates for this address: ' + addr);
  });
})();
