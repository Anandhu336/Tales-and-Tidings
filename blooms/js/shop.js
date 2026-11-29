/* Blooms by Bincy home: the photo banner at the top, the category icons, the colour-story chips,
   the sort menu, the bouquet grid and the wedding-date checker. Everything comes from blooms/shop-data.js,
   or from the admin page once saved there (js/content.js), so drawing waits for that.
   Needs js/site.js first (BloomsSite). */
(function () {
  'use strict';
  (window.BloomsContent || Promise.resolve()).then(start);
  function start() {
    const S = window.BLOOMS || {};
    const { esc, waLink, igLink, ASSETS, isUrl, photo, hasPrice, dots, card, productLink } = window.BloomsSite;
    const $ = id => document.getElementById(id);
    // bouquets marked hidden on the admin page stay out of the shop
    const products = (S.products || []).filter(p => !p.hidden);
    const ext = ' target="_blank" rel="noopener"';

    /* ---------- the big photos at the top ---------- */
    const slides = S.heroSlides || [];
    const wide = name => isUrl(name) ? '' : ASSETS + 'photos/' + name + '-wide-800.jpg 800w, ' + ASSETS + 'photos/' + name + '-wide-1600.jpg 1600w';
    const wideSrc = name => isUrl(name) ? name : ASSETS + 'photos/' + name + '-wide-800.jpg';
    // the page starts with the bride photo (so it shows at once); if shop-data.js lists a different first photo, use that
    const firstImg = document.querySelector('.bb-hero-photos > img');
    if (firstImg && slides[0]) {
      if (!firstImg.src.includes(isUrl(slides[0].image) ? slides[0].image : '/' + slides[0].image + '-wide-')) {
        firstImg.srcset = wide(slides[0].image);
        firstImg.src = wideSrc(slides[0].image);
        firstImg.alt = slides[0].alt || '';
      }
      if (slides[0].focus) firstImg.style.objectPosition = slides[0].focus;
    }
    heroShow();

    /* more than one photo: fade between them every 6 seconds. The first photo is already in the page (it loads first);
       the others are added here. Waits while the tab is hidden or the photo is off screen; still for "reduce motion". */
    function heroShow() {
      const frame = document.querySelector('.bb-hero-photos'); if (!frame || slides.length < 2) return;
      const first = frame.querySelector('img');
      const imgs = [first].concat(slides.slice(1).map(s => {
        const img = document.createElement('img');
        img.className = 'bb-slide'; img.alt = s.alt || ''; img.width = 1600; img.height = 1000; img.loading = 'lazy'; img.decoding = 'async';
        img.src = wideSrc(s.image);
        if (!isUrl(s.image)) img.srcset = wide(s.image);
        img.sizes = '100vw';
        if (s.focus) img.style.objectPosition = s.focus;
        img.setAttribute('aria-hidden', 'true');
        return img;
      }));
      // put the added photos right after the first one, in order
      imgs.slice(1).reverse().forEach(img => first.after(img));
      const nav = document.createElement('div');
      nav.className = 'bb-slide-dots';
      nav.innerHTML = slides.map((s, i) => '<button type="button" aria-label="Photo ' + (i + 1) + ' of ' + slides.length + '"' + (i ? '' : ' aria-current="true"') + '></button>').join('');
      frame.append(nav);
      let at = 0, seen = true, timer = 0;
      const show = i => {
        const was = imgs[at]; at = (i + slides.length) % slides.length; if (was === imgs[at]) return;
        // the old photo stays visible underneath while the new one fades in on top, then steps away
        imgs.forEach(img => img.classList.remove('was-on'));
        was.classList.add('was-on'); setTimeout(() => was.classList.remove('was-on'), 1300);
        imgs.forEach((img, k) => { img.classList.toggle('is-on', k === at); img.setAttribute('aria-hidden', String(k !== at)); });
        nav.querySelectorAll('button').forEach((b, k) => { if (k === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      };
      const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = () => { clearInterval(timer); if (!still) timer = setInterval(() => { if (seen && !document.hidden) show(at + 1); }, 6000); };
      nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; show([...nav.children].indexOf(b)); start(); });
      if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(frame);
      start();
    }

    /* ---------- what is showing ---------- */
    const q = new URLSearchParams(location.search);
    const state = { cat: q.get('cat') || 'all', story: q.get('colour') || '', sort: 'featured' };

    /* category icons */
    const cats = $('bb-cats');
    // only categories that have bouquets in them (and "All")
    cats.innerHTML = (S.categories || []).filter(c => c.id === 'all' || products.some(p => p.category === c.id)).map(c =>
      '<button class="bb-cat" type="button" data-cat="' + esc(c.id) + '" aria-pressed="false">' +
      '<img src="' + ASSETS + 'icons/' + esc(c.icon) + '" alt="" width="84" height="84"><span>' + esc(c.name) + '</span></button>').join('');
    cats.addEventListener('click', e => { const b = e.target.closest('.bb-cat'); if (!b) return; state.cat = b.dataset.cat; draw(); });

    /* colour-story chips: tap again to show every colour */
    const stories = $('bb-stories');
    stories.insertAdjacentHTML('beforeend', (S.colourStories || []).filter(s => products.some(p => (p.stories || []).includes(s.id))).map(s =>
      '<button class="bb-pal" type="button" data-story="' + esc(s.id) + '" aria-pressed="false">' + dots(s.colours) + esc(s.name) + '</button>').join(''));
    stories.addEventListener('click', e => { const b = e.target.closest('.bb-pal'); if (!b) return; state.story = state.story === b.dataset.story ? '' : b.dataset.story; draw(); });

    $('bb-sort').addEventListener('change', e => { state.sort = e.target.value; draw(); });

    const SORTS = {
      featured: (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.no - b.no,
      // bouquets without a price go last either way
      'price-asc': (a, b) => (hasPrice(a) ? a.price : Infinity) - (hasPrice(b) ? b.price : Infinity) || a.no - b.no,
      'price-desc': (a, b) => (hasPrice(b) ? b.price : -1) - (hasPrice(a) ? a.price : -1) || a.no - b.no,
      newest: (a, b) => b.no - a.no
    };

    function draw() {
      cats.querySelectorAll('.bb-cat').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cat === state.cat)));
      stories.querySelectorAll('.bb-pal').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.story === state.story)));
      const list = products
        .filter(p => state.cat === 'all' || p.category === state.cat)
        .filter(p => !state.story || (p.stories || []).includes(state.story))
        .sort(SORTS[state.sort] || SORTS.featured);
      $('bb-grid').innerHTML = list.map(card).join('');
      $('bb-empty').hidden = list.length > 0;
    }
    /* ---------- the Instagram strip and "Brides with our blooms" ---------- */
    // a file with an extension ('ig-1.jpg') is used as it is; a bare name has -400/-800 sizes; or a web address
    const pic = name => isUrl(name) ? name : /\.\w+$/.test(name || '') ? ASSETS + 'photos/' + name : photo(name, 400);
    const igPost = url => /^https:\/\/(www\.)?instagram\.com\//.test(url || '') ? url : igLink();
    /* a video tile: with a video file uploaded on the admin page it plays right here in our own player;
       without one it opens the post on Instagram */
    if (Array.isArray(S.instagramPosts) && S.instagramPosts.length && $('bb-ig-row')) {
      $('bb-ig-row').innerHTML = S.instagramPosts.filter(x => x.image).slice(0, 8).map(x => {
        const file = isUrl(x.videoFile) ? x.videoFile : '';
        return '<a href="' + esc(igPost(x.link)) + '"' + ext + (file ? ' class="bb-ig-video" data-video="' + esc(file) + '" data-caption="' + esc(x.alt || '') + '" aria-label="Play video' + (x.alt ? ': ' + esc(x.alt) : '') + '"' : '') + '>' +
          '<img src="' + esc(pic(x.image)) + '" width="360" height="450" loading="lazy" alt="' + esc(x.alt || 'A post on the Blooms by Bincy Instagram') + '">' +
          (file || x.video ? '<span class="bb-play" aria-hidden="true"></span>' : '') + '</a>';
      }).join('');
      $('bb-ig-row').addEventListener('click', e => {
        const a = e.target.closest('.bb-ig-video'); if (!a) return;
        e.preventDefault(); playReel(a);
      });
    }

    /* the video opens over the page in a soft rounded frame and starts playing straight away (with sound: the tap allows it) */
    function playReel(from) {
      const poster = from.querySelector('img').currentSrc || from.querySelector('img').src, cap = from.dataset.caption;
      const lb = document.createElement('div');
      lb.className = 'bb-reel'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', cap || 'Video from Blooms by Bincy');
      lb.innerHTML = '<div class="bb-reel-box"><button type="button" class="bb-reel-close" aria-label="Close">×</button>' +
        '<div class="bb-reel-frame"><video src="' + esc(from.dataset.video) + '" poster="' + esc(poster) + '" playsinline controls loop preload="auto"></video></div>' +
        (cap ? '<p class="bb-reel-cap">' + esc(cap) + '</p>' : '') +
        '<a class="bb-reel-open" href="' + esc(from.href) + '"' + ext + '>View on Instagram ↗</a></div>';
      document.body.append(lb); document.documentElement.classList.add('bq-noscroll');
      const video = lb.querySelector('video');
      video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
      requestAnimationFrame(() => lb.classList.add('is-open'));
      const close = () => { video.pause(); document.removeEventListener('keydown', key); lb.remove(); document.documentElement.classList.remove('bq-noscroll'); from.focus(); };
      const key = e => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', key);
      lb.addEventListener('click', e => { if (e.target === lb || e.target.closest('.bb-reel-close')) close(); });
      lb.querySelector('.bb-reel-close').focus({ preventScroll: true });
    }
    const reviews = (S.reviews || []).filter(r => r.photo);
    if (reviews.length) {
      $('bb-reviews').innerHTML = reviews.map(r => {
        const b = r.bouquet && products.find(p => p.id === r.bouquet);
        return '<li class="bb-rev"><figure><img src="' + esc(pic(r.photo)) + '" width="400" height="500" loading="lazy" alt="' + esc((r.names ? r.names + ' with their' : 'A couple with their') + ' Blooms by Bincy bouquet') + '">' +
          '<figcaption>' + (r.quote ? '<blockquote>“' + esc(r.quote) + '”</blockquote>' : '') +
          (r.names ? '<b>' + esc(r.names) + '</b>' : '') + (r.place ? '<small>' + esc(r.place) + '</small>' : '') +
          (b ? '<a href="' + productLink(b) + '">Their bouquet: ' + esc(b.name) + ' →</a>' : '') +
          (r.credit ? '<small class="bb-credit">Photo: ' + esc(r.credit) + '</small>' : '') + '</figcaption></figure></li>';
      }).join('');
      $('brides').hidden = false;
    }

    /* no bouquets in the shop at all yet: hide the filters and say so, with a way to ask */
    if (!products.length) {
      document.querySelector('.bb-cats').hidden = true;
      stories.hidden = true;
      document.querySelector('.bb-sort').hidden = true;
      $('bb-empty').innerHTML = 'New bouquets are on their way. <a href="' + waLink() + '"' + ext + '>Message Bincy on WhatsApp</a> to ask about a bouquet for your day.';
    }
    draw();

    /* ---------- wedding date checker ----------
       Rules from shop-data.js: leadDays (book at least this many days ahead) and blockedDates.
       When the orders database arrives, only isOpen() needs to change. */
    const lead = S.leadDays || 14;
    const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
    const nice = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    function isOpen(s) {
      const days = Math.round((new Date(s + 'T00:00:00') - today()) / 864e5);
      if (days < 0) return 'past';
      if (days < lead) return 'soon';
      if ((S.blockedDates || []).includes(s)) return 'full';
      return 'open';
    }
    const input = $('bb-date'), out = $('bb-date-result');
    input.min = iso(today());
    $('bb-date-note').textContent = 'Please book at least ' + (lead % 7 === 0 ? lead / 7 + ' weeks' : lead + ' days') + ' before your wedding.';
    $('bb-date-form').addEventListener('submit', e => {
      e.preventDefault();
      const s = input.value;
      if (!s) { out.hidden = false; out.textContent = 'Please choose your wedding date first.'; input.focus(); return; }
      const when = nice(s), r = isOpen(s);
      const wa = text => ' <a href="' + waLink(text) + '"' + ext + '>';
      out.hidden = false; out.className = 'bb-date-result is-' + r;
      out.innerHTML = r === 'open' ? '<b>Good news, ' + esc(when) + ' is open.</b>' + wa('Hello Blooms by Bincy! I would like to book a bouquet for my wedding on ' + when + '.') + 'Message Bincy on WhatsApp</a> to hold it.'
        : r === 'full' ? '<b>Sorry, ' + esc(when) + ' is fully booked.</b>' + wa('Hello Blooms by Bincy! My wedding is on ' + when + '. Is there any way you could fit in one more bouquet?') + 'Ask Bincy on WhatsApp</a>, she may still be able to help.'
        : r === 'soon' ? '<b>' + esc(when) + ' is less than ' + lead + ' days away.</b>' + wa('Hello Blooms by Bincy! My wedding is soon, on ' + when + '. Could you still make a bouquet?') + 'Message Bincy on WhatsApp</a> and she will see what she can do.'
        : 'That date has already passed. Please choose your wedding date.';
    });

    /* arriving from a footer link like ?cat=cascade#shop: the browser scrolls before the grid exists, so scroll again */
    if (location.hash === '#shop' && q.get('cat')) requestAnimationFrame(() => $('shop').scrollIntoView());
  }
})();
