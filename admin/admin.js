/* Tales & Blooms admin page: one place, one sign-in, for both sides of the site.
   - Overview:    how many invitation pages, drafts and accounts there are.
   - Bouquets:    Blooms by Bincy's bouquets and prices, wedding dates, banner photos, shop details, colour stories, categories.
                  Saved in the database (site_content, key 'blooms'); the shop reads it from there (blooms/js/content.js).
                  blooms/shop-data.js is the built-in starting point.
   - Invitations: every published invitation page, with search, open and delete.
   Only accounts listed in the admins table can use it: supabase/admin.sql and SETUP.md ("The admin page"). */
(function () {
  'use strict';
  const KS = window.KS, B = KS.backend, u = KS.util, el = u.el;
  const root = document.getElementById('adm');
  const BUILT_IN = u.clone(window.BLOOMS || {});
  const SITE = '../', PHOTOS = '../assets/blooms/photos/', ILLUS = '../assets/blooms/illus/', ICONS = '../assets/blooms/icons/';
  const base = () => String(KS.config.SUPABASE_URL || '').replace(/\/+$/, ''), key = () => String(KS.config.SUPABASE_ANON_KEY || '');

  /* ---------- talking to the database ---------- */
  async function rpc(fn, args) {
    await B.fresh();
    const s = B.session(), h = { apikey: key(), 'Content-Type': 'application/json' };
    if (s && s.access_token) h.Authorization = 'Bearer ' + s.access_token; else if (/^eyJ/.test(key())) h.Authorization = 'Bearer ' + key();
    let res;
    try { res = await fetch(base() + '/rest/v1/rpc/' + fn, { method: 'POST', headers: h, body: JSON.stringify(args || {}) }); }
    catch (_) { throw new Error(navigator.onLine === false ? 'You seem to be offline. Connect to the internet and try again.' : 'Could not reach the database. The Supabase project may be paused: open the Supabase dashboard and restore it.'); }
    // a function that does not exist yet: supabase/admin.sql has not been run
    if (res.status === 404) throw Object.assign(new Error('The admin part of the database is not set up yet.'), { missing: true });
    if (!res.ok) { let m = ''; try { const j = await res.json(); m = j.message || j.msg || ''; } catch (_) {} throw new Error(m || 'The database said ' + res.status + '.'); }
    return res.status === 204 ? null : res.json();
  }

  /* ---------- small helpers ---------- */
  const when = x => x ? new Date(x).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const day = x => x ? new Date(x).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const longDay = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN');
  const pad = n => String(n).padStart(2, '0');
  const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40) || 'item';
  const uniqueId = (name, taken) => { let id = slug(name), n = 2; while (taken.includes(id)) id = slug(name) + '-' + n++; return id; };
  const isUrl = x => /^https:\/\//.test(x || '');
  const heroThumb = img => isUrl(img) ? img : PHOTOS + img + '-wide-800.jpg';
  const cardThumb = p => isUrl(p.image) ? p.image : p.image ? PHOTOS + p.image + '-400.jpg' : p.illus ? ILLUS + p.illus : '';
  const todayIso = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  // the drawings that come with the site, for bouquets without a photo
  const DRAWINGS = ['ivory-garden-round.svg', 'blush-romance-bridal.svg', 'bridesmaid-posy-trio.svg', 'little-bloom-basket.svg', 'bride-and-groom-set.svg', 'baptism-blessing-set.svg', 'dusty-blue-cascade.svg'];
  let fid = 0;

  const shell = (...kids) => { root.textContent = ''; root.append(...kids); };
  const brand = () => el('a', { class: 'adm-brand', href: '#overview' }, el('span', {}, 'Tales ', el('em', {}, '&'), ' Blooms'), el('small', {}, 'Admin'));
  const section = (title, help, ...kids) => el('section', { class: 'adm-card' },
    el('div', { class: 'adm-card-head' }, el('h2', {}, title), help ? el('p', { class: 'adm-help' }, help) : null), ...kids);
  const field = (label, input, hint) => {
    input.id = input.id || 'f' + (++fid);
    return el('div', { class: 'adm-field' }, el('label', { for: input.id }, label), input, hint ? el('small', {}, hint) : null);
  };
  const head = (title, help, ...act) => el('div', { class: 'adm-head' }, el('div', {}, el('h1', {}, title), help ? el('p', { class: 'adm-help' }, help) : null), act.length ? el('div', { class: 'adm-head-act' }, ...act) : null);
  const loading = () => el('p', { class: 'adm-help adm-pad' }, 'Loading…');
  const errBox = (e, retry) => el('div', { class: 'adm-err' }, el('p', {}, e.message || 'Something went wrong.'),
    retry ? el('button', { class: 'adm-btn', type: 'button', onclick: retry }, 'Try again') : null);
  const ext = href => ({ href, target: '_blank', rel: 'noopener' });
  /* up and down buttons for a list: fn(-1) or fn(+1) */
  const moveBtns = (i, n, what, fn) => [
    el('button', { class: 'adm-icon', type: 'button', 'aria-label': 'Move ' + what + ' up', disabled: i === 0, onclick: () => fn(-1) }, '↑'),
    el('button', { class: 'adm-icon', type: 'button', 'aria-label': 'Move ' + what + ' down', disabled: i === n - 1, onclick: () => fn(1) }, '↓')];
  const move = (arr, i, dir) => { const j = i + dir; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };

  /* photos are made smaller in the browser before uploading, so the shop stays fast */
  async function shrink(file, maxW) {
    if (!/^image\//.test(file.type || '')) throw new Error('Please choose a photo (JPG, PNG or WebP).');
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (_) {
      src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read that photo. Try a JPG.')); i.src = URL.createObjectURL(file); });
    }
    const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight, k = Math.min(1, maxW / w0);
    const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.84));
    if (!blob) throw new Error('Could not prepare that photo. Try a different one.');
    return { blob, w: c.width, h: c.height };
  }
  const uploadPhoto = async (file, maxW) => {
    const { blob, w, h } = await shrink(file, maxW);
    return { url: await B.upload(blob, 'blooms/' + Date.now().toString(36) + '-' + B.newId() + '.jpg', 'image/jpeg'), w, h };
  };
  /* Reel videos go to their own storage folder ('shop', only admins can upload: supabase/admin.sql, part 5).
     Uploaded as they are (no shrinking in the browser), so up to 50 MB; shows progress as it goes. */
  const VIDEO_MAX = 50 * 1024 * 1024;
  function uploadVideo(file, onPct) {
    return new Promise((res, rej) => {
      if (!/^video\/(mp4|quicktime|webm)$/.test(file.type || '')) return rej(new Error('Please choose an MP4 or MOV video.'));
      if (file.size > VIDEO_MAX) return rej(new Error('That video is ' + Math.round(file.size / 1048576) + ' MB. Please use one under 50 MB (a shorter clip, or save it at 720p).'));
      B.fresh().then(() => {
        const s = B.session(), ext = file.type === 'video/quicktime' ? 'mov' : file.type === 'video/webm' ? 'webm' : 'mp4';
        const path = 'videos/' + Date.now().toString(36) + '-' + B.newId() + '.' + ext;
        const xhr = new XMLHttpRequest();
        xhr.open('POST', base() + '/storage/v1/object/shop/' + path);
        xhr.setRequestHeader('apikey', key()); xhr.setRequestHeader('Authorization', 'Bearer ' + (s ? s.access_token : key()));
        xhr.setRequestHeader('Content-Type', file.type); xhr.setRequestHeader('x-upsert', 'false');
        xhr.upload.onprogress = e => { if (e.lengthComputable && onPct) onPct(Math.round(e.loaded / e.total * 100)); };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) return res(base() + '/storage/v1/object/public/shop/' + path);
          let m = ''; try { m = JSON.parse(xhr.responseText).message || ''; } catch (_) {}
          rej(new Error(/bucket not found/i.test(m) ? 'Video storage is not set up yet: run supabase/admin.sql again in Supabase (SETUP.md, the admin page).'
            : /mime|type/i.test(m) ? 'This video type is not allowed. Use MP4 or MOV.'
            : /size|large|exceed/i.test(m) ? 'That video is too large. Please use one under 50 MB.' : m || 'The upload failed (' + xhr.status + ').'));
        };
        xhr.onerror = () => rej(new Error('The upload failed. Check the internet connection and try again.'));
        xhr.send(file);
      }, rej);
    });
  }
  /* a cover picture taken from about a second into the video (null if this browser cannot read the video, e.g. some .mov files) */
  const videoCover = file => new Promise(res => {
    const v = document.createElement('video'); let over = false;
    const done = b => { if (over) return; over = true; URL.revokeObjectURL(v.src); res(b); };
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 3) / 3); };
    v.onseeked = () => {
      try {
        const k = Math.min(1, 900 / v.videoWidth), c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(done, 'image/jpeg', 0.85);
      } catch (_) { done(null); }
    };
    v.onerror = () => done(null); setTimeout(() => done(null), 15000);
  });

  /* a hidden file picker opened by a normal button. many: pick several at once (onFile gets a list). accept: videos instead of photos */
  const picker = (label, onFile, cls, many, accept) => {
    const input = el('input', { type: 'file', accept: accept || 'image/*', hidden: true, multiple: !!many, onchange: () => {
      const fs = [...input.files]; input.value = ''; if (fs.length) onFile(many ? fs : fs[0], btn);
    } });
    const btn = el('button', { class: 'adm-btn ' + (cls || ''), type: 'button', onclick: () => input.click() }, label);
    return el('span', {}, btn, input);
  };

  /* ---------- start: connected? signed in? an admin? ---------- */
  async function boot() {
    if (!B.configured()) return shell(el('main', { class: 'adm-auth' }, el('div', { class: 'adm-auth-card' }, brand(), el('h1', {}, 'Not connected yet'),
      el('p', { class: 'adm-help' }, 'Fill in config.js with your Supabase details first (SETUP.md, steps 1 to 4).'))));
    if (!B.signedIn() || !(await B.fresh())) return signIn();
    let ok = false;
    try { ok = (await rpc('is_admin')) === true; } catch (e) { return notReady(e); }
    if (!ok) return notAdmin();
    window.onhashchange = render;
    render();
  }

  function signIn(note) {
    const email = el('input', { type: 'email', autocomplete: 'username', required: true, inputmode: 'email' });
    const pass = el('input', { type: 'password', autocomplete: 'current-password', required: true });
    const msg = el('p', { class: 'adm-msg', role: 'status' }, note || '');
    const btn = el('button', { class: 'adm-btn solid big', type: 'submit' }, 'Sign in');
    shell(el('main', { class: 'adm-auth' }, el('div', { class: 'adm-auth-card' }, brand(),
      el('h1', {}, 'Admin sign-in'), el('p', { class: 'adm-help' }, 'Use the same account you use on the site.'),
      el('form', { class: 'adm-form', novalidate: true, onsubmit: async e => {
        e.preventDefault();
        if (!email.value.trim() || !pass.value) { msg.textContent = 'Please fill in your email and password.'; msg.className = 'adm-msg err'; return; }
        btn.disabled = true; msg.className = 'adm-msg'; msg.textContent = 'Signing in…';
        try { await B.signIn(email.value.trim(), pass.value); boot(); }
        catch (err) { btn.disabled = false; msg.textContent = err.message; msg.className = 'adm-msg err'; }
      } }, field('Email', email), field('Password', pass), btn, msg),
      el('p', { class: 'adm-help small' }, 'Forgot your password? ', el('a', { href: SITE + '#/account' }, 'Reset it on the main site'), '.'))));
    email.focus();
  }

  const signOutBtn = () => el('button', { class: 'adm-link', type: 'button', onclick: async () => {
    if (isDirty() && !confirm('You have bouquet changes that are not saved. Sign out anyway?')) return;
    await B.signOut(); shop = null; window.onhashchange = null; signIn('Signed out.');
  } }, 'Sign out');

  function notAdmin() {
    const who = (B.user() || {}).email || 'your-email@example.com';
    const sql = "insert into public.admins (user_id) select id from auth.users where email = '" + who.replace(/'/g, "''") + "';";
    shell(el('main', { class: 'adm-auth' }, el('div', { class: 'adm-auth-card wide' }, brand(),
      el('h1', {}, 'This account is not an admin yet'),
      el('p', { class: 'adm-help' }, 'You are signed in as ', el('b', {}, who), '. To let this account use the admin page, open your Supabase project, click SQL Editor, then New query, paste this line and press Run:'),
      el('pre', { class: 'adm-code' }, sql),
      el('div', { class: 'adm-row-act' },
        el('button', { class: 'adm-btn', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(sql); u.toast('Copied'); } catch (_) { u.toast('Select the line and copy it'); } } }, 'Copy the line'),
        el('button', { class: 'adm-btn solid', type: 'button', onclick: boot }, 'I have done it, check again')),
      el('p', { class: 'adm-help small' }, 'Wrong account? ', signOutBtn()))));
  }

  function notReady(e) {
    shell(el('main', { class: 'adm-auth' }, el('div', { class: 'adm-auth-card wide' }, brand(),
      el('h1', {}, e.missing ? 'One setup step left' : 'Could not open the admin page'),
      e.missing ? el('p', { class: 'adm-help' }, 'The database does not have the admin part yet. In Supabase, click SQL Editor, then New query, paste everything from the file supabase/admin.sql and press Run. Then come back here.')
        : el('p', { class: 'adm-help' }, e.message),
      el('div', { class: 'adm-row-act' }, el('button', { class: 'adm-btn solid', type: 'button', onclick: boot }, 'Try again'), signOutBtn()))));
  }

  /* ---------- the signed-in admin page ---------- */
  const TABS = [['overview', 'Overview'], ['bouquets', 'Bouquets'], ['invitations', 'Invitations']];
  const tab = () => { const t = location.hash.replace(/^#\/?/, ''); return TABS.some(x => x[0] === t) ? t : 'overview'; };

  function render() {
    const t = tab(), main = el('main', { class: 'adm-main', id: 'main' });
    document.title = TABS.find(x => x[0] === t)[1] + ' | Admin | Tales & Blooms';
    shell(topbar(t), main);
    ({ overview, bouquets, invitations })[t](main);
    window.scrollTo(0, 0);
  }

  function topbar(t) {
    return el('header', { class: 'adm-top' }, el('div', { class: 'adm-top-in' },
      brand(),
      el('nav', { class: 'adm-tabs', 'aria-label': 'Admin sections' }, TABS.map(([id, label]) =>
        el('a', { href: '#' + id, 'aria-current': id === t ? 'page' : null, class: id === 'bouquets' && isDirty() ? 'is-dirty' : null }, label))),
      el('div', { class: 'adm-who' }, el('span', {}, (B.user() || {}).email || ''), signOutBtn())));
  }

  /* ---------- overview ---------- */
  async function overview(main) {
    const stat = (n, label, note) => el('div', { class: 'adm-stat' }, el('b', {}, n), el('span', {}, label), note ? el('small', {}, note) : null);
    const stats = el('div', { class: 'adm-stats' }, stat('…', 'Invitation pages'), stat('…', 'Drafts in progress'), stat('…', 'Accounts'), stat('…', 'Bouquets in the shop'));
    const tile = (href, eyebrow, title, text, go) => el('a', { class: 'adm-tile', href }, el('span', { class: 'adm-eyebrow' }, eyebrow), el('h2', {}, title), el('p', {}, text), el('span', { class: 'adm-go' }, go));
    main.append(
      head('Welcome back', 'Tales & Tidings invitations and Blooms by Bincy bouquets, managed in one place.'),
      stats,
      el('div', { class: 'adm-tiles' },
        tile('#bouquets', 'Blooms by Bincy', 'Bouquets', 'Bouquets and prices, real-wedding photos, the Instagram strip, blocked dates, banner photos and the WhatsApp number.', 'Manage bouquets →'),
        tile('#invitations', 'Tales & Tidings', 'Invitations', 'Every published invitation page: search by name or email, open one, or remove it.', 'See invitation pages →')),
      el('div', { class: 'adm-links' }, el('a', ext(SITE), 'Open the home page ↗'), el('a', ext(SITE + 'blooms/'), 'Open the bouquet shop ↗')));
    try {
      const [s] = await Promise.all([rpc('admin_stats'), shop ? null : loadShop().catch(() => null)]);
      const live = shop ? shop.data.products.filter(p => !p.hidden).length : '–';
      stats.replaceChildren(
        stat(s.pages, 'Invitation pages', s.pages_30d + ' new in the last 30 days'),
        stat(s.drafts, 'Drafts in progress'),
        stat(s.accounts, 'Accounts', s.accounts_30d + ' new in the last 30 days'),
        stat(live, 'Bouquets in the shop', shop && !shop.fromDb ? 'from the built-in list' : null));
    } catch (e) { stats.replaceWith(errBox(e, render)); }
  }

  /* ---------- bouquets ---------- */
  let shop = null; // { data, savedJson, info: { updated_at, updated_by_email }, fromDb }
  const isDirty = () => !!shop && JSON.stringify(shop.data) !== shop.savedJson;
  let bar = null;

  async function loadShop() {
    const [saved, info] = await Promise.all([rpc('get_content', { p_key: 'blooms' }), rpc('admin_content_info', { p_key: 'blooms' }).catch(() => [])]);
    // same rule as the shop (blooms/js/content.js): the newer of the saved copy and blooms/shop-data.js wins
    const fromDb = !!(saved && Array.isArray(saved.products) && String(saved.savedAt || '') > String(BUILT_IN.editedAt || ''));
    const data = Object.assign(u.clone(BUILT_IN), fromDb ? saved : {});
    ['heroSlides', 'products', 'colourStories', 'categories', 'blockedDates', 'instagramPosts', 'reviews'].forEach(k => { if (!Array.isArray(data[k])) data[k] = []; });
    data.products.sort((a, b) => a.no - b.no).forEach((p, i) => { p.no = i + 1; });
    shop = { data, savedJson: JSON.stringify(data), info: (info && info[0]) || null, fromDb };
  }

  /* something changed: update the save bar and the dot on the tab */
  function changed() {
    if (bar) bar.update();
    const a = document.querySelector('.adm-tabs a[href="#bouquets"]'); if (a) a.classList.toggle('is-dirty', isDirty());
  }

  async function bouquets(main) {
    if (!shop) {
      main.append(loading());
      try { await loadShop(); } catch (e) { main.textContent = ''; return main.append(errBox(e, render)); }
      if (tab() !== 'bouquets') return; // moved on while loading
      main.textContent = '';
    }
    const d = shop.data;
    main.append(
      head('Bouquets', 'Blooms by Bincy. Your changes show on the shop when you press Save changes.', el('a', Object.assign({ class: 'adm-btn' }, ext(SITE + 'blooms/')), 'Open the shop ↗')),
      ...[productsCard(d), reviewsCard(d), instagramCard(d), datesCard(d), heroCard(d), detailsCard(d), storiesCard(d), categoriesCard(d), resetCard(), saveBar()].filter(Boolean));
  }

  function saveBar() {
    const status = el('span', { class: 'adm-status', role: 'status' });
    const discard = el('button', { class: 'adm-btn', type: 'button', onclick: () => {
      if (!confirm('Throw away the changes you have not saved?')) return;
      shop.data = JSON.parse(shop.savedJson); render();
    } }, 'Discard');
    const save = el('button', { class: 'adm-btn solid', type: 'button', onclick: saveShop }, 'Save changes');
    bar = el('div', { class: 'adm-savebar' }, el('div', { class: 'adm-savebar-in' }, status, el('div', { class: 'adm-savebar-act' }, discard, save)));
    bar.update = (note) => {
      const dirty = isDirty();
      bar.classList.toggle('is-dirty', dirty); discard.hidden = !dirty; save.disabled = !dirty;
      status.textContent = note || (dirty ? 'You have changes that are not on the shop yet.'
        : shop.info ? 'All saved · last saved ' + when(shop.info.updated_at) + (shop.info.updated_by_email ? ' by ' + shop.info.updated_by_email : '')
        : 'The shop shows the built-in list (blooms/shop-data.js). Saving here takes over from it.');
    };
    bar.save = save;
    bar.update();
    return bar;
  }

  /* things that would break the shop, checked before saving */
  function problems(d) {
    const out = [];
    if (d.whatsapp && !/^\d{10,15}$/.test(d.whatsapp)) out.push('WhatsApp number: digits only, starting with the country code, like 919876543210.');
    if (!(Number.isFinite(d.leadDays) && d.leadDays >= 0 && d.leadDays <= 365)) out.push('Book at least: a number of days from 0 to 365.');
    d.products.forEach(p => {
      if (!String(p.name || '').trim()) out.push('A bouquet has no name.');
      if (p.price != null && !(p.price >= 0)) out.push((p.name || 'A bouquet') + ': the price must be a number, or empty for “Price on request”.');
    });
    if (!d.heroSlides.length) out.push('Keep at least one banner photo.');
    return out;
  }

  async function saveShop() {
    const d = shop.data, bad = problems(d);
    if (bad.length) { alert('Please fix this first:\n\n• ' + bad.join('\n• ')); return; }
    bar.save.disabled = true; bar.update('Saving…');
    try {
      d.savedAt = new Date().toISOString();
      d.editedAt = BUILT_IN.editedAt;
      const t = await rpc('admin_save_content', { p_key: 'blooms', p_data: d });
      shop.savedJson = JSON.stringify(d); shop.fromDb = true;
      shop.info = { updated_at: t || new Date().toISOString(), updated_by_email: (B.user() || {}).email || '' };
      changed(); u.toast('Saved. The shop now shows your changes.');
    } catch (e) { bar.save.disabled = false; bar.update('Not saved: ' + e.message); }
  }

  /* bouquets and prices */
  function productsCard(d) {
    const list = el('div', { class: 'adm-list' });
    const renumber = () => d.products.forEach((p, i) => { p.no = i + 1; });
    const draw = () => {
      list.textContent = '';
      d.products.forEach((p, i) => list.append(el('div', { class: 'adm-row' + (p.hidden ? ' is-hidden' : '') },
        el('div', { class: 'adm-thumb arch' + (p.image ? '' : ' is-drawing') }, cardThumb(p) ? el('img', { src: cardThumb(p), alt: '', loading: 'lazy' }) : null),
        el('div', { class: 'adm-row-info' },
          el('b', {}, p.name || 'Untitled'),
          el('small', {}, 'No. ' + pad(p.no) + (p.label ? ' · ' + p.label : '') + ' · ' + (Number.isFinite(p.price) ? 'from ' + rupees(p.price) + (p.per ? ' ' + p.per : '') : 'price on request')),
          el('span', { class: 'adm-badges' }, p.featured ? el('span', { class: 'adm-badge' }, 'Featured') : null, p.hidden ? el('span', { class: 'adm-badge muted' }, 'Hidden') : null, p.image ? null : el('span', { class: 'adm-badge muted' }, 'No photo yet'))),
        el('div', { class: 'adm-row-act' },
          moveBtns(i, d.products.length, p.name, dir => { move(d.products, i, dir); renumber(); draw(); changed(); }),
          el('button', { class: 'adm-btn small', type: 'button', onclick: () => editProduct(d, p, draw) }, 'Edit')))));
    };
    draw();
    return section('Bouquets and prices', 'Edit a bouquet to change its name, price, colours or photo. The arrows set the order (and the No. on each card).', list,
      el('div', { class: 'adm-card-foot' }, el('button', { class: 'adm-btn', type: 'button', onclick: () => editProduct(d, null, draw) }, '+ Add a bouquet')));
  }

  function editProduct(d, p, redraw) {
    const isNew = !p;
    const f = isNew ? { name: '', label: '', category: (d.categories.find(c => c.id !== 'all') || { id: 'cascade' }).id, price: '', per: '',
      colours: ['#F4EEE2', '#E9B9C4', '#9BB08C'], stories: [], illus: DRAWINGS[0] || '', image: '', alt: '', tag: '', featured: false, hidden: false } : u.clone(p);
    if (!Array.isArray(f.colours)) f.colours = [];
    if (!Array.isArray(f.stories)) f.stories = [];

    const inp = (k, attrs) => el('input', Object.assign({ value: f[k] == null ? '' : f[k], oninput: e => { f[k] = e.target.value; } }, attrs || {}));
    const cats = d.categories.filter(c => c.id !== 'all').map(c => [c.id, c.name]);
    // categories some bouquets use that have no icon of their own (they show under "All bouquets")
    [...new Set(d.products.map(x => x.category))].filter(c => c && !cats.some(x => x[0] === c)).forEach(c => cats.push([c, c[0].toUpperCase() + c.slice(1) + ' (under All bouquets)']));
    const category = el('select', { onchange: e => { f.category = e.target.value; } }, cats.map(([id, name]) => el('option', { value: id, selected: id === f.category }, name)));

    const colours = el('div', { class: 'adm-swatches' });
    const drawColours = () => {
      colours.textContent = '';
      f.colours.forEach((c, i) => colours.append(el('span', { class: 'adm-swatch' },
        el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff', 'aria-label': 'Colour ' + (i + 1), oninput: e => { f.colours[i] = e.target.value.toUpperCase(); } }),
        el('button', { class: 'adm-icon', type: 'button', 'aria-label': 'Remove colour ' + (i + 1), onclick: () => { f.colours.splice(i, 1); drawColours(); } }, '×'))));
      if (f.colours.length < 6) colours.append(el('button', { class: 'adm-btn small', type: 'button', onclick: () => { f.colours.push('#FFFFFF'); drawColours(); } }, '+ Colour'));
    };
    drawColours();

    const stories = el('div', { class: 'adm-checks' }, d.colourStories.map(s => el('label', { class: 'adm-check' },
      el('input', { type: 'checkbox', checked: f.stories.includes(s.id), onchange: e => { f.stories = e.target.checked ? [...new Set(f.stories.concat(s.id))] : f.stories.filter(x => x !== s.id); } }),
      el('span', { class: 'adm-mini-dots' }, (s.colours || []).map(c => el('i', { style: 'background:' + c }))), s.name)));

    /* the photos: the first is on the card in the shop, all of them are in the gallery on the bouquet's own page */
    const gal = [f.image].concat(f.photos || []).filter(Boolean);
    const thumbOf = x => isUrl(x) ? x : PHOTOS + x + '-400.jpg';
    const photo = el('div', { class: 'adm-photo' }), done = el('button', { class: 'adm-btn solid', type: 'submit' }, isNew ? 'Add bouquet' : 'Done');
    const drawing = el('select', { onchange: e => { f.illus = e.target.value; drawPhoto(); } }, DRAWINGS.map(x => el('option', { value: x, selected: x === f.illus }, x.replace(/\.svg$/, '').replace(/-/g, ' '))));
    const drawPhoto = () => {
      photo.textContent = '';
      photo.append(
        el('div', { class: 'adm-gallery' }, gal.length ? gal.map((x, i) => el('div', { class: 'adm-gal-item' },
          el('div', { class: 'adm-thumb arch big' }, el('img', { src: thumbOf(x), alt: '' })),
          i === 0 ? el('span', { class: 'adm-badge' }, 'On the card') : null,
          el('div', { class: 'adm-gal-act' },
            el('button', { class: 'adm-icon', type: 'button', 'aria-label': 'Move photo ' + (i + 1) + ' earlier', disabled: i === 0, onclick: () => { move(gal, i, -1); drawPhoto(); } }, '←'),
            el('button', { class: 'adm-icon', type: 'button', 'aria-label': 'Move photo ' + (i + 1) + ' later', disabled: i === gal.length - 1, onclick: () => { move(gal, i, 1); drawPhoto(); } }, '→'),
            el('button', { class: 'adm-icon', type: 'button', 'aria-label': 'Remove photo ' + (i + 1), onclick: () => { gal.splice(i, 1); drawPhoto(); } }, '×'))))
          : el('div', { class: 'adm-thumb arch big is-drawing' }, el('img', { src: cardThumb(f), alt: '' }))),
        el('div', { class: 'adm-photo-act' },
          el('p', { class: 'adm-help' }, gal.length ? 'The first photo is on the card in the shop; all of them are on the bouquet’s own page. Use the arrows to change the order.'
            : 'No photo yet: the shop shows the drawing with “Photo coming soon”.'),
          picker(gal.length ? '+ Add more photos' : 'Upload photos', async (files, btn) => {
            btn.disabled = done.disabled = true;
            for (let k = 0; k < files.length; k++) {
              btn.textContent = 'Uploading ' + (k + 1) + ' of ' + files.length + '…';
              try { gal.push((await uploadPhoto(files[k], 1200)).url); } catch (e) { u.toast(e.message); }
            }
            done.disabled = false; drawPhoto();
          }, '', true),
          gal.length ? null : field('Drawing', drawing)));
    };
    drawPhoto();

    const msg = el('p', { class: 'adm-msg', role: 'status' });
    const dlg = el('dialog', { class: 'adm-dialog', 'aria-label': isNew ? 'Add a bouquet' : 'Edit ' + (p.name || 'bouquet') });
    const close = () => { dlg.close(); dlg.remove(); };
    dlg.append(el('form', { class: 'adm-form', novalidate: true, onsubmit: e => {
      e.preventDefault();
      const name = String(f.name || '').trim(), noPrice = f.price == null || String(f.price).trim() === '', price = Number(f.price);
      if (!name) { msg.textContent = 'Please give the bouquet a name.'; msg.className = 'adm-msg err'; return; }
      if (!noPrice && !(price >= 0)) { msg.textContent = 'Please enter the starting price as a number, like 3500, or leave it empty.'; msg.className = 'adm-msg err'; return; }
      f.image = gal[0] || ''; f.photos = gal.slice(1);
      const out = Object.assign({}, f, { name, price: noPrice ? null : price, label: String(f.label || '').trim() || (cats.find(c => c[0] === f.category) || [, ''])[1].replace(/ \(.*$/, '') });
      if (!out.photos.length) delete out.photos;
      ['per', 'tag', 'alt', 'image', 'illus', 'description'].forEach(k => { out[k] = String(out[k] || '').trim(); if (!out[k]) delete out[k]; });
      ['featured', 'hidden'].forEach(k => { if (!out[k]) delete out[k]; });
      if (out.price == null) { delete out.price; delete out.per; }
      if (isNew) { out.id = uniqueId(name, d.products.map(x => x.id)); out.no = d.products.length + 1; d.products.push(out); }
      else { Object.keys(p).forEach(k => delete p[k]); Object.assign(p, out); }
      close(); redraw(); changed();
    } },
      // the heading takes the focus when the editor opens, so a phone keyboard does not pop up straight away
      el('div', { class: 'adm-dialog-head' }, el('h2', { tabindex: '-1', autofocus: true }, isNew ? 'Add a bouquet' : 'Edit bouquet'), el('button', { class: 'adm-icon', type: 'button', 'aria-label': 'Close', onclick: close }, '×')),
      field('Name', inp('name', { required: true, placeholder: 'The Lavender Cascade' })),
      field('Description (optional)', el('textarea', { rows: '3', placeholder: 'A flowing cascade in lavender and blush…', oninput: e => { f.description = e.target.value; } }, f.description || ''), 'Shown on the bouquet’s own page'),
      el('div', { class: 'adm-2col' },
        field('Starting price (₹, optional)', inp('price', { type: 'number', min: '0', step: '50', inputmode: 'numeric', placeholder: 'Leave empty' }), 'Empty: the shop shows “Price on request” and a WhatsApp button'),
        field('After the price (optional)', inp('per', { placeholder: 'each' }))),
      el('div', { class: 'adm-2col' },
        field('Category', category, 'Which round icon shows it'),
        field('Type on the card', inp('label', { placeholder: 'Cascade' }), 'Shown after the No.')),
      field('Photos', photo),
      field('Main photo description (optional)', inp('alt', { placeholder: 'A cascade bouquet with plum and ivory roses' }), 'Read out to people who cannot see the photo'),
      field('Colour dots on the card', colours),
      field('Colour stories it appears under', stories),
      el('div', { class: 'adm-2col' },
        field('Small label on the photo (optional)', inp('tag', { placeholder: 'Signature' })),
        el('div', { class: 'adm-field adm-checks col' },
          el('label', { class: 'adm-check' }, el('input', { type: 'checkbox', checked: !!f.featured, onchange: e => { f.featured = e.target.checked; } }), 'Featured: show it first'),
          el('label', { class: 'adm-check' }, el('input', { type: 'checkbox', checked: !!f.hidden, onchange: e => { f.hidden = e.target.checked; } }), 'Hide it from the shop for now'))),
      msg,
      el('div', { class: 'adm-dialog-foot' },
        isNew ? el('span') : el('button', { class: 'adm-link danger', type: 'button', onclick: () => {
          if (!confirm('Delete "' + (p.name || 'this bouquet') + '" from the shop? (It is only gone for good once you press Save changes.)')) return;
          d.products.splice(d.products.indexOf(p), 1); d.products.forEach((x, i) => { x.no = i + 1; });
          close(); redraw(); changed();
        } }, 'Delete bouquet'),
        el('span', { class: 'adm-row-act' }, el('button', { class: 'adm-btn', type: 'button', onclick: close }, 'Cancel'), done))));
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
    document.body.append(dlg); dlg.showModal();
  }

  // a photo in these lists: a web address (uploaded here), a file with an extension ('ig-1.jpg') or a bare name with -400/-800 sizes
  const listThumb = x => isUrl(x) ? x : /\.\w+$/.test(x || '') ? PHOTOS + x : PHOTOS + x + '-400.jpg';

  /* "Brides with our blooms": real couples with their bouquets */
  function reviewsCard(d) {
    const list = el('div', { class: 'adm-list' });
    const draw = () => {
      list.textContent = '';
      if (!d.reviews.length) list.append(el('p', { class: 'adm-help' }, 'None yet, so the section is hidden on the shop. Add a couple’s photo to show it.'));
      d.reviews.forEach((r, i) => {
        const inp = (k, label, ph, hint) => field(label, el('input', { value: r[k] || '', placeholder: ph, oninput: e => { r[k] = e.target.value; if (!r[k]) delete r[k]; changed(); } }), hint);
        list.append(el('div', { class: 'adm-row' },
          el('div', { class: 'adm-thumb big' }, el('img', { src: listThumb(r.photo), alt: '', loading: 'lazy' })),
          el('div', { class: 'adm-row-info grow' },
            el('div', { class: 'adm-2col' }, inp('names', 'Names', 'Anu & Joel'), inp('place', 'Place and month (optional)', 'Adimali · May 2026')),
            field('Their words (optional)', el('textarea', { rows: '2', placeholder: 'The bouquet was exactly the colours of my saree!', oninput: e => { r.quote = e.target.value; if (!r.quote) delete r.quote; changed(); } }, r.quote || '')),
            el('div', { class: 'adm-2col' },
              field('Their bouquet (optional)', el('select', { onchange: e => { if (e.target.value) r.bouquet = e.target.value; else delete r.bouquet; changed(); } },
                el('option', { value: '' }, '—'), d.products.map(p => el('option', { value: p.id, selected: p.id === r.bouquet }, p.name)))),
              inp('credit', 'Photographer (optional)', '123 Wedding Studio', 'Shown as “Photo: …”'))),
          el('div', { class: 'adm-row-act' },
            moveBtns(i, d.reviews.length, 'couple ' + (i + 1), dir => { move(d.reviews, i, dir); draw(); changed(); }),
            el('button', { class: 'adm-link danger', type: 'button', onclick: () => { if (!confirm('Remove this couple from the section?')) return; d.reviews.splice(i, 1); draw(); changed(); } }, 'Remove'))));
      });
    };
    draw();
    return section('Brides with our blooms', 'A small section of real couples holding Bincy’s bouquets. Only add photos and words the couple (and their photographer) are happy to share.', list,
      el('div', { class: 'adm-card-foot' }, picker('+ Add a couple’s photo', async (files, btn) => {
        btn.disabled = true;
        for (let k = 0; k < files.length; k++) {
          btn.textContent = 'Uploading ' + (k + 1) + ' of ' + files.length + '…';
          try { d.reviews.push({ photo: (await uploadPhoto(files[k], 1000)).url }); } catch (e) { u.toast(e.message); }
        }
        btn.disabled = false; btn.textContent = '+ Add a couple’s photo'; draw(); changed();
      }, '', true)));
  }

  /* the Instagram strip, picked by hand: a photo and the post it opens */
  function instagramCard(d) {
    const list = el('div', { class: 'adm-list' }), MAX = 8;
    const draw = () => {
      list.textContent = '';
      d.instagramPosts.forEach((x, i) => list.append(el('div', { class: 'adm-row' },
        el('div', { class: 'adm-thumb' }, el('img', { src: listThumb(x.image), alt: '', loading: 'lazy' })),
        el('div', { class: 'adm-row-info grow' },
          field('Link to the Instagram post (optional)', el('input', { type: 'url', value: x.link || '', placeholder: 'https://www.instagram.com/p/…', oninput: e => { x.link = e.target.value.trim(); if (!x.link) delete x.link; changed(); } }), 'In Instagram: ⋯ on the post, then Copy link. Empty: opens the profile.'),
          el('div', { class: 'adm-field' }, el('label', {}, 'Video (for a Reel)'),
            x.videoFile ? el('div', { class: 'adm-inline' }, el('span', { class: 'adm-badge' }, 'Video added: it plays on the website'),
                el('button', { class: 'adm-link danger', type: 'button', onclick: () => { delete x.videoFile; delete x.video; draw(); changed(); } }, 'Remove video'))
              : picker('Upload the video', async (file, btn) => {
                btn.disabled = true;
                try { x.videoFile = await uploadVideo(file, p => { btn.textContent = 'Uploading… ' + p + '%'; }); x.video = true; } catch (e) { u.toast(e.message); }
                draw(); changed();
              }, 'small', false, 'video/mp4,video/quicktime,video/webm'),
            el('small', {}, 'MP4 or MOV, up to 50 MB. It plays on the website in its own player; the photo is its cover.')),
          field('Photo description', el('input', { value: x.alt || '', placeholder: 'A cascade bouquet in lavender and blush', oninput: e => { x.alt = e.target.value; changed(); } }))),
        el('div', { class: 'adm-row-act' },
          moveBtns(i, d.instagramPosts.length, 'photo ' + (i + 1), dir => { move(d.instagramPosts, i, dir); draw(); changed(); }),
          picker(x.videoFile ? 'Change cover' : 'Change photo', async (file, btn) => {
            btn.disabled = true; btn.textContent = 'Uploading…';
            try { x.image = (await uploadPhoto(file, 900)).url; } catch (e) { u.toast(e.message); }
            draw(); changed();
          }, 'small'),
          el('button', { class: 'adm-link danger', type: 'button', onclick: () => { d.instagramPosts.splice(i, 1); draw(); changed(); } }, 'Remove')))));
    };
    draw();
    return section('Instagram strip', '“Follow our blooms on Instagram” on the shop shows these (up to ' + MAX + ', four in a row on computers). When Bincy posts something new, add it here and remove the oldest. For a Reel, use “+ Add a video”: it plays on the website in a clean player.', list,
      el('div', { class: 'adm-card-foot' }, picker('+ Add photos', async (files, btn) => {
        btn.disabled = true;
        for (let k = 0; k < files.length && d.instagramPosts.length < MAX; k++) {
          btn.textContent = 'Uploading ' + (k + 1) + ' of ' + files.length + '…';
          try { d.instagramPosts.unshift({ image: (await uploadPhoto(files[k], 900)).url, alt: '' }); } catch (e) { u.toast(e.message); }
        }
        if (d.instagramPosts.length >= MAX) u.toast('The strip holds ' + MAX + ' photos. Remove one to add another.');
        btn.disabled = false; btn.textContent = '+ Add photos'; draw(); changed();
      }, '', true),
      picker('+ Add a video', async (file, btn) => {
        if (d.instagramPosts.length >= MAX) return u.toast('The strip holds ' + MAX + '. Remove one to add another.');
        btn.disabled = true;
        try {
          const cover = await videoCover(file);
          const url = await uploadVideo(file, p => { btn.textContent = 'Uploading video… ' + p + '%'; });
          btn.textContent = 'Saving the cover…';
          const image = cover ? (await uploadPhoto(cover, 900)).url : 'ig-1.jpg';
          d.instagramPosts.unshift({ image, videoFile: url, video: true, alt: '' });
          if (!cover) u.toast('Video added. This browser could not take a cover picture from it, so use “Change cover” or replace it with a photo.');
        } catch (e) { u.toast(e.message); }
        btn.disabled = false; btn.textContent = '+ Add a video'; draw(); changed();
      }, '', false, 'video/mp4,video/quicktime,video/webm'),
      el('small', { class: 'adm-help' }, 'New ones go first. For a Reel, use the video saved on the phone (in Instagram: ⋯ on your Reel, then Save/Download), MP4 or MOV up to 50 MB.')));
  }

  /* wedding dates */
  function datesCard(d) {
    const lead = el('input', { type: 'number', min: '0', max: '365', inputmode: 'numeric', value: d.leadDays, oninput: e => { d.leadDays = e.target.value === '' ? '' : Number(e.target.value); changed(); } });
    const pick = el('input', { type: 'date', min: todayIso(), 'aria-label': 'Date to block' });
    const chips = el('div', { class: 'adm-chips' });
    const draw = () => {
      d.blockedDates.sort();
      chips.textContent = '';
      if (!d.blockedDates.length) chips.append(el('p', { class: 'adm-help' }, 'No blocked dates. Every date at least ' + (d.leadDays || 0) + ' days away shows as open.'));
      const past = d.blockedDates.filter(s => s < todayIso());
      d.blockedDates.forEach((s, i) => chips.append(el('span', { class: 'adm-chip' + (s < todayIso() ? ' past' : '') }, longDay(s),
        el('button', { type: 'button', 'aria-label': 'Unblock ' + longDay(s), onclick: () => { d.blockedDates.splice(i, 1); draw(); changed(); } }, '×'))));
      if (past.length) chips.append(el('button', { class: 'adm-link', type: 'button', onclick: () => { d.blockedDates = d.blockedDates.filter(s => s >= todayIso()); draw(); changed(); } }, 'Remove ' + past.length + ' past date' + (past.length > 1 ? 's' : '')));
    };
    draw();
    return section('Wedding dates', 'What the “Is your wedding date still open?” checker on the shop says.',
      el('div', { class: 'adm-2col' },
        field('Book at least (days ahead)', lead, '14 = two weeks'),
        el('div', { class: 'adm-field' }, el('label', { for: 'blk' }, 'Block a date (fully booked, holiday…)'),
          el('div', { class: 'adm-inline' }, Object.assign(pick, { id: 'blk' }),
            el('button', { class: 'adm-btn', type: 'button', onclick: () => {
              if (!pick.value) { pick.focus(); return; }
              if (!d.blockedDates.includes(pick.value)) d.blockedDates.push(pick.value);
              pick.value = ''; draw(); changed();
            } }, 'Block')))),
      chips);
  }

  /* banner photos at the top of the shop */
  function heroCard(d) {
    const list = el('div', { class: 'adm-list' });
    const FOCUS = [['', 'Middle'], ['25% 50%', 'Left side'], ['40% 50%', 'Left of middle'], ['60% 50%', 'Right of middle'], ['75% 50%', 'Right side']];
    const draw = () => {
      list.textContent = '';
      d.heroSlides.forEach((s, i) => list.append(el('div', { class: 'adm-row' },
        el('div', { class: 'adm-thumb wide' }, el('img', { src: heroThumb(s.image), alt: '', loading: 'lazy' })),
        el('div', { class: 'adm-row-info grow' },
          field('Photo description', el('input', { value: s.alt || '', placeholder: 'A bride holding a cascade bouquet at sunset', oninput: e => { s.alt = e.target.value; changed(); } })),
          field('Keep in view on phones', el('select', { onchange: e => { if (e.target.value) s.focus = e.target.value; else delete s.focus; changed(); } },
            FOCUS.map(([v, l]) => el('option', { value: v, selected: (s.focus || '') === v || (!FOCUS.some(x => x[0] === (s.focus || '')) && v === '') }, l))))),
        el('div', { class: 'adm-row-act' },
          moveBtns(i, d.heroSlides.length, 'photo ' + (i + 1), dir => { move(d.heroSlides, i, dir); draw(); changed(); }),
          el('button', { class: 'adm-link danger', type: 'button', disabled: d.heroSlides.length < 2, onclick: () => { d.heroSlides.splice(i, 1); draw(); changed(); } }, 'Remove')))));
    };
    draw();
    return section('Banner photos', 'The big photos at the top of the shop. They fade from one to the next; the first shows first. Wide (landscape) photos work best.', list,
      el('div', { class: 'adm-card-foot' }, picker('+ Add a photo', async (file, btn) => {
        btn.disabled = true; btn.textContent = 'Uploading…';
        try {
          const up = await uploadPhoto(file, 1600);
          if (up.w < up.h) u.toast('Tip: this photo is tall. Wide photos fill the banner better.');
          d.heroSlides.push({ image: up.url, alt: '' }); draw(); changed();
        } catch (e) { u.toast(e.message); }
        btn.disabled = false; btn.textContent = '+ Add a photo';
      }), el('small', { class: 'adm-help' }, 'Only use photos Bincy took or has permission to use.')));
  }

  /* shop details */
  function detailsCard(d) {
    const inp = (k, attrs) => el('input', Object.assign({ value: d[k] || '', oninput: e => { d[k] = e.target.value.trim(); changed(); } }, attrs || {}));
    return section('Shop details', 'Used by the WhatsApp buttons, the footer and the Instagram links.',
      el('div', { class: 'adm-2col' },
        field('WhatsApp number', inp('whatsapp', { inputmode: 'numeric', placeholder: '919876543210', oninput: e => { e.target.value = e.target.value.replace(/\D/g, ''); d.whatsapp = e.target.value; changed(); } }), 'Country code then number, digits only. Empty: customers pick who to message.'),
        field('Phone number as shown', inp('phoneDisplay', { placeholder: '+91 98765 43210' }))),
      el('div', { class: 'adm-2col' },
        field('Email', inp('email', { type: 'email', placeholder: 'hello@example.com' })),
        field('Instagram name', inp('instagram', { placeholder: 'blooms_by_bincy' }), 'Without the @')),
      field('Place', inp('place', { placeholder: 'Adimali, Idukki, Kerala' })),
      field('First WhatsApp message', el('textarea', { rows: '2', oninput: e => { d.whatsappHello = e.target.value; changed(); } }, d.whatsappHello || ''), 'What a WhatsApp button starts the chat with'));
  }

  /* colour stories: the chips under the bouquet categories */
  function storiesCard(d) {
    const list = el('div', { class: 'adm-list' });
    const draw = () => {
      list.textContent = '';
      d.colourStories.forEach((s, i) => list.append(el('div', { class: 'adm-row' },
        el('div', { class: 'adm-row-info grow' }, field('Name', el('input', { value: s.name || '', oninput: e => { s.name = e.target.value; changed(); } }))),
        el('div', { class: 'adm-swatches' }, (s.colours || []).map((c, k) => el('span', { class: 'adm-swatch' },
          el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff', 'aria-label': (s.name || 'Colour story') + ' colour ' + (k + 1), oninput: e => { s.colours[k] = e.target.value.toUpperCase(); changed(); } })))),
        el('div', { class: 'adm-row-act' },
          moveBtns(i, d.colourStories.length, s.name, dir => { move(d.colourStories, i, dir); draw(); changed(); }),
          el('button', { class: 'adm-link danger', type: 'button', onclick: () => {
            if (!confirm('Remove the colour story "' + s.name + '"? Bouquets stay in the shop.')) return;
            d.colourStories.splice(i, 1); d.products.forEach(p => { p.stories = (p.stories || []).filter(x => x !== s.id); });
            draw(); changed();
          } }, 'Remove')))));
    };
    draw();
    return section('Colour stories', '“Shop by colour story” chips. Choose which bouquets show under each one when you edit a bouquet.', list,
      el('div', { class: 'adm-card-foot' }, el('button', { class: 'adm-btn', type: 'button', onclick: () => {
        const name = (prompt('Name of the new colour story, e.g. Sage & Ivory') || '').trim(); if (!name) return;
        d.colourStories.push({ id: uniqueId(name, d.colourStories.map(x => x.id)), name, colours: ['#F4EEE2', '#E9B9C4', '#9BB08C'] }); draw(); changed();
      } }, '+ Add a colour story')));
  }

  /* categories: rename only (each one has its own drawn icon) */
  function categoriesCard(d) {
    return section('Categories', 'The round icons above the bouquets. You can rename them here; a new category needs a new icon drawn first.',
      el('div', { class: 'adm-cats' }, d.categories.map(c => el('div', { class: 'adm-cat' },
        el('img', { src: ICONS + c.icon, alt: '', width: '44', height: '44' }),
        el('input', { value: c.name || '', 'aria-label': 'Name of the ' + c.id + ' category', oninput: e => { c.name = e.target.value; changed(); } })))));
  }

  function resetCard() {
    if (!shop.fromDb) return null;
    return el('details', { class: 'adm-card adm-danger' }, el('summary', {}, 'Go back to the built-in list'),
      el('p', { class: 'adm-help' }, 'Removes everything saved here, so the shop shows blooms/shop-data.js again. Uploaded photos stay in storage.'),
      el('button', { class: 'adm-btn danger', type: 'button', onclick: async () => {
        if (!confirm('Remove all saved bouquet changes and go back to the built-in list? This cannot be undone.')) return;
        try { await rpc('admin_reset_content', { p_key: 'blooms' }); shop = null; u.toast('The shop is back to the built-in list.'); render(); } catch (e) { u.toast(e.message); }
      } }, 'Go back to the built-in list'));
  }

  /* ---------- invitation pages ---------- */
  const TPL = { garden: 'Night garden letter', quest: 'Little love quest', 'ask-date': 'Will you go out with me?', 'ask-sorry': 'I’m sorry (please?)', birthday: 'Birthday party',
    wedding: 'Classic floral wedding', 'wedding-hindu': 'Hindu wedding', 'wedding-muslim': 'Muslim wedding (Nikah)', 'wedding-christian': 'Christian wedding', 'wedding-modern': 'Modern minimal wedding', celestial: 'Celestial traditional wedding' };
  const pageTitle = data => {
    const d = (data && data.d) || {};
    if (d.name1 || d.name2) return [d.name1, d.name2].filter(Boolean).join(' & ');
    if (d.name) return 'Happy birthday, ' + d.name;
    if (d.to) return 'For ' + d.to + (d.from ? ', from ' + d.from : '');
    return 'Untitled page';
  };
  const pageLink = id => new URL(SITE + '?p=' + encodeURIComponent(id), location.href).href;

  async function invitations(main) {
    const PER = 30;
    const q = el('input', { type: 'search', placeholder: 'Names, email or page id', 'aria-label': 'Search invitation pages', enterkeyhint: 'search' });
    const list = el('div', { class: 'adm-list' }), count = el('p', { class: 'adm-help', role: 'status' });
    const more = el('button', { class: 'adm-btn', type: 'button', hidden: true, onclick: () => load(false) }, 'Show more');
    let offset = 0, total = 0;
    main.append(
      head('Invitations', 'Every published Tales & Tidings page. Deleting one removes it for everyone, with its photos and songs.', el('a', Object.assign({ class: 'adm-btn' }, ext(SITE)), 'Open the home page ↗')),
      el('section', { class: 'adm-card' },
        el('form', { class: 'adm-inline adm-search', role: 'search', onsubmit: e => { e.preventDefault(); load(true); } }, q, el('button', { class: 'adm-btn solid', type: 'submit' }, 'Search')),
        count, list, el('div', { class: 'adm-card-foot' }, more)));

    const row = p => {
      const d = p.data || {}, link = pageLink(p.id);
      const r = el('div', { class: 'adm-row' },
        el('div', { class: 'adm-row-info grow' },
          el('b', {}, pageTitle(d)),
          el('small', {}, (TPL[d.t] || d.t || 'Page') + ' · ' + p.id),
          el('small', {}, (p.owner_email ? p.owner_email : 'Made without an account') + ' · published ' + day(p.created_at) + (p.updated_at !== p.created_at ? ' · changed ' + day(p.updated_at) : ''))),
        el('div', { class: 'adm-row-act' },
          el('a', Object.assign({ class: 'adm-btn small' }, ext(link)), 'View'),
          el('button', { class: 'adm-btn small', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); u.toast('Link copied'); } catch (_) { u.toast(link); } } }, 'Copy link'),
          el('button', { class: 'adm-link danger', type: 'button', onclick: async () => {
            if (!confirm('Delete "' + pageTitle(d) + '" (' + p.id + ') and its photos and songs? The link stops working for everyone. This cannot be undone.')) return;
            try {
              if ((await rpc('admin_delete_page', { p_id: p.id })) !== true) throw new Error('That page was already gone.');
              await B.removeMedia(d, p.id + '/');
              r.remove(); total--; offset--; count.textContent = total + ' page' + (total === 1 ? '' : 's'); u.toast('Page deleted');
            } catch (e) { u.toast(e.message); }
          } }, 'Delete')));
      return r;
    };

    async function load(reset) {
      if (reset) { offset = 0; list.textContent = ''; }
      more.hidden = true; count.textContent = 'Loading…';
      try {
        const rows = (await rpc('admin_pages', { p_search: q.value.trim(), p_limit: PER, p_offset: offset })) || [];
        total = rows.length ? Number(rows[0].total) : (reset ? 0 : total);
        offset += rows.length;
        rows.forEach(p => list.append(row(p)));
        count.textContent = total ? total + ' page' + (total === 1 ? '' : 's') + (q.value.trim() ? ' found' : '') : (q.value.trim() ? 'No pages match “' + q.value.trim() + '”.' : 'No published pages yet.');
        more.hidden = offset >= total;
      } catch (e) { count.textContent = ''; list.append(errBox(e, () => load(true))); }
    }
    load(true);
  }

  window.addEventListener('beforeunload', e => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
  boot();
})();
