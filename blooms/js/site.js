/* Blooms by Bincy: what every page in blooms/ shares.
   - the Tales & Blooms header (from ../assets/tb/chrome.js, the same one as the home page),
   - the Blooms by Bincy menu under it (logo, NAV below, "Order a bouquet"), which stays at the top while scrolling,
   - the Blooms by Bincy footer, the floating WhatsApp button, and WhatsApp/Instagram links,
   - orderLink(): the WhatsApp enquiry for a bouquet (one place to change when the order pages arrive),
   - card() and the photo helpers, shared by the bouquet grid (js/shop.js) and each bouquet's page (js/bouquet.js).
   Each page has <header id="bb-header"></header> and <footer id="bb-footer"></footer>; this file swaps them for the real ones.
   Shop details come from blooms/shop-data.js, or from the admin page once saved there (js/content.js). */
(function () {
  'use strict';
  const S = window.BLOOMS || {};
  const TB = window.TB;
  const ASSETS = '../assets/blooms/';
  const here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const home = here === 'index.html' ? '' : 'index.html'; // on the bouquet home, menu links just scroll

  // The Blooms by Bincy menu
  const NAV = [
    [home + '#shop', 'Shop'],
    [home + '#how', 'How to order'],
    [home + '#story', 'Our story'],
    ['../#/faq', 'FAQ']
  ];

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const waLink = text => TB.waLink(text || S.whatsappHello);
  const igLink = TB.igLink;
  const rupees = n => '₹' + Number(n).toLocaleString('en-IN');

  /* the enquiry button on a bouquet's page. The order pages (choose size, colours, date, deposit) are not built yet,
     so for now this opens WhatsApp with the bouquet already named. */
  const orderLink = p => waLink('Hello Blooms by Bincy! I would like to ' + (Number.isFinite(p.price) ? 'personalise' : 'ask about') + ' No. ' + String(p.no).padStart(2, '0') + ', ' + p.name +
    (Number.isFinite(p.price) ? ' (from ' + rupees(p.price) + (p.per ? ' ' + p.per : '') + ')' : '') + '. Our wedding date is: ');

  /* ---------- bouquets: photos, prices and the card used in every grid ---------- */
  const isUrl = x => /^https:\/\//.test(x || '');
  // a photo is a name in assets/blooms/photos/ (with -400 and -800 sizes there) or a full web address (uploaded on the admin page)
  const photo = (name, w) => isUrl(name) ? name : ASSETS + 'photos/' + name + '-' + w + '.jpg';
  const photoSet = name => isUrl(name) ? '' : photo(name, 400) + ' 400w, ' + photo(name, 800) + ' 800w';
  // the main photo first, then the extra ones shown on the bouquet's page
  const photosOf = p => [p.image].concat(p.photos || []).filter(Boolean);
  const no = n => 'No. ' + String(n).padStart(2, '0');
  const dots = cs => '<span class="bb-dots">' + (cs || []).map(c => '<span style="background:' + esc(c) + '"></span>').join('') + '</span>';
  // no price yet: "Price on request", and the page's button starts a WhatsApp enquiry
  const hasPrice = p => Number.isFinite(p.price);
  const price = p => hasPrice(p) ? 'From ' + rupees(p.price) + (p.per ? ' <small>' + esc(p.per) + '</small>' : '') : 'Price on request';
  const productLink = p => 'bouquet.html?b=' + encodeURIComponent(p.id);
  function card(p) {
    const href = productLink(p), set = p.image ? photoSet(p.image) : '';
    const media = p.image
      ? '<img src="' + esc(photo(p.image, 400)) + '"' + (set ? ' srcset="' + set + '" sizes="(min-width: 981px) 280px, 46vw"' : '') + ' width="400" height="500" loading="lazy" alt="' + esc(p.alt || p.name) + '">'
      : '<img class="bb-illus" src="' + ASSETS + (p.illus ? 'illus/' + esc(p.illus) : 'icons/blooms-flower.svg') + '" width="400" height="400" loading="lazy" alt="' + (p.illus ? 'Drawing of the ' + esc(p.name) : '') + '"><span class="bb-soon">Photo coming soon</span>';
    const more = photosOf(p).length > 1 ? '<span class="bb-count" aria-hidden="true">' + photosOf(p).length + ' photos</span>' : '';
    return '<li class="bb-card"><a class="bb-card-media" href="' + href + '" tabindex="-1" aria-hidden="true">' + (p.tag ? '<span class="bb-tag">' + esc(p.tag) + '</span>' : '') + media + more + '</a>' +
      '<div class="bb-card-body"><p class="bb-no">' + no(p.no) + ' · ' + esc(p.label) + '</p><h3>' + esc(p.name) + '</h3>' + dots(p.colours) +
      '<p class="bb-price">' + price(p) + '</p><a class="bb-view" href="' + href + '">View bouquet <span aria-hidden="true">→</span><span class="bb-sr"> the ' + esc(p.name) + '</span></a></div></li>';
  }

  window.BloomsSite = { waLink, igLink, rupees, orderLink, esc, ASSETS, isUrl, photo, photoSet, photosOf, no, dots, hasPrice, price, productLink, card };

  /* signed in to the invitations side in this browser? then the header says "My dashboard" */
  const signedIn = () => { try { const s = JSON.parse(localStorage.getItem('ks.session') || 'null'); return !!(s && s.access_token); } catch (_) { return false; } };

  function header() {
    const ph = document.getElementById('bb-header'); if (!ph) return;
    const h = TB.header({ base: '../', active: 'bouquets', account: { label: signedIn() ? 'My dashboard' : 'Sign in' }, cta: false });
    const sub = document.createElement('div');
    sub.className = 'bb-sub';
    sub.innerHTML = '<div class="bb-wrap bb-sub-in">' +
      '<a class="bb-sub-logo" href="' + (home || '#main') + '" aria-label="Blooms by Bincy home"><img src="' + ASSETS + 'logo/logo.svg" alt="Blooms by Bincy" width="104" height="54"></a>' +
      '<nav aria-label="Blooms by Bincy">' + NAV.map(([href, label]) => '<a href="' + href + '">' + esc(label) + '</a>').join('') +
        '<a class="bb-btn bb-btn-solid" href="' + home + '#shop">Order a bouquet</a></nav>' +
      '</div>';
    ph.replaceWith(h, sub);
  }

  function footer() {
    const ph = document.getElementById('bb-footer') || document.querySelector('footer.bb-footer'); if (!ph) return;
    const a = (href, label, ext) => '<a href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(label) + '</a>';
    const shop = (cat, label) => a(home + '?cat=' + cat + '#shop', label);
    const f = document.createElement('footer');
    f.className = 'bb-footer';
    f.innerHTML = '<div class="bb-wrap bb-foot-grid">' +
      '<div class="bb-foot-brand"><img src="' + ASSETS + 'logo/logo-on-dark.svg" alt="Blooms by Bincy" width="123" height="64" loading="lazy">' +
        '<p>Handmade wedding bouquets for Kerala Christian weddings. ' + esc((S.place || 'Adimali, Idukki').replace(/, Kerala$/, '')) + '.</p></div>' +
      '<div><h4>Shop</h4>' + shop('bridal', 'Bridal bouquets') + shop('cascade', 'Cascade bouquets') + shop('bridesmaids', 'Bridesmaids') + shop('flower-girls', 'Flower girls') + shop('baptism', 'Baptism sets') + '</div>' +
      '<div><h4>Help</h4>' + a(home + '#how', 'How to order') + a('../#/faq', 'Delivery areas') + a('../#/faq', 'FAQ') + a(waLink(), 'Contact', true) + '</div>' +
      '<div><h4>Tales &amp; Blooms</h4>' + a('../#/invitations', 'Wedding invitations') + a('../#/packages', 'Wedding packages') + a(igLink(), 'Instagram', true) + '</div>' +
      '<p class="bb-legal">© Blooms by Bincy · Part of Tales &amp; Blooms</p>' +
      '</div>';
    ph.replaceWith(f);
  }

  /* floating WhatsApp button, bottom right, on every bouquet page */
  function floatingWa() {
    const old = document.querySelector('.bb-wa'); if (old) { old.href = waLink(document.body.dataset.wa || ''); return; }
    const a = document.createElement('a');
    a.className = 'bb-wa'; a.target = '_blank'; a.rel = 'noopener';
    a.href = waLink(document.body.dataset.wa || '');
    a.textContent = 'WhatsApp us';
    document.body.append(a);
  }

  /* any link with data-wa="message" opens WhatsApp with that message; data-wa="" uses the default hello */
  function wireWaLinks() {
    document.querySelectorAll('a[data-wa]').forEach(a => { a.href = waLink(a.dataset.wa); a.target = '_blank'; a.rel = 'noopener'; });
    document.querySelectorAll('a[data-ig]').forEach(a => { a.href = igLink(); a.target = '_blank'; a.rel = 'noopener'; });
  }

  /* each section below the top drifts up softly the first time it scrolls into view.
     Only with IntersectionObserver and without "reduce motion", so the page never stays hidden. */
  function reveal() {
    if (!('IntersectionObserver' in window) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const els = document.querySelectorAll('main > section:not(.bb-hero) > .bb-wrap');
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach(el => { el.classList.add('bb-reveal'); io.observe(el); });
  }

  header(); footer(); floatingWa(); wireWaLinks(); reveal();
  // the admin's saved shop details (WhatsApp number, place...) can arrive a moment later: refresh what uses them
  if (window.BloomsContent) window.BloomsContent.then(() => { footer(); floatingWa(); wireWaLinks(); });
})();
