/* Blooms by Bincy: one bouquet's page (bouquet.html?b=ID).
   - a photo gallery: swipe on phones, arrows and thumbnails on computers, tap a photo to see it full screen,
   - the name, price (or "Price on request"), description and colours,
   - "Enquire on WhatsApp" with the bouquet already named, and "You may also like".
   Bouquets come from shop-data.js, or from the admin page once saved there (js/content.js). Needs js/site.js first. */
(function () {
  'use strict';
  (window.BloomsContent || Promise.resolve()).then(start);

  function start() {
    const S = window.BLOOMS || {};
    const { esc, orderLink, waLink, ASSETS, photo, photoSet, photosOf, no, dots, price, card } = window.BloomsSite;
    const $ = id => document.getElementById(id);
    const products = (S.products || []).filter(p => !p.hidden);
    const id = new URLSearchParams(location.search).get('b') || '';
    const p = products.find(x => x.id === id);
    const box = $('bq');
    box.removeAttribute('aria-busy');

    if (!p) {
      document.title = 'Bouquet not found | Blooms by Bincy';
      box.innerHTML = '<div class="bq-missing"><h1>We could not find that bouquet</h1><p>It may have been renamed or taken out of the shop.</p>' +
        '<div class="bb-actions"><a class="bb-btn bb-btn-solid" href="index.html#shop">See all bouquets</a><a class="bb-btn bb-btn-ghost" href="' + waLink() + '" target="_blank" rel="noopener">Ask on WhatsApp</a></div></div>';
      return;
    }

    const cat = (S.categories || []).find(c => c.id === p.category);
    const pics = photosOf(p);
    const lead = S.leadDays || 14;
    const enquire = orderLink(p);
    document.title = p.name + ' | Blooms by Bincy';
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.content = (p.description || p.alt || p.name) + ' Handmade by Blooms by Bincy, Adimali, Idukki.';

    $('bq-crumbs').innerHTML = '<a href="index.html#shop">Bouquets</a>' +
      (cat ? '<span aria-hidden="true">›</span><a href="index.html?cat=' + encodeURIComponent(cat.id) + '#shop">' + esc(cat.name) + '</a>' : '') +
      '<span aria-hidden="true">›</span><span aria-current="page">' + esc(p.name) + '</span>';

    const slide = (src, i) => '<li class="bq-slide"><button type="button" class="bq-zoom" data-i="' + i + '" aria-label="See photo ' + (i + 1) + ' full screen">' +
      '<img src="' + esc(photo(src, 800)) + '"' + (photoSet(src) ? ' srcset="' + photoSet(src) + '" sizes="(min-width: 981px) 560px, 100vw"' : '') +
      ' width="800" height="1000"' + (i ? ' loading="lazy"' : ' fetchpriority="high"') + ' alt="' + esc(i ? p.name + ', photo ' + (i + 1) : p.alt || p.name) + '"></button></li>';
    const gallery = pics.length
      ? '<div class="bq-stage"><ul class="bq-track" id="bq-track">' + pics.map(slide).join('') + '</ul>' +
        (p.tag ? '<span class="bb-tag">' + esc(p.tag) + '</span>' : '') +
        (pics.length > 1 ? '<button type="button" class="bq-arrow prev" aria-label="Previous photo">‹</button><button type="button" class="bq-arrow next" aria-label="Next photo">›</button>' +
          '<span class="bq-counter" aria-live="polite"><b id="bq-at">1</b> / ' + pics.length + '</span>' : '') + '</div>' +
        (pics.length > 1 ? '<div class="bq-thumbs" role="group" aria-label="Choose a photo">' + pics.map((src, i) =>
          '<button type="button" data-i="' + i + '" aria-label="Photo ' + (i + 1) + '"' + (i ? '' : ' aria-current="true"') + '><img src="' + esc(photo(src, 400)) + '" alt="" loading="lazy" width="80" height="100"></button>').join('') + '</div>' : '')
      : '<div class="bq-stage bq-empty"><img class="bb-illus" src="' + ASSETS + (p.illus ? 'illus/' + esc(p.illus) : 'icons/blooms-flower.svg') + '" alt=""><span class="bb-soon">Photo coming soon</span></div>';

    const points = ['Made by hand, to order, in ' + esc((S.place || 'Adimali, Idukki').replace(/, Kerala$/, '')),
      'Colours can be matched to your dress and your day',
      'Please book at least ' + (lead % 7 === 0 ? lead / 7 + ' weeks' : lead + ' days') + ' before your wedding'];

    box.innerHTML =
      '<div class="bq-gallery">' + gallery + '</div>' +
      '<div class="bq-info">' +
        '<p class="bb-eyebrow">' + no(p.no) + ' · ' + esc(p.label || (cat && cat.name) || 'Bouquet') + '</p>' +
        '<h1>' + esc(p.name) + '</h1>' +
        '<p class="bq-price">' + price(p) + '</p>' +
        (p.description ? '<p class="bq-desc">' + esc(p.description) + '</p>' : '') +
        ((p.colours || []).length ? '<div class="bq-colours"><span class="bq-lbl">Colours</span>' + dots(p.colours) + '</div>' : '') +
        '<div class="bq-actions"><a class="bb-btn bb-btn-solid bq-cta" href="' + enquire + '" target="_blank" rel="noopener">Enquire on WhatsApp</a>' +
          '<a class="bb-btn bb-btn-ghost" href="index.html#date">Check your wedding date</a></div>' +
        '<p class="bq-note">Tell Bincy your wedding date and colours, and she will reply with the price and what she can make for you.</p>' +
        '<ul class="bq-points">' + points.map(x => '<li>' + x + '</li>').join('') + '</ul>' +
      '</div>';

    // the floating WhatsApp button asks about this bouquet too
    const fab = document.querySelector('.bb-wa'); if (fab) fab.href = enquire;

    if (pics.length) galleryWire(pics);
    related();

    /* swipe (scroll snap) + arrows + thumbnails, all kept in step */
    function galleryWire(pics) {
      const track = $('bq-track'), slides = [...track.children], thumbs = [...box.querySelectorAll('.bq-thumbs button')];
      let at = 0;
      const mark = i => {
        at = i; const n = $('bq-at'); if (n) n.textContent = i + 1;
        thumbs.forEach((t, k) => { if (k === i) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current'); }); // (an empty aria-current reads as "not current")
        const prev = box.querySelector('.bq-arrow.prev'), next = box.querySelector('.bq-arrow.next');
        if (prev) prev.disabled = i === 0; if (next) next.disabled = i === pics.length - 1;
      };
      const go = i => { i = Math.max(0, Math.min(pics.length - 1, i)); track.scrollTo({ left: slides[i].offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); mark(i); };
      let t = 0;
      track.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => mark(Math.round(track.scrollLeft / track.clientWidth)), 60); }, { passive: true });
      box.addEventListener('click', e => {
        const th = e.target.closest('.bq-thumbs button'); if (th) return go(+th.dataset.i);
        const ar = e.target.closest('.bq-arrow'); if (ar) return go(at + (ar.classList.contains('next') ? 1 : -1));
        const z = e.target.closest('.bq-zoom'); if (z) lightbox(pics, +z.dataset.i, go);
      });
      track.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(at + 1); if (e.key === 'ArrowLeft') go(at - 1); });
      mark(0);
    }

    /* full-screen photos: swipe or use the arrow keys, Esc or × to close */
    function lightbox(pics, start, after) {
      let i = start;
      const back = document.activeElement;
      const lb = document.createElement('div');
      lb.className = 'bq-lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', p.name + ' photos');
      lb.innerHTML = '<ul class="bq-lb-track">' + pics.map((src, k) => '<li><img src="' + esc(photo(src, 800)) + '" alt="' + esc(p.name + ', photo ' + (k + 1)) + '"></li>').join('') + '</ul>' +
        '<button type="button" class="bq-lb-close" aria-label="Close">×</button>' +
        (pics.length > 1 ? '<button type="button" class="bq-arrow prev" aria-label="Previous photo">‹</button><button type="button" class="bq-arrow next" aria-label="Next photo">›</button><span class="bq-counter"><b>' + (i + 1) + '</b> / ' + pics.length + '</span>' : '');
      document.body.append(lb); document.documentElement.classList.add('bq-noscroll');
      const tr = lb.querySelector('.bq-lb-track'), count = lb.querySelector('.bq-counter b');
      const show = (k, smooth) => { i = Math.max(0, Math.min(pics.length - 1, k)); tr.scrollTo({ left: i * tr.clientWidth, behavior: smooth ? 'smooth' : 'auto' }); if (count) count.textContent = i + 1; };
      requestAnimationFrame(() => show(i));
      let t = 0;
      tr.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { i = Math.round(tr.scrollLeft / tr.clientWidth); if (count) count.textContent = i + 1; }, 60); }, { passive: true });
      const close = () => { document.removeEventListener('keydown', key); lb.remove(); document.documentElement.classList.remove('bq-noscroll'); after(i); if (back) back.focus(); };
      const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') show(i + 1, true); if (e.key === 'ArrowLeft') show(i - 1, true); };
      document.addEventListener('keydown', key);
      lb.addEventListener('click', e => {
        if (e.target.closest('.bq-lb-close') || e.target === lb) return close();
        const ar = e.target.closest('.bq-arrow'); if (ar) show(i + (ar.classList.contains('next') ? 1 : -1), true);
      });
      lb.querySelector('.bq-lb-close').focus();
    }

    /* up to four others: same category first, then shared colour stories, then the rest */
    function related() {
      const score = x => (x.category === p.category ? 2 : 0) + ((x.stories || []).some(s => (p.stories || []).includes(s)) ? 1 : 0);
      const list = products.filter(x => x.id !== p.id).sort((a, b) => score(b) - score(a) || a.no - b.no).slice(0, 4);
      if (!list.length) return;
      $('bq-related').innerHTML = list.map(card).join('');
      $('bq-more').hidden = false;
    }
  }
})();
