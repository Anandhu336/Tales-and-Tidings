/* Tales & Blooms: the top of the home page (the heading, an optional banner photo, and the two cards: invitations and bouquets).
   TB_HOME_DEFAULT is the built-in version. The admin page (admin/, "Home page") saves changes in the database
   (site_content, key 'home'); this file fetches them so js/app.js can draw the top of the page with them.
   Sets window.TB_HOME_DEFAULT, window.TB_HOME (the version to show right now), window.TBHome (a promise: ready)
   and window.TB_HOME_SLOTS (every other photo on the home page the admin can swap; uploaded ones are in TB_HOME.photos). */
(function () {
  'use strict';
  const DEFAULT = window.TB_HOME_DEFAULT = {
    eyebrow: 'Tales & Blooms · Adimali, Kerala',
    title: 'Everything for your',
    titleEm: 'wedding day',
    lead: 'Digital invitations your guests open with one tap, and bespoke bouquets handmade for your dress and your colours.',
    banner: '',          // a photo behind the heading (a link to an uploaded photo); empty: the soft pink background
    decorations: true,   // the leaves, little white flowers and ribbon in the corners
    cards: [
      { image: '', label: 'Tales & Tidings', title: 'Digital invitations', text: 'Wedding invites, birthdays and letters with photos, maps and music. Free to create and preview.', cta: 'Create yours →' },
      { image: '', label: 'Blooms by Bincy', title: 'Handmade bouquets', text: 'Bridal, cascade and round bouquets for Kerala Christian weddings, made to order in Adimali, Idukki.', cta: 'See the bouquets →' }
    ],
    packBold: 'Planning both?',
    packText: 'Ask about a wedding package →',
    showPack: true,
    photos: {}           // uploaded photos for the slots below, by key (a missing key: the built-in photo)
  };
  // the photos further down the home page: the showcase slides (js/app.js tbShowcase) and the bouquet gallery (bloomsSection).
  // file: the built-in photo in assets/tb/ (.jpg + .webp); shape: how the admin page previews it; max: upload width in pixels
  window.TB_HOME_SLOTS = [
    { key: 'bq-1', group: 'bouquets', label: 'Arch photo 1', file: 'tb-bouquet-white-roses', alt: 'Bride holding a white bouquet with an anemone', shape: 'tall', max: 1200 },
    { key: 'bq-2', group: 'bouquets', label: 'Arch photo 2', file: 'tb-bouquet-cascade', alt: 'A cascade bridal bouquet of white roses and greenery', shape: 'tall', max: 1200 },
    { key: 'bq-3', group: 'bouquets', label: 'Arch photo 3', file: 'tb-bouquet-round', alt: 'A round bouquet of blush garden roses', shape: 'tall', max: 1200 },
    { key: 'bq-round', group: 'bouquets', label: 'Small round photo', file: 'tb-bouquet-chair', alt: 'A white bouquet resting on a chair', shape: 'round', max: 600 },
    { key: 'party-1', group: 'party', label: 'Arch photo 1', file: 'tb-party-kerala-couple', alt: 'A Kerala bride and groom', shape: 'tall', max: 1200 },
    { key: 'party-2', group: 'party', label: 'Arch photo 2', file: 'tb-party-bride-family', alt: 'A bride with her family on the wedding day', shape: 'tall', max: 1200 },
    { key: 'party-round', group: 'party', label: 'Small round photo', file: 'tb-party-bouquet-ribbon', alt: 'A white bouquet tied with an organza ribbon', shape: 'round', max: 600 },
    { key: 'g-bridal', group: 'gallery', label: 'Bridal', file: 'tbb-bridal', alt: 'Bride holding a white bouquet', shape: 'tall', max: 900 },
    { key: 'g-cascade', group: 'gallery', label: 'Cascade', file: 'tb-bouquet-cascade', alt: 'Cascade bouquet', shape: 'wide', max: 900 },
    { key: 'g-round', group: 'gallery', label: 'Round', file: 'tb-bouquet-round', alt: 'Round white bouquet', shape: 'tall', max: 900 },
    { key: 'g-maids', group: 'gallery', label: 'Bridesmaids', file: 'tbb-bridesmaids', alt: 'Bridesmaids holding matching bouquets', shape: 'tall', max: 900 },
    { key: 'g-girl', group: 'gallery', label: 'Flower girl', file: 'tbb-flower-girl', alt: 'Flower girl with a petal basket', shape: 'wide', max: 900 },
    { key: 'g-baptism', group: 'gallery', label: 'Baptism', file: 'tbb-baptism', alt: 'Soft white and peach flowers', shape: 'wide', max: 900 }
  ];
  // saved values over the built-in ones (the cards one by one, so a missing field keeps its built-in text)
  const merge = saved => {
    const out = JSON.parse(JSON.stringify(DEFAULT));
    if (!saved || typeof saved !== 'object') return out;
    Object.keys(DEFAULT).forEach(k => { if (k !== 'cards' && k !== 'photos' && saved[k] !== undefined && saved[k] !== null) out[k] = saved[k]; });
    // only uploaded photos (https links) for slots that exist
    const ph = saved.photos && typeof saved.photos === 'object' ? saved.photos : {};
    window.TB_HOME_SLOTS.forEach(sl => { if (typeof ph[sl.key] === 'string' && /^https:\/\//.test(ph[sl.key])) out.photos[sl.key] = ph[sl.key]; });
    (Array.isArray(saved.cards) ? saved.cards : []).slice(0, 2).forEach((c, i) => { if (c && typeof c === 'object') Object.assign(out.cards[i], c); });
    return out;
  };
  window.TBHomeMerge = merge;
  window.TB_HOME = merge(null);

  const cfg = window.KS_CONFIG || {};
  const base = String(cfg.SUPABASE_URL || '').replace(/\/+$/, ''), key = String(cfg.SUPABASE_ANON_KEY || '');
  if (!/^https?:\/\//.test(base) || key.length < 20) { window.TBHome = Promise.resolve(window.TB_HOME); return; }
  const h = { apikey: key, 'Content-Type': 'application/json' };
  if (/^eyJ/.test(key)) h.Authorization = 'Bearer ' + key;
  const ask = fetch(base + '/rest/v1/rpc/get_content', { method: 'POST', headers: h, body: JSON.stringify({ p_key: 'home' }) })
    .then(r => r.ok ? r.json() : null)
    .then(saved => { if (saved) window.TB_HOME = merge(saved); return window.TB_HOME; }, () => window.TB_HOME);
  // a slow connection should not hold the page: after 2.5 seconds, carry on with whatever is there
  window.TBHome = Promise.race([ask, new Promise(r => setTimeout(() => r(window.TB_HOME), 2500))]);
  window.TBHomeLate = ask; // settles when the saved version has arrived (even after the 2.5 seconds)
})();
