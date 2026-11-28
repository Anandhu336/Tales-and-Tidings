/* Tales & Tidings app: decides what to show.
     ?p=ID         -> a published page (what visitors see)
     ?preview=1    -> the live preview inside the builder
     otherwise     -> the builder (home, editor, publish)                                           */
(function () {
  'use strict';
  const KS = window.KS, u = KS.util, el = u.el, $ = u.$, B = KS.backend;
  const IDS = ['garden', 'quest', 'ask-date', 'ask-sorry', 'birthday', 'wedding', 'wedding-hindu', 'wedding-muslim', 'wedding-christian', 'wedding-modern', 'celestial'];
  const stage = () => $('#stage'), app = () => $('#app');
  let current = null; // the template currently on screen

  function unmount() {
    if (current) { try { current.ctl && current.ctl.destroy(); } catch (_) {} current.music.destroy(); current = null; }
    stage().textContent = ''; stage().className = ''; stage().style.cssText = '';
  }
  async function mountPage(page, opts) {
    const T = await KS.loadTemplate(page.t);
    unmount();
    const music = KS.createMusic(opts.preview ? null : page.m);
    const ctx = { preview: !!opts.preview, music, start: () => music.start() };
    const data = page.d || {};
    document.title = (T.title ? T.title(data) : '') || 'Tales & Tidings';
    current = { music, ctl: T.mount(stage(), data, ctx) };
    if (!opts.preview) music.autoplay();
  }

  /* ---------------- visitor view ---------------- */
  async function viewer(id) {
    stage().append(el('div', { class: 'center' }, 'Opening…'));
    let page = null;
    try {
      if (!B.configured()) throw new Error('setup');
      page = await B.getPage(id);
    } catch (e) {
      stage().textContent = '';
      return stage().append(el('div', { class: 'center' }, e.message === 'setup' ? 'This site is not connected to its database yet.' : 'We could not open this page. Please check your connection and try again.'));
    }
    // not live yet (or taken offline): the maker and the admin still see it, with a note; guests see why it does not open
    let note = '';
    if (page && page._status) {
      const status = page._status, rec = B.myPages().find(p => p.id === id);
      let mine = null;
      try { mine = await B.getMyPage(id, rec ? rec.key : ''); } catch (_) {}
      if (!mine) mine = await B.adminGetPage(id);
      if (mine && mine.page) { page = mine.page; note = status; }
      else {
        stage().textContent = '';
        return stage().append(el('div', { class: 'center' }, status === 'off'
          ? 'This page is not available right now.'
          : 'This invitation is not published yet. Please check back soon, or ask the person who sent you the link.'));
      }
    }
    if (!page || !page.t) { stage().textContent = ''; return stage().append(el('div', { class: 'center' }, 'This page could not be found. The link may be wrong or the page may have been removed.')); }
    try { await mountPage(page, { preview: false }); } catch (e) { stage().textContent = ''; return stage().append(el('div', { class: 'center' }, 'Sorry, this page could not be shown.')); }
    if (note) document.body.append(el('div', { class: 'pv-note', role: 'status' },
      el('span', {}, note === 'off' ? 'Offline: guests cannot open this link right now.' : 'Preview: not published yet. Guests cannot open this link until it is published.'),
      el('button', { type: 'button', 'aria-label': 'Hide this note', onclick: e => e.currentTarget.parentNode.remove() }, '×')));
  }

  /* ---------------- live preview (inside the builder) ---------------- */
  function previewMode() {
    let last = null; // the latest render message: data, and which builder tools are on
    addEventListener('message', async e => {
      const m = e.data; if (e.source !== parent || !m) return;
      if (m.type === 'ks-show') return showPage(m.page);
      if (m.type !== 'ks-render') return;
      const y = scrollY;
      finishEdit(true);
      try { await mountPage({ t: m.t, d: m.d, m: m.m }, { preview: !m.live }); if (!m.live) scrollTo(0, y); } catch (_) {}
      last = m.live ? null : m;
      markTools();
    });
    parent.postMessage({ type: 'ks-ready' }, '*');

    /* builder tools inside the preview: tap a page to find its settings, tap words to type new ones */
    document.head.append(el('style', {}, `
      .ks-jump [data-ks-page],.ks-jump [data-ks-say]{cursor:pointer}
      .ks-jump [data-ks-page]:hover{outline:2px dashed rgba(180,71,95,.45);outline-offset:-4px;border-radius:14px}
      .ks-tap [data-ks-edit]{cursor:text;border-radius:6px;transition:box-shadow .15s}
      .ks-tap [data-ks-edit]:hover{box-shadow:0 0 0 2px rgba(180,71,95,.6)}
      [data-ks-edit].ks-hide{visibility:hidden}
      .ks-flash{animation:ksflash 1.4s ease}
      @keyframes ksflash{30%{box-shadow:inset 0 0 0 4px rgba(180,71,95,.55)}}
      .ks-inbox{position:absolute;z-index:9999;box-sizing:border-box;margin:0;border:0;outline:2px solid #b4475f;outline-offset:2px;border-radius:8px;background:rgba(255,255,255,.96);
        resize:none;overflow:hidden;padding:2px 4px;box-shadow:0 10px 30px rgba(0,0,0,.2);min-width:140px}
      .ks-inbox::placeholder{color:#999}`));
    const get = (o, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), o);
    const norm = t => String(t || '').replace(/\s+/g, ' ').trim();
    function markTools() {
      const root = stage(), t = last && last.tools;
      root.classList.toggle('ks-jump', !!(t && t.jump)); root.classList.toggle('ks-tap', !!(t && (t.inline || t.jump)));
      if (!t || !(t.inline || t.jump)) return;
      // what the guide says, on each page
      root.querySelectorAll('.k-bub>span').forEach(sp => { const h = sp.closest('[data-ks-say],[data-ks-page]'); if (h) sp.dataset.ksEdit = 'say:' + (h.dataset.ksSay || h.dataset.ksPage); });
      // designs without marks: find words on the page that match a text box in the form
      if (![...root.querySelectorAll('[data-ks-edit]')].some(n => !n.closest('.k-bub'))) {
        const leaves = [...root.querySelectorAll('h1,h2,h3,h4,h5,p,span,b,strong,em,i,small,blockquote,figcaption,li,div,a,button,time,label,td')]
          .filter(n => n.childElementCount === [...n.children].filter(c => c.tagName === 'BR').length && norm(n.textContent));
        (t.fields || []).forEach(([path, v]) => {
          const want = norm(v); if (want.length < 2) return;
          leaves.forEach(n => { if (!n.dataset.ksEdit && norm(n.textContent) === want) { n.dataset.ksEdit = path; if (/\n/.test(v)) n.dataset.ksMulti = ''; } });
        });
      }
    }
    function showPage(id) {
      const n = stage().querySelector('[data-ks-page="' + CSS.escape(id) + '"]'); if (!n) return;
      n.scrollIntoView({ behavior: u.RM ? 'auto' : 'smooth', block: 'start' });
      n.classList.remove('ks-flash'); void n.offsetWidth; n.classList.add('ks-flash');
    }

    let cur = null; // { node, box, path }
    function startEdit(n) {
      finishEdit();
      const path = n.dataset.ksEdit, multi = n.hasAttribute('data-ks-multi');
      const raw = path.startsWith('say:') ? ((last.tools.say || {})[path.slice(4)] || '') : get(last.d, path);
      const r = n.getBoundingClientRect(), cs = getComputedStyle(n);
      const box = el('textarea', { class: 'ks-inbox', rows: 1, 'aria-label': 'Type here', placeholder: norm(n.innerText) || 'Type here' });
      box.value = typeof raw === 'string' ? raw : '';
      ['font', 'letterSpacing', 'textAlign', 'textTransform', 'color', 'lineHeight', 'wordSpacing'].forEach(k => { box.style[k] = cs[k]; });
      if (/rgba?\(255, 255, 255/.test(cs.color)) box.style.color = '#2b2320'; // white words would vanish on the white box
      const w = Math.max(r.width, 160);
      Object.assign(box.style, { left: Math.max(4, r.left + scrollX - (w - r.width) / 2) + 'px', top: r.top + scrollY + 'px', width: Math.min(w, innerWidth - 8) + 'px' });
      document.body.append(box);
      const grow = () => { box.style.height = 'auto'; box.style.height = Math.max(r.height, box.scrollHeight) + 'px'; };
      grow(); n.classList.add('ks-hide');
      cur = { node: n, box, path, multi };
      box.addEventListener('input', () => { if (!multi && /\n/.test(box.value)) box.value = box.value.replace(/\n+/g, ' '); grow(); parent.postMessage({ type: 'ks-edit', path, value: box.value }, '*'); });
      box.addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === 'Enter' && !multi)) { e.preventDefault(); finishEdit(); } });
      box.addEventListener('blur', () => finishEdit());
      box.focus(); box.setSelectionRange(box.value.length, box.value.length);
      parent.postMessage({ type: 'ks-edit-start', path }, '*');
    }
    function finishEdit(quiet) {
      if (!cur) return; const c = cur; cur = null;
      c.box.remove(); c.node.classList.remove('ks-hide');
      if (!quiet) parent.postMessage({ type: 'ks-edit-done', path: c.path }, '*');
    }
    stage().addEventListener('click', e => {
      const t = last && last.tools; if (!t) return;
      const w = (t.inline || t.jump) && e.target.closest('[data-ks-edit]');
      if (w) {
        e.preventDefault(); e.stopPropagation();
        if (t.inline) startEdit(w); else parent.postMessage({ type: 'ks-pick', path: w.dataset.ksEdit }, '*');
        return;
      }
      const pg = t.jump && e.target.closest('[data-ks-page],[data-ks-say]');
      if (pg) parent.postMessage({ type: 'ks-pick', page: pg.dataset.ksPage || pg.dataset.ksSay }, '*');
    }, true);
  }

  /* ---------------- builder ---------------- */
  const stripBlobs = v => JSON.parse(JSON.stringify(v, (k, x) => (u.isBlobUrl(x) ? '' : x)));
  const hasBlobs = v => JSON.stringify(v).includes('"blob:');
  let teardown = null;

  async function loadAll() { await Promise.all(IDS.map(id => KS.loadTemplate(id))); }

  function brand() {
    return el('div', { class: 'brand', html: '<svg viewBox="0 0 28 24" fill="none" stroke="#7b2d5b" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="15" rx="2"/><path d="M2.6 7L12 14L21.4 7"/><path d="M12 19.2s-2.6-1.6-2.6-3.3c0-.9.7-1.5 1.4-1.5.5 0 .9.3 1.2.7.3-.4.7-.7 1.2-.7.7 0 1.4.6 1.4 1.5 0 1.7-2.6 3.3-2.6 3.3z" fill="#7b2d5b" stroke="none"/><path d="M24 1.5V5.5M22 3.5H26" stroke="#d9a441"/></svg>' }, el('span', { html: 'Tales <em>&amp;</em> Tidings' }));
  }

  /* ---------------- Tales & Blooms: the whole site's front door ----------------
     The home page now introduces both parts: Tales & Tidings (these invitations) and Blooms by Bincy (the bouquet shop in blooms/).
     The shared header and footer come from assets/tb/chrome.js; the bouquet pages use the same ones. */
  const BLOOMS_URL = 'blooms/';
  const TB = () => window.TB;
  const waHref = text => TB() ? TB().waLink(text) : u.waLink('', text);
  /* "#/designs", "#/packages"... from the header and footer: parts of the home page */
  const SECTIONS = { packages: '#lp-packages', faq: '#lp-faq', bouquets: '#tbb' };

  /* the top of the home page: words, cards and an optional banner photo come from the admin page ("Home page"),
     through js/home-content.js (window.TB_HOME); built-in photos and decorations are in assets/tb/home-*.jpg / .webp */
  const HOME_PICS = ['home-invite', 'home-bouquet'];
  const HOME_ALTS = ['A wedding invitation for Daniel and Grace with a green envelope and a gold seal', 'A colourful bridal bouquet resting on a chair beside a veil'];
  const tbPhoto = (c, i) => /^https:\/\//.test(c.image || '')
    ? el('img', { src: c.image, alt: c.alt || c.title || '', width: '560', height: '327', decoding: 'async' })
    : el('img', { src: `assets/tb/${HOME_PICS[i]}-560.jpg`, srcset: `assets/tb/${HOME_PICS[i]}-560.jpg 560w, assets/tb/${HOME_PICS[i]}-1120.jpg 1120w`,
      sizes: '(min-width: 760px) 520px, 100vw', alt: HOME_ALTS[i], width: '560', height: '327', decoding: 'async' });
  const tbHero = () => {
    const H = window.TB_HOME || window.TB_HOME_DEFAULT || { cards: [{}, {}] };
    const banner = /^https:\/\//.test(H.banner || '');
    const card = (i, href, cls) => { const c = H.cards[i] || {};
      return el('a', { class: 'tb-choice' + (cls ? ' ' + cls : ''), href },
        el('div', { class: 'tb-pic' }, tbPhoto(c, i)),
        el('div', { class: 'tb-txt' }, c.label ? el('small', {}, c.label) : null, el('h2', {}, c.title || ''),
          c.text ? el('p', {}, c.text) : null, el('span', { class: 'tb-go' }, c.cta || 'Open →'))); };
    if (!homeLoaded) setTimeout(() => { const w = document.querySelector('.tb-hero.tb-wait'); if (w) w.classList.remove('tb-wait'); }, 1500);
    return el('section', { class: 'tb-hero' + (banner ? ' has-banner' : '') + (homeLoaded ? '' : ' tb-wait'), style: banner ? `--tb-banner:url("${String(H.banner).replace(/["\\]/g, '')}")` : null },
      banner ? el('div', { class: 'tb-banner', 'aria-hidden': 'true' }) : null,
      H.decorations === false ? null : [
        el('div', { class: 'tb-deco tb-deco-leaves', 'aria-hidden': 'true' }),
        el('div', { class: 'tb-deco tb-deco-gyp', 'aria-hidden': 'true' }),
        el('div', { class: 'tb-deco tb-deco-ribbon', 'aria-hidden': 'true' })],
      el('div', { class: 'lp-in' },
      H.eyebrow ? el('p', { class: 'tb-eyebrow' }, H.eyebrow) : null,
      el('h1', {}, H.title || '', H.titleEm ? [' ', el('em', {}, H.titleEm)] : null),
      H.lead ? el('p', { class: 'tb-lead' }, H.lead) : null,
      el('div', { class: 'tb-heart', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 22" width="16" height="15"><path d="M12 21s-9-5.6-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.4-9 12-9 12z" fill="currentColor"/></svg>' }),
      el('div', { class: 'tb-choices' }, card(0, '#/invitations'), card(1, BLOOMS_URL, 'bq')),
      H.showPack === false ? null : el('a', { class: 'tb-pack-link', href: '#/packages' }, H.packBold ? el('b', {}, H.packBold) : null, H.packBold ? ' ' : null, H.packText || '')));
  };
  /* the saved version arrived after the page was drawn: swap the top of the page for the new one */
  const tbHeroRefresh = () => { const old = document.querySelector('.lp .tb-hero'); if (old) old.replaceWith(tbHero()); };
  let homeLoaded = !window.TBHomeLate;
  if (window.TBHomeLate) window.TBHomeLate.then(() => { homeLoaded = true; tbHeroRefresh(); homePicsRefresh(); });

  const packagesSection = () => el('section', { class: 'tb-pack', id: 'lp-packages' }, el('div', { class: 'lp-in' },
    el('div', { class: 'tb-pack-card' },
      el('p', { class: 'tb-eyebrow' }, 'Wedding packages'),
      el('h2', {}, 'Your invitation and your flowers, planned together'),
      el('p', {}, 'One conversation for both: we match the bouquets to your invitation’s colours and save your date for the flowers.'),
      el('ul', {}, ['A digital wedding invitation, set up with you', 'The bride’s bouquet in your colours', 'Bridesmaid bouquets and flower girl baskets', 'Groom’s buttonhole to match'].map(t => el('li', {}, t))),
      el('div', { class: 'tb-pack-cta' },
        el('a', { class: 'tb-pack-btn', href: waHref('Hello Tales & Blooms! I would like to ask about a wedding package (invitation + bouquets). Our wedding date is: '), target: '_blank', rel: 'noopener' }, 'Ask about a package on WhatsApp'),
        el('a', { class: 'tb-pack-more', href: '#/invitations' }, 'Or start with the invitation')))));

  /* "Bouquets for your big day": the Blooms by Bincy shop (blooms/) as a photo gallery (a 3-column bento grid; 2 columns on phones).
     Cards fade up one after another when scrolled into view, photos zoom on hover, and on desktop the cards tilt with the mouse.
     Photos: assets/tb/tbb-*.jpg and tb-bouquet-*.jpg (+ .webp). Styles: the .tbb rules in css/app.css. */
  const TBB_CARDS = [ // grid area, photo slot (js/home-content.js), name, note, tall
    ['bridal', 'g-bridal', 'Bridal', 'For the bride', true],
    ['cascade', 'g-cascade', 'Cascade', 'Flowing and graceful', false],
    ['round', 'g-round', 'Round', 'Soft and timeless', true],
    ['maids', 'g-maids', 'Bridesmaids', 'Matched to the bride’s', true],
    ['girl', 'g-girl', 'Flower girl', 'Little baskets', false],
    ['baptism', 'g-baptism', 'Baptism', 'For a baby’s day', false]
  ];
  const bloomsSection = () => el('section', { class: 'tbb', id: 'tbb', 'aria-labelledby': 'tbb-title', html: `
    <div class="tbb-blob a" aria-hidden="true"></div><div class="tbb-blob b" aria-hidden="true"></div>
    <div class="tbb-wrap">
      <div class="tbb-intro tbb-reveal">
        <img class="tbb-logo" src="assets/blooms/logo/logo.svg" alt="Blooms by Bincy" width="240" height="96" loading="lazy">
        <h2 class="tbb-title" id="tbb-title">Bouquets for your <em>big day</em></h2>
        <p class="tbb-lead">Handmade bouquets for Kerala Christian weddings, made to order in Adimali, Idukki, in the colours of your day.</p>
        <div class="tbb-stats"><div><b>6</b><span>bouquet styles</span></div><div><b>100%</b><span>handmade to order</span></div><div><b>Idukki</b><span>delivery</span></div></div>
        <div class="tbb-cta"><a class="tbb-btn" href="${BLOOMS_URL}">See the bouquets</a><a class="tbb-link" href="${BLOOMS_URL}#how">How to order</a></div>
      </div>
      <div class="tbb-grid">${TBB_CARDS.map(([area, key, name, note, tall]) => `
        <a class="tbb-card${tall ? ' tall' : ''} tbb-reveal" href="${BLOOMS_URL}" style="grid-area:${area}">
          ${homePic(key)}
          <span class="tbb-cap"><b>${name}</b><small>${note}</small><i aria-hidden="true">→</i></span>
        </a>`).join('')}
      </div>
    </div>` });
  // the fade-up and the mouse tilt; returns a function that stops them (when leaving the home page)
  const tbbMotion = () => {
    const root = $('#tbb'); if (!root) return () => {};
    const items = root.querySelectorAll('.tbb-reveal');
    let io = null;
    if (!('IntersectionObserver' in window)) items.forEach(n => n.classList.add('in'));
    else {
      io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
      items.forEach(n => io.observe(n));
    }
    if (matchMedia('(hover:hover) and (min-width:981px)').matches && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
      root.querySelectorAll('.tbb-card').forEach(c => {
        // the quick tilt transition only once the card has faded in, so it does not cut the fade short
        c.addEventListener('mousemove', e => { if (!c.classList.contains('in')) return; const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
          c.style.transition = 'transform .4s ease'; c.style.transform = `perspective(800px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg)`; });
        c.addEventListener('mouseleave', () => { c.style.transform = ''; });
      });
    }
    return () => { if (io) io.disconnect(); };
  };

  /* ---------------- the photo showcase on the home page (Invitations, Bouquets, Bridal party) ----------------
     The Invitations slide keeps its earlier design (a phone playing a sample invitation; built in home()). The other two have a church-window arch of photos that crossfade with a slow zoom, a gold outline that draws in,
     a round photo and a glass badge that pop in and float, and petals falling. Slides move on every 8 s (photos every 4 s),
     wait under the mouse, and change with the tabs, the arrows or the left/right keys. Below 900px the photo sits on top.
     Photos: assets/tb/tb-*.jpg (+ .webp). Styles: the .tbs rules in css/app.css. */
  const TBS_SLIDE_MS = 8000, TBS_PHOTO_MS = 4000;
  let tbsTimers = { slide: 0, photo: 0 };
  /* a photo slot (window.TB_HOME_SLOTS in js/home-content.js): the photo uploaded on the admin page ("Home page"), or the built-in one (.webp + .jpg) */
  const homeSlot = key => (window.TB_HOME_SLOTS || []).find(x => x.key === key) || { file: key, alt: '' };
  const homeUpload = key => { const v = ((window.TB_HOME || {}).photos || {})[key]; return /^https:\/\//.test(v || '') ? v : ''; };
  const homePic = (key, cls) => {
    const sl = homeSlot(key), up = homeUpload(key), c = cls ? ` class="${cls}"` : '', a = `alt="${u.esc(sl.alt)}" loading="lazy" decoding="async"`;
    return `<picture data-ph="${u.esc(key)}" data-up="${u.esc(up)}">` + (up ? `<img${c} src="${u.esc(up)}" ${a}>`
      : `<source srcset="assets/tb/${sl.file}.webp" type="image/webp"><img${c} src="assets/tb/${sl.file}.jpg" ${a}>`) + '</picture>';
  };
  // the saved version arrived after the page was drawn: swap only the photos that changed (keeping their classes, e.g. the one showing)
  const homePicsRefresh = () => document.querySelectorAll('.lp picture[data-ph]').forEach(p => {
    if (p.dataset.up === homeUpload(p.dataset.ph)) return;
    const im = p.querySelector('img'); p.outerHTML = homePic(p.dataset.ph, im ? im.className : '');
  });
  const tbsSlide = (i, s) => `<article class="tbs-slide" data-i="${i}" role="group" aria-roledescription="slide" aria-label="${i + 1} of 3: ${s.tab}">
      <div class="tbs-copy">
        <p class="tbs-eyebrow">${s.eyebrow}</p>
        <h2 class="tbs-title">${s.title}</h2>
        <p class="tbs-lead">${s.lead}</p>
        ${s.list ? `<ul class="tbs-list">${s.list.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
        <div class="tbs-cta"><a class="tbs-btn" href="${s.btn[1]}">${s.btn[0]}</a><a class="tbs-link" href="${s.link[1]}"${s.link[2] ? ' target="_blank" rel="noopener"' : ''}>${s.link[0]}</a></div>
      </div>
      <div class="tbs-visual">
        <svg class="tbs-arch-line" viewBox="0 0 400 520" aria-hidden="true"><path d="M10 515V200A190 190 0 0 1 390 200V515"/></svg>
        <div class="tbs-arch">${s.arch.map((key, k) => homePic(key, 'tbs-kb' + (k ? '' : ' on'))).join('')}</div>
        <div class="tbs-round">${homePic(s.round)}</div>
        <div class="tbs-badge"><span class="tbs-ico" aria-hidden="true">${s.badge[0]}</span>${s.badge[1]}</div>
      </div>
    </article>`;
  function tbShowcase(invNodes) {
    const S = [
      { tab: 'Invitations' }, // its own earlier design: the phone preview, handed in by home() as invNodes
      { tab: 'Bouquets', eyebrow: 'Blooms by Bincy · Handmade bouquets', title: 'Every love story deserves to <em>bloom</em>.',
        lead: 'Bridal, cascade and round bouquets, handmade in Adimali, Idukki for Kerala Christian weddings.',
        list: ['Made to order for your date', 'Matched to your dress and colours', 'Delivery across Idukki'],
        btn: ['See the bouquets', BLOOMS_URL], link: ['Order on WhatsApp', waHref('Hello Blooms by Bincy! I would like to order a wedding bouquet. Our wedding date is: '), true],
        arch: ['bq-1', 'bq-2', 'bq-3'], round: 'bq-round', badge: ['✿', 'Matched to your<br>dress colours'] },
      { tab: 'Bridal party', eyebrow: 'Blooms by Bincy · For the whole party', title: 'Flowers for your <em>bridesmaids</em>, flower girls and groom.',
        lead: 'Bridesmaid bouquets to match the bride’s, little flower girl baskets and a buttonhole for the groom. Baptism sets too.',
        list: ['Bridesmaid bouquets', 'Flower girl baskets', 'Bride and groom sets'],
        btn: ['See the bouquets', BLOOMS_URL], link: ['How to order', BLOOMS_URL + '#how'],
        arch: ['party-1', 'party-2'], round: 'party-round', badge: ['❀', 'Bridesmaids, flower<br>girl and groom'] }];
    const root = el('section', { class: 'tbs', id: 'tbs', 'aria-roledescription': 'carousel', 'aria-label': 'Tales and Blooms highlights', html:
      `<div class="tbs-petals" aria-hidden="true">${'<i></i>'.repeat(10)}</div>
      <div class="tbs-tabs" role="tablist">${S.map((s, i) => `<button type="button" role="tab" class="tbs-tab" data-go="${i}">${s.tab}</button>`).join('')}</div>
      <div class="tbs-stage">${S.map((s, i) => i === 0 ? '<article class="tbs-slide inv" data-i="0" role="group" aria-roledescription="slide" aria-label="1 of 3: Invitations"></article>' : tbsSlide(i, s)).join('')}</div>
      <button type="button" class="tbs-arr prev" aria-label="Previous slide">‹</button>
      <button type="button" class="tbs-arr next" aria-label="Next slide">›</button>
      <div class="tbs-progress" aria-hidden="true"><span></span></div>` });
    root.querySelector('.tbs-slide.inv').append(...invNodes);
    const slides = [...root.querySelectorAll('.tbs-slide')], tabs = [...root.querySelectorAll('.tbs-tab')], bar = root.querySelector('.tbs-progress span');
    let cur = 0, hover = false;
    const kb = s => [...s.querySelectorAll('.tbs-kb')];
    const photos = s => {
      clearInterval(tbsTimers.photo);
      const first = kb(s); first.forEach((im, j) => im.classList.toggle('on', j === 0));
      if (first.length < 2 || u.RM) return;
      let k = 0;
      tbsTimers.photo = setInterval(() => { if (document.hidden) return;
        const imgs = kb(s); // looked up each time: an uploaded photo can replace a built-in one while this runs
        imgs[k].classList.remove('on'); k = (k + 1) % imgs.length;
        const n = imgs[k]; n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); }, TBS_PHOTO_MS);
    };
    const go = i => {
      cur = (i + slides.length) % slides.length;
      slides.forEach((s, j) => { s.classList.toggle('on', j === cur); s.setAttribute('aria-hidden', String(j !== cur)); s.inert = j !== cur; });
      tabs.forEach((t, j) => { t.classList.toggle('on', j === cur); t.setAttribute('aria-selected', String(j === cur)); });
      photos(slides[cur]);
      clearTimeout(tbsTimers.slide);
      bar.classList.remove('run'); void bar.offsetWidth;
      if (u.RM) return;
      bar.style.setProperty('--d', TBS_SLIDE_MS + 'ms'); bar.style.animationPlayState = hover ? 'paused' : 'running'; bar.classList.add('run');
      if (!hover) tbsTimers.slide = setTimeout(() => go(cur + 1), TBS_SLIDE_MS);
    };
    tabs.forEach(t => t.addEventListener('click', () => go(+t.dataset.go)));
    root.querySelector('.prev').addEventListener('click', () => go(cur - 1));
    root.querySelector('.next').addEventListener('click', () => go(cur + 1));
    root.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(cur - 1); if (e.key === 'ArrowRight') go(cur + 1); });
    // waits while the mouse is over it, carries on from the same slide afterwards
    root.addEventListener('mouseenter', () => { hover = true; clearTimeout(tbsTimers.slide); bar.style.animationPlayState = 'paused'; });
    root.addEventListener('mouseleave', () => { hover = false; go(cur); });
    go(1); // starts on Bouquets
    return root;
  }
  const tbShowcaseStop = () => { clearTimeout(tbsTimers.slide); clearInterval(tbsTimers.photo); };

  /* ---------------- design cards, shared by the home page and the letters page ---------------- */
  const WEDDING = 'Wedding invitations';
  const designCard = id => { const T = KS.templates[id];
    return el('button', { class: 'tcard', type: 'button', onclick: () => { location.hash = '#/new/' + id; } },
      el('div', { class: 'thumb', html: T.thumb || '' }),
      el('div', { class: 'tinfo' }, el('h3', {}, T.name), el('p', {}, T.tagline), el('small', {}, T.for || ''), el('span', { class: 'go' }, 'Start with this →'))); };
  /* templates name a group; one heading and one grid per group, weddings first */
  function designGroups() {
    const groups = [];
    IDS.forEach(id => { const g = KS.templates[id].group || ''; let x = groups.find(y => y.g === g); if (!x) groups.push(x = { g, ids: [] }); x.ids.push(id); });
    return groups.sort((a, b) => (b.g === WEDDING) - (a.g === WEDDING));
  }
  /* on the home page, instead of the letters and birthdays grid: one card that opens their page */
  const moreDesignsCard = x => el('a', { class: 'lp-more', href: '#/letters' },
    el('div', { class: 'lp-more-thumbs', 'aria-hidden': 'true' }, x.ids.slice(0, 3).map(id => el('div', { class: 'thumb', html: KS.templates[id].thumb || '' }))),
    el('div', { class: 'lp-more-txt' }, el('small', {}, x.ids.length + ' designs'), el('h3', {}, x.g || 'More designs'),
      el('p', {}, 'Love letters, date asks, sorry notes, little quests and birthday pages.'), el('span', { class: 'go' }, 'Browse them →')));
  const tbHeader = active => TB() ? TB().header({ base: '', active,
    account: false, cta: { href: '#/invitations', label: 'Create an invitation' } }) : null;

  /* ---------------- letters and birthdays: their own page (#/letters) ---------------- */
  function lettersPage() {
    if (teardown) { teardown(); teardown = null; }
    unmount(); document.title = 'Letters and Birthdays | Tales & Blooms'; document.body.className = 'is-app is-lp'; window.scrollTo(0, 0);
    u.font('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;0,9..144,600;1,9..144,400;1,9..144,600&family=Inter:wght@400;500;600;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&display=swap');
    const others = designGroups().filter(x => x.g !== WEDDING);
    app().textContent = '';
    app().append(el('div', { class: 'lp' },
      tbHeader('invitations'),
      el('section', { class: 'lp-coll lp-page' }, el('div', { class: 'lp-panel' },
        el('a', { class: 'lp-back', href: '#/' }, '← Home'),
        el('h1', { class: 'lp-h2', html: 'Letters and <b>Birthdays</b>' }),
        el('p', { class: 'lp-page-lead' }, 'Little pages for the people you love: a letter under the stars, a date ask with a runaway “No” button, a sorry note, a love quest or a birthday party. Make one, then share it with one link.'),
        others.map(x => el('section', { class: 'grp' }, others.length > 1 && x.g ? el('h2', {}, x.g) : null, el('div', { class: 'cards' }, x.ids.map(designCard)))),
        el('div', { class: 'lp-cta2' }, el('p', {}, 'Planning a wedding instead?'), el('a', { class: 'lp-btn', href: '#/invitations' }, 'See wedding invitations')))),
      TB() ? TB().footer({ base: '' }) : null));
  }

  /* ---------------- home (landing page) ---------------- */
  const LP_ICON = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M8 12.5L11 15.5L16.5 9.5"/></svg>',
    step1: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="6" y="9" width="36" height="30" rx="3"/><path d="M6 17H42M6 34L17 24L26 32L32 27L42 35"/></svg>',
    step2: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="24" cy="24" r="16"/><path d="M24 8V40M8 24H40M12.7 12.7L35.3 35.3M35.3 12.7L12.7 35.3"/><circle cx="24" cy="24" r="6" fill="currentColor" fill-opacity=".2"/></svg>',
    step3: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M38 26V40H8V10H22"/><path d="M33 6L42 15L24 33H15V24Z"/></svg>',
    step4: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="24" r="5"/><circle cx="36" cy="11" r="5"/><circle cx="36" cy="37" r="5"/><path d="M16.5 21.5L31.5 13.5M16.5 26.5L31.5 34.5"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21S5 14.5 5 9.5A7 7 0 0 1 19 9.5C19 14.5 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>'
  };
  const FAQ = [
    ['Can I customise my digital invitation?', 'Yes. Change the names, dates, events, photos, colours, lettering and music. The preview updates as you type, so you see exactly what your guests will see.'],
    ['How do I share my invitation with guests?', 'When your invitation is ready, press Publish and send us a message on WhatsApp. We check it with you, help with any changes, and make it live. Then you have one short link to send on WhatsApp, by text or email, or post on social media. It opens on any phone or computer.'],
    ['Do my guests need to sign up or install anything?', 'No. Guests just tap the link. There is nothing to download and no account to create.'],
    ['Can guests reply or send wishes?', 'Yes. Wedding designs include an RSVP form and a "Send Greetings" button. Replies arrive on your WhatsApp.'],
    ['Can I add music, a video or a live stream?', 'Yes. Pick one of our songs, upload your own or paste a YouTube link. Wedding designs also take a YouTube video and a live-stream link.'],
    ['Can I edit it after publishing?', 'Yes. On the phone or computer you made it on, open it from “Your pages” on the home page, change anything and save. Once it is live, your changes show straight away and the link stays the same. On a different device? Message us on WhatsApp and we will help.'],
    ['Do you make wedding bouquets too?', 'Yes. Blooms by Bincy, our bouquet studio in Adimali, Idukki, handmakes bridal, cascade and round bouquets, bridesmaid bouquets, flower girl baskets and baptism sets. Each one is made to order in your colours.'],
    ['Can I get my invitation and bouquets together?', 'Yes. Ask about a wedding package: we set up your digital invitation and match the bride’s and bridesmaids’ bouquets to its colours. Message us on WhatsApp with your wedding date.']
  ];

  let heroOn = true, heroVisible = () => {}, lpObs = null, lpTimers = [];
  // the hero headline changes every few seconds; the highlighted words are in <b>
  const HEADLINES = [
    'Celebrate your<br><b>love story</b> in a stunning digital invitation.',
    'Invite your family to your <b>big day</b> with one beautiful link.',
    'Wish them a <b>happy birthday</b> they will never forget.',
    'Write the <b>letter</b> you have always wanted to send.',
    'Share your <b>tales</b>, send your tidings to the people you love.'
  ];
  const QUOTES = [
    ['Whatever our souls are made of, his and mine are the same.', 'Emily Brontë'],
    ['Love does not consist in gazing at each other, but in looking outward together in the same direction.', 'Antoine de Saint-Exupéry'],
    ['Grow old along with me! The best is yet to be.', 'Robert Browning'],
    ['To love and be loved is to feel the sun from both sides.', 'David Viscott']
  ];
  // shown only on your own computer while there are no real reviews, so the design can be checked; always labelled "Example"
  const EXAMPLE_REVIEWS = [
    { name: 'Couple name', place: 'City, Country', stars: 5, text: 'This is an example. A real couple\'s words about making their wedding invitation will appear here, once you add them in reviews.js.' },
    { name: 'Customer name', place: 'City, Country', stars: 5, text: 'Another example card. Short reviews and longer ones both fit; the card grows to hold the text.' },
    { name: 'Family name', place: 'City, Country', stars: 5, text: 'Example: a birthday page or letter review would go here. You can also paste links to real Instagram posts in reviews.js.' }
  ];
  const isLocal = () => location.protocol === 'file:' || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname);
  const IG_RE = /^https:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/[\w-]+\/?/;

  function reviewsSection(h2) {
    const R = window.TT_REVIEWS || {};
    const real = (R.reviews || []).filter(r => r && String(r.text || '').trim());
    const ig = (R.instagram || []).map(x => String(x || '').trim()).filter(x => IG_RE.test(x));
    const list = real.length ? real : (!ig.length && isLocal() ? EXAMPLE_REVIEWS.map(r => Object.assign({ example: true }, r)) : []);
    if (!list.length && !ig.length) return null;
    const card = r => el('figure', { class: 'lp-rev' },
      el('div', { class: 'stars', 'aria-label': (r.stars || 5) + ' out of 5' }, '★'.repeat(u.clamp(Math.round(r.stars || 5), 1, 5))),
      r.example ? el('span', { class: 'ex' }, 'Example') : null,
      r.date ? el('small', { class: 'when' }, u.fmtDate(r.date, { day: 'numeric', month: 'short', year: 'numeric' })) : null,
      el('blockquote', {}, r.text),
      el('figcaption', {}, el('span', { class: 'av', style: r.photo ? `background-image:url("${encodeURI(r.photo)}")` : null }, r.photo ? '' : String(r.name || '?').trim()[0] || '?'),
        el('span', {}, el('b', {}, r.name || ''), el('small', {}, r.place || ''))));
    const track = list.length ? el('div', { class: 'lp-revs', tabindex: '0', 'aria-label': 'Reviews' }, list.map(card)) : null;
    const nav = track && list.length > 1 ? el('div', { class: 'lp-revnav' },
      el('button', { type: 'button', 'aria-label': 'Previous review', onclick: () => track.scrollBy({ left: -track.clientWidth * .9, behavior: 'smooth' }) }, '‹'),
      el('button', { type: 'button', 'aria-label': 'Next review', onclick: () => track.scrollBy({ left: track.clientWidth * .9, behavior: 'smooth' }) }, '›')) : null;
    const igWrap = ig.length ? el('div', { class: 'lp-ig' }, ig.map(url => el('blockquote', { class: 'instagram-media', 'data-instgrm-permalink': url, 'data-instgrm-version': '14' }, el('a', { href: url, target: '_blank', rel: 'noopener' }, 'View this post on Instagram')))) : null;
    if (igWrap) u.loadScript('https://www.instagram.com/embed.js').then(() => { try { window.instgrm && window.instgrm.Embeds.process(); } catch (_) {} }).catch(() => {});
    return el('section', { class: 'lp-reviews', id: 'lp-reviews' }, el('div', { class: 'lp-in' }, h2('Love Stories', '', 'Shared by Celebrating <b>Hearts</b>'), track, nav, igWrap,
      list[0] && list[0].example ? el('p', { class: 'lp-exnote' }, 'Only you can see these example cards (on this computer). Add real reviews or Instagram links in reviews.js and they will show to everyone.') : null));
  }

  /* pieces shared by the home page and the invitations page */
  const lpGo = sel => e => { if (e) e.preventDefault(); const t = document.querySelector(sel); if (t) t.scrollIntoView({ behavior: u.RM ? 'auto' : 'smooth' }); };
  const lpH2 = (a, b, c) => el('h2', { class: 'lp-h2', html: `${a}<br>${b ? `<b>${b}</b>` : ''}${c || ''}` });
  const lpFaq = list => el('div', { class: 'lp-faq' }, list.map(([q, a], i) => el('details', {}, el('summary', { html: `<b>Q${i + 1}:</b> ${u.esc(q)}` }), el('p', {}, a))));
  const lpFont = () => u.font('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;0,9..144,600;1,9..144,400;1,9..144,600&family=Inter:wght@400;500;600;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&display=swap');
  const FEATURED = ['wedding-christian', 'celestial', 'wedding']; // the three wedding designs shown on the home page
  const HOME_FAQ = [1, 2, 5, 6, 7]; // which FAQ answers the home page shows (the invitations page shows the invitation ones)

  /* the home page: a front door to both parts. Details live on #/invitations, #/letters and in blooms/ */
  function home() {
    if (teardown) { teardown(); teardown = null; }
    unmount(); document.title = 'Tales & Blooms | Wedding Invitations and Handmade Bouquets, Kerala'; document.body.className = 'is-app is-lp'; window.scrollTo(0, 0);
    lpFont();
    const mine = B.signedIn() ? [] : B.myPages(); // signed in: pages live in the dashboard instead

    /* live phone preview: the Celestial design playing its sample */
    const showId = KS.templates.celestial ? 'celestial' : IDS[0];
    const pv = el('iframe', { src: location.pathname + '?preview=1', title: 'Sample invitation', tabindex: '-1', loading: 'lazy' });
    // played "as a visitor" (animations on, no opening card) and scrolled slowly from top to bottom, on a loop
    const onMsg = e => {
      if (e.source !== pv.contentWindow || !e.data || e.data.type !== 'ks-ready') return;
      const d = Object.assign(u.clone(KS.templates[showId].sample), { cover: false, petals: false });
      pv.contentWindow.postMessage({ type: 'ks-render', t: showId, d, m: { type: 'none' }, live: true }, '*');
      if (!u.RM) setTimeout(startTour, 1200);
    };
    addEventListener('message', onMsg);
    let raf = 0;
    heroVisible = on => { heroOn = on; };
    const startTour = () => {
      let y = 0, hold = 2600, last = 0, phase = 'top';
      const step = t => {
        raf = requestAnimationFrame(step);
        const dt = last ? Math.min(t - last, 60) : 0; last = t;
        const w = pv.contentWindow; if (!w || !heroOn || document.hidden || !pv.closest('.tbs-slide.on')) return; // only while its slide is showing
        const max = w.document.documentElement.scrollHeight - w.innerHeight;
        if (phase === 'top' || phase === 'bottom') { hold -= dt; if (hold > 0) return;
          if (phase === 'bottom') { y = 0; w.scrollTo({ top: 0, behavior: 'smooth' }); phase = 'top'; hold = 3200; return; }
          phase = 'down'; }
        y = Math.min(max, y + dt * .075); w.scrollTo(0, y);
        if (y >= max) { phase = 'bottom'; hold = 2200; }
      };
      raf = requestAnimationFrame(step);
    };
    teardown = () => { tbShowcaseStop(); removeEventListener('message', onMsg); cancelAnimationFrame(raf); lpTimers.forEach(clearInterval); lpTimers = []; if (lpObs) { lpObs.disconnect(); lpObs = null; } heroVisible = () => {}; };

    app().textContent = '';
    app().append(el('div', { class: 'lp' },
      tbHeader(),
      tbHero(),

      tbShowcase([
        el('div', { class: 'lp-copy' },
          el('p', { class: 'tb-eyebrow' }, 'Tales & Tidings · Digital invitations'),
          el('h2', { class: 'lp-rot', 'aria-live': 'polite' }, el('span', { html: HEADLINES[0] })),
          el('p', {}, 'Create elegant, fully customisable e-invites with your photos, venues, countdown and music. Share one link that opens beautifully on every phone.'),
          el('div', { class: 'lp-cta' }, el('a', { class: 'lp-btn', href: '#/invitations' }, 'See all invitations'), el('a', { class: 'lp-link', href: '#/how' }, 'How it works')),
          el('p', { class: 'lp-quote' }, el('span', {}, '“' + QUOTES[0][0] + '”', el('cite', {}, QUOTES[0][1]))),
          B.configured() ? null : el('div', { class: 'notice', html: '<b>Publishing is not switched on yet.</b> You can design and preview everything now. To share pages, connect a free Supabase project: open <code>SETUP.md</code> in this folder and follow the steps.' })),
        el('div', { class: 'lp-art' }, el('div', { class: 'lp-blob' }), ['a', 'b', 'c', 'd', 'e', 'f'].map(k => el('i', { class: 'lp-spark ' + k }, '✦')),
          el('div', { class: 'lp-phone' }, el('i', { class: 'notch' }), el('div', { class: 'scr' }, pv)),
          el('div', { class: 'lp-chip', html: `<span>${LP_ICON.pin}</span>Find your venue<br>with maps` }))]),

      el('section', { class: 'lp-sec lp-featured' }, el('div', { class: 'lp-in' },
        lpH2('Popular', 'Wedding', ' Designs'),
        el('div', { class: 'cards' }, FEATURED.filter(id => KS.templates[id]).map(designCard)),
        el('div', { class: 'lp-cta2' }, el('p', {}, IDS.length + ' designs for weddings, birthdays and letters.'), el('a', { class: 'lp-btn', href: '#/invitations' }, 'See all invitations')))),

      bloomsSection(),
      packagesSection(),

      mine.length ? el('section', { class: 'lp-sec mine', id: 'lp-mine' }, el('div', { class: 'lp-in' }, el('h2', { class: 'lp-h2' }, 'Your pages'),
        B.signedIn() ? null : el('p', { class: 'help top' }, 'These are saved in this browser. To change one from a different phone, message us on WhatsApp.'),
        mine.map(p => myRow(p)))) : null,

      reviewsSection(lpH2),

      el('section', { class: 'lp-sec', id: 'lp-faq' }, el('div', { class: 'lp-in narrow' }, lpH2('Things You', '', 'Might Want to <b>Know</b>'),
        lpFaq(HOME_FAQ.map(i => FAQ[i])))),

      TB() ? TB().footer({ base: '' }) : null));
    lpMotion();
    const tbbStop = tbbMotion(), endHome = teardown;
    teardown = () => { tbbStop(); endHome(); };
  }

  /* ---------------- the invitations page's own sections (from the "Invitations page redesign v2" mockup) ----------------
     .tbi hero (a phone whose couple changes every 5 s, with a live countdown; polaroids, chips, sparkles, filter chips),
     .tbx-marq word band, .tbx-steps (a line that fills as you scroll), .tbx-stack (cards that stick and stack),
     .tbx-bento (live feature tiles) and .tbx-reel (two rows of photos sliding opposite ways).
     Photos: assets/tb/tbi-*, tbx-*, tb-* (.webp + .jpg). Styles: the .tbi / .tbx rules in css/app.css.
     Motion: initInvitationsPage(), which returns a function that stops it all (called when leaving the page). */
  const tbxPic = (name, alt, cls, eager) => `<picture><source srcset="assets/tb/${name}.webp" type="image/webp"><img${cls ? ` class="${cls}"` : ''} src="assets/tb/${name}.jpg" alt="${alt || ''}"${eager ? '' : ' loading="lazy"'} decoding="async"></picture>`;
  const TBI_INVITES = [ // sample couples on the hero phone (demo content)
    { names: 'Daniel &amp; Grace', when: '6 June 2027 · St. Mary’s Church', date: '2027-06-06T11:00:00' },
    { names: 'Rahul &amp; Anna', when: '18 April 2027 · Adimali', date: '2027-04-18T11:30:00' },
    { names: 'Akhil &amp; Veena', when: '23 January 2027 · Kochi', date: '2027-01-23T10:30:00' }];
  // the filter chips: which wedding designs each chip shows (data-category on the cards)
  const TBI_CATS = { wedding: 'christian modern', 'wedding-hindu': 'hindu traditional', 'wedding-muslim': 'muslim traditional', 'wedding-christian': 'christian', 'wedding-modern': 'modern', celestial: 'hindu traditional' };
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  const invHero = () => el('section', { class: 'tbi', id: 'tbi', 'aria-labelledby': 'tbi-title', html: `
    <div class="tbi-sparkles" aria-hidden="true">${'<i>✦</i>'.repeat(6)}</div>
    <div class="tbi-wrap">
      <div class="tbi-copy">
        <p class="tbi-eyebrow"><span class="tbi-dot"></span>Tales &amp; Tidings · Digital invitations</p>
        <h1 class="tbi-title" id="tbi-title">Digital wedding <em>invitations</em> your family will love opening</h1>
        <p class="tbi-lead">Pick a design, add your names, dates, venues, photos and a song, then share one link on WhatsApp. Free to create and preview.</p>
        <div class="tbi-cta"><a class="tbi-btn" href="#/invitations" data-go="#tbi-designs">Create an invitation</a><a class="tbi-link" href="#/invitations" data-go="#tbi-designs">Browse designs ↓</a></div>
        <ul class="tbi-perks"><li>${TICK}Free to create &amp; preview</li><li>${TICK}Opens on every phone</li><li>${TICK}RSVPs straight to you</li></ul>
      </div>
      <div class="tbi-scene" aria-hidden="true">
        <div class="tbi-halo"></div>
        <div class="tbi-polaroid p1">${tbxPic('tbx-couple-field', '', '', true)}<span>Our story</span></div>
        <div class="tbi-polaroid p2">${tbxPic('tb-bouquet-white-roses', '', '', true)}<span>The big day</span></div>
        <div class="tbi-phone"><div class="tbi-notch"></div><div class="tbi-screen">
          <div class="tbi-photo">${tbxPic('tbi-couple-garden', '', 'on', true)}${tbxPic('tbi-couple-church')}${tbxPic('tbi-couple-lotus')}</div>
          <div class="tbi-card">
            <span class="tbi-small">Together with their families</span>
            <span class="tbi-names" data-names>${TBI_INVITES[0].names}</span>
            <span class="tbi-small" data-when>${TBI_INVITES[0].when}</span>
            <div class="tbi-count"><div><b data-d>000</b><small>days</small></div><div><b data-h>00</b><small>hrs</small></div><div><b data-m>00</b><small>min</small></div><div><b data-s>00</b><small>sec</small></div></div>
            <div class="tbi-sched"><span><b>Ceremony</b>11:00 am</span><span><b>Reception</b>1:00 pm</span></div>
            <span class="tbi-rsvp">RSVP</span>
          </div></div></div>
        <div class="tbi-chip c1"><span class="tbi-ic">✓</span><span><b>RSVP received</b><small>Anu &amp; family · 4 guests</small></span></div>
        <div class="tbi-chip c2"><span class="tbi-ic">⌖</span><span><b>Venue map</b><small>Tap for directions</small></span></div>
        <div class="tbi-chip c3"><span class="tbi-ic">♪</span><span><b>Your song</b><small>Plays when they open it</small></span></div>
      </div>
    </div>
    <div class="tbi-filters" id="tbi-designs" role="group" aria-label="Filter designs">
      ${[['all', 'All designs'], ['christian', 'Christian'], ['hindu', 'Hindu'], ['muslim', 'Muslim'], ['modern', 'Modern'], ['traditional', 'Traditional']]
        .map(([f, t], i) => `<button type="button" data-f="${f}"${i ? '' : ' class="on"'} aria-pressed="${!i}">${t}</button>`).join('')}
    </div>` });
  const TBX_WORDS = ['Christian weddings', 'Hindu weddings', 'Nikah', 'Engagements', 'Baptisms', 'Birthdays', 'Love letters'];
  const invMarquee = () => el('div', { class: 'tbx-marq', 'aria-hidden': 'true', html: `<div class="tbx-marq-track">${[0, 1].map(() => TBX_WORDS.map(w => `<span>${w}</span><i>✦</i>`).join('')).join('')}</div>` });
  const invSteps = () => el('section', { class: 'tbx-steps', id: 'tbx-steps', 'aria-labelledby': 'tbx-steps-t', html: `<div class="tbx-in">
    <p class="tbx-eye tbx-r">How it works</p>
    <h2 class="tbx-h tbx-r" id="tbx-steps-t">Ready to send in <em>four steps</em></h2>
    <div class="tbx-line" aria-hidden="true"><span></span></div>
    <ol class="tbx-steplist">
      <li class="tbx-r"><span class="tbx-num">1</span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg><h3>Choose a template</h3><p>Pick a wedding, birthday or letter design you love.</p></li>
      <li class="tbx-r"><span class="tbx-num">2</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/></svg><h3>Personalise</h3><p>Add your names, words, colours and a song.</p></li>
      <li class="tbx-r"><span class="tbx-num">3</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/></svg><h3>Add event details</h3><p>Enter venues, dates, timings, photos and notes.</p></li>
      <li class="tbx-r"><span class="tbx-num">4</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><h3>Publish and share</h3><p>Message us to publish it, then send one link on WhatsApp, email or social media.</p></li>
    </ol></div>` });
  const TBX_CARDS = [
    ['tbx-envelopes', 'Invitations and envelopes on a table', '01 · The reveal', 'It opens like a real envelope', 'One tap and the envelope opens onto your names, your verse and your date, with your song starting softly in the background.'],
    ['tbx-couple-sitting', 'Couple sitting together in a garden', '02 · Your story', 'Bride and groom profiles &amp; photos', 'Introduce yourselves, share how you met and fill a photo gallery your family can scroll through again and again.'],
    ['tb-party-bride-family', 'Bride with her family', '03 · The day', 'Every event, every venue', 'Betrothal, wedding, reception: each with its time, a map for directions and a countdown so nobody misses a moment.'],
    ['tbx-phone-invite', 'Wedding invitation open on a phone', '04 · The reply', 'RSVPs and wishes on WhatsApp', 'Guests reply and send their blessings in seconds, and you can see who’s coming without chasing a single person.']];
  const invStack = () => el('section', { class: 'tbx-stack', 'aria-labelledby': 'tbx-stack-t', html: `<div class="tbx-in">
    <p class="tbx-eye tbx-r">What your guests see</p>
    <h2 class="tbx-h tbx-r" id="tbx-stack-t">See how your invitation <em>opens</em></h2>
    <div class="tbx-cards">${TBX_CARDS.map(([img, alt, tag, h, p], i) => `
      <article class="tbx-sc" style="--i:${i}"><div class="tbx-sc-img">${tbxPic(img, alt)}</div>
        <div class="tbx-sc-txt"><span class="tbx-tag">${tag}</span><h3>${h}</h3><p>${p}</p></div></article>`).join('')}
    </div></div>` });
  const invBento = () => el('section', { class: 'tbx-bento', 'aria-labelledby': 'tbx-bento-t', html: `<div class="tbx-in">
    <p class="tbx-eye tbx-r">Inside every invitation</p>
    <h2 class="tbx-h tbx-r" id="tbx-bento-t">More than a card: a little <em>celebration</em></h2>
    <div class="tbx-grid">
      <div class="tbx-t photo big tbx-r">${tbxPic('tbx-phone-live')}<div><b>YouTube video or live stream</b><span>Family abroad can watch the ceremony live.</span></div><span class="tbx-live">● LIVE</span></div>
      <div class="tbx-t tbx-r"><div class="tbx-eq" aria-hidden="true">${'<i></i>'.repeat(5)}</div><b>Background music</b><span>Your song plays as they open it.</span></div>
      <div class="tbx-t dark tbx-r"><div class="tbx-mini" aria-hidden="true"><b data-bd>000</b><small>days to go</small></div><b>Event countdown</b><span>Ticking on every guest’s phone.</span></div>
      <div class="tbx-t photo tbx-r">${tbxPic('tbx-phone-photo')}<div><b>Photo gallery</b><span>Your favourite pictures, beautifully laid out.</span></div></div>
      <div class="tbx-t tbx-r"><div class="tbx-sw" aria-hidden="true">${'<i></i>'.repeat(4)}</div><b>Fully customisable</b><span>Photos, music, colours and themes.</span></div>
      <div class="tbx-t blush tbx-r"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 20A7 7 0 0 1 4 13c0-6 7-9 16-9 0 9-3 16-9 16Z"/><path d="M4 20c4-4 7-6 11-8"/></svg><b>Eco-friendly &amp; paperless</b><span>No printing or postage costs.</span></div>
      <div class="tbx-t tbx-r"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.5-7-11a7 7 0 0 1 14 0c0 6.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg><b>Venue location maps</b><span>Directions in one tap.</span></div>
      <div class="tbx-t tbx-r"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/></svg><b>Easy social sharing</b><span>WhatsApp, Instagram, email.</span></div>
      <div class="tbx-t dark tbx-r"><div class="tbx-bubbles" aria-hidden="true"><i>Congratulations! 🎉</i><i>We’ll be there ✓</i></div><b>RSVP &amp; wishes</b><span>Replies land straight in your WhatsApp.</span></div>
    </div></div>` });
  const TBX_REEL = [
    [['tb-party-kerala-couple', 'Kerala Christian'], ['tbx-hindu-couple', 'Hindu wedding'], ['tbx-church-bw', 'Church wedding'], ['tbx-proposal', 'Date ask'], ['tbx-garland-couple', 'Engagement'], ['tbi-couple-lotus', 'Save the date']],
    [['tbi-couple-garden', 'Love story'], ['tb-bouquet-cascade', 'Blooms by Bincy'], ['tbi-couple-church', 'Vow renewal'], ['tb-party-bride-family', 'Family blessings'], ['tbx-couple-field', 'Anniversary'], ['tb-bouquet-round', 'Baptism']]];
  const invReel = () => el('section', { class: 'tbx-reel', 'aria-labelledby': 'tbx-reel-t', html: `
    <div class="tbx-in tbx-reel-head"><h2 class="tbx-h tbx-r" id="tbx-reel-t">Made for every kind of <em>celebration</em></h2>
      <a class="tbi-btn tbx-r" href="#/invitations" data-go="#tbi-designs">Start your invitation</a></div>
    ${TBX_REEL.map((row, r) => `<div class="tbx-row${r ? ' rev' : ''}" aria-hidden="true"><div class="tbx-row-track">${
      [0, 1].map(() => row.map(([img, cap]) => `<figure>${tbxPic(img)}<figcaption>${cap}</figcaption></figure>`).join('')).join('')}</div></div>`).join('')}` });

  function initInvitationsPage() {
    const root = $('.lp-inv'); if (!root) return () => {};
    const timers = [], reduce = u.RM;
    let io = null, onScroll = null, raf = 0, nameT = 0;
    // buttons that scroll to the designs (this is a hash-routed app, so a plain #id link would change the page)
    root.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', lpGo(a.dataset.go)));
    /* hero phone: three couples and a live countdown */
    const hero = $('#tbi', root);
    if (hero) {
      const imgs = [...hero.querySelectorAll('.tbi-photo img')], nameEl = hero.querySelector('[data-names]'), whenEl = hero.querySelector('[data-when]');
      const D = hero.querySelector('[data-d]'), H = hero.querySelector('[data-h]'), M = hero.querySelector('[data-m]'), Sx = hero.querySelector('[data-s]'), bd = root.querySelector('[data-bd]');
      let i = 0, target = new Date(TBI_INVITES[0].date);
      const pad = (n, l = 2) => String(n).padStart(l, '0');
      const tick = () => { const s = Math.max(0, Math.floor((target - new Date()) / 1000));
        D.textContent = pad(Math.floor(s / 86400), 3); H.textContent = pad(Math.floor(s % 86400 / 3600)); M.textContent = pad(Math.floor(s % 3600 / 60)); Sx.textContent = pad(s % 60);
        if (bd) bd.textContent = Math.floor(Math.max(0, new Date(TBI_INVITES[0].date) - new Date()) / 864e5); };
      tick(); timers.push(setInterval(tick, 1000));
      if (!reduce) timers.push(setInterval(() => { if (document.hidden) return;
        imgs[i].classList.remove('on'); i = (i + 1) % imgs.length; void imgs[i].offsetWidth; imgs[i].classList.add('on');
        nameEl.style.opacity = 0;
        clearTimeout(nameT); nameT = setTimeout(() => { const v = TBI_INVITES[i]; nameEl.innerHTML = v.names; whenEl.textContent = v.when; target = new Date(v.date); tick(); nameEl.style.opacity = 1; }, 450);
      }, 5000));
      /* filter chips: the wedding design cards carry data-category */
      const btns = [...hero.querySelectorAll('.tbi-filters button')];
      btns.forEach(b => b.addEventListener('click', () => {
        btns.forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
        const f = b.dataset.f;
        root.querySelectorAll('.lp-coll .grp .cards > .tcard').forEach(c => {
          const show = f === 'all' || (c.dataset.category || '').split(' ').includes(f);
          c.classList.toggle('tbi-hide', !show);
          if (show && !reduce) { c.classList.remove('tbi-fade'); void c.offsetWidth; c.classList.add('tbi-fade'); }
        });
      }));
    }
    /* things fade up as they scroll in */
    const rv = root.querySelectorAll('.tbx-r,.tbx-sc');
    if (reduce || !('IntersectionObserver' in window)) rv.forEach(n => n.classList.add('in'));
    else { io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -40px 0px' }); rv.forEach(n => io.observe(n)); }
    /* the steps line fills as you scroll; each stacked card shrinks and darkens as the next one covers it */
    if (!reduce) {
      const steps = $('#tbx-steps', root), line = steps && steps.querySelector('.tbx-line span'), cards = [...root.querySelectorAll('.tbx-sc')];
      const draw = () => { raf = 0;
        if (line) { const r = steps.getBoundingClientRect(), p = Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height * .9))); line.style.setProperty('--p', p.toFixed(3)); }
        cards.forEach((c, k) => { const nxt = cards[k + 1]; if (!nxt) return;
          const t = Math.min(1, Math.max(0, 1 - (nxt.getBoundingClientRect().top - c.getBoundingClientRect().top) / c.offsetHeight));
          c.style.transform = `scale(${(1 - t * .06).toFixed(4)})`; c.style.filter = `brightness(${(1 - t * .18).toFixed(3)})`; });
      };
      onScroll = () => { if (!raf) raf = requestAnimationFrame(draw); };
      addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll, { passive: true });
      draw();
    }
    return () => { timers.forEach(clearInterval); clearTimeout(nameT); if (io) io.disconnect(); if (onScroll) { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); } cancelAnimationFrame(raf); };
  }

  /* ---------------- invitations: every design and all the detail (#/invitations) ---------------- */
  function invitationsPage() {
    if (teardown) { teardown(); teardown = null; }
    unmount(); document.title = 'Digital Wedding Invitations | Tales & Blooms'; document.body.className = 'is-app is-lp'; window.scrollTo(0, 0);
    lpFont();
    const groups = designGroups();
    // the wedding designs in full (tagged for the filter chips); the other groups have their own page (#/letters) and a card that links to it
    const tagged = id => { const c = designCard(id); if (TBI_CATS[id]) c.dataset.category = TBI_CATS[id]; return c; };
    const sections = groups.map(x => x.g === WEDDING
      ? el('section', { class: 'grp' }, el('h2', {}, x.g), el('div', { class: 'cards' }, x.ids.map(tagged)))
      : moreDesignsCard(x));
    const toTop = () => el('a', { class: 'lp-btn', href: '#lp-collection', onclick: lpGo('#lp-collection') }, 'Choose a design');

    app().textContent = '';
    app().append(el('div', { class: 'lp lp-inv' },
      tbHeader('invitations'),
      invHero(),
      invMarquee(),

      el('section', { class: 'lp-coll lp-page', id: 'lp-collection' }, el('div', { class: 'lp-panel' }, sections)),

      invSteps(),
      invStack(),
      invBento(),
      invReel(),

      el('section', { class: 'lp-sec', id: 'lp-inv-faq' }, el('div', { class: 'lp-in narrow' }, lpH2('Invitation', '', '<b>Questions</b>'),
        lpFaq(FAQ.slice(0, 6)),
        el('div', { class: 'lp-cta2' }, el('p', {}, 'Browse, customise and share a stunning invitation in minutes.'), toTop()))),

      TB() ? TB().footer({ base: '' }) : null));
    lpMotion();
    const invStop = initInvitationsPage();
    teardown = () => { invStop(); lpTimers.forEach(clearInterval); lpTimers = []; if (lpObs) { lpObs.disconnect(); lpObs = null; } };
  }

  /* landing page motion: things fade up as they scroll in (siblings one after another) and the numbers count up */
  function lpMotion() {
    const root = $('.lp'); if (!root) return;
    /* headline and quote take turns: fade out, swap, fade in */
    const swap = (box, i, html) => { const sp = box.firstElementChild; sp.classList.add('out'); setTimeout(() => { if (typeof html === 'string') sp.innerHTML = html; else { sp.textContent = ''; sp.append(...html); } sp.classList.remove('out'); }, 450); };
    const h1 = $('.lp-rot', root), qt = $('.lp-quote', root); let hi = 0, qi = 0;
    if (h1) lpTimers.push(setInterval(() => { if (document.hidden) return; hi = (hi + 1) % HEADLINES.length; swap(h1, hi, HEADLINES[hi]); }, 4800));
    if (qt) lpTimers.push(setInterval(() => { if (document.hidden) return; qi = (qi + 1) % QUOTES.length; swap(qt, qi, ['“' + QUOTES[qi][0] + '”', el('cite', {}, QUOTES[qi][1])]); }, 7000));
    /* reviews glide one card at a time, pausing while someone is reading */
    const track = $('.lp-revs', root);
    if (track && track.children.length > 1 && !u.RM) {
      let hold = false; ['mouseenter', 'focusin', 'touchstart'].forEach(ev => track.addEventListener(ev, () => { hold = true; }, { passive: true }));
      ['mouseleave', 'focusout'].forEach(ev => track.addEventListener(ev, () => { hold = false; }));
      lpTimers.push(setInterval(() => { if (hold || document.hidden) return; const c = track.firstElementChild, w = c.offsetWidth + 24;
        track.scrollTo({ left: track.scrollLeft + w > track.scrollWidth - track.clientWidth + 4 ? 0 : track.scrollLeft + w, behavior: 'smooth' }); }, 4500));
    }
    const hero = $('.tbs', root);
    if (hero && 'IntersectionObserver' in window) new IntersectionObserver(es => { heroVisible(es[0].isIntersecting); }).observe(hero);
    if (u.RM || !('IntersectionObserver' in window)) return;
    const groups = ['.lp-sec .lp-h2', '.lp-coll .lp-h2', '.lp-split .lp-in > *', '.lp-checks li', '.lp-panel .tcard', '.lp-featured .tcard', '.lp-featured .lp-h2', '.lp-cta2', '.lp-steps .lp-in > div', '.lp-faq details', '.lp-reviews .lp-h2', '.lp-revs', '.lp-ig', '.lp-foot > .lp-in > div', '.lp .mrow'];
    const items = [];
    groups.forEach(sel => u.$$(sel, root).forEach(n => { const i = [...n.parentNode.children].indexOf(n); n.classList.add('lp-rv'); n.style.transitionDelay = Math.min(i, 8) * 90 + 'ms'; items.push(n); }));
    const count = b => { const to = +b.dataset.n, t0 = performance.now(); if (!to) return; const f = t => { const k = Math.min(1, (t - t0) / 1100); b.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; b.textContent = '0'; requestAnimationFrame(f); };
    lpObs = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; e.target.classList.add('in'); lpObs.unobserve(e.target); const b = e.target.querySelector && e.target.querySelector('b[data-n]'); if (b) count(b); }), { threshold: .15, rootMargin: '0px 0px -40px 0px' });
    items.forEach(n => lpObs.observe(n));
  }

  function myRow(p) {
    const T = KS.templates[p.t];
    return el('div', { class: 'mrow' },
      el('div', { class: 'mt' }, el('b', {}, p.title || 'Untitled'), el('small', {}, (T ? T.name : p.t) + ' · ' + new Date(p.created).toLocaleDateString())),
      el('a', { class: 'btn', href: B.pageLink(p.id), target: '_blank', rel: 'noopener' }, 'View'),
      el('button', { class: 'btn', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(B.pageLink(p.id)); u.toast('Link copied'); } catch (_) { u.toast(B.pageLink(p.id)); } } }, 'Copy link'),
      el('button', { class: 'btn', type: 'button', onclick: () => { location.hash = '#/edit/' + p.id; } }, 'Edit'),
      el('button', { class: 'link', type: 'button', onclick: () => { if (confirm('Remove this from your list? The page itself stays online.')) { B.forgetPage(p.id); home(); } } }, 'Remove from list'));
  }

  /* ---------------- accounts: sign in, and the dashboard of your pages ---------------- */
  function shell(title, ...kids) {
    if (teardown) { teardown(); teardown = null; }
    unmount(); document.body.className = 'is-app'; window.scrollTo(0, 0); document.title = title + ' · Tales & Tidings';
    app().textContent = '';
    app().append(el('div', { class: 'acct' },
      el('header', { class: 'acct-top' }, el('a', { href: '#/', class: 'acct-home' }, brand()),
        el('nav', {}, el('a', { class: 'btn ghost', href: '#/' }, 'Home'),
          B.signedIn() ? el('button', { class: 'btn ghost', type: 'button', onclick: async () => { await B.signOut(); u.toast('Signed out'); location.hash = '#/'; } }, 'Sign out') : null)),
      el('main', { class: 'acct-main' }, ...kids)));
  }

  function account() {
    if (!B.configured()) return shell('Account', el('div', { class: 'acct-card' }, el('h1', {}, 'Accounts are not switched on yet'),
      el('p', { class: 'help', html: 'Connect a free Supabase project first: open <code>SETUP.md</code> and follow the steps.' })));
    return B.signedIn() ? dashboard() : signIn();
  }

  function signIn(mode) {
    mode = mode || 'in';
    const email = el('input', { type: 'email', required: true, autocomplete: 'email', placeholder: 'you@example.com', id: 'ac-email' });
    const pass = el('input', { type: 'password', required: true, minlength: '6', autocomplete: mode === 'up' ? 'new-password' : 'current-password', id: 'ac-pass' });
    const msg = el('p', { class: 'acct-msg', role: 'status' });
    const btn = el('button', { class: 'btn primary big', type: 'submit' }, mode === 'up' ? 'Create account' : 'Sign in');
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('err', !!bad); };
    const form = el('form', { class: 'acct-form', novalidate: true, onsubmit: async e => {
      e.preventDefault();
      const em = email.value.trim(), pw = pass.value;
      if (!/^\S+@\S+\.\S+$/.test(em)) return say('Please enter your email address.', true);
      if (pw.length < 6) return say('Your password needs at least 6 characters.', true);
      btn.disabled = true; say(mode === 'up' ? 'Creating your account…' : 'Signing in…');
      try {
        const s = mode === 'up' ? await B.signUp(em, pw) : await B.signIn(em, pw);
        if (!s) { btn.disabled = false; return say('Almost there: we sent a link to ' + em + '. Open it to confirm your email, and you will be signed in.'); }
        await B.claimDevicePages();
        u.toast(mode === 'up' ? 'Welcome! Your account is ready.' : 'Welcome back');
        if (location.hash === '#/account') dashboard(); else location.hash = '#/account';
      } catch (err) { btn.disabled = false; say(err.message || 'Something went wrong.', true); }
    } },
      el('label', { for: 'ac-email' }, 'Email'), email,
      el('label', { for: 'ac-pass' }, 'Password'), pass, mode === 'up' ? el('p', { class: 'help' }, 'At least 6 characters.') : null,
      btn, msg);
    const forgot = el('button', { class: 'link', type: 'button', onclick: async () => {
      const em = email.value.trim(); if (!/^\S+@\S+\.\S+$/.test(em)) { email.focus(); return say('Type your email above, then tap "Forgot password" again.', true); }
      try { await B.resetPassword(em); say('If there is an account for ' + em + ', a link to choose a new password is on its way.'); } catch (err) { say(err.message, true); }
    } }, 'Forgot password?');
    const local = B.myPages().length;
    shell(mode === 'up' ? 'Create account' : 'Sign in', el('div', { class: 'acct-card' },
      el('h1', {}, mode === 'up' ? 'Create your free account' : 'Sign in'),
      el('p', { class: 'acct-sub' }, 'Keep every invitation, letter and birthday page you publish in one place, and edit them from any phone or computer.'),
      local ? el('div', { class: 'notice' }, 'The ' + (local === 1 ? 'page' : local + ' pages') + ' you published in this browser will move into your account when you sign in.') : null,
      form,
      el('div', { class: 'acct-alt' }, mode === 'up'
        ? el('span', {}, 'Already have an account? ', el('button', { class: 'link', type: 'button', onclick: () => signIn('in') }, 'Sign in'))
        : el('span', {}, 'New here? ', el('button', { class: 'link', type: 'button', onclick: () => signIn('up') }, 'Create an account')),
        mode === 'in' ? forgot : null)));
    email.focus();
  }

  async function dashboard() {
    const list = el('div', { class: 'dash-list' }, el('p', { class: 'help' }, 'Loading your pages…'));
    const who = (B.user() || {}).email || '';
    shell('My dashboard',
      el('div', { class: 'dash-head' }, el('div', {}, el('h1', {}, 'My pages'), who ? el('p', { class: 'help' }, 'Signed in as ' + who) : null),
        el('a', { class: 'btn primary', href: '#/invitations' }, '+ Create a new page')),
      list);
    let pages, drafts;
    try { await B.claimDevicePages(); [pages, drafts] = await Promise.all([B.accountPages(), B.accountDrafts()]); }
    catch (e) {
      if (!B.signedIn()) { u.toast('Please sign in again.'); return signIn(); }
      list.textContent = ''; return list.append(el('p', { class: 'err' }, e.message || 'Could not load your pages.'), el('button', { class: 'btn', type: 'button', onclick: dashboard }, 'Try again'));
    }
    if (location.hash.replace(/^#\/?/, '') !== 'account') return; // moved on while loading
    list.textContent = '';
    if (!pages.length && !drafts.length) return list.append(el('div', { class: 'dash-empty' }, el('h2', {}, 'No pages yet'), el('p', {}, 'Pick a design and make it yours. Your work saves here as you go, and stays ready to edit after you publish.'), el('a', { class: 'btn primary', href: '#/invitations' }, 'Choose a design')));
    if (drafts.length) list.append(el('h2', { class: 'dash-sub' }, 'Drafts', el('small', {}, ' · not published yet')), ...drafts.map(p => dashRow(p, true)));
    if (pages.length) list.append(el('h2', { class: 'dash-sub' }, 'Published'), ...pages.map(p => dashRow(p)));
  }

  /* ---------------- asking to publish ----------------
     Pages wait for the site owner before guests can open them (supabase/setup.sql). The maker leaves a name and a WhatsApp
     number (saved on the page, for the admin page), then sends the owner a WhatsApp message with the page's details.
     pg: { id, key, title, design, status }; show(...nodes) fills the dialog, close() shuts it. */
  const CONTACT_LS = 'ks.contact';
  function publishAsk(pg, show, close) {
    const link = B.pageLink(pg.id);
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(CONTACT_LS) || '{}') || {}; } catch (_) {}
    if (pg.status === 'off') return show(el('h2', {}, 'Saved'), el('p', {}, 'This page is offline right now, so guests cannot open it. Message us if you would like it back.'),
      el('div', { class: 'dact' }, el('a', { class: 'btn primary', href: waHref('Hello Tales & Tidings! My page ' + pg.id + ' is offline. Could you put it back?'), target: '_blank', rel: 'noopener' }, 'Message us on WhatsApp'),
        el('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Close')));
    const name = el('input', { type: 'text', id: 'pa-name', autocomplete: 'name', maxlength: '80', required: true, value: saved.name || '' });
    const phone = el('input', { type: 'tel', id: 'pa-phone', autocomplete: 'tel', inputmode: 'tel', maxlength: '20', required: true, placeholder: '+91 98765 43210', value: saved.phone || '' });
    const err = el('p', { class: 'err', role: 'alert' }), send = el('button', { class: 'btn primary', type: 'submit' }, 'Continue');
    show(el('h2', {}, 'Saved ✨ One last step'),
      el('p', {}, 'Your invitation is saved and you can preview it any time. We publish every invitation personally: send us a message and we will make it live, and help with anything you would like changed or made more personal.'),
      el('form', { class: 'pub-form', novalidate: true, onsubmit: async e => {
        e.preventDefault(); err.textContent = '';
        const n = name.value.trim(), ph = phone.value.trim();
        if (!n) { err.textContent = 'Please type your name.'; return name.focus(); }
        if (!/^[0-9+ ()-]{8,20}$/.test(ph) || ph.replace(/\D/g, '').length < 8) { err.textContent = 'Please type a phone number we can WhatsApp.'; return phone.focus(); }
        send.disabled = true; send.textContent = 'Sending…';
        try { await B.requestPublish(pg.id, pg.key, n, ph); }
        catch (x) { err.textContent = x.message || 'That did not work. Please try again.'; send.disabled = false; send.textContent = 'Continue'; return; }
        try { localStorage.setItem(CONTACT_LS, JSON.stringify({ name: n, phone: ph })); } catch (_) {}
        const msg = 'Hello Tales & Tidings! I would like to publish my invitation.\nName: ' + n + '\nDesign: ' + (pg.design || '') + (pg.title ? '\nTitle: ' + pg.title : '') + '\nPage code: ' + pg.id + '\nPreview: ' + link;
        show(el('h2', {}, 'Nearly there'), el('p', {}, 'Tap below to send us the message on WhatsApp. We will reply to talk about publishing it and any changes you would like.'),
          el('div', { class: 'dact' },
            el('a', { class: 'btn primary', href: waHref(msg), target: '_blank', rel: 'noopener' }, 'Open WhatsApp'),
            el('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, 'Preview it'),
            el('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Done')),
          el('p', { class: 'help', style: 'margin-top:14px' }, 'Until it is published, only you can open the preview link. You can keep editing in the meantime, on any device: tap “My edit link” in the editor to send yourself your private edit link.'));
      } },
        el('label', { for: 'pa-name' }, 'Your name'), name,
        el('label', { for: 'pa-phone' }, 'Your WhatsApp number'), phone,
        err,
        el('div', { class: 'dact' }, send, el('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, 'Preview it'), el('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Later'))));
    setTimeout(() => (name.value ? phone : name).focus(), 50);
  }
  // the same, in its own window (from the dashboard)
  function publishAskDialog(pg) {
    const ov = el('div', { class: 'ov' }), dlg = el('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true' }); ov.append(dlg); document.body.append(ov);
    publishAsk(pg, (...kids) => { dlg.textContent = ''; dlg.append(...kids); }, () => ov.remove());
  }

  function dashRow(p, isDraft) {
    const d = p.data || {}, T = KS.templates[d.t];
    let title = ''; try { title = T && T.title ? T.title(d.d || {}) : ''; } catch (_) {}
    const link = B.pageLink(p.id), day = x => new Date(x).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    const row = el('div', { class: 'dash-row' },
      el('div', { class: 'dash-thumb', html: (T && T.thumb) || '' }),
      el('div', { class: 'dash-info' }, el('b', {}, title || (T ? T.name : 'Untitled'),
          !isDraft && p.status === 'pending' ? el('span', { class: 'dash-badge wait' }, p.requested_at ? 'Waiting to be published' : 'Not published yet') : null,
          !isDraft && p.status === 'off' ? el('span', { class: 'dash-badge off' }, 'Offline') : null),
        el('small', {}, (T ? T.name : d.t || '') + (isDraft ? ' · saved ' : ' · updated ') + day(p.updated_at) + (p.updated_at !== p.created_at ? ' · started ' + day(p.created_at) : ''))),
      el('div', { class: 'dash-act' },
        isDraft ? el('a', { class: 'btn primary', href: '#/draft/' + p.id }, 'Continue') : [
          el('a', { class: 'btn primary', href: '#/edit/' + p.id }, 'Edit'),
          p.status === 'pending' ? el('button', { class: 'btn', type: 'button', onclick: () => publishAskDialog({ id: p.id, key: '', title, design: T ? T.name : '', status: p.status }) }, 'Ask to publish') : null,
          el('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, p.status === 'live' || !p.status ? 'View' : 'Preview'),
          el('button', { class: 'btn', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); u.toast('Link copied'); } catch (_) { u.toast(link); } } }, 'Copy link')],
        el('button', { class: 'link danger', type: 'button', onclick: async () => {
          if (!confirm(isDraft ? 'Delete this draft and its photos? This cannot be undone.' : 'Delete "' + (title || 'this page') + '" and its photos and songs? The link will stop working for everyone. This cannot be undone.')) return;
          try {
            if (isDraft) await B.deleteDraft(p.id, d); else { await B.deletePage(p.id, d); B.forgetPage(p.id); }
            const head = row.previousElementSibling; row.remove();
            if (head && head.matches('.dash-sub') && !(head.nextElementSibling && head.nextElementSibling.matches('.dash-row'))) head.remove();
            u.toast(isDraft ? 'Draft deleted' : 'Page deleted'); if (!$('.dash-row')) dashboard();
          } catch (e) { u.toast(e.message); }
        } }, 'Delete')));
    return row;
  }

  function resetPassword() {
    if (!B.signedIn()) { u.toast('That link has expired. Ask for a new one.'); return signIn(); }
    const pass = el('input', { type: 'password', minlength: '6', autocomplete: 'new-password', id: 'rp-pass' });
    const msg = el('p', { class: 'acct-msg', role: 'status' }), btn = el('button', { class: 'btn primary big', type: 'submit' }, 'Save new password');
    shell('New password', el('div', { class: 'acct-card' }, el('h1', {}, 'Choose a new password'),
      el('form', { class: 'acct-form', novalidate: true, onsubmit: async e => {
        e.preventDefault();
        if (pass.value.length < 6) { msg.textContent = 'At least 6 characters, please.'; msg.classList.add('err'); return; }
        btn.disabled = true;
        try { await B.setPassword(pass.value); u.toast('Password changed'); location.hash = '#/account'; }
        catch (err) { btn.disabled = false; msg.textContent = err.message; msg.classList.add('err'); }
      } }, el('label', { for: 'rp-pass' }, 'New password'), pass, btn, msg)));
    pass.focus();
  }

  /* editing: a published page { id, key, page }. draft: a draft saved in the account { id, data } */
  /* editor settings, per device */
  const EDP = 'ks.editor';
  function edPrefs() { let p = {}; try { p = JSON.parse(localStorage.getItem(EDP) || '{}') || {}; } catch (_) {} return Object.assign({ layout: 'page', jump: true, inline: true }, p); }
  function saveEdPrefs(p) { try { localStorage.setItem(EDP, JSON.stringify(p)); } catch (_) {} }

  async function editor(tplId, editing, draft) {
    await loadAll();
    const T = KS.templates[tplId]; if (!T) return (location.hash = '#/');
    if (teardown) { teardown(); teardown = null; }
    unmount(); document.body.className = 'is-app'; window.scrollTo(0, 0); document.title = 'Editing: ' + T.name;

    const blankMusic = () => Object.assign({ type: 'none', id: '', src: '', name: '' }, u.clone(T.defaultMusic || {}));
    const draftKey = 'ks.draft.' + T.id;
    /* New invitations save themselves to the database (as a page that is not published yet) a moment after the first change,
       so nothing is lost and the maker can carry on from any device with the private edit link. Only the admin makes it live.
       Older account drafts (#/draft/...) keep saving as drafts. */
    const autoPage = !draft && B.configured();
    const cloud = !editing && !autoPage && B.configured() && B.signedIn(); // an older account draft: saved to the account's drafts
    let draftId = draft ? draft.id : '', fromDevice = false;
    let data, music, restored = false;
    if (editing) { data = Object.assign(u.clone(T.sample), editing.page.d || {}); music = Object.assign(blankMusic(), editing.page.m || {}); }
    else if (draft) { data = Object.assign(u.clone(T.sample), draft.data.d || {}); music = Object.assign(blankMusic(), draft.data.m || {}); }
    else {
      try { const dr = JSON.parse(localStorage.getItem(draftKey) || 'null'); if (dr && dr.d) { data = Object.assign(u.clone(T.sample), dr.d); music = Object.assign(blankMusic(), dr.m || {}); restored = true; fromDevice = cloud; } } catch (_) {}
      if (!data) { data = u.clone(T.sample); music = blankMusic(); }
    }

    if (T.migrate) T.migrate(data); // lets a template upgrade fields saved by an older version

    /* preview iframe */
    let ready = false, live = false, timer = 0, saveT = 0, typing = false, ed = null;
    const prefs = edPrefs();
    const iframe = el('iframe', { src: location.pathname + '?preview=1', title: 'Preview' });
    // the text boxes in the form, so the preview can match words on designs that do not mark them
    const textPaths = () => T.schema.flatMap(sec => sec.fields.flatMap(f => {
      const isT = x => x.type === 'text' || x.type === 'textarea';
      if (isT(f)) return typeof data[f.key] === 'string' ? [[f.key, data[f.key]]] : [];
      if (f.type === 'repeater' && Array.isArray(data[f.key])) return data[f.key].flatMap((it, i) => f.fields.filter(isT).filter(sf => typeof it[sf.key] === 'string').map(sf => [f.key + '.' + i + '.' + sf.key, it[sf.key]]));
      return [];
    }));
    const send = () => {
      if (!ready || live || typing) return; // never redraw under someone typing in the preview
      iframe.contentWindow.postMessage({ type: 'ks-render', t: T.id, d: data, m: music, live: false,
        tools: { jump: prefs.jump, inline: prefs.inline, say: ed ? ed.sayMap() : {}, fields: prefs.jump || prefs.inline ? textPaths() : [] } }, '*');
    };
    const narrow = () => matchMedia('(max-width: 900px)').matches;
    const showTab = t => { root.dataset.tab = t; [...tabs.children].forEach((b, i) => b.setAttribute('aria-selected', String((i === 0) === (t === 'edit')))); };
    const onMsg = e => {
      if (e.source !== iframe.contentWindow || !e.data) return;
      const m = e.data;
      if (m.type === 'ks-ready') { ready = true; send(); }
      else if (m.type === 'ks-pick') { if (narrow()) showTab('edit'); ed.reveal(m.page ? { page: m.page } : { path: m.path }); }
      else if (m.type === 'ks-edit-start') { typing = true; if (!narrow()) ed.reveal({ path: m.path }); }
      else if (m.type === 'ks-edit') ed.setValue(m.path, m.value);
      else if (m.type === 'ks-edit-done') { typing = false; send(); }
    };
    addEventListener('message', onMsg);
    /* drafts: saved a moment after each change, to the account when signed in, otherwise to this browser */
    const statusWord = () => editing ? (editing.admin ? 'editing as admin · ' : '') + (editing.status === 'live' ? 'live: press Save changes to update it' : editing.status === 'off' ? 'saved · offline' : 'saved · not published yet')
      : autoPage ? 'saves automatically' : cloud ? (draft ? 'draft saved to your account' : 'draft saves to your account') : 'draft saved on this device';
    const status = el('small', {}, statusWord());
    let dirty = false, saving = false, again = false;
    // autosave to the page itself: always before it is live (a live page changes only when Save changes is pressed)
    const autoSaving = () => autoPage && !(editing && editing.status === 'live');
    const payloadNow = () => {
      const pl = { v: 1, t: T.id, d: u.clone(data), m: u.clone(music) };
      if (pl.m.type === 'upload' && !pl.m.src) pl.m = { type: 'none' };
      if (pl.m.type === 'youtube' && !u.youtubeId(pl.m.src)) pl.m = { type: 'none' };
      if (pl.m.type === 'library' && !KS.trackOf(pl.m.id)) pl.m = { type: 'none' };
      if (pl.m.type === 'none') pl.m = { type: 'none' };
      return pl;
    };
    const titleNow = d => { try { return T.title ? T.title(d) : ''; } catch (_) { return ''; } };
    // uploaded photos and songs have permanent addresses now: use them in the editor from here on
    const keepUploads = out => {
      Object.keys(out.d).forEach(k => { if (JSON.stringify(out.d[k]) !== JSON.stringify(data[k]) && hasBlobs(data[k])) data[k] = out.d[k]; });
      if (out.m && out.m.src && u.isBlobUrl(music.src)) music.src = out.m.src;
    };
    const savePageData = (id, key, out) => editing && editing.admin ? B.adminUpdatePage(id, out) : B.updatePage(id, key, out);
    async function savePage() {
      if (saving) { again = true; return; }
      saving = true; dirty = false; status.textContent = 'Saving…';
      try {
        const pl = payloadNow();
        if (!editing) {
          const id = B.newId(), key = B.newKey();
          const out = await B.uploadBlobs(pl, id);
          await B.createPage(id, key, out);
          editing = { id, key, page: out, status: 'pending' };
          B.rememberPage({ id, key, t: T.id, title: titleNow(out.d) || T.name, created: Date.now() });
          try { localStorage.removeItem(draftKey); } catch (_) {}
          if (/^#\/new\//.test(location.hash)) history.replaceState(null, '', '#/edit/' + id);
          keepUploads(out); linkBtn.hidden = false;
        } else {
          const out = await B.uploadBlobs(pl, editing.id);
          await savePageData(editing.id, editing.key, out);
          editing.page = out; keepUploads(out);
          if (editing.key) { const rec = B.myPages().find(x => x.id === editing.id); B.rememberPage(Object.assign({ created: Date.now() }, rec || {}, { id: editing.id, key: editing.key, t: T.id, title: titleNow(out.d) || T.name })); }
        }
        status.textContent = statusWord();
      } catch (e) { dirty = true; status.textContent = 'Not saved yet: ' + (e.message || 'check your connection'); }
      saving = false;
      if (again) { again = false; if (autoSaving()) savePage(); }
    }
    const saveLocal = () => { try { localStorage.setItem(draftKey, JSON.stringify({ d: stripBlobs(data), m: stripBlobs(music) })); } catch (_) {} };
    async function saveCloud() {
      if (saving) { again = true; return; }
      saving = true; dirty = false; status.textContent = 'Saving…';
      try {
        if (!draftId) { draftId = B.newId(); if (location.hash.startsWith('#/new/')) history.replaceState(null, '', '#/draft/' + draftId); }
        const found = await B.uploadBlobMap({ d: data, m: music }, 'drafts/' + draftId);
        B.swapUrls(data, found); B.swapUrls(music, found); // photos now live online, so the draft keeps them
        if (editing) { saving = false; return; } // published meanwhile: no draft needed any more
        await B.saveDraft(draftId, { v: 1, t: T.id, d: stripBlobs(data), m: stripBlobs(music) });
        if (fromDevice) { try { localStorage.removeItem(draftKey); } catch (_) {} fromDevice = false; }
        status.textContent = 'Saved to your account';
      } catch (e) { dirty = true; status.textContent = 'Not saved yet: ' + (e.message || 'try again'); }
      saving = false;
      if (again && !editing) { again = false; saveCloud(); }
    }
    const saveNow = () => { clearTimeout(saveT); if (!dirty) return; if (autoSaving()) return savePage(); if (editing) return; if (cloud) saveCloud(); else { dirty = false; saveLocal(); } };
    const changed = () => {
      clearTimeout(timer); timer = setTimeout(send, 220);
      if (autoSaving() || !editing) { dirty = true; clearTimeout(saveT); saveT = setTimeout(saveNow, autoSaving() || cloud ? 1500 : 700); }
    };
    const onLeave = e => { if ((cloud || autoSaving()) && (dirty || saving)) { saveNow(); e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', onLeave);
    if (restored && autoSaving()) { dirty = true; saveT = setTimeout(saveNow, 1500); } // a draft from this browser: save it as a page too

    /* layout */
    const formHost = el('div'), musicHost = el('div');
    const liveBtn = el('button', { type: 'button', class: 'btn', onclick: () => {
      live = !live; liveBtn.textContent = live ? '■ Stop' : '▶ Play as a visitor';
      if (live) iframe.contentWindow.postMessage({ type: 'ks-render', t: T.id, d: data, m: music, live: true }, '*'); else send();
    } }, '▶ Play as a visitor');
    const frame = el('div', { class: 'pvframe' }, iframe);
    const dev = el('div', { class: 'seg dev' }, ['Phone', 'Desktop'].map((n, i) => el('button', { type: 'button', 'aria-pressed': String(i === 0), onclick: e => {
      frame.classList.toggle('desktop', i === 1); [...e.target.parentNode.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    } }, n)));
    const tabs = el('div', { class: 'tabs', role: 'tablist' }, ['edit', 'preview'].map(t => el('button', { role: 'tab', type: 'button', 'aria-selected': String(t === 'edit'), onclick: e => {
      root.dataset.tab = t; [...tabs.children].forEach(b => b.setAttribute('aria-selected', String(b === e.currentTarget)));
    } }, t === 'edit' ? 'Edit' : 'Preview')));
    const pubBtn = el('button', { type: 'button', class: 'btn primary', onclick: () => publish() }, editing && editing.status === 'live' ? 'Save changes' : editing && editing.admin ? 'Save' : 'Publish');
    // the private edit link: carry on from any phone or computer (shown once the page is saved, never to the admin)
    const linkBtn = el('button', { type: 'button', class: 'btn', hidden: !(editing && editing.key && !editing.admin), onclick: () => editLinkDialog() }, '🔗', el('span', { class: 'hide-s' }, ' My edit link'));
    async function editLinkDialog() {
      if (dirty || saving) { saveNow(); for (let i = 0; (saving || dirty) && i < 150; i++) await new Promise(r => setTimeout(r, 100)); }
      if (!editing || !editing.key) return u.toast('Saving your invitation first… try again in a moment.');
      const link = B.editLink(editing.id, editing.key);
      const ov = el('div', { class: 'ov' }), close = () => ov.remove();
      const box = el('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Your private edit link' }); box.addEventListener('focus', () => box.select());
      ov.append(el('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true' },
        el('h2', {}, 'Your private edit link'),
        el('p', {}, 'Open this link on any phone or computer to carry on editing your invitation. Keep it to yourself: anyone with it can change your invitation. Your guests get a different link once it is published.'),
        el('div', { class: 'linkbox' }, box, el('button', { class: 'btn', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); u.toast('Link copied'); } catch (_) { box.select(); u.toast('Press Cmd/Ctrl+C to copy'); } } }, 'Copy')),
        el('div', { class: 'dact' },
          el('a', { class: 'btn primary', href: 'https://wa.me/?text=' + encodeURIComponent('My invitation on Tales & Tidings. Private edit link, do not share: ' + link), target: '_blank', rel: 'noopener' }, 'Send it to my WhatsApp'),
          el('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Close')),
        el('p', { class: 'help', style: 'margin-top:14px' }, 'Tip: in WhatsApp, choose “Message yourself” (your own name at the top of the list). Lost the link? Message us and we will send you a new one.')));
      document.body.append(ov);
    }
    /* how the editor works: form arranged by page or by topic, tap-to-find, type in the preview. Remembered on this device. */
    const setPanel = el('div', { class: 'edset', hidden: true, role: 'dialog', 'aria-label': 'Editor settings' });
    const drawSettings = () => {
      const opt = (k, title, help) => { const c = el('input', { type: 'checkbox' }); c.checked = !!prefs[k];
        c.addEventListener('change', () => { prefs[k] = c.checked; saveEdPrefs(prefs); send(); });
        return el('label', { class: 'es-row' }, c, el('span', {}, el('b', {}, title), el('small', {}, help))); };
      setPanel.textContent = '';
      setPanel.append(el('h3', {}, 'How the editor works'),
        el('div', { class: 'es-blk' }, el('b', {}, 'Arrange the form'),
          T.pagesOf ? el('div', { class: 'seg' }, [['page', 'By page'], ['topic', 'By topic']].map(([v, l]) => el('button', { type: 'button', 'aria-pressed': String(prefs.layout === v),
            onclick: () => { prefs.layout = v; saveEdPrefs(prefs); buildForm(); drawSettings(); } }, l))) : null,
          el('small', {}, T.pagesOf ? (prefs.layout === 'page' ? 'One card per page your visitor sees, with its words, guide and photos together.' : 'Grouped by kind of setting, the classic way.')
            : 'This design is one long page, so its settings are grouped by topic.')),
        opt('jump', 'Tap the preview to find a setting', 'Tap a page or any words in the preview and the form opens right there.'),
        opt('inline', 'Type straight into the preview', 'Tap any words in the preview and type over them. The form updates too.'),
        el('div', { class: 'dact' }, el('button', { type: 'button', class: 'btn', onclick: () => { setPanel.hidden = true; } }, 'Done')));
    };
    const setBtn = el('button', { type: 'button', class: 'btn ghost', 'aria-label': 'Editor settings', 'aria-expanded': 'false', onclick: () => {
      setPanel.hidden = !setPanel.hidden; setBtn.setAttribute('aria-expanded', String(!setPanel.hidden)); if (!setPanel.hidden) drawSettings();
    } }, '⚙', el('span', { class: 'hide-s' }, ' Settings'));
    const root = el('div', { class: 'ed', 'data-tab': 'edit' },
      el('div', { class: 'ed-top' },
        el('button', { type: 'button', class: 'btn ghost', onclick: () => {
          const leave = () => { location.hash = editing && editing.admin ? '#/' : B.signedIn() ? '#/account' : '#/'; };
          if (autoSaving() && editing) { saveNow(); return leave(); } // saved already (and any last change goes now)
          if (editing ? confirm('Leave the editor? Changes you have not saved will be lost.') : cloud || autoPage || confirm('Leave the editor? Your work is saved as a draft on this device (photos and songs will need adding again).')) leave();
        } }, '← Back'),
        el('div', { class: 'ttl' }, T.name, status), tabs, el('div', { class: 'edset-wrap' }, setBtn, setPanel), linkBtn, pubBtn),
      el('div', { class: 'ed-main' },
        el('div', { class: 'ed-form' },
          restored || draft ? el('div', { class: 'draftbar' }, el('span', {}, draft ? 'Carrying on with your draft.' : 'Restored your last draft.'), el('button', { class: 'link', type: 'button', onclick: () => {
            if (!confirm('Start over from the sample? This draft will be deleted.')) return;
            dirty = false; clearTimeout(saveT); try { localStorage.removeItem(draftKey); } catch (_) {}
            if (draftId) B.deleteDraft(draftId, { d: data, m: music }).catch(() => {});
            if (location.hash === '#/new/' + T.id) editor(tplId); else location.hash = '#/new/' + T.id;
          } }, 'Start over')) : null,
          formHost, el('details', { class: 'sec' }, el('summary', {}, 'Music'), el('div', { class: 'secbody' }, musicHost))),
        el('div', { class: 'ed-pv' }, el('div', { class: 'pvbar' }, dev, liveBtn, el('button', { class: 'btn ghost', type: 'button', onclick: () => { ready && (live = false, liveBtn.textContent = '▶ Play as a visitor', send()); } }, '↻ Refresh')), el('div', { class: 'pvstage' }, frame))));
    app().textContent = ''; app().append(root);

    function buildForm() {
      ed = KS.buildEditor(formHost, T.schema, data, changed, { emoji: !!T.emoji, layout: T.pagesOf ? prefs.layout : 'topic', pagesOf: T.pagesOf || null, sayHint: T.sayHint || null,
        onPage: id => { if (prefs.jump && ready && !live) iframe.contentWindow.postMessage({ type: 'ks-show', page: id }, '*'); } });
      send();
    }
    buildForm();
    const me = KS.buildMusicEditor(musicHost, music, changed);
    teardown = () => { removeEventListener('message', onMsg); removeEventListener('beforeunload', onLeave); clearTimeout(timer); saveNow(); me.stop(); };
    if (fromDevice) { dirty = true; saveNow(); } // a draft from before signing in moves into the account

    /* publishing */
    async function publish() {
      const ov = el('div', { class: 'ov' }), dlg = el('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true' }); ov.append(dlg); document.body.append(ov);
      const close = () => ov.remove();
      const show = (...kids) => { dlg.textContent = ''; dlg.append(...kids); };

      if (!B.configured()) {
        return show(el('h2', {}, 'One setup step left'), el('p', {}, 'Publishing needs a free Supabase project to store your page, photos and song. It takes about five minutes.'),
          el('p', { html: 'Open <code>SETUP.md</code> in your project folder and follow the steps, then come back. Your draft is saved.' }), el('div', { class: 'dact' }, el('button', { class: 'btn primary', type: 'button', onclick: close }, 'OK')));
      }
      clearTimeout(saveT);
      for (let i = 0; saving && i < 150; i++) await new Promise(r => setTimeout(r, 100)); // let a draft save finish first
      const payload = payloadNow();
      const bar = el('i'), msg = el('p', {}, 'Getting things ready…');
      show(el('h2', {}, editing ? 'Saving your page…' : 'Saving your invitation…'), msg, el('div', { class: 'bar' }, bar));
      const wasNew = !editing;
      try {
        const id = editing ? editing.id : B.newId(), key = editing ? editing.key : B.newKey();
        const out = await B.uploadBlobs(payload, id, (d, n) => { msg.textContent = n ? 'Uploading photos and music (' + d + ' of ' + n + ')…' : 'Saving…'; bar.style.width = (n ? Math.round(d / n * 80) : 30) + '%'; });
        if (JSON.stringify(out).length > 280000) throw new Error('There is too much text on this page. Try shortening it.');
        msg.textContent = 'Saving…'; bar.style.width = '92%';
        if (editing) await savePageData(id, key, out); else await B.createPage(id, key, out);
        dirty = false;
        bar.style.width = '100%';
        if (key) B.rememberPage({ id, key, t: T.id, title: T.title ? T.title(out.d) : T.name, created: Date.now(), claimed: B.signedIn() ? B.user().id : undefined });
        if (!editing) {
          try { localStorage.removeItem(draftKey); } catch (_) {} editing = { id, key, page: out }; pubBtn.textContent = 'Save changes'; status.textContent = 'editing a published page'; dirty = false;
          if (draftId) { B.deleteDraft(draftId, null, true).catch(() => {}); draftId = ''; } // published now: the draft is done, its photos stay (the page uses them)
          if (/^#\/(new|draft)\//.test(location.hash)) history.replaceState(null, '', '#/edit/' + id);
        }
        // published pictures now have permanent addresses: use them in the editor from here on
        Object.keys(out.d).forEach(k => { if (JSON.stringify(out.d[k]) !== JSON.stringify(data[k]) && hasBlobs(data[k])) data[k] = out.d[k]; });
        if (out.m && out.m.src && u.isBlobUrl(music.src)) music.src = out.m.src;
        const link = B.pageLink(id);
        // new pages wait for the site owner: ask to publish. Saved changes to a live page show straight away.
        const st = wasNew ? 'pending' : (editing.status || 'live'); editing.status = st;
        if (editing.admin) return show(el('h2', {}, 'Saved'), el('p', {}, st === 'live' ? 'The invitation is live, so guests see the changes straight away.' : 'Saved. Guests cannot open it until you make it live on the admin page.'),
          el('div', { class: 'dact' }, el('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, st === 'live' ? 'Open it' : 'Preview it'), el('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Keep editing')));
        linkBtn.hidden = false;
        if (st !== 'live') return publishAsk({ id, key, title: titleNow(out.d), design: T.name, status: st }, show, close);
        const box = el('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Your link' }); box.addEventListener('focus', () => box.select());
        show(el('h2', {}, 'Changes saved ✨'), el('p', {}, 'Your invitation is live, so guests see the changes straight away. Send this link to anyone. It opens on any phone or computer.'),
          el('div', { class: 'linkbox' }, box, el('button', { class: 'btn primary', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); u.toast('Link copied'); } catch (_) { box.select(); u.toast('Press Cmd/Ctrl+C to copy'); } } }, 'Copy')),
          el('div', { class: 'dact' },
            el('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, 'Open it'),
            navigator.share ? el('button', { class: 'btn', type: 'button', onclick: () => navigator.share({ title: document.title, url: link }).catch(() => {}) }, 'Share…') : null,
            el('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Keep editing'),
            el('button', { class: 'btn ghost', type: 'button', onclick: () => { close(); location.hash = B.signedIn() ? '#/account' : '#/'; } }, 'Done')),
          B.signedIn() ? el('p', { class: 'help', style: 'margin-top:14px' }, 'Saved to your account. Change it any time from your dashboard, on any device.')
            : el('p', { class: 'help', style: 'margin-top:14px' }, 'You can change it any time from this browser: open it from “Your pages” on the home page.'));
      } catch (e) {
        show(el('h2', {}, 'That did not work'), el('p', { class: 'err' }, e.message || 'Something went wrong.'), el('p', {}, 'Your work is still here. Check your connection and try again.'),
          el('div', { class: 'dact' }, el('button', { class: 'btn primary', type: 'button', onclick: () => { close(); publish(); } }, 'Try again'), el('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Close')));
      }
    }
  }

  async function route() {
    const h = location.hash.replace(/^#\/?/, '').split('/');
    await loadAll();
    if (h[0] === 'new' && KS.templates[h[1]]) return editor(h[1]);
    if (h[0] === 'account') return account();
    if (h[0] === 'letters') return lettersPage();
    if (h[0] === 'invitations' || h[0] === 'designs') return invitationsPage(); // "designs" was the old address
    if (h[0] === 'how') { // "how it works" lives on the invitations page
      invitationsPage(); history.replaceState(null, '', location.pathname + location.search + '#/invitations');
      const c = $('#lp-how'); if (c) c.scrollIntoView(); return;
    }
    if (h[0] === 'reset') return resetPassword();
    if (SECTIONS[h[0]]) { // a part of the home page: scroll there, then drop the "#/..." so the same link works again
      const was = !!$('.lp'); if (!was) home();
      const c = $(SECTIONS[h[0]]); history.replaceState(null, '', location.pathname + location.search);
      if (c) c.scrollIntoView({ behavior: was && !u.RM ? 'smooth' : 'auto' });
      return;
    }
    if (h[0] === 'draft' && h[1]) {
      if (!B.signedIn()) { u.toast('Sign in to open your drafts.'); location.hash = '#/account'; return; }
      try { const d = await B.getDraft(h[1]); if (!d || !KS.templates[d.t]) throw new Error('missing'); return editor(d.t, null, { id: h[1], data: d }); }
      catch (_) { u.toast('Could not open that draft.'); location.hash = '#/account'; return; }
    }
    if (h[0] === 'edit' && h[1] && h[2]) { // a private edit link (#/edit/ID/KEY): remember it on this device, then edit
      let mine = null; try { mine = await B.getMyPage(h[1], h[2]); } catch (_) {}
      history.replaceState(null, '', location.pathname + location.search + '#/edit/' + h[1]); // keep the key out of the address bar
      if (!mine || !mine.page || !KS.templates[mine.page.t]) { u.toast('This edit link does not work any more. Message us on WhatsApp for a new one.'); location.hash = '#/'; return; }
      const T0 = KS.templates[mine.page.t], old = B.myPages().find(p => p.id === h[1]);
      let title = ''; try { title = T0.title ? T0.title(mine.page.d || {}) : ''; } catch (_) {}
      B.rememberPage(Object.assign({ created: Date.now() }, old || {}, { id: h[1], key: h[2], t: mine.page.t, title: title || T0.name }));
      return editor(mine.page.t, { id: h[1], key: h[2], page: mine.page, status: mine.status });
    }
    if (h[0] === 'edit' && h[1]) {
      const rec = B.myPages().find(p => p.id === h[1]);
      if (!rec && !B.signedIn()) { u.toast('This page can only be changed from the phone or computer it was made on. Message us on WhatsApp for help.'); location.hash = '#/'; return; }
      try {
        const mine = await B.getMyPage(h[1], rec ? rec.key : '');
        if (mine && mine.page && mine.page.t) return editor(mine.page.t, { id: h[1], key: rec ? rec.key : '', page: mine.page, status: mine.status });
        const adm = await B.adminGetPage(h[1]); // the admin, editing a customer's page
        if (adm && adm.page && adm.page.t) return editor(adm.page.t, { id: h[1], key: '', page: adm.page, status: adm.status, admin: true });
        throw new Error('missing');
      }
      catch (_) { u.toast('Could not load that page right now.'); location.hash = B.signedIn() ? '#/account' : '#/'; return; }
    }
    home();
  }

  /* ---------------- boot ---------------- */
  function boot() {
    const q = new URLSearchParams(location.search);
    if (q.has('p')) return viewer(q.get('p'));
    if (q.has('preview')) return previewMode();
    u.font('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500&family=Inter:wght@400;500;600;700&display=swap');
    document.body.classList.add('is-app');
    // coming back from an email link (confirm account, reset password)
    B.takeSessionFromUrl().then(r => {
      if (r && r.error) { u.toast(r.error); history.replaceState(null, '', location.pathname + location.search + '#/account'); }
      else if (r) history.replaceState(null, '', location.pathname + location.search + (r.type === 'recovery' ? '#/reset' : '#/account'));
    }, () => {}).then(() => { addEventListener('hashchange', route); route(); });
  }
  boot();
})();
