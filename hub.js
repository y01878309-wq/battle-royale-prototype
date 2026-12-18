'use strict';
const ITCH_URL = 'https://youseeffarag.itch.io/egypt-train';
const CHANNEL_URL = 'https://whatsapp.com/channel/0029VbE0iAY5Ui2RH2e5RH2f';   // the game's WhatsApp channel link (also settable from the admin as Settings.remote.channelLink)
/* The station (the walkable 3D station and its jobs) sits next to the game in this same folder: emp.html plus emp/.
   Free mode opens it from the same menu, so the station and the driving are one game instead of two.
   Empty string = no station card. */
const STATION_URL = 'emp.html';   // download page; the admin's "download link" setting, when filled, overrides it
/* The main menu ("hub"): a 3D background with the player's train, the home screen, garage, map, contests and the settings screen. */
/* Offline download: saves every game file into the phone's cache so the game opens with no internet. Used by the home-screen banner and the settings tab. */
const Offline = {
  EXT: ['https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js', 'https://fonts.googleapis.com/css2?family=Reem+Kufi:wght@500;700&family=Tajawal:wght@400;500;700&display=swap'],
  async plan() { const B = window.QS_BUILD || '1', key = (f) => (/\.(js|css)$/.test(f) && !/^vendor\//.test(f) ? f + '?v=' + B : f), l = await (await fetch('precache.json', { cache: 'no-store' })).json(); return l.core.map((f) => ['qs-core-' + B, key(f)]).concat(l.assets.map((f) => ['qs-assets', f])).concat(this.EXT.map((u) => ['qs-assets', u])); },
  async have(items) { let n = 0; for (const [cn, u] of items) { try { if (await (await caches.open(cn)).match(u)) n++; } catch (e) { /* */ } } return n; },
  /* returns {fail, bytes}; cb(done, total, bytes) after every file */
  async run(items, cb) {
    let done = 0, bytes = 0, fail = 0;
    for (const [cn, u] of items) {
      try { const cache = await caches.open(cn); if (!(await cache.match(u))) { const r = await fetch(u, /^https:/.test(u) ? { mode: 'no-cors' } : { cache: 'reload' }); if (!r.ok && r.type !== 'opaque') throw new Error(r.status); bytes += r.type === 'opaque' ? 0 : (+(r.headers.get('content-length') || 0) || (await r.clone().blob()).size); await cache.put(u, r); } } catch (e) { fail++; }
      done++; if (cb) cb(done, items.length, bytes);
    }
    return { fail, bytes };
  }
};

/* Phone notifications from outside the game (Web Push). The phone's subscription is saved in Firestore so the admin page can send to it. */
const PushN = {
  ok() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!window.QS_VAPID; },
  async on() { try { const r = await navigator.serviceWorker.ready; return Notification.permission === 'granted' && !!(await r.pushManager.getSubscription()); } catch (e) { return false; } },
  async enable() {
    if (!this.ok()) throw new Error('unsupported');
    try { localStorage.removeItem('qs-pushoff'); } catch (e) { /* */ }
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('denied');
    const r = await navigator.serviceWorker.ready, key = Uint8Array.from(atob(QS_VAPID.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const s = (await r.pushManager.getSubscription()) || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await this.save(s);
  },
  /* writes this phone's subscription to Firestore (also re-run at every launch, so a missed save is repaired) */
  async save(s) {
    if (!(await FB.init()) || !FB.ok) throw new Error('offline');
    const j = s.toJSON(), id = btoa(j.endpoint).replace(/[^A-Za-z0-9]/g, '').slice(-60);
    await Account.col('pushSubs').doc(id).set({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, t: Date.now() });
    try { localStorage.setItem('qs-pushid', id); localStorage.removeItem('qs-pusherr'); } catch (e) { /* */ }
  },
  async disable() { try { localStorage.setItem('qs-pushoff', '1'); } catch (e) { /* */ } try { const r = await navigator.serviceWorker.ready, s = await r.pushManager.getSubscription(); if (s) await s.unsubscribe(); const id = localStorage.getItem('qs-pushid'); if (id) await Account.col('pushSubs').doc(id).delete().catch(() => {}); } catch (e) { /* */ } }
};

/* Icons drawn here instead of emoji: emoji come out as empty boxes on phones and browsers without an emoji font,
   and Mazo asked for real vector icons anyway. All of them are 24x24 line drawings in currentColor. */
const ICONS = {
  gear: '<circle cx="12" cy="12" r="3.1"/><path d="M19.3 14.8a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1Z"/>',
  bell: '<path d="M18 8.5a6 6 0 1 0-12 0c0 6.5-2.6 8-2.6 8h17.2s-2.6-1.5-2.6-8"/><path d="M13.7 20.2a2 2 0 0 1-3.4 0"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.4"/><path d="m3.8 6.6 8.2 5.9 8.2-5.9"/>',
  train: '<rect x="4.8" y="3" width="14.4" height="13" rx="3.2"/><path d="M4.8 10.4h14.4"/><path d="M9 16.2 7.2 21M15 16.2 16.8 21"/><path d="M9 13.4h.01M15 13.4h.01"/>',
  bag: '<path d="M6.2 8h11.6l1.2 12.2H5L6.2 8Z"/><path d="M9.2 8.4V6.2a2.8 2.8 0 0 1 5.6 0v2.2"/>',
  map: '<path d="M9 3.2 3.2 5.2v15.6L9 18.8l6 2 5.8-2V3.2l-5.8 2-6-2Z"/><path d="M9 3.2v15.6M15 5.2v15.6"/>',
  cup: '<path d="M8 3.8h8v5.4a4 4 0 0 1-8 0V3.8Z"/><path d="M8 5.4H5.3v1.5A3.1 3.1 0 0 0 8.4 10M16 5.4h2.7v1.5A3.1 3.1 0 0 1 15.6 10"/><path d="M12 13.2v3.6M9 20.2h6"/>',
  users: '<circle cx="9" cy="8" r="3.3"/><path d="M2.9 20v-1.1A4.6 4.6 0 0 1 7.5 14.3h3a4.6 4.6 0 0 1 4.6 4.6V20"/><path d="M16.3 5a3.3 3.3 0 0 1 0 6.1M17.6 14.4a4.6 4.6 0 0 1 3.5 4.5V20"/>',
  globe: '<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6"/><path d="M12 3.2a13.6 13.6 0 0 1 0 17.6 13.6 13.6 0 0 1 0-17.6Z"/>',
  play: '<path d="M8.2 5.1 19 12 8.2 18.9V5.1Z" fill="currentColor" stroke="none"/>',
  gem: '<path d="M7.4 3.2h9.2l3.4 5.6L12 20.8 3.9 8.8 7.4 3.2Z"/><path d="M3.9 8.8h16.2M10.1 3.2 8.4 8.8 12 20.8l3.6-12-1.7-5.6"/>',
  plus: '<path d="M12 5.4v13.2M5.4 12h13.2"/>',
  x: '<path d="M6.6 6.6l10.8 10.8M17.4 6.6 6.6 17.4"/>',
  star: '<path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.8L12 3.6Z"/>',
  crown: '<path d="M3.6 8.4l3.6 3 4.8-6 4.8 6 3.6-3-1.8 10.2H5.4L3.6 8.4Z"/>',
  flag: '<path d="M6 3.6v17"/><path d="M6 4.6h11l-2.4 3.6L17 11.8H6"/>',
  flame: '<path d="M12 3.4c3.2 3 5.2 5.4 5.2 8.6A5.2 5.2 0 0 1 12 20.6a5.2 5.2 0 0 1-5.2-5.2c0-2 .9-3.6 2.2-5.2.7 1.2 1.5 1.9 2.4 2.2-.4-2.8.6-5 2.6-9Z"/>',
  palm: '<path d="M12 21V9"/><path d="M12 9C9.6 6.6 7 6.2 4.4 7.4M12 9c2.4-2.4 5-2.8 7.6-1.6M12 9c-1-2.8-.4-5.2 1.6-7M12 9c1.2-2.6 3.2-3.8 6-3.4"/>',
  horn: '<path d="M4 9.6v4.8h3.4L15 19V5L7.4 9.6H4Z"/><path d="M18.2 8.8a4.4 4.4 0 0 1 0 6.4"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M3.5 13.5h17M12 9v11"/><path d="M12 9S10.6 4.5 8 4.5a2.25 2.25 0 0 0 0 4.5h8a2.25 2.25 0 0 0 0-4.5C13.4 4.5 12 9 12 9Z"/>',
  rocket: '<path d="M14.4 3.6c3 0 6 3 6 6-1.6 4.8-6 8.4-9.6 9.6l-2.4-2.4L6 14.4C7.2 10.8 10.8 6 14.4 3.6Z"/><circle cx="15" cy="9" r="1.6"/>',
  tools: '<path d="M15 4.4a4.2 4.2 0 0 0 5.2 5.2L11.6 18a2.6 2.6 0 1 1-3.6-3.6L15 4.4Z"/>',
  camera: '<path d="M3.4 8.6h3l1.6-2.2h8l1.6 2.2h3v10.2H3.4z"/><circle cx="12" cy="13.4" r="3.2"/>',
};

const Hub = {
  NEWS: [
    { tag: 'قطارات جديدة', title: 'ضواحي أزرق وكهربائي أصفر', text: 'قطارين جداد في المتجر. العربيات المرتفعة والكابينة بأزرارها الشغالة.' },
    { tag: 'خطوط جديدة', title: 'مطروح وسفاجا وكل الدلتا', text: 'اتضاف خطوط مطروح وسفاجا والفيوم والمنوفية وكفر الشيخ، وكل محطة بشكل مختلف.' },
    { tag: 'سكة مزدوجة', title: 'رصيفين وقطارات من الاتجاه التاني', text: 'سكتين متجاورتين وقطارات بتعدي عليك. الأرض الرملية في الصعيد.' }
  ],
  NEWS_EN: [
    { tag: 'New trains', title: 'Blue commuter and yellow EMU', text: 'Two new trains in the shop, with a working cab.' },
    { tag: 'New lines', title: 'Matrouh, Safaga and the whole Delta', text: 'New lines, and every station looks different.' },
    { tag: 'Double track', title: 'Two platforms and oncoming trains', text: 'Two tracks side by side, with sandy ground in Upper Egypt.' }
  ],
  TZ: 2 * 3600000,
  tickers: [], scr: '',
  $: (id) => document.getElementById(id),
  L: (a, e) => Settings.L(a, e),
  esc: (s) => Menu.esc(s),
  news() { return Settings.lang === 'en' ? this.NEWS_EN : this.NEWS; },
  fmt(n) { return Math.round(n).toLocaleString(Settings.lang === 'en' ? 'en-US' : 'ar-EG'); },

  /* Weekend (Friday and Saturday) pays double on finished trips. */
  mult() { const d = new Date(Date.now() + this.TZ).getUTCDay(); return d === 5 || d === 6 ? 2 : 1; },
  last() { try { return JSON.parse(localStorage.getItem('qs-last') || 'null'); } catch (e) { return null; } },
  ago(t) { const m = Math.max(1, Math.round((Date.now() - t) / 60000)); return m < 60 ? this.L(m + ' دقيقة', m + ' min') : m < 1440 ? this.L(Math.round(m / 60) + ' ساعة', Math.round(m / 60) + ' h') : this.L(Math.round(m / 1440) + ' يوم', Math.round(m / 1440) + ' d'); },

  init(api) {
    this.api = api; this.root = this.$('hub'); this.ui = this.$('hubUi'); this.bgCanvas = this.$('hubGl');
    if (Account.d && !Account.d.rec) { Account.d.rec = Account.makeRec(); Account.save(); }
  },

  /* ---------- screens ---------- */
  show(name, arg) {
    this.clearTick(); this.scr = name; this.root.hidden = false;
    this.bgMode = name === 'garage' ? 'garage' : 'home';
    if (name === 'garage') this.gsel = arg || this.api.trainId();
    if (name === 'map') this.msel = null;
    if (['shop', 'map', 'compete', 'friends'].includes(name)) { this.stopBg(); this.bgMode = 'home'; }   // full-screen lists hide the 3D menu behind them: stop drawing it so the shop and lists scroll smoothly
    else try { this.startBg(); this.bgTrainFor(TRAIN_TYPES.find((x) => x.id === (name === 'garage' ? this.gsel : this.api.trainId())) || TRAIN_TYPES[0]); } catch (e) { this.bgFail(e); }
    if (this.bg && this.bg.run) this.bg.resize();
    ({ home: () => this.home(), garage: () => this.garage(), map: () => this.map(), compete: () => this.compete(arg), friends: () => this.friends(), shop: () => this.shop(), levels: () => this.levels(), free: () => this.free() }[name] || (() => this.home()))();
  },
  hide() { this.clearTick(); this.root.hidden = true; this.stopBg(); },
  clearTick() { this.tickers.forEach(clearInterval); this.tickers = []; },
  every(fn, ms) { fn(); this.tickers.push(setInterval(fn, ms)); },

  ico(n, cls) { return '<svg class="u-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; },
  uTop(title, icon) {
    const a = Account.d || { coins: 0 };
    return `<div class="u-top"><button class="u-back" data-a="home" aria-label="${this.L('رجوع', 'Back')}">→</button><div class="u-title">${this.ico(icon || 'train')}${this.esc(title)}</div><button class="u-purse" data-a="topup"><span class="coin"></span><b>${this.fmt(a.coins || 0)}</b><i class="u-plus">${this.ico('plus')}</i></button></div>`;
  },
  topbar(title, icon) {
    const a = Account.d || { coins: 0 };
    return `<div class="sc-top"><button class="sc-back" data-a="home" aria-label="${this.L('رجوع', 'Back')}">→</button><div class="sc-title"><span>${icon || ''}</span>${this.esc(title)}</div><div class="sc-coins"><b>${this.fmt(a.coins || 0)}</b>${U.coinHTML(a.coins || 0)}</div></div>`;
  },
  wire(root, fn) { root.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => fn(b.dataset.a, b); }); },

  home() {
    const a = Account.d || { name: '', coins: 0, xp: 0 }, lv = levelOf(a.xp || 0), L = (x, y) => this.L(x, y), last = this.last(), nw = this.news();
    let seen = 0; try { seen = +localStorage.getItem('qs-news') || 0; } catch (e) { /* */ } const unread = Math.max(0, this.NEWS.length - seen);
    let ms = 0; try { ms = +localStorage.getItem('qs-mail') || 0; } catch (e) { /* */ } const mailN = Math.max(0, this.mailList().length - ms);
    const m = this.mult(), day = new Date(Date.now() + this.TZ).getUTCDay();
    const ev = m > 1 ? L('🚆 النهارده الأجرة ×2 على كل رحلة!', '🚆 Today every trip pays x2!') : L('🚆 الجمعة والسبت: الأجرة ×2 على كل رحلة', '🚆 Fridays and Saturdays: trips pay x2');
    const ic = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    /* Mazo's layout: profile and purse top-left, three quick icons top-right, nothing in the middle so the train shows,
       the five destinations as a bottom bar on the left, and the two play buttons bottom-right in the thumb zone.
       Shapes and colours are the game's own: GE loco red, charcoal bodywork, station-signage yellow, platform hazard stripes. */
    /* The approved layout: play is the hero on the right with online right above it, the shop keeps the left corner
       as a plate of real train pictures, and every other destination is a small icon on the right edge. */
    this.ui.innerHTML = `<div class="u-home">
      <div class="u-home-top">
        <div class="u-quick">
          <button class="u-qi u-qi--gear" data-a="settings" aria-label="${L('الإعدادات', 'Settings')}">${ic('gear')}</button>
          <button class="u-qi" data-a="bell" aria-label="${L('الأخبار', 'News')}">${ic('bell')}${unread ? '<i class="dot">' + unread + '</i>' : ''}</button>
          <button class="u-qi" data-a="mail" aria-label="${L('البريد', 'Mail')}">${ic('mail')}${mailN ? '<i class="dot" id="mnMailDot">' + mailN + '</i>' : ''}</button>
        </div>
        <div class="u-idcard">
          <div class="u-av"><b>${lv.level}</b></div>
          <div class="u-idb">
            <div class="u-me-name"><b>${this.esc(a.name || L('سواق', 'Driver'))}</b><small dir="ltr">${lv.into} / ${lv.need}</small></div>
            <div class="u-xp"><i style="width:${Math.round(100 * lv.into / (lv.need || 1))}%"></i></div>
          </div>
          <button class="u-money" data-a="topup"><span class="coin"></span><b>${this.fmt(a.coins || 0)}</b><i class="u-plus">${ic('plus')}</i></button>
        </div>
      </div>
      <div class="u-rail">
        <button class="u-rb" data-a="garage"><span class="u-rb-ic">${ic('train')}</span><small>${L('الورشة', 'Garage')}</small></button>
        <button class="u-rb" data-a="map"><span class="u-rb-ic">${ic('map')}</span><small>${L('الخطوط', 'Lines')}</small></button>
        <button class="u-rb" data-a="ach"><span class="u-rb-ic">${ic('star')}</span><small>${L('الجوائز', 'Awards')}</small></button>
        <button class="u-rb" data-a="contact"><span class="u-rb-ic">${ic('users')}</span><small>${L('تواصل', 'Contact')}</small></button>
      </div>
      <div class="u-hero">${m > 1 ? `<span class="u-event">${L('الأجرة ×2 النهاردة', 'Fare x2 today')}</span>` : ''}<span class="u-lvchip">${ic('star')}<b>${this.fmt(typeof Levels !== 'undefined' ? Levels.points() : 0)}</b> ${L('نقطة', 'pts')}<i></i><small>${typeof Levels !== 'undefined' ? this.fmt(Levels.load().s ? Object.keys(Levels.load().s).filter((k) => Levels.load().s[k].stars > 0).length : 0) : 0}/${this.fmt(typeof STAGES !== 'undefined' ? STAGES.length : 0)}</small></span></div>
      <div class="u-bottom">
        <div class="u-playcol">
          ${last ? `<div class="u-cont"><button class="u-cont-a" data-a="continue">${ic('play')}<span>${this.esc(last.trainName)} · ${this.esc(last.lineName)}</span></button><button class="u-x" data-a="hideLast" aria-label="${L('شيل', 'Dismiss')}">${ic('x')}</button></div>` : ''}
          <button class="u-online" data-a="online" style="width:100%"><i></i><span><b>${L('لعب أونلاين', 'Play online')}</b><small>${L('الأصحاب · المسابقات', 'Friends · contests')}</small></span></button>
          <button class="u-play" data-a="play">${ic('play')}<span>${L('العب', 'Play')}</span></button>
          <button class="u-free" data-a="free"><span class="u-free-ic">${ic('map')}</span><span><b>${L('وضع حر', 'Free mode')}</b><small>${L('أي خط وأي قطر', 'Any line, any train')}</small></span></button>
        </div>
        <button class="u-shopcard" data-a="shop">
          <span class="u-sc-imgs"><img src="thumbs/es40-redwhite.jpg" alt=""><img src="thumbs/velaro.jpg" alt=""><img src="thumbs/abara.jpg" alt=""></span>
          <span class="u-sc-t"><b>${L('المتجر', 'Shop')}</b><small>${L('قطارات وملصقات', 'Trains & stickers')}</small></span>
        </button>
      </div>
      <span id="hbTick" hidden></span>
      <span id="hbTimer" hidden></span>
    </div>`;
    this.wire(this.ui, (act) => this.act(act));
    this.dlBanner(); this.pushAsk(); this.updBanner(); this.frBanner();
    let k = 0; const tick = this.$('hbTick');
    this.every(() => {   // the game's own news, then every message the admin wrote (or only those when he hid the built-in ones)
      const R = Settings.remote || {}, mine = Array.isArray(R.newsList) ? R.newsList.filter(Boolean) : (R.news ? [R.news] : []), items = (R.newsOnly && mine.length ? [] : nw.map((n) => n.tag + ': ' + n.title + ' — ' + n.text)).concat(mine).concat(R.updateNote ? ['🔧 التحديث الجاي: ' + R.updateNote] : []);
      if (items.length) tick.textContent = items[k++ % items.length];
    }, 6000);
    this.every(() => { const T = this.$('hbTimer'); if (!T) return; const left = Math.max(0, Math.floor((Date.now() + this.TZ) / 86400000 + 1) * 86400000 - this.TZ - Date.now()), p = (n) => String(n).padStart(2, '0'); T.textContent = p(Math.floor(left / 3600000)) + ':' + p(Math.floor(left % 3600000 / 60000)) + ':' + p(Math.floor(left % 60000 / 1000)); }, 1000);
  },

  /* The update screen: a progress bar from 1% to 100% while the new files are fetched, then one clean reload. */
  async updateNow() {
    if (this._updating) return; this._updating = true;
    const L = (a, b) => this.L(a, b), o = document.createElement('div'); o.id = 'updScreen';
    o.innerHTML = '<div class="us-box"><b>' + L('جاري تحديث اللعبة', 'Updating the game') + '</b><div class="us-bar"><u></u></div><span class="us-pc">1%</span><small>' + L('استنى ثواني، مفيش حاجة هتضيع', 'One moment, your progress is safe') + '</small></div>';
    document.body.appendChild(o); const bar = o.querySelector('u'), pc = o.querySelector('.us-pc');
    const set = (p) => { p = Math.max(1, Math.min(100, Math.round(p))); bar.style.width = p + '%'; pc.textContent = p + '%'; };
    set(1);
    try {
      const list = await (await fetch('precache.json?t=' + Date.now(), { cache: 'no-store' })).json(), files = list.core || [], ver = (window.QS_BUILD || '');
      let done = 0; const next = async () => { while (files.length > done + 0 && idx < files.length) { const f = files[idx++]; try { await fetch(f, { cache: 'reload' }); } catch (e) { /* */ } done++; set(1 + 80 * done / files.length); } }; let idx = 0;
      await Promise.all([next(), next(), next(), next(), next(), next()]);
      set(85);
      try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) { await reg.update(); const w = reg.installing || reg.waiting; if (w && w.state !== 'activated') await new Promise((res) => { const t = setTimeout(res, 6000); w.addEventListener('statechange', () => { set(92); if (w.state === 'activated' || w.state === 'redundant') { clearTimeout(t); res(); } }); }); } } catch (e) { /* */ }
    } catch (e) { /* offline halfway: reload anyway, the saved copy still works */ }
    set(100); setTimeout(() => location.reload(), 450);
  },

  /* "A new version is out": compares this build with the live version.json and, when it differs, shows a banner on the home screen.
     «حدّث» fetches the new files and reloads; the store button (any link the admin set as the download link, e.g. an itch.io page) is there for people who installed the app from it. */
  async updBanner() {
    if (navigator.onLine === false || this._updShown) return;
    try {
      const v = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).v;
      if (!v || v === (window.QS_BUILD || '') || !this.ui || !this.ui.querySelector('.u-home')) return;
      /* Updates apply by themselves (no button): once per new version per session; if the reload still shows the old build, fall back to the banner so it can never loop. */
      try { if (sessionStorage.getItem('qs-autoupd') !== v) { sessionStorage.setItem('qs-autoupd', v); this._updShown = true; this.updateNow(); return; } } catch (e) { /* no sessionStorage: banner below */ }
      this._updShown = true; const store = (Settings.remote || {}).apkLink || ITCH_URL, d = document.createElement('div'); d.className = 'hb-upd';
      d.innerHTML = '<b>🔄 ' + this.L('نزل تحديث جديد للعبة', 'A new update is out') + '</b><span><button type="button" data-u="now">' + this.L('حدّث اللعبة', 'Update') + '</button>' + (store ? '<button type="button" data-u="store">' + this.L('تحميل من المتجر', 'Download') + '</button>' : '') + '</span>';
      this.ui.querySelector('.u-home').appendChild(d);
      d.querySelector('[data-u=now]').onclick = () => this.updateNow();
      const sb = d.querySelector('[data-u=store]'); if (sb) sb.onclick = () => this.openExt(store);
    } catch (e) { /* offline or no version file: no banner */ }
  },

  /* Opens an outside page (a store page, a channel). window.open does nothing inside most app wrappers (WebView), so this
     navigates the page itself, which the wrapper hands to the phone's browser or the store app; the plain open is only the desktop fallback. */
  /* After the phone refused notifications the player turns them on in Android's app settings; when he comes back to the game, finish the subscription by itself. */
  pushWait() {
    if (this._pw) return; this._pw = true;
    const f = async () => { if (document.hidden || !window.Notification || Notification.permission !== 'granted') return; document.removeEventListener('visibilitychange', f); window.removeEventListener('focus', f); this._pw = false;
      try { await PushN.enable(); this.api.toast('✔ الإشعارات اشتغلت'); const cb = document.querySelector('.set input[type=checkbox]'); } catch (e) { /* */ } };
    document.addEventListener('visibilitychange', f); window.addEventListener('focus', f);
  },

  openExt(url) {
    if (!url) return;
    const wrapped = /; wv\)|Version\/[\d.]+ Chrome|AppCreator|ilo/i.test(navigator.userAgent) || window.matchMedia('(display-mode: standalone)').matches;
    if (wrapped) { location.href = url; return; }
    const w = window.open(url, '_blank'); if (!w) location.href = url;
  },

  /* Home screen: a red dot on the Friends button and a banner when someone sent a friend request. */
  async frBanner() {
    if (!Account.server || this._frShown) return;
    const rq = await Account.friendReqs(); if (!rq.length || !this.ui || !this.ui.querySelector('.u-home') || this.scr !== 'home') return;
    this._frShown = true; const dot = this.ui.querySelector('#hbFrDot'); if (dot) { dot.hidden = false; dot.textContent = rq.length; }
    const d = document.createElement('div'); d.className = 'hb-upd hb-fr'; d.innerHTML = '<b>👥 ' + this.L('عندك ' + rq.length + ' طلب صداقة: ' + this.esc(rq[0].fromName || ''), 'You have ' + rq.length + ' friend request(s)') + '</b><span><button type="button">' + this.L('شوف', 'View') + '</button></span>';
    d.querySelector('button').onclick = () => this.show('friends'); this.ui.querySelector('.u-home').appendChild(d);
  },

  /* ---------- friends, in the menu's identity ---------- */
  /* The list of friends sits on one charcoal panel like the awards grid; the side holds the player's own six-digit
     number on a ticket stub, the box for adding a friend, and the invite link. Requests, when there are any, sit at the
     top of the panel in the ready-gold the awards use. */
  async friends() {
    this._frShown = false; const L = (a, e) => this.L(a, e), me = Account.d || {};
    const svg = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    const head = this.uTop(L('الأصحاب', 'Friends'), 'users');
    if (!Account.server) {
      this.ui.innerHTML = `<div class="u-screen">${head}<div class="u-scroll"><div class="u-card"><div class="u-empty">${svg('users')}<b>${L('محتاج نت', 'Needs the internet')}</b><small>${L('اتصل بالنت عشان تضيف صحابك.', 'Connect to add your friends.')}</small></div></div></div></div>`;
      this.wire(this.ui, (a) => { if (a === 'topup') return Menu.topup(); this.show('home'); });
      return;
    }
    this.ui.innerHTML = `<div class="u-screen">${head}
      <div class="u-scroll">
        <div class="u-id"><div class="u-id-t"><small>${L('رقمك', 'Your ID')}</small><b dir="ltr">${this.esc(me.id || '')}</b></div><button class="u-btn u-btn--sm" data-a="cp:${this.esc(me.id || '')}">${L('نسخ', 'Copy')}</button></div>
        <div class="u-card u-add">
          <div class="u-h">${L('ضيف صاحب', 'Add a friend')}</div>
          <div class="u-add-row"><input id="frIn" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off" placeholder="000000" aria-label="${L('رقم صاحبك', 'Friend ID')}"><button class="u-btn u-btn--gold" data-a="frAdd">${L('ابعت', 'Send')}</button></div>
          <p class="u-msg" id="frMsg"></p>
        </div>
        <div class="u-card" id="frReq" hidden><div class="u-h">${L('طلبات صداقة', 'Friend requests')} <span id="frReqN"></span></div><div id="frReqL" class="u-tlist"></div></div>
        <div class="u-card"><div class="u-h">${L('أصحابي', 'My friends')} <span id="frCount"></span></div><div id="frList" class="u-tlist"><p class="u-muted">${L('بحمّل…', 'Loading…')}</p></div></div>
        <button class="u-card" style="text-align:start" data-a="invite"><div class="u-h" style="margin:0">${L('ادعُ صحابك', 'Invite your friends')}</div><p class="u-muted" style="margin:6px 0 0">${L('ابعت لينك اللعبة', 'Send the game link')}</p></button>
      </div></div>`;
    const msg = (t) => { const m = this.$('frMsg'); if (m) m.textContent = t; };
    const av = (n) => this.esc(((n || '?').trim().charAt(0)) || '?');
    const draw = async () => {
      const [rq, fl] = await Promise.all([Account.friendReqs(), Account.friendList()]);
      const R = this.$('frReq'), RL = this.$('frReqL'), FL = this.$('frList'), CN = this.$('frCount'); if (!R || !FL) return;
      R.hidden = !rq.length; if (this.$('frReqN')) this.$('frReqN').textContent = rq.length ? this.fmt(rq.length) : '';
      RL.innerHTML = rq.map((r, i) => `<div class="u-frow"><span class="u-fav">${av(r.fromName)}</span><span class="u-fwho"><b>${this.esc(r.fromName || '')}</b><small dir="ltr">${this.esc(r.from)}</small></span><span class="u-facts"><button class="y" data-r="y${i}">${L('اقبل', 'Accept')}</button><button class="n" data-r="n${i}">${L('ارفض', 'Decline')}</button></span></div>`).join('');
      if (CN) CN.textContent = fl.length ? this.fmt(fl.length) : '';
      FL.innerHTML = fl.length
        ? fl.map((f, i) => `<div class="u-frow"><span class="u-fav">${av(f.name)}</span><span class="u-fwho"><b>${this.esc(f.name || '')}</b><small dir="ltr">${this.esc(f.id)}</small></span><span class="u-facts"><button class="n" data-r="x${i}">${L('شيل', 'Remove')}</button></span></div>`).join('')
        : `<div class="u-empty">${svg('users')}<b>${L('لسه مفيش أصحاب', 'No friends yet')}</b><small>${L('اكتب رقم صاحبك فوق وهو يقبل الطلب.', 'Type a friend\'s number above and they accept.')}</small></div>`;
      this.ui.querySelectorAll('[data-r]').forEach((b) => { b.onclick = async () => { const k = b.dataset.r, i = +k.slice(1); b.disabled = true; if (k[0] === 'y') await Account.friendAccept(rq[i]); else if (k[0] === 'n') await Account.friendDecline(rq[i]); else await Account.friendRemove(fl[i].id); draw(); }; });
    };
    this.wire(this.ui, async (a, b) => {
      if (a === 'home') return this.show('home');
      if (a === 'topup') return Menu.topup();
      if (a === 'invite') return this.shareInvite();
      if (a.startsWith('cp:')) return Menu.copy(a.slice(3));
      if (a === 'frAdd') { b.disabled = true; msg(L('بابعت…', 'Sending…')); const r = await Account.friendAdd(this.$('frIn').value); b.disabled = false;
        msg({ ok: L('اتبعت الطلب ✓', 'Sent ✓'), bad: L('الرقم لازم 6 أرقام', 'ID must be 6 digits'), self: L('ده رقمك انت', 'That is your own ID'), login: L('سجّل حساب الأول', 'Log in first'), err: L('معرفتش أبعت. اتأكد من الرقم والنت', 'Could not send') }[r] || '');
        if (r === 'ok') { const i = this.$('frIn'); if (i) i.value = ''; } }
    });
    draw();
  },

  /* Share the player's own invite link (?ref=<their 6-digit ID>); the friend's new account is tied back to them by that ID. */
  shareInvite() {
    const link = Account.referLink();
    if (!link) { if (this.api && this.api.toast) this.api.toast(this.L('سجّل حساب الأول عشان تاخد لينك الدعوة', 'Make an account first')); return; }
    const text = this.L('تعال العب معايا قطارات مصر', 'Come play Egypt Trains with me');
    if (navigator.share) navigator.share({ title: 'قطارات مصر', text, url: link }).catch(() => {});
    else window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + link), '_blank');
  },

  /* Caches the game files for offline play in the background. No visible bar or "no internet" message anymore
     (per the admin's request) - it just quietly finishes when it finishes, and retries next time if it can't. */
  async dlBanner() {
    if (!window.caches || this._dlRun) return;
    const B0 = window.QS_BUILD || '1'; try { if (localStorage.getItem('qs-dl') === B0) return; } catch (e) { /* */ }
    if (navigator.onLine === false) return;
    try {
      const all = await Offline.plan(), mine = all.filter((x) => !/^https?:/.test(x[1])), n0 = await Offline.have(mine);
      if (n0 >= mine.length) { try { localStorage.setItem('qs-dl', B0); } catch (e) { /* */ } return; }
      this._dlRun = true;
      let tries = 0, r;
      do {
        r = await Offline.run(all, () => {});
        const left = mine.length - await Offline.have(mine); r.fail = left;
      } while (r.fail && ++tries < 3);
      this._dlRun = false;
      if (!r.fail) { try { localStorage.setItem('qs-dl', B0); } catch (e) { /* */ } }
    } catch (e) { this._dlRun = false; }
  },

  /* Notifications are on by default: the first time (and whenever the phone allows it) we subscribe automatically. The browser shows its own allow/deny box once.
     A player who switched them off in Settings is never subscribed again. */
  pushAsk() {
    try { if (localStorage.getItem('qs-pushoff') === '1' || !PushN.ok() || (window.Notification && Notification.permission === 'denied')) return; } catch (e) { return; }
    setTimeout(async () => { try { if (await PushN.on()) { const r = await navigator.serviceWorker.ready; await PushN.save(await r.pushManager.getSubscription()); return; } await PushN.enable(); } catch (e) { try { localStorage.setItem('qs-pusherr', String((e && e.message) || e).slice(0, 120)); } catch (x) { /* */ } } }, 1500);
  },

  /* «لعب أونلاين» is the online corner: the race itself, the friends you race with and the contests board all live here. */
  /* Contact sheet: the owner's WhatsApp, the game's WhatsApp channel, and the "your own driver" order (25 EGP, settled by hand over WhatsApp like the top-ups). */
  contactSheet() {
    const L = (x, y) => this.L(x, y), pay = window.QS_PAY || {}, num = String(pay.vodafone || '01093706503').replace(/^0/, '20');
    const chan = (Settings.remote || {}).channelLink || CHANNEL_URL, a = (typeof Account !== 'undefined' && Account.d) || {};
    const svg = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    document.querySelectorAll('.u-ov').forEach((x) => x.remove());
    const ov = document.createElement('div'); ov.className = 'u-ov';
    ov.innerHTML = `<div class="u-sheet" role="dialog" aria-modal="true" aria-label="${L('تواصل معانا', 'Contact us')}">
      <div class="u-sheet-h"><b>${svg('users')}${L('تواصل معانا', 'Contact us')}</b><button class="u-sheet-x" data-a="close" aria-label="${L('قفل', 'Close')}">${svg('x')}</button></div>
      <div class="u-sheet-b">
        <button class="u-nw is-go" data-o="driver"><span class="u-nw-ic">${svg('train')}</span><div class="u-nw-t"><b>${L('اطلب سواق بصورتك', 'Order your own driver')}</b><small>${L('٢٥ جنيه بس - بنعملهولك وينزل في اللعبة', '25 EGP - we make it and it appears in the game')}</small></div></button>
        <button class="u-nw" data-o="wa"><span class="u-nw-ic">${svg('users')}</span><div class="u-nw-t"><b>${L('واتساب', 'WhatsApp')}</b><small dir="ltr">0${num.replace(/^20/, '')}</small></div></button>
        <button class="u-nw" data-o="chan"><span class="u-nw-ic">${svg('bell')}</span><div class="u-nw-t"><b>${L('قناة الواتساب', 'WhatsApp channel')}</b><small>${L('الأخبار والتحديثات', 'News and updates')}</small></div></button>
      </div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); window.removeEventListener('keydown', key); };
    const key = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('[data-a=close]')) { close(); return; }
      const b = e.target.closest('[data-o]'); if (!b) return; const o = b.dataset.o; close();
      if (o === 'chan') this.openExt(chan);
      else this.openExt('https://wa.me/' + num + (o === 'driver' ? '?text=' + encodeURIComponent('عايز أطلب سواق بصورتي في لعبة قطارات مصر (٢٥ جنيه). الـ ID: ' + (a.id || '')) : ''));
    });
  },

  onlineSheet() {
    const L = (x, y) => this.L(x, y);
    const svg = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    document.querySelectorAll('.u-ov').forEach((x) => x.remove());
    const ov = document.createElement('div'); ov.className = 'u-ov';
    ov.innerHTML = `<div class="u-sheet" role="dialog" aria-modal="true" aria-label="${L('لعب أونلاين', 'Play online')}">
      <div class="u-sheet-h"><b>${svg('users')}${L('لعب أونلاين', 'Play online')}</b><button class="u-sheet-x" data-a="close" aria-label="${L('قفل', 'Close')}">${svg('x')}</button></div>
      <div class="u-sheet-b">
        <button class="u-nw is-go" data-o="race"><span class="u-nw-ic">${svg('flag')}</span><div class="u-nw-t"><b>${L('سباق أونلاين', 'Online race')}</b><small>${L('اعمل غرفة أو انضم بكود', 'Host a room or join with a code')}</small></div></button>
        <button class="u-nw" data-o="friends"><span class="u-nw-ic">${svg('users')}</span><div class="u-nw-t"><b>${L('الأصحاب', 'Friends')}</b><small>${L('قائمة أصحابك ودعواتهم', 'Your friends and their invites')}</small></div></button>
        <button class="u-nw" data-o="compete"><span class="u-nw-ic">${svg('cup')}</span><div class="u-nw-t"><b>${L('المسابقات والترتيب', 'Contests & rank')}</b><small>${L('الترتيب والجوايز', 'Leaderboard and prizes')}</small></div></button>
      </div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); window.removeEventListener('keydown', key); };
    const key = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('[data-a=close]')) { close(); return; }
      const b = e.target.closest('[data-o]'); if (!b) return;
      const o = b.dataset.o; close();
      if (o === 'friends') this.show('friends'); else if (o === 'compete') this.show('compete'); else this.act('onlineGo');
    });
  },

  /* Every Play button first asks what you're driving: a train or the metro. */
  askKind(cb) {
    const L = (x, y) => this.L(x, y);
    const old = document.getElementById('kindAsk'); if (old) old.remove();
    const d = document.createElement('div'); d.id = 'kindAsk';
    d.innerHTML = `<div class="ka-box"><div class="ka-t">${L('هتسوق إيه؟', 'What are you driving?')}</div>
      <div class="ka-row"><button data-k="train"><b>🚆</b><span>${L('قطر', 'Train')}</span><small>${L('سكك حديد مصر', 'Egyptian railways')}</small></button>
      <button data-k="metro"><b>🚇</b><span>${L('مترو', 'Metro')}</span><small>${L('مترو الأنفاق', 'Cairo metro')}</small></button></div>
      <button class="ka-x" data-k="">${L('إلغاء', 'Cancel')}</button></div>`;
    d.onclick = (ev) => { const b = ev.target.closest('button'); if (!b && ev.target !== d) return; d.remove(); const k = b && b.dataset.k; if (k) cb(k); };
    document.body.appendChild(d);
  },

  act(a) {
    const A = this.api;
    if (a === 'home') this.show('home');
    else if (a === 'play') this.askKind((k) => { if (k === 'metro') { A.setKind('metro'); A.setup(false); } else { A.setKind('train'); this.show('levels'); } });
    else if (a === 'levels') this.show('levels');
    else if (a === 'free') this.show('free');
    else if (a === 'freeplay') this.askKind((k) => { A.setKind(k); A.setup(false); });
    else if (a === 'station') { try { location.href = STATION_URL; } catch (e) { /* */ } }
    else if (a === 'online') this.onlineSheet();
    else if (a === 'onlineGo') { if (Settings.remote.race === false) { A.toast('سباق الأونلاين مقفول دلوقتي للصيانة'); return; } if (navigator.onLine === false) { A.toast('سباق الأونلاين محتاج إنترنت'); return; } FB._p = FB.ok ? FB._p : null; if (!window.firebase) { A.toast('سباق الأونلاين محتاج إنترنت. افتح اللعبة وإنت متصل بالنت'); return; } FB.init().then((ok) => { if (ok && FB.ok) this.askKind((k) => { A.setKind(k); A.setup(true); }); else A.toast('سباق الأونلاين محتاج إنترنت. مفيش اتصال بالسيرفر'); }).catch(() => A.toast('سباق الأونلاين محتاج إنترنت')); }
    else if (a === 'continue') { const l = this.last(); if (l) A.setup(false, l); }
    else if (a === 'hideLast') { try { localStorage.removeItem('qs-last'); } catch (e) { /* */ } this.show('home'); }
    else if (a === 'trains' || a === 'shop') this.show('shop');
    else if (a === 'topup') Menu.topup();
    else if (a === 'ach') this.awards('a');
    else if (a === 'follow') this.openExt((Settings.remote || {}).channelLink || CHANNEL_URL);
    else if (a === 'contact') this.contactSheet();
    else if (a === 'garage') this.show('garage');
    else if (a === 'map') this.show('map');
    else if (a === 'compete') this.show('compete');
    else if (a === 'invite') this.shareInvite();
    else if (a === 'friends') this.show('friends');
    else if (a === 'settings') SetUI.open(() => { this.show(this.scr || 'home'); });
    else if (a === 'bell') this.bell();
    else if (a === 'mail') this.mail();
    else if (a === 'topup') Menu.topup();
  },

  /* News and offers: a sheet up from the bottom, in the menu's identity. The contest leads because it is the only card
     that goes somewhere; the fare day, the game's own news, the developer's messages and the next update follow. */
  bell() {
    try { localStorage.setItem('qs-news', String(this.NEWS.length)); } catch (e) { /* */ }
    const L = (x, y) => this.L(x, y), R = Settings.remote || {}, mine = Array.isArray(R.newsList) ? R.newsList.filter(Boolean) : (R.news ? [R.news] : []);
    const svg = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    const card = (ic, tag, title, text, cls, act) => `<${act ? 'button data-a="' + act + '"' : 'div'} class="u-nw${cls ? ' ' + cls : ''}"><span class="u-nw-ic">${svg(ic)}</span><div class="u-nw-t">${tag ? `<em>${this.esc(tag)}</em>` : ''}${title ? `<b>${this.esc(title)}</b>` : ''}${text ? `<small>${this.esc(text)}</small>` : ''}</div></${act ? 'button' : 'div'}>`;
    const IC = ['train', 'map', 'flag', 'palm'];
    const cards = [card('cup', L('مسابقة', 'Contest'), L('مسابقة شغالة دلوقتي', 'A contest is live'), L('اضغط تشوف الترتيب والجايزة', 'Tap for the board and the prize'), 'is-go', 'contest')];
    if (this.mult() > 1) cards.push(card('flame', L('النهارده', 'Today'), L('الأجرة ×2', 'Fare x2'), L('الجمعة والسبت كل رحلة بتدفع الضعف.', 'Fridays and Saturdays every trip pays double.')));
    this.news().forEach((n, i) => cards.push(card(IC[i % IC.length], n.tag, n.title, n.text)));
    for (const t of mine) cards.push(card('horn', L('من المطوّر', 'From the dev'), '', t));
    if (R.updateNote) cards.push(card('rocket', L('التحديث الجاي', 'Next update'), '', R.updateNote));
    document.querySelectorAll('.u-ov').forEach((x) => x.remove());
    const ov = document.createElement('div'); ov.className = 'u-ov';
    ov.innerHTML = `<div class="u-sheet" role="dialog" aria-modal="true" aria-label="${L('الأخبار والعروض', 'News')}">
      <div class="u-sheet-h"><b>${svg('bell')}${L('الأخبار والعروض', 'News')}</b><button class="u-sheet-x" data-a="close" aria-label="${L('قفل', 'Close')}">${svg('x')}</button></div>
      <div class="u-sheet-b">${cards.join('')}</div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); window.removeEventListener('keydown', key); };
    const key = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
    ov.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { if (b.dataset.a === 'close') return close(); if (b.dataset.a === 'contest') { close(); this.show('compete'); } }; });
    const d = this.root.querySelector('.u-qi .dot'); if (d) d.remove();
  },

  /* The mail icon is the messages the developer writes from admin.html (they used to scroll in a ticker on the menu). */
  mailList() {
    const R = Settings.remote || {}, mine = Array.isArray(R.newsList) ? R.newsList.filter(Boolean) : (R.news ? [R.news] : []);
    return (R.updateNote ? [R.updateNote] : []).concat(mine);
  },
  mail() {
    const list = this.mailList(), L = (x, y) => this.L(x, y);
    try { localStorage.setItem('qs-mail', String(list.length)); } catch (e) { /* */ }
    Menu.modal(L('البريد', 'Mail'), (b) => {
      if (!list.length) { b.appendChild(Menu.el('div', 'item', `<small>${L('مفيش رسائل دلوقتي.', 'No messages right now.')}</small>`)); return; }
      for (const t of list) b.appendChild(Menu.el('div', 'item', `<em class="tag">${L('رسالة', 'Message')}</em><small>${this.esc(t)}</small>`));
    });
    const d = this.root.querySelector('#mnMailDot'); if (d) d.remove();
  },

  /* ---------- 3D background: the player's train on a short loop of track ---------- */
  startBg() {
    if (this.bg) { this.bg.run = true; return; }
    if (!window.THREE) return;
    let r; try { r = new THREE.WebGLRenderer({ canvas: this.bgCanvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return; }
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25)); r.setSize(window.innerWidth, window.innerHeight);
    r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.3, 20000);
    const track = new Track(2600); track.buildMeshes(scene, 'medium');
    const sky = new Sky(r, scene); sky.setShadowQuality('medium'); sky.apply('sunset', false);   // menu background: no environment map, so a phone that breaks on it never sees a white first screen
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x7a6a45, roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);
    this.bg = { r, scene, camera, track, sky, run: true, t: 0, added: [], s: 400 };
    this.bg.resize = () => { const W = window.innerWidth, H = window.innerHeight; r.setSize(W, H); camera.aspect = W / H; if (this.bgMode === 'garage') camera.clearViewOffset(); else camera.setViewOffset(W, H, W >= 1100 ? 0 : W * 0.1, 0, W, H); camera.updateProjectionMatrix(); };   /* wide screens: keep the scene centred - the 10% pan left a bare strip on the edge */
    window.addEventListener('resize', this.bg.resize);
    const FR = Track.makeFrame();
    const loop = (now) => {
      const b = this.bg; if (!b) return; requestAnimationFrame(loop);
      if (!b.run || b.dead) return; if (now - (b.last || 0) < 33) return; const dt = Math.min(0.1, (now - (b.last || now)) / 1000); b.last = now; b.t += dt;
      const garage = this.bgMode === 'garage';
      // the menu train rolls slowly out of the station, so the menu is a moving picture rather than a still: 2.2 m/s, about walking pace
      if (!garage) { b.s += dt * 2.2; b.train.place(b.s, 0, 0, 0); }
      const lo = b.train.loco.body; lo.updateMatrixWorld(true); const c = lo.getWorldPosition(new THREE.Vector3());
      b.track.frame(b.s, FR);
      const f = FR, ang = garage ? 0.7 + b.t * 0.22 : -0.55 + Math.sin(b.t * 0.12) * 0.12, d = garage ? 30 : 34;
      // look at the loco from its left-front corner; the home screen shifts the train to the right of the screen where the buttons are not
      const ax = f.fwd.x * Math.cos(ang) - f.right.x * Math.sin(ang), az = f.fwd.z * Math.cos(ang) - f.right.z * Math.sin(ang);
      camera.position.set(c.x + ax * d, c.y + (garage ? 7 : 5.5 + Math.sin(b.t * 0.37) * 0.3), c.z + az * d); camera.lookAt(c.x - f.fwd.x * 4, c.y + 2.2, c.z - f.fwd.z * 4);
      if (b.people) for (const q of b.people) { const u = q.g.userData; if (q.walk) { u.set(Math.floor(b.t * u.K / u.dur)); q.g.position.z = q.z0 + ((b.t * 1.15) % 40); q.g.rotation.y = 0; } }
      try { sky.update(camera, c, b.t); b.train.setDoors(0.0); r.render(scene, camera); } catch (e) { this.bgFail(e); }
    };
    requestAnimationFrame(loop);
  },
  bgTrain() { this.bgTrainFor(TRAIN_TYPES.find((x) => x.id === this.api.trainId()) || TRAIN_TYPES[0], true); },
  bgPlatform() {
    const b = this.bg, f = Track.makeFrame(); b.track.frame(b.s - 40, f);
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xb9b3a3, roughness: 0.9 }), line = new THREE.MeshStandardMaterial({ color: 0xe8c43a, roughness: 0.8 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.0, 300), mat); slab.position.set(4.6, 0.5, 0); slab.receiveShadow = true; slab.castShadow = true; g.add(slab);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 300), line); st.position.set(2.1, 1.02, 0); g.add(st);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.25, 120), new THREE.MeshStandardMaterial({ color: 0x2f6a3e, roughness: 0.7 })); roof.position.set(5.2, 5.4, 0); roof.castShadow = true; g.add(roof);
    for (let z = -55; z <= 55; z += 22) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 8), new THREE.MeshStandardMaterial({ color: 0x595c60, metalness: 0.6, roughness: 0.5 })); p.position.set(3.0, 3.2, z); g.add(p); }
    g.position.copy(f.pos); g.position.y = 0; g.rotation.y = Math.atan2(f.fwd.x, f.fwd.z); b.scene.add(g); b.added.push(g);
    this.bgModels(g);
  },
  /* real 3D trains standing on neighbouring tracks behind the player's train (loaded on demand; skipped silently if unavailable) */
  bgModels(g) {
    if (typeof Models === 'undefined') return; const b = this.bg, sig = b.shown;
    const rails = (x) => { const w = new THREE.Group(), bal = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 420), new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 1 })); bal.position.set(x, 0.1, 0); bal.receiveShadow = true; w.add(bal);
      for (const dx of [-0.72, 0.72]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 420), new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.7, roughness: 0.4 })); r.position.set(x + dx, 0.3, 0); w.add(r); } return w; };
    const place = (name, x, z, flip) => Models.clone(name).then((m) => { if (!this.bg || this.bg.shown !== sig || !g.parent) return; m.position.set(x, 0.3, z); m.rotation.y = flip ? Math.PI : 0; g.add(m); }).catch(() => { /* optional */ });
    g.add(rails(-8.5)); g.add(rails(14));
    if (typeof People !== 'undefined') Promise.all([People.load('father'), People.load('police')]).then(() => {
      if (!this.bg || this.bg.shown !== sig || !g.parent) return; this.bg.people = [];
      const f = People.make('father'), p = People.make('police');
      if (f) { f.position.set(3.2, 1.0, 6); g.add(f); this.bg.people.push({ g: f, walk: true, z0: -14 }); }
      if (p) { p.position.set(6.1, 1.0, -4); p.rotation.y = -Math.PI / 2; g.add(p); this.bg.people.push({ g: p, walk: false }); }
    }).catch(() => { /* optional */ });
    place(['ge777', 'ge767', 'f59', 'sd40'][Math.floor(Math.random() * 4)], -8.5, -6, false); place('waratah', 14, 40, true);
  },
  bgFail(e) { try { console.warn('hub background', e); } catch (x) { /* */ } if (this.bg) { this.bg.run = false; this.bg.dead = true; } },
  stopBg() { const b = this.bg; if (!b) return; b.run = false; },
  killBg() { const b = this.bg; if (!b) return; this.bg = null; window.removeEventListener('resize', b.resize); try { b.r.dispose(); b.r.forceContextLoss(); } catch (e) { /* */ } },

  /* ---------- garage ---------- */
  TOP: [['أحمر', 0xc4161c], ['برتقالي', 0xe8761c], ['أصفر', 0xe4a321], ['أخضر', 0x2f6a3e], ['أخضر فاتح', 0x3fa55a], ['سماوي', 0x59b3e6], ['أزرق', 0x2455b5], ['كحلي', 0x1d3f73], ['بنفسجي', 0x6a3d9a], ['وردي', 0xd95a8c], ['أسود', 0x222222], ['أبيض', 0xf1f1ee]],
  BODY: [['أبيض', 0xe6e4dc], ['كريمي', 0xd8d0b5], ['رمادي فاتح', 0xb9bdc1], ['رمادي', 0x7d8186], ['سماوي فاتح', 0x8fc8ee], ['أصفر فاتح', 0xf0d98a], ['أخضر فاتح', 0xa9d6b0], ['فضي', 0xc9ccd0]],
  cabSticker() { try { return localStorage.getItem('qs-cabsticker') || ''; } catch (e) { return ''; } },
  garage() {
    const L = (x, y) => this.L(x, y), hex = (n) => '#' + n.toString(16).padStart(6, '0');
    const sel = this.gsel || this.api.trainId(); this.gsel = sel; const t = TRAIN_TYPES.find((x) => x.id === sel) || TRAIN_TYPES[0], own = Account.d ? Account.owns(t) : isFree(t), pt = Settings.d.paint[t.id] || {};
    const curTop = pt.top != null ? pt.top : t.loco.top, curBody = pt.body != null ? pt.body : t.loco.low;
    const svg = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    /* Garage, rebuilt in the menu's identity: the train list is a rail of cards on the left, the middle stays open for the
       train itself, and the colours and workshop sit in one charcoal panel on the right with the primary action under the thumb. */
    const pv = Object.assign({}, t, { loco: Object.assign({}, t.loco, { top: curTop, low: curBody }) });
    const money = (x) => x.gems ? this.fmt(x.gems) + L(' جوهرة', ' gems') : this.fmt(x.price || 0) + L(' جنيه', ' EGP');
    this.ui.innerHTML = `<div class="u-screen">
      ${this.uTop(L('الجراج', 'Garage'), 'train')}
      <div class="u-scroll">
        <div class="u-card">
          <div class="u-train-h"><b>${this.esc(t.name)}</b><span class="u-tag${own ? '' : ' u-tag--price'}">${own ? L('معاك', 'Owned') : money(t)}</span></div>
          ${t.id === 'raw' ? `<p class="u-muted u-raw-hint">${L('اختار لونين من تحت، والقطر بيتلوّن قدامك على طول، واللون محفوظ ليك.', 'Pick two colours below. The train repaints in front of you, and the colours stay yours.')}</p>` : ''}
          <div class="u-train-svg">${Menu.trainSVG(pv)}</div>
          <div class="u-perf"></div>
          <details class="u-det"${t.id === 'raw' ? ' open' : ''}><summary><b>${L('الألوان', 'Colours')}</b><span class="u-dots"><i style="background:${hex(curTop)}"></i><i style="background:${hex(curBody)}"></i></span></summary>
          <div class="u-swatches">
            <div class="u-sw-row"><b>${L('لون القطر', 'Main colour')}</b><div class="u-sw">${this.TOP.map(([n, c]) => `<button data-a="top:${c}" class="${c === curTop ? 'on' : ''}" style="--c:${hex(c)}" aria-label="${n}"></button>`).join('')}</div></div>
            <div class="u-sw-row"><b>${L('لون الجسم', 'Body colour')}</b><div class="u-sw">${this.BODY.map(([n, c]) => `<button data-a="body:${c}" class="${c === curBody ? 'on' : ''}" style="--c:${hex(c)}" aria-label="${n}"></button>`).join('')}</div></div>
          </div></details>
        </div>
        <div class="u-card">
          <div class="u-h">${L('قطاراتك', 'Your trains')}</div>
          <div class="u-tlist">${TRAIN_TYPES.map((x) => { const o = Account.d ? Account.owns(x) : isFree(x); return `<button class="u-trow${x.id === sel ? ' on' : ''}" data-a="t:${x.id}"><img class="u-trow-i" src="thumbs/${x.id}.jpg" alt="" loading="lazy" onerror="this.remove()"><span class="u-trow-t"><b>${this.esc(x.name)}</b><small>${o ? L('معاك', 'Owned') : money(x)}</small></span>${x.id === sel ? svg('star') : ''}</button>`; }).join('')}</div>
        </div>
        <div class="u-card">
          <div class="u-h">${L('الورشة', 'Workshop')}</div>
          <div class="u-ups">${UPGRADES.map((u) => { const has = Account.d && Account.hasUp(t.id, u); return `<button class="u-up${has ? ' on' : ''}" data-a="up:${u.id}"${own ? '' : ' disabled'}><b>${this.esc(u.name)}</b><small>${has ? L('مركّب', 'Fitted') : this.fmt(u.price) + L(' جنيه', ' EGP')}</small></button>`; }).join('')}</div>
        </div>
      </div>
      <div class="u-foot">
        <button class="u-btn u-btn--sm" data-a="reset">${L('الألوان الأصلية', 'Reset colours')}</button>
        <button class="u-btn u-btn--primary" data-a="pick">${own ? L('استخدم القطر', 'Use this train') : L('اشتريه', 'Buy') + ' · ' + money(t)}</button>
      </div>
    </div>`;
    this.wire(this.ui, (a) => {
      if (a === 'home') return this.show('home');
      if (a === 'topup') return Menu.topup();
      if (a.startsWith('t:')) { this.gsel = a.slice(2); return this.garage(); }
      if (a.startsWith('top:') || a.startsWith('body:')) { const [k, v] = a.split(':'); Settings.d.paint[t.id] = Object.assign({}, Settings.d.paint[t.id], { [k]: +v }); Settings.save(); return this.garage(); }
      if (a === 'reset') { delete Settings.d.paint[t.id]; Settings.save(); return this.garage(); }
      if (a.startsWith('cs:')) { try { localStorage.setItem('qs-cabsticker', a.slice(3)); } catch (e) { /* */ } return this.garage(); }
      if (a.startsWith('up:')) {
        const u = UPGRADES.find((x) => x.id === a.slice(3)); if (!u || !own || Account.hasUp(t.id, u)) return;
        Account.buy({ item: 'up', id: t.id + '.' + u.id, price: u.price }).then((r) => { this.api.toast && this.api.toast(r === 'ok' ? 'اتركّب: ' + u.name : r === 'coins' ? 'رصيدك مش كفاية' : 'محتاج إنترنت للشراء', r === 'ok' ? 'good' : 'bad'); this.garage(); });
        return;
      }
      if (a === 'pick') { if (own) { this.api.setTrain(t.id); this.show('home'); } else this.show('shop'); }
    });
    const lst = this.ui.querySelector('.gr-list .on'); if (lst && lst.scrollIntoView) lst.scrollIntoView({ block: 'nearest' });
    this.bgTrainFor(t);
  },
  bgTrainFor(t, force) {
    if (!this.bg) return; const sig = t.id + JSON.stringify(Settings.d.paint[t.id] || {}); if (!force && this.bg.shown === sig) return; this.bg.shown = sig;
    const b = this.bg; for (const o of b.added) b.scene.remove(o); b.added = [];
    const n0 = b.scene.children.length; b.train = new Train(b.scene, b.track, 'medium', Settings.paintType(t)); b.train.setCabView(false);
    for (let i = n0; i < b.scene.children.length; i++) b.added.push(b.scene.children[i]);
    b.s = 160 + b.train.length * 0.5; b.train.place(b.s, 0, 0, 0); b.train.setDoors(0); this.bgPlatform();
  },


  /* ---------- shop ---------- */
  /* Rebuilt in the menu's identity: the same header and purse as the garage, five plain-word tabs, the goods as a rail
     of cards on the left, and one charcoal panel on the right holding the thing you picked, its price and the action. */
  STK: { star: 'star', train: 'train', crown: 'crown', flag: 'flag', fire: 'flame', palm: 'palm', diamond: 'gem', rocket: 'rocket' },
  shopItems(tab) {
    if (tab === 'trains' || tab === 'metro') return TRAIN_TYPES.filter((x) => (x.cat || 'train') === (tab === 'metro' ? 'metro' : 'train') && (x.real || ['ge', 'box', 'hood'].includes(x.loco.kind)));
    if (tab === 'cabs') return CABS;
    if (tab === 'stickers') return STICKERS;
    return (window.QS_PAY || {}).packs || [];
  },
  shop() {
    const L = (x, y) => this.L(x, y), a = Account.d || { coins: 0, gems: 0 }, svg = (n) => this.ico(n);
    const old = this.ui.querySelector('.u-scroll'), sy = old ? old.scrollTop : 0;
    const money = (it) => it.gems ? this.fmt(it.gems) + L(' جوهرة', ' gems') : this.fmt(it.price || 0) + L(' جنيه', ' EGP');
    const tab = this.stab || 'trains'; this.stab = tab;
    const tabs = [['trains', L('القطارات', 'Trains')], ['metro', L('المترو', 'Metro')], ['cabs', L('الكبائن', 'Cabs')], ['stickers', L('الملصقات', 'Stickers')], ['packs', L('الشحن', 'Top-up')]];
    const list = this.shopItems(tab);
    let curTrain = this.api.trainId(), curCab = 'terra', curStk = '';
    try { curCab = localStorage.getItem('qs-cab') || 'terra'; curStk = localStorage.getItem('qs-sticker') || ''; } catch (e) { /* */ }
    const pay = window.QS_PAY || {};
    const card = (x) => {
      const own = Account.d ? Account.owns(x) : isFree(x);
      const name = this.esc((x.name || '').replace(/\s*GE\s*/g, ' ').replace(/\s+/g, ' ').trim());
      if (tab === 'packs') {
        const wa = 'https://wa.me/2' + this.esc(pay.vodafone || '') + '?text=' + encodeURIComponent('عايز أشحن باكدج ' + x.name + ' (' + x.egp + ' جنيه) في لعبة قطارات مصر. الـ ID: ' + (a.id || ''));
        return `<div class="u-card"><div class="u-pack-t"><b>${name}</b><small>${this.fmt(x.egp)} ${L('جنيه مصري', 'EGP')}</small></div><div class="u-pay"><div class="u-pay-row"><span>${L('فودافون كاش', 'Vodafone Cash')}</span><b dir="ltr">${this.esc(pay.vodafone || '')}</b><button class="u-copy" data-a="cp:${this.esc(pay.vodafone || '')}" aria-label="${L('نسخ', 'Copy')}">${svg('gem')}</button></div><div class="u-pay-row"><span>${L('الـ ID بتاعك', 'Your ID')}</span><b dir="ltr">${this.esc(a.id || '')}</b><button class="u-copy" data-a="cp:${this.esc(a.id || '')}" aria-label="${L('نسخ', 'Copy')}">${svg('gem')}</button></div></div><a class="u-btn u-btn--gold" target="_blank" rel="noopener" href="${wa}">${L('ابعت على واتساب', 'Send on WhatsApp')}</a></div>`;
      }
      const pic = tab === 'cabs' ? 'thumbs/cab-' + x.id + '.jpg' : 'thumbs/' + x.id + '.jpg';
      const img = x.id === 'raw'
        ? `<svg class="u-rawph" viewBox="0 0 160 90" aria-hidden="true"><rect width="160" height="90" fill="#11161c"/><g fill="none" stroke="#9aa1a8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 60h116"/><path d="M34 60V41h58v19"/><path d="M92 41h16l14 19"/><circle cx="50" cy="66" r="5"/><circle cx="120" cy="66" r="5"/><path d="M40 48h44"/></g><text x="80" y="82" text-anchor="middle" fill="#5f676e" font-size="11" font-weight="700" style="font-family:inherit">من غير دهان</text></svg>`
        : tab === 'stickers' ? `<span class="u-ic">${''}</span>`
        : `<img alt="" src="${pic}?v=${window.QS_BUILD || 1}" loading="eager" decoding="async" onerror="this.onerror=null;this.classList.add('noimg');this.src='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 160 90%22><rect width=%22160%22 height=%2290%22 fill=%22%230d1116%22/><g fill=%22none%22 stroke=%22%23f2b21b%22 stroke-width=%223%22 stroke-linecap=%22round%22><path d=%22M28 58h104%22/><path d=%22M40 58V38h60v20%22/><path d=%22M100 38h16l12 20%22/><circle cx=%2254%22 cy=%2264%22 r=%226%22/><circle cx=%22118%22 cy=%2264%22 r=%226%22/></g></svg>')">`;
      const meta = (tab === 'trains' || tab === 'metro') ? `<span class="u-istat"><b>${this.fmt(x.vmax)}</b> ${L('كم/س', 'km/h')}</span>` : tab === 'cabs' ? L('بجواهر', 'Gems') : '';
      const inUse = (tab === 'trains' || tab === 'metro') ? curTrain === x.id : tab === 'cabs' ? curCab === x.id : curStk === x.id;
      let act;
      const need = x.gems ? x.gems : (x.price || 0), have = x.gems ? (a.gems || 0) : (a.coins || 0), short = Math.max(0, need - have);
      if (!own) act = short > 0
        ? `<button class="u-item-act off" data-a="buy:${x.id}">${L('ناقص', 'Need')} ${this.fmt(short)}</button>`
        : `<button class="u-item-act go" data-a="buy:${x.id}">${L('اشتري', 'Buy')}</button>`;
      else if (tab === 'stickers') act = `<button class="u-item-act${inUse ? ' now' : ''}" data-a="${inUse ? 'unstick' : 'use:' + x.id}">${inUse ? L('شيله', 'Remove') : L('استخدمه', 'Use')}</button>`;
      else if (x.id === 'raw') act = `<button class="u-item-act go" data-a="paint:${x.id}">${L('لوّنه', 'Paint it')}</button>`;
      else act = `<button class="u-item-act${inUse ? ' now' : ''}" data-a="use:${x.id}"${inUse ? ' disabled' : ''}>${inUse ? L('شغال دلوقتي', 'In use') : L('استخدم', 'Use')}</button>`;
      return `<div class="u-item${inUse ? ' on' : ''}">
        <div class="u-item-img">${tab === 'stickers' ? this.ico(this.STK[x.id] || 'star') : img}</div>
        <div class="u-item-b"><b>${name}</b><small>${meta || this.esc(x.desc || '')}</small></div>
        <div class="u-item-p">${own ? `<span class="u-own">${L('معاك', 'Owned')}</span>` : `<b>${x.gems ? this.ico('gem') : '<span class="coin"></span>'}${money(x)}</b>`}${act}</div>
      </div>`;
    };
    this.ui.innerHTML = `<div class="u-screen">
      ${this.uTop(L('المتجر', 'Shop'), 'bag')}
      <div class="u-tabs">${tabs.map(([k, t]) => `<button class="u-tab${k === tab ? ' on' : ''}" data-a="tab:${k}">${t}</button>`).join('')}</div>
      <div class="u-scroll">
        ${tab === 'packs'
          ? `<div class="u-card"><div class="u-h">${L('شحن الرصيد', 'Top up')}</div><p class="u-muted">${this.esc(pay.note || L('ابعت المبلغ وابعت الـ ID بتاعك.', 'Send the amount with your ID.'))}</p></div>${list.map(card).join('')}`
          : `<div class="u-items">${list.map(card).join('') || `<p class="u-muted">${L('مفيش حاجة هنا دلوقتي', 'Nothing here yet')}</p>`}</div>`}
      </div>
    </div>`;
    /* The purchase answers at once: bought and marked, or refused with the top-up card. */
    { const sc = this.ui.querySelector('.u-scroll'); if (sc && sy) sc.scrollTop = sy; }
    const buy = (it) => Account.buy(it).then((r) => {
      if (r === 'ok') { this.api.toast && this.api.toast(L('اتشترى: ', 'Bought: ') + it.name, 'good'); return this.shop(); }
      if (r === 'coins' || r === 'gems') { Menu.noFunds(r, it); return; }
      this.api.toast && this.api.toast(L('محتاج إنترنت للشراء', 'Needs the internet to buy'), 'bad');
    });
    this.wire(this.ui, (act) => {
      if (act === 'home') return this.show('home');
      if (act === 'topup') return Menu.topup();
      if (act.startsWith('tab:')) { this.stab = act.slice(4); return this.shop(); }
      if (act.startsWith('cp:')) { Menu.copy(act.slice(3)); return; }
      if (act === 'unstick') { try { localStorage.setItem('qs-sticker', ''); } catch (e) { /* */ } return this.shop(); }
      if (act.startsWith('buy:')) { const it = list.find((x) => x.id === act.slice(4)); if (it) buy(it); return; }
      if (act.startsWith('paint:')) { return this.show('garage', act.slice(6)); }
      if (act.startsWith('use:')) {
        const it = list.find((x) => x.id === act.slice(4)); if (!it) return;
        if (tab === 'trains' || tab === 'metro') { this.api.setTrain(it.id); const o = document.getElementById('optTrain'); if (o) o.value = it.id; return this.show('home'); }
        if (tab === 'cabs') { try { localStorage.setItem('qs-cab', it.id); } catch (e) { /* */ } return this.shop(); }
        try { localStorage.setItem('qs-sticker', it.id); } catch (e) { /* */ } return this.shop();
      }
    });
  },

  /* ---------- the stages (the notebook lives in levels.js) and the free mode beside them ---------- */
  levels() {
    if (typeof Levels === 'undefined') { this.home(); return; }
    this.ui.innerHTML = Levels.html();
    Levels.wire(this.ui);
  },

  /* Free mode: the one place where the whole game sits together, station included, with no stage rules. */
  free() {
    const L = (x, y) => this.L(x, y), a = Account.d || { coins: 0 };
    const ic = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    const last = this.last();
    this.ui.innerHTML = `<div class="u-screen">
      ${this.uTop(L('الوضع الحر', 'Free mode'), 'train')}
      <div class="u-scroll">
        <div class="u-card u-freehero">
          <div class="u-h">${L('العب على مزاجك', 'Play your way')}</div>
          <p class="u-muted">${L('اختار الخط والقطر والوقت اللي يعجبك. مفيش نجوم ولا ترتيب مراحل هنا: كل حاجة في اللعبة مفتوحة في مكان واحد — الورشة، المتجر، الخطوط، والمحطة.', 'Pick any line, any train, any time. No stars and no stage order here: the whole game in one place - workshop, shop, lines and the station.')}</p>
          <button class="u-btn u-btn--primary" data-a="freeplay" style="width:100%;margin-top:10px">${ic('play')}${L('اختار الخط والقطر', 'Pick a line and a train')}</button>
          ${last ? `<button class="u-btn" data-a="continue" style="width:100%;margin-top:8px">${L('كمّل آخر رحلة', 'Continue last run')} · ${this.esc(last.lineName)}</button>` : ''}
        </div>
        <div class="u-fgrid">
          <button data-a="garage"><span>${ic('train')}</span><b>${L('الورشة', 'Garage')}</b><small>${L('قطاراتك وتعديلها', 'Your trains')}</small></button>
          <button data-a="map"><span>${ic('map')}</span><b>${L('الخطوط', 'Lines')}</b><small>${L('كل خطوط مصر', 'Every line')}</small></button>
          <button data-a="shop"><span>${ic('bag')}</span><b>${L('المتجر', 'Shop')}</b><small>${this.fmt(a.coins || 0)} ${L('جنيه', 'coins')}</small></button>
          <button data-a="ach"><span>${ic('star')}</span><b>${L('الجوائز', 'Awards')}</b><small>${L('المهام والإنجازات', 'Missions')}</small></button>
          <button data-a="online"><span>${ic('globe')}</span><b>${L('أونلاين', 'Online')}</b><small>${L('العب مع غيرك', 'Play with others')}</small></button>
          <button data-a="station"><span>${ic('users')}</span><b>${L('المحطة', 'The station')}</b><small>${L('امشي في المحطة', 'Walk the station')}</small></button>
        </div>
        <button class="lv-free" data-a="levels" style="margin-top:2px"><span class="lv-fic">${ic('flag')}</span><span><b>${L('ارجع للمراحل', 'Back to the stages')}</b><small>${L('دفتر المراحل والنجوم والنقاط', 'The notebook, stars and points')}</small></span></button>
      </div>
    </div>`;
    this.wire(this.ui, (act) => this.act(act));
  },

  /* ---------- achievements and daily missions, in the menu's identity ---------- */
  awards(tab) {
    const L = (x, y) => this.L(x, y), a = Account.d;
    if (!a) return Menu.askName();
    const svg = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    const t = tab || this.atab || 'a'; this.atab = t;
    const st = Stats.load(), day = Stats.day(), list = t === 'm' ? MISSIONS : ACHIEVEMENTS;
    const IC = { trips: 'train', stops: 'flag', perfect: 'star', ontime: 'cup', clean: 'flame', freight: 'bag' };
    const claimed = a.claimed || [];
    let ready = 0, got = 0;
    const cards = list.map((m) => {
      const have = (t === 'm' ? st.daily : st.all)[m.stat] || 0;
      const key = t === 'm' ? m.id + '@' + day : m.id;
      const done = have >= m.goal, own = claimed.indexOf(key) >= 0;
      if (own) got++; else if (done) ready++;
      const pct = Math.min(100, Math.round(100 * have / m.goal));
      const cls = own ? ' got' : done ? ' ready' : '';
      const btn = own ? `<span class="u-got">${L('اتاخدت', 'Taken')} ✓</span>`
        : done ? `<button class="u-claim go" data-a="c:${this.esc(key)}">${L('استلم', 'Claim')}</button>` : '';
      return `<div class="u-awc${cls}">
        <span class="u-aw-ic">${svg(IC[m.stat] || 'cup')}</span>
        <div class="u-aw-mid"><b class="u-name">${this.esc(m.name || m.title || m.id)}</b><small>${this.esc(m.desc || '')}</small>
          <div class="u-aw-bar"><div class="u-xp"><i style="width:${pct}%"></i></div><span>${Math.min(have, m.goal)} / ${m.goal}</span></div></div>
        <div class="u-aw-end"><span class="u-rw"><span class="coin"></span><b>${this.fmt(m.reward)}</b></span>${btn}</div>
      </div>`;
    }).join('');
    const total = list.length, pctAll = Math.round(100 * got / total);
    const tabs = [['a', L('الإنجازات', 'Awards')], ['m', L('مهام النهارده', 'Daily missions')]]
      .map(([k, label]) => `<button class="u-tab${k === t ? ' on' : ''}" data-a="tab:${k}">${label}</button>`).join('');
    this.ui.innerHTML = `<div class="u-screen">
      ${this.uTop(L('الإنجازات', 'Awards'), 'cup')}
      <div class="u-tabs">${tabs}</div>
      <div class="u-scroll">
        <div class="u-sum">
          <div class="u-sum-n"><b>${got}</b><span>/ ${total}</span></div>
          <div class="u-sum-t"><b>${t === 'm' ? L('مهام النهاردة', 'Today') : L('مفتوحة من الإنجازات', 'Unlocked')}</b><div class="u-xp"><i style="width:${pctAll}%"></i></div></div>
          <div class="u-sum-r${ready ? ' on' : ''}"><b>${ready}</b><span>${L('جاهز', 'ready')}</span></div>
        </div>
        <div class="u-aw">${cards}</div>
      </div>
    </div>`;
    this.wire(this.ui, (act) => {
      if (act === 'home') return this.show('home');
      if (act === 'topup') return Menu.topup();
      if (act.startsWith('tab:')) return this.awards(act.slice(4));
      if (act.startsWith('c:')) {
        const key = act.slice(2), m = list.find((x) => (t === 'm' ? x.id + '@' + day : x.id) === key);
        if (!m) return;
        Account.claim(key, m.reward).then((ok) => {
          if (ok) { if (this.api && this.api.toast) this.api.toast(L('اتاخدت: ', 'Claimed: ') + this.fmt(m.reward), 'good'); Menu.onChange && Menu.onChange(); this.awards(t); }
          else { this.api && this.api.toast && this.api.toast(L('محتاج إنترنت للاستلام', 'Needs the internet to claim'), 'bad'); }
        });
      }
    });
  },

  /* ---------- map ---------- */
  CITY: { 'القاهرة': [31.25, 30.06], 'الجيزة': [31.21, 30.01], 'شبرا': [31.25, 30.1], 'بشتيل': [31.2, 30.06], 'البدرشين': [31.28, 29.85], 'العياط': [31.25, 29.62], 'الواسطى': [31.2, 29.33], 'ببا': [31.09, 29.18], 'بني سويف': [31.1, 29.07], 'الفشن': [30.9, 28.82], 'مغاغة': [30.84, 28.65], 'بني مزار': [30.8, 28.5], 'سمالوط': [30.71, 28.31], 'المنيا': [30.74, 28.11], 'ملوي': [30.84, 27.73], 'ديروط': [30.81, 27.56], 'منفلوط': [30.96, 27.31], 'أسيوط': [31.18, 27.18], 'أبو تيج': [31.32, 27.05], 'طهطا': [31.5, 26.77], 'سوهاج': [31.69, 26.56], 'جرجا': [31.89, 26.34], 'البلينا': [32.02, 26.23], 'نجع حمادي': [32.24, 26.05], 'دشنا': [32.46, 26.13], 'قنا': [32.72, 26.16], 'قوص': [32.76, 25.91], 'الأقصر': [32.64, 25.7], 'أرمنت': [32.53, 25.62], 'إسنا': [32.55, 25.29], 'إدفو': [32.87, 24.98], 'كوم أمبو': [32.93, 24.47], 'السد العالي': [32.88, 23.97], 'أسوان': [32.9, 24.09],
    'شبرا الخيمة': [31.25, 30.13], 'قليوب': [31.2, 30.18], 'قها': [31.2, 30.28], 'بنها': [31.18, 30.46], 'طوخ': [31.2, 30.35], 'طنطا': [31.0, 30.79], 'كفر الزيات': [30.81, 30.82], 'إيتاي البارود': [30.67, 30.88], 'دمنهور': [30.47, 31.04], 'أبو حمص': [30.31, 31.1], 'كفر الدوار': [30.13, 31.14], 'سيدي جابر': [29.94, 31.22], 'محرم بك': [29.9, 31.19], 'الإسكندرية': [29.91, 31.2],
    'عين شمس': [31.32, 30.13], 'المرج': [31.34, 30.15], 'بلبيس': [31.56, 30.42], 'أبو حماد': [31.67, 30.48], 'الزقازيق': [31.5, 30.58], 'فاقوس': [31.8, 30.72], 'أبو صوير': [32.1, 30.55], 'التل الكبير': [31.88, 30.54], 'الإسماعيلية': [32.27, 30.6], 'القنطرة غرب': [32.3, 30.8], 'بورسعيد': [32.3, 31.26], 'فايد': [32.3, 30.34], 'الجناين': [32.45, 30.05], 'السويس': [32.54, 29.97],
    'السنطة': [30.96, 30.75], 'المحلة الكبرى': [31.17, 30.97], 'السنبلاوين': [31.47, 30.88], 'ميت غمر': [31.26, 30.72], 'المنصورة': [31.38, 31.04], 'طلخا': [31.37, 31.05], 'فارسكور': [31.72, 31.33], 'كفر سعد': [31.67, 31.35], 'الزرقا': [31.64, 31.33], 'دمياط': [31.82, 31.42], 'قويسنا': [31.15, 30.57], 'بركة السبع': [31.0, 30.63], 'شبين الكوم': [31.0, 30.55], 'أشمون': [30.98, 30.3], 'منوف': [30.94, 30.47], 'كفر الشيخ': [30.94, 31.11], 'بيلا': [30.94, 31.19], 'دسوق': [30.65, 31.13], 'قلين': [30.7, 31.08],
    'طامية': [30.97, 29.48], 'الفيوم': [30.84, 29.31], 'سنورس': [30.87, 29.42], 'الحمام': [29.38, 30.83], 'العلمين': [28.96, 30.83], 'الضبعة': [28.45, 31.0], 'مرسى مطروح': [27.24, 31.35], 'السلوم': [25.16, 31.57], 'سفاجا': [33.94, 26.74] },
  OUT: [[25, 31.6], [27.2, 31.35], [29, 30.9], [31, 31.5], [31.8, 31.5], [32.3, 31.3], [34.2, 31.3], [34.9, 29.5], [34.25, 27.75], [33.2, 28.7], [32.55, 29.95], [32.7, 29.3], [33.1, 28.3], [33.8, 27.3], [34.9, 25.1], [35.5, 23.5], [36.9, 22], [25, 22]],
  COLORS: ['#e8b04a', '#4aa8e8', '#e86a4a', '#7bd36a', '#c58af0', '#4ad1c2', '#f08ab6', '#d9d34a', '#8aa0f0', '#f0a04a', '#6ad39a', '#e84a7a'],
  LCOL: [{l:'#e0a53c',d:'#7d1f10'},{l:'#6aa9d8',d:'#0f4f86'},{l:'#d0724f',d:'#9c2a17'},{l:'#79b183',d:'#1f6b3a'},{l:'#a98ad0',d:'#4b2a7a'},{l:'#54b3a8',d:'#0d5f5a'},{l:'#d18aa6',d:'#8c2350'},{l:'#c2b95c',d:'#6b6410'},{l:'#8798d6',d:'#26418f'},{l:'#d99a5e',d:'#8f4a12'},{l:'#6cbf9b',d:'#146b4f'},{l:'#cf7089',d:'#8f1f38'},{l:'#8fbf4a',d:'#3f6b12'},{l:'#7f6bd6',d:'#332a86'},{l:'#e0736a',d:'#8e2118'},{l:'#3fb8c9',d:'#0b5b66'},{l:'#b07bd0',d:'#5a2a7a'},{l:'#a8c060',d:'#4e5f10'},{l:'#d97fb0',d:'#7d2050'}],
  /* ---- Map: the list is the screen; picking a line reveals the parchment map with that route drawn on it ---- */
  NILE: [[397,205],[390,235],[378,262],[368,290],[352,320],[338,350],[325,382],[320,412],[326,440],[340,468],[356,492],[372,510],[392,520],[412,530],[428,545],[440,565],[450,590],[465,610],[482,622],[492,645],[498,672],[502,700],[508,735],[514,770],[519,800],[522,830],[520,860],[512,890],[498,915],[478,940],[452,962],[425,982],[402,1005],[388,1035],[380,1065],[372,1095],[366,1125],[360,1152]],
  MAPW: 864, MAPH: 1152,
  /* a station's point on the map: valley lines sit on the drawn Nile, delta lines use the flat Delta plate */
  mapPt(lon, lat, env) {
    const dy = env === 'delta' ? 86 : 103.5;
    const y = 212 + (30.06 - lat) * dy;
    if (env === 'delta') return [101.6 * lon - 2778.5, Math.min(Math.max(y, 98), 300)];
    const N = this.NILE;
    for (let k = 0; k < N.length - 1; k++) {
      const [x1, y1] = N[k], [x2, y2] = N[k + 1];
      if (y >= Math.min(y1, y2) && y <= Math.max(y1, y2)) {
        const t = (y - y1) / ((y2 - y1) || 1);
        return [x1 + (x2 - x1) * t, y];
      }
    }
    return y < N[0][1] ? N[0] : N[N.length - 1];
  },
  map() {
    const L = (x, y) => this.L(x, y);
    const base = (n) => String(n).replace(/\s*\(.*\)/, '').trim();
    const svg = (n) => '<svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';
    const cur = this.msel ? LINES.find((l) => l.id === this.msel) : null;
    if (!cur) {
      /* the list owns the whole screen */
      this.ui.innerHTML = `<div class="u-screen u-lines-view">
        ${this.uTop(L('الخطوط', 'Lines'), 'map')}
        <div class="u-scroll u-lines-scroll">
          ${LINES.filter((l) => !l.stage).map((l, k) => { const n = l.stations.length, km = l.stations[n - 1][1];
            const par = (l.name.match(/\(([^)]*[–-][^)]*)\)/) || [])[1];
            const nm = (par || l.name.replace(/\s*\(.*\)$/, '')).split(/\s*[–-]\s*/), from = nm[0] || l.name, to = nm.length > 1 ? nm[nm.length - 1] : '', via = nm.length > 2 ? nm.slice(1, -1).join(' · ') : '';
            const c = this.LCOL[k % 19];
            return `<button class="u-line" data-a="l:${l.id}" style="--c:${c.l};--cd:${c.d}">
              <i class="u-lbar"></i>
              <span class="u-lbody">
                <span class="u-lroute"><span class="u-lfrom">${this.esc(from)}</span><span class="u-ltrack"><i></i></span><span class="u-lto">${this.esc(to)}</span></span>
                <span class="u-lmeta">${via ? L('عبر ', 'via ') + this.esc(via) + ' · ' : ''}${this.fmt(n)} ${L('محطة', 'stations')} · ${L(l.env === 'delta' ? 'الدلتا' : 'الصعيد', l.env === 'delta' ? 'Delta' : 'Upper Egypt')}</span>
              </span>
              <span class="u-lkm"><b>${this.fmt(km)}</b> ${L('كم', 'km')}</span>
              <span class="u-lgo"><svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 6-6 6 6 6"/></svg></span></button>`; }).join('')}
        </div>
      </div>`;
    } else {
      const idx = LINES.findIndex((l) => l.id === cur.id), col = this.LCOL[(idx < 0 ? 0 : idx) % 19];
      const env = cur.env, raw = cur.stations.map((x) => { const c = this.CITY[base(x[0])]; return c ? this.mapPt(c[0], c[1], env) : null; }).filter(Boolean);
      const pts = [];
      raw.forEach((q, k) => {
        if (k) { const a = raw[k - 1]; if (env !== 'delta') this.NILE.forEach((n) => { if (n[1] > Math.min(a[1], q[1]) && n[1] < Math.max(a[1], q[1])) pts.push(n); }); }
        pts.push(q);
      });
      const ends = [cur.stations[0], cur.stations[cur.stations.length - 1]];
      this.ui.innerHTML = `<div class="u-screen u-mapview">
        ${this.uTop(cur.name, 'map')}
        <div class="u-mapwrap" style="--c:${col.l}"><i class="u-mband"></i><svg class="u-msvg" preserveAspectRatio="xMidYMid slice" aria-label="${this.esc(cur.name)}"></svg>
          <button class="u-mchange" data-a="back"><svg class="u-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 6-6 6 6 6"/></svg><span>${L('كل الخطوط', 'All lines')}</span></button>
        </div>
        <div class="u-foot"><button class="u-btn u-btn--primary" data-a="go">${L('العب', 'Play')} · ${this.esc(cur.name)}</button></div>
      </div>`;
      const sv = this.ui.querySelector('.u-msvg');
      const frame = () => {
      if (sv && pts.length > 1) {
        const pw = sv.clientWidth || 360, ph = sv.clientHeight || 420, ar = pw / ph;
        const xs = pts.map((z) => z[0]), ys = pts.map((z) => z[1]);
        const bx0 = Math.min.apply(null, xs), bx1 = Math.max.apply(null, xs), by0 = Math.min.apply(null, ys), by1 = Math.max.apply(null, ys);
        /* cover the panel: fit the route's box, pad for the end labels, then grow to the panel aspect and clamp to the sheet */
        const padX = 92, padY = 78;
        let vw = Math.max(bx1 - bx0 + 2 * padX, 260), vh = Math.max(by1 - by0 + 2 * padY, 260);
        if (vw / vh < ar) vw = vh * ar; else vh = vw / ar;
        vw = Math.min(vw, this.MAPW); vh = Math.min(vh, this.MAPH);
        if (vw / vh < ar) vw = Math.min(this.MAPW, vh * ar); else vh = Math.min(this.MAPH, vw / ar);
        let vx = (bx0 + bx1) / 2 - vw / 2, vy = (by0 + by1) / 2 - vh / 2;
        vx = Math.max(0, Math.min(vx, this.MAPW - vw)); vy = Math.max(0, Math.min(vy, this.MAPH - vh));
        sv.setAttribute('viewBox', [vx, vy, vw, vh].map((n) => n.toFixed(1)).join(' '));
        const u = vw / pw;
        const px = (n) => (n * u).toFixed(2);
        const line = pts.map((z) => z[0].toFixed(1) + ',' + z[1].toFixed(1)).join(' ');
        const dots = pts.map((q, k) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${px(k === 0 || k === pts.length - 1 ? 4.4 : 2.4)}" fill="#f7efd9" stroke="#5c2a12" stroke-width="${px(1.4)}"/>`).join('');
        const names = ends.map((x, k) => { const c = this.CITY[base(x[0])]; if (!c) return ''; const q = this.mapPt(c[0], c[1], env), off = 13 * u, anch = k === 0 ? 'end' : 'start';
          return `<text x="${(q[0] + (k === 0 ? -off : off)).toFixed(1)}" y="${(q[1] + 6 * u).toFixed(1)}" text-anchor="${anch}" fill="#4a2c12" font-size="${px(15)}" font-weight="800" stroke="#f6ecd4" stroke-width="${px(4.4)}" paint-order="stroke" style="font-family:inherit">${this.esc(base(x[0]))}</text>`; }).join('');
        sv.style.backgroundImage = 'url(thumbs/egypt-map.jpg)';
        sv.style.backgroundRepeat = 'no-repeat';
        sv.style.backgroundSize = (this.MAPW / vw * 100).toFixed(2) + '% ' + (this.MAPH / vh * 100).toFixed(2) + '%';
        sv.style.backgroundPosition = (-vx * pw / vw).toFixed(1) + 'px ' + (-vy * ph / vh).toFixed(1) + 'px';
        const mids = cur.stations.map((st, k) => { const c = this.CITY[base(st[0])]; if (!c || k === 0 || k === cur.stations.length - 1) return null; return { n: base(st[0]), t: st[2], q: this.mapPt(c[0], c[1], env) }; }).filter(Boolean);
        const keep = mids.filter((m) => m.t !== 'halt');
        const labelAll = keep.length <= 9;
        const midsvg = (labelAll ? keep : keep.filter((m) => m.t === 'major')).map((m, k) => `<text x="${m.q[0].toFixed(1)}" y="${(m.q[1] + (k % 2 ? 16 : -11) * u).toFixed(1)}" text-anchor="middle" fill="#4a2c12" font-size="${px(11)}" font-weight="700" stroke="#f6ecd4" stroke-width="${px(3.4)}" paint-order="stroke" style="font-family:inherit">${this.esc(m.n)}</text>`).join('');
        sv.innerHTML = `<polyline points="${line}" fill="none" stroke="#f6ecd4" stroke-width="${px(9)}" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>
          <polyline points="${line}" fill="none" stroke="${col.d}" stroke-width="${px(5)}" stroke-linecap="round" stroke-linejoin="round"/>
          ${dots}${midsvg}${names}`;
      }
      };
      frame(); setTimeout(frame, 140);
    }
    this.wire(this.ui, (a) => {
      if (a === 'home') return this.show('home');
      if (a === 'topup') return Menu.topup();
      if (a === 'go') return this.api.setup(false, { line: this.msel });
      if (a === 'back') { this.msel = null; return this.map(); }
      if (a.startsWith('l:')) {
        this.msel = a.slice(2);
        const v = this.ui.querySelector('.u-lines-view'); if (v) v.classList.add('is-leaving');
        setTimeout(() => this.map(), 230);
        return;
      }
    });
  },

  /* ---------- contests ---------- */
  CONTESTS: [
    { id: 'daily', name: 'ملوك الإيراد اليومي', en: 'Daily earnings kings', icon: '💰', desc: 'أعلى جنيه لعبة كسبتها من الرحلات النهارده', unit: 'جنيه', day: true },
    { id: 'score', name: 'بطولة أفضل رحلة', en: 'Best trip', icon: '🎯', desc: 'أعلى نقاط في رحلة واحدة النهارده', unit: 'نقطة', day: true },
    { id: 'marathon', name: 'ماراثون الأسبوع', en: 'Weekly marathon', icon: '🛤️', desc: 'أكتر كيلومترات قطعتها الأسبوع ده', unit: 'كم', day: false }
  ],
  PRIZES: { top: [300, 200, 100], r10: 50, r25: 25 },
  async compete(arg) {
    const L = (x, y) => this.L(x, y), tab = (arg && arg.tab) || this.ctab || 'now', cid = (arg && arg.cid) || this.ccid || 'daily';
    this.ctab = tab; this.ccid = cid;
    const tabs = [['now', L('الحالية', 'Live')], ['next', L('اللي جاية', 'Next')], ['res', L('النتايج', 'Results')]]
      .map(([k, t]) => `<button class="u-tab${k === tab ? ' on' : ''}" data-a="tab:${k}">${t}</button>`).join('');
    this.ui.innerHTML = `<div class="u-screen">
      ${this.uTop(L('المسابقات', 'Contests'), 'cup')}
      <div class="u-tabs">${tabs}</div>
      <div class="u-scroll" id="cpBody">${(() => { const m0 = this.CONTESTS.find((c) => c.id === cid) || this.CONTESTS[0]; return `<div class="u-card u-cp-hero"><div class="u-h">${this.esc(L(m0.name, m0.en))}</div><p class="u-muted">${this.esc(m0.desc)}</p><div class="u-cp-prize"><span>${L('الجوايز', 'Prizes')}</span><b>${this.fmt(this.PRIZES.top[0])} · ${this.fmt(this.PRIZES.top[1])} · ${this.fmt(this.PRIZES.top[2])}</b><small>${m0.day ? L('جديد كل يوم ١٢ بالليل', 'Resets daily at midnight') : L('جديد كل أسبوع', 'Resets weekly')}</small></div></div><div class="u-card u-sk-wrap"><div class="u-sk"></div><div class="u-sk"></div><div class="u-sk"></div></div>`; })()}</div>
    </div>`;
    this.wire(this.ui, (a) => {
      if (a === 'home') return this.show('home');
      if (a === 'topup') return Menu.topup();
      if (a.startsWith('tab:')) return this.compete({ tab: a.slice(4), cid });
      if (a.startsWith('c:')) return this.compete({ tab, cid: a.slice(2) });
      if (a === 'play') return this.api.setup(false);
    });
    const res = await Promise.race([Account.contests(), new Promise((r) => setTimeout(() => r({ online: false, list: [] }), 3000))]);
    if (this.scr !== 'compete') return;
    const body = this.ui.querySelector('#cpBody'); if (!body) return;
    const meta = this.CONTESTS.find((c) => c.id === cid) || this.CONTESTS[0], srv = res.online ? res.list.find((c) => c.id === cid) : null, st = Stats.load();
    const chips = `<div class="u-tabs">${this.CONTESTS.map((c) => `<button class="u-tab${c.id === cid ? ' on' : ''}" data-a="c:${c.id}">${L(c.name, c.en)}</button>`).join('')}</div>`;
    const mine = cid === 'daily' ? (st.daily.earn || 0) : cid === 'score' ? (st.daily.best || 0) : ((st.wk && st.wk.km) || 0);
    const end = srv ? srv.endsAt : (meta.day ? Math.floor((Date.now() + this.TZ) / 86400000 + 1) * 86400000 - this.TZ : Math.floor((Date.now() + this.TZ) / 86400000 / 7 + 1) * 7 * 86400000 - this.TZ);
    const top = srv ? srv.top : [], me = srv ? srv.me : null;
    if (tab === 'next') {
      body.innerHTML = chips + `<div class="u-card u-cp-hero"><div class="u-h">${this.esc(L(meta.name, meta.en))}</div><p class="u-muted">${this.esc(meta.desc)}</p><p class="u-muted">${meta.day ? L('بتبدأ من جديد كل يوم ١٢ بالليل.', 'Resets every day at midnight.') : L('بتبدأ من جديد كل أسبوع.', 'Resets every week.')}</p>${this.prizeHtml()}</div>`;
      this.wire(body, (a) => { if (a.startsWith('c:')) this.compete({ tab, cid: a.slice(2) }); }); return;
    }
    if (tab === 'res') {
      const last = srv && srv.last;
      body.innerHTML = chips + `<div class="u-card"><div class="u-h">${L('نتايج اللي فاتت', 'Last results')}</div>${last && last.length ? last.map((r, i) => `<div class="u-cprow"><i>${i + 1}</i><span>${this.esc(r.n)}</span><b>${this.fmt(r.v)} ${this.esc(meta.unit)}</b></div>`).join('') : `<p class="u-muted">${res.online ? L('لسه مفيش نتايج.', 'No results yet.') : L('النتايج بتظهر لما تتصل بالنت.', 'Results appear when online.')}</p>`}</div>`;
      this.wire(body, (a) => { if (a.startsWith('c:')) this.compete({ tab, cid: a.slice(2) }); }); return;
    }
    const pod = (i) => top[i] ? `<div class="u-pod p${i + 1}"><i>${this.esc(top[i].n.slice(0, 1))}</i><b>${this.esc(top[i].n)}</b><small>${this.fmt(top[i].v)} ${this.esc(meta.unit)}</small></div>` : `<div class="u-pod p${i + 1} empty"><i>؟</i><b>—</b><small></small></div>`;
    body.innerHTML = chips
      + `<div class="u-card u-cp-hero"><div class="u-h">${this.esc(L(meta.name, meta.en))}</div><p class="u-muted">${this.esc(meta.desc)}</p><div class="u-cp-time" dir="ltr"><span id="cpH">00</span><span id="cpM">00</span><span id="cpS">00</span></div></div>`
      + (res.online
        ? `<div class="u-card"><div class="u-podium">${pod(1)}${pod(0)}${pod(2)}</div>${top.slice(3).map((r, i) => `<div class="u-cprow"><i>${i + 4}</i><span>${this.esc(r.n)}</span><b>${this.fmt(r.v)} ${this.esc(meta.unit)}</b></div>`).join('') || (top.length ? '' : `<p class="u-muted">${L('لسه مفيش حد دخل. كون أول واحد!', 'Nobody yet. Be the first!')}</p>`)}</div>`
        : `<div class="u-card u-cp-empty"><b>${L('الترتيب لسه فاضي', 'No ranking yet')}</b><small>${L('بيظهر لما حد يلعب أونلاين', 'Shows up when someone plays online')}</small></div>`)
      + `<div class="u-card"><div class="u-h">${L('الجوايز', 'Prizes')}</div>${this.prizeHtml()}</div>`
      + `<div class="u-card"><div class="u-h">${L('انت', 'You')}</div><div class="u-cprow" style="background:none;padding:0"><span>${res.online ? (me ? L('مركزك ' + me.rank + ' من ' + srv.count, 'Rank ' + me.rank + ' of ' + srv.count) : L('لسه مدخلتش', 'Not in yet')) : L('أرقامك على الجهاز ده', 'Your numbers here')}</span><b>${this.fmt(me ? me.v : mine)} ${this.esc(meta.unit)}</b></div><button class="u-btn u-btn--primary" style="width:100%;margin-top:10px" data-a="play">${L('العب دلوقتي', 'Play now')}</button></div>`;
    this.wire(body, (a) => { if (a.startsWith('c:')) this.compete({ tab, cid: a.slice(2) }); else if (a === 'play') this.api.setup(false); });
    this.every(() => { const left = Math.max(0, end - Date.now()), p = (n) => String(n).padStart(2, '0'); const H = this.$('cpH'); if (!H) return; H.textContent = p(Math.floor(left / 3600000)); this.$('cpM').textContent = p(Math.floor(left % 3600000 / 60000)); this.$('cpS').textContent = p(Math.floor(left % 60000 / 1000)); }, 1000);
  },
  prizeHtml() {
    const L = (x, y) => this.L(x, y), P = this.PRIZES;
    const ord = [L('الأول', '1st'), L('التاني', '2nd'), L('التالت', '3rd')];
    return `<div class="u-prizes">${P.top.map((v, i) => `<div class="u-prize m${i + 1}"><small>${ord[i]}</small><b>${this.fmt(v)}</b></div>`).join('')}</div><div class="u-cprow" style="margin-top:8px"><span>${L('من 4 لـ 10', 'Ranks 4-10')}</span><b>${this.fmt(P.r10)}</b></div><div class="u-cprow"><span>${L('من 11 لـ 25', 'Ranks 11-25')}</span><b>${this.fmt(P.r25)}</b></div>`;
  }
};

/* ---------- settings screen (also opened from the pause menu in the game) ---------- */
const SetUI = {
  /* Eleven old tabs merged into six clear groups: language+code+report, play+controls, sound,
     graphics+camera, interface+update, account+reset+rights. */
  TABS: [['general', 'عام', 'General', '⚙'], ['play', 'اللعب', 'Play', '🎮'], ['sound', 'الصوت', 'Sound', '🔊'], ['screen', 'الشاشة', 'Screen', '🖥'], ['ui', 'الواجهة', 'Interface', '▦'], ['acct', 'الحساب', 'Account', '👤']],
  tab: 'general',
  L: (a, e) => Settings.L(a, e),
  open(onClose) {
    this.onClose = onClose; this.close(true);
    const ov = document.createElement('div'); ov.id = 'setOv'; ov.className = 'set-ov'; document.body.appendChild(ov); this.ov = ov; this.render();
  },
  close(silent) { if (this.ov) { this.ov.remove(); this.ov = null; } if (!silent && this.onClose) { const f = this.onClose; this.onClose = null; f(); } },
  esc: (s) => Menu.esc(s),
  render() {
    const o = this.ov; if (!o) return; const keep = o.querySelector('.set-main'), sy = keep ? keep.scrollTop : 0, a = Account.d || { coins: 0 };
    o.innerHTML = `<div class="u-set"><div class="u-top"><button class="u-back" data-a="close" aria-label="رجوع">→</button><div class="u-title">${Hub.ico('gear')}${this.L('الإعدادات', 'Settings')}</div><button class="u-purse" data-a="close"><span class="coin"></span><b>${Hub.fmt(a.coins || 0)}</b></button></div>
      <div class="u-tabs">${this.TABS.map(([k, ar, en]) => `<button class="u-tab${k === this.tab ? ' on' : ''}" data-a="tab:${k}">${this.L(ar, en)}</button>`).join('')}</div>
      <div class="u-set-body" id="setMain"></div></div>`;
    o.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { const a2 = b.dataset.a; if (a2 === 'close') this.close(); else if (a2.startsWith('tab:')) { this.tab = a2.slice(4); this.render(); } }; });
    const m = o.querySelector('#setMain'); this['t_' + this.tab](m); m.scrollTop = sy;
  },

  /* small builders. Every setting is ONE quiet row (label + current value). Tapping it opens just its own choices; tapping again closes it; opening another closes the first. */
  card(m, title, icon) { const c = Menu.el('section', 'u-card u-grp'); c._title = title; c.innerHTML = `<div class="u-h">${this.esc(title)}</div>`; m.appendChild(c); return c; },
  acc(c, label, value, build) {
    const r = Menu.el('div', 'u-acc'); r.innerHTML = `<button type="button" class="u-ah"><b>${this.esc(label)}</b><em>${this.esc(value)}</em><i class="u-chev"></i></button><div class="u-ab" hidden></div>`;
    const h = r.querySelector('.u-ah'), body = r.querySelector('.u-ab'); build(body); c.appendChild(r); c._last = body; r.setVal = (v) => { r.querySelector('em').textContent = v; };
    h.onclick = () => {
      const open = !r.classList.contains('open');
      this.ov && this.ov.querySelectorAll('.u-acc.open').forEach((o) => { o.classList.remove('open'); o.querySelector('.u-ab').hidden = true; });
      if (open) { r.classList.add('open'); body.hidden = false; setTimeout(() => { try { r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* */ } }, 30); }
    };
    return r;
  },
  toggle(c, key, label, desc, after) {
    const r = Menu.el('label', 'u-srow'); r.innerHTML = `<span><b>${this.esc(label)}</b>${desc ? '<small>' + this.esc(desc) + '</small>' : ''}</span><span class="u-switch"><input type="checkbox"><i></i></span>`;
    const i = r.querySelector('input'); i.checked = !!Settings.d[key]; i.onchange = () => { Settings.set(key, i.checked); if (after) after(i.checked); }; c.appendChild(r); return r;
  },
  slider(c, key, label, min, max, step, fmt, after) {
    let row; const build = (host) => {
      const w = Menu.el('div', 'u-srange'); w.innerHTML = `<input type="range" min="${min}" max="${max}" step="${step}"><em></em>`;
      const i = w.querySelector('input'), e = w.querySelector('em'); i.value = Settings.d[key]; e.textContent = fmt(+i.value);
      i.oninput = () => { e.textContent = fmt(+i.value); Settings.d[key] = +i.value; Settings.apply(); if (row && row.setVal) row.setVal(fmt(+i.value)); if (after) after(+i.value); }; i.onchange = () => Settings.save(); host.appendChild(w);
    };
    if (c.classList.contains('u-ab')) { const r = Menu.el('div', 'u-sl', `<b>${this.esc(label)}</b>`); build(r); c.appendChild(r); return r; }
    row = this.acc(c, label, fmt(+Settings.d[key]), (body) => { const h = Menu.el('div', 'u-sl'); body.appendChild(h); build(h); });
    return row;
  },
  seg(c, items, cur, on, label) {
    const name = (it) => it[1], found = items.find((it) => it[0] === cur) || items[0];
    const r = this.acc(c, label || c._title || '', found ? name(found) : '', (body) => {
      const g = Menu.el('div', 'u-opts');
      for (const [v, lab, icon, sub] of items) { const b = Menu.el('button', 'u-opt' + (v === cur ? ' on' : ''), `<b>${this.esc(lab)}</b>${sub ? '<small>' + this.esc(sub) + '</small>' : ''}`); b.type = 'button'; b.onclick = () => { g.querySelectorAll('.u-opt').forEach((x) => x.classList.remove('on')); b.classList.add('on'); const row = body.parentNode; row.setVal(lab); row.classList.remove('open'); body.hidden = true; on(v); }; g.appendChild(b); }
      body.appendChild(g);
    });
    return r;
  },
  note(c, t) { if (c._last) c._last.appendChild(Menu.el('p', 'u-note', this.esc(t))); else c.appendChild(Menu.el('p', 'u-note', this.esc(t))); },
  btn(c, label, fn, cls) { const b = Menu.el('button', 'u-btn ' + (cls || ''), this.esc(label)); b.type = 'button'; b.onclick = () => fn(b); c.appendChild(b); return b; },
  field(c, label, value, ph, btnLabel, fn, opts) {
    const w = Menu.el('div', 'u-field'); w.innerHTML = `<div><input ${opts && opts.ltr ? 'dir="ltr"' : ''} maxlength="${(opts && opts.max) || 60}" placeholder="${this.esc(ph || '')}" value="${this.esc(value || '')}"><button type="button" class="u-btn u-btn--sm">${this.esc(btnLabel)}</button></div><small class="u-msg"></small>`;
    const i = w.querySelector('input'), b = w.querySelector('button'), msg = w.querySelector('.u-msg'); b.onclick = async () => { b.disabled = true; const r = await fn(i.value.trim(), i); b.disabled = false; msg.textContent = r || ''; };
    const row = this.acc(c, label || c._title || '', value || '', (body) => body.appendChild(w)); row._w = w; return row;
  },

  t_play(m) { this._play(m); this._ctl(m); },
  t_screen(m) { this._gfx(m); this._cam(m); },
  t_ui(m) { this._ui(m); this._update(m); },
  t_acct(m) { this._acct(m); this._reset(m); this._credits(m); },
  t_general(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('اللغة / Language', 'Language'), '🌐');
    this.seg(c, [['ar', 'العربية', 'ع'], ['en', 'English', 'EN'], ['auto', L('زي الموبايل', 'Like phone'), 'A']], Settings.d.lang, (v) => { Settings.set('lang', v); this.render(); }, L('اللغة', 'Language'));
    this.note(c, L('اللغة بتغيّر القوايم والإعدادات. أسماء المحطات والتعليق الصوتي بيفضلوا بالعربي.', 'Language changes the menus and settings. Station names and announcements stay Arabic.'));
    const g = this.card(m, L('عندك كود هدية؟', 'Gift code?'), '🎁');
    this.field(g, '', '', L('اكتب الكود', 'Enter code'), L('استخدم الكود', 'Redeem'), async (v) => {
      if (!v) return ''; const r = await Account.gift(v); if (r.ok) { if (!Hub.root.hidden) Hub.show(Hub.scr); this.render(); return L('تم! اتضاف ' + r.coins + ' جنيه لعبة', 'Added ' + r.coins + ' coins'); }
      return { invalid: L('الكود غلط أو خلص', 'Invalid code'), used: L('انت استخدمت الكود ده قبل كده', 'Already used'), gone: L('الكود ده خلصت استخداماته', 'Code fully used'), noserver: L('الأكواد محتاجة إنترنت', 'Codes need the internet'), offline: L('مفيش اتصال بالإنترنت', 'No connection') }[r.why];
    }, { ltr: true, max: 24 });
    const f = this.card(m, L('بلّغ عن مشكلة أو اقترح', 'Report a problem or suggest'), '💬'), pay = window.QS_PAY || {}, num = String(pay.vodafone || '').replace(/^0/, '20');
    this.btn(f, L('ابعتلنا', 'Message us'), () => { window.open('https://wa.me/' + num + '?text=' + encodeURIComponent('قطارات مصر - ' + ((Account.d && Account.d.id) || '')), '_blank'); }, 'primary');
    const info = Menu.el('p', 'u-note', L('آخر تحديث للعبة: ', 'Game version: ') + (window.QS_BUILD || '2026/11/12')); f.appendChild(info);
  },
  _play(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('طريقة اللعب', 'Gameplay'), '🎮');
    this.seg(c, [[2, L('سكتين', '2 tracks'), '', ''], [3, L('٣ سكك', '3 tracks'), '', ''], [4, L('٤ سكك', '4 tracks'), '', '']], Settings.d.tracks, (v) => Settings.set('tracks', +v), L('عدد السكك', 'Tracks'));
    this.note(c, L('عدد السكك بيتطبق من الرحلة الجاية.', 'Applies from the next trip.'));
    this.toggle(c, 'route', L('إظهار خط السير', 'Show the route strip'), L('شريط المحطات الجاية فوق', 'The next stations bar'));
    this.toggle(c, 'limits', L('حدود السرعة', 'Speed limits'), L('علامة الحد والحد الجاي', 'The limit sign and next limit'));
    this.toggle(c, 'notif', L('إشعارات اللعبة', 'Game notifications'), L('رسايل الوصول والتنبيهات. الأخطاء بتظهر دايمًا', 'Arrival and tip messages. Errors always show'));
    this.toggle(c, 'atc', L('ATC حماية السرعة والإشارة', 'ATC speed & signal protection'), L('بيفرمل لوحده لو عديت الحد أو الإشارة', 'Brakes by itself over the limit or at a red signal'));
    this.toggle(c, 'cine', L('لقطات سينما تلقائية', 'Automatic cinematic cameras'), L('الكاميرا بتتغير لوحدها وانت ماشي', 'The camera changes by itself'));
    this.seg(c, [[1, '1×', '', ''], [2, '2×', '', ''], [3, '3×', '', ''], [5, '5×', '', '']], Settings.d.tx || 1, (v) => Settings.set('tx', +v), L('سرعة اللعبة', 'Game speed'));
    const r = this.toggle(c, 'comm', L('التعليق الصوتي وإعلانات المحطات', 'Commentary and announcements'), ''); const i = r.querySelector('input'); i.checked = Commentary.on; i.onchange = () => { if (Commentary.on !== i.checked) Commentary.toggle(); };
  },
  _ctl(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('طريقة التحكم', 'Controls'), '🕹');
    this.seg(c, [['lever', L('ذراع القوة', 'Power lever'), '≡'], ['buttons', L('أزرار', 'Buttons'), '+'], ['tilt', L('إمالة الجهاز', 'Tilt phone'), '⇄']], Settings.d.ctl, (v) => { Settings.set('ctl', v); this.render(); }, L('طريقة التحكم', 'Control'));
    this.note(c, { lever: L('اسحب الذراع على يمين الشاشة لفوق عشان تزود القوة ولتحت عشان تقللها. والفرامل والكلاكس زراير.', 'Drag the lever up for power and down to reduce.'), buttons: L('زرين + و − على جنب الشاشة بيزودوا ويقللوا القوة.', 'Two + and − buttons raise and lower the power.'), tilt: L('مِيّل الموبايل لقدام عشان تزود القوة ولورا عشان تقللها. ولو اتعكس، فعّل «اعكس الاتجاه».', 'Tilt the phone forward for power and back to reduce. Use Invert if it feels backwards.') }[Settings.d.ctl]);
    this.slider(c, 'sens', L('حساسية التحكم', 'Sensitivity'), 0.5, 2, 0.1, (v) => v.toFixed(1));
    this.toggle(c, 'invert', L('اعكس الاتجاه (لو العربية بتلف عكس صباعك)', 'Invert direction'), '');
  },
  t_sound(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('الصوت', 'Sound'), '🔊'), pc = (v) => Math.round(v * 100) + '%';
    this.slider(c, 'vMaster', L('الصوت العام', 'Master volume'), 0, 1, 0.05, pc);
    this.slider(c, 'vEngine', L('صوت المحرك', 'Engine'), 0, 1, 0.05, pc);
    this.slider(c, 'vVoice', L('التعليق وإعلانات المحطات', 'Commentary & announcements'), 0, 1, 0.05, pc);
    this.acc(c, L('جرّب الأصوات', 'Test sounds'), '', (tb) => {
    this.btn(tb, L('جرّب الكلاكس', 'Test horn'), () => { if (!Sound.testHorn()) this.note(tb, L('الصوت لسه بيتحمّل. استنى ثواني وجرّب تاني.', 'Still loading, try again.')); });
    this.btn(tb, L('جرّب صوت حركة القطر', 'Test rolling sound'), () => { if (!Sound.testRoll()) this.note(tb, L('الصوت لسه بيتحمّل. استنى ثواني وجرّب تاني.', 'Still loading, try again.')); });
    this.btn(tb, L('جرّب صوت الإعلان', 'Test voice'), (b) => { const ok = Sound.testVoice(); this.note(tb, ok ? L('لو سمعت صوت، الكلام شغال.', 'If you hear a voice it works.') : L('جهازك مفيهوش صوت عربي: هتسمع جرس المحطة والكلام هيظهر مكتوب. نزّل «Speech Services by Google» واللغة العربية من إعدادات الجهاز. تطبيقات الـAPK ساعات بتمنع الصوت.', 'No Arabic voice on this device: only the chime and captions.')); });
    });
  },
  _gfx(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('الرسوميات', 'Graphics'), '🖥'), names = [L('واطية', 'Low'), L('متوسطة', 'Medium'), L('عالية', 'High'), L('فائقة', 'Ultra')];
    const sub = [L('من غير ظل ولا مراية', 'No shadows or reflections'), L('ظل خفيف ومراية', 'Light shadows'), L('ظل ومراية ونعومة', 'Shadows & reflections'), L('كله وأبعد رؤية', 'Everything, far view')];
    this.seg(c, [['low', names[0], '▫', sub[0]], ['medium', names[1], '◽', sub[1]], ['high', names[2], '◼', sub[2]], ['ultra', names[3], '★', sub[3]]], Settings.d.gfx, (v) => { Settings.setPreset(v); this.render(); }, L('الرسوميات', 'Graphics'));
    const lv = (v) => names[v];
    this.acc(c, L('تفاصيل أكتر', 'Advanced'), Settings.d.gfx === 'custom' ? L('مخصص', 'Custom') : '', (body) => { for (const [k, ar, en] of [['detail', 'دقة التفاصيل', 'Detail'], ['shadows', 'ظلال', 'Shadows'], ['reflect', 'المراية', 'Reflections'], ['view', 'مدى الرؤية', 'View distance']]) this.slider(body, k, L(ar, en), 0, 3, 1, lv, () => { Settings.d.gfx = 'custom'; }); });
    this.note(c, L('الواطية بترسم بدقة أقل ومن غير ظلال ولا مراية، والمتوسطة دقة أقل شوية. للموبايلات الضعيفة. التغيير بيشتغل لما تبدأ رحلة جديدة.', 'Low draws less detail without shadows. Changes apply when you start a new trip.'));
    this.toggle(c, 'autoDN', L('النهار والليل حسب ساعة الجهاز 🌇', 'Day and night follow the device clock'), L('الصبح والضهر والغروب والليل بيتحددوا من الساعة', ''));
    this.toggle(c, 'weather', L('الجو: تراب في الصعيد ومطر خفيف 🌦', 'Weather: dust in the south, light rain'), '');
  },
  _cam(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('الكاميرا', 'Camera'), '📷');
    this.seg(c, CAMERAS.map((x, i) => [i, x[1], ['◉', '▣', '◍', '◒', '▤', '▥', '▥'][i]]), Settings.d.cam, (v) => { Settings.set('cam', v); this.render(); }, L('الكاميرا', 'Camera'));
    this.slider(c, 'fov', L('زاوية الرؤية', 'Field of view'), 0.8, 1.25, 0.05, (v) => Math.round(v * 100) + '%');
    this.toggle(c, 'shake', L('اهتزاز الكابينة', 'Cab shake'), L('اهتزاز خفيف مع السرعة', ''));
    if (PushN.ok()) { const pr = this.toggle(c, '_push', L('إشعارات على التليفون (حتى والعبة مقفولة)', 'Phone notifications'), L('تفضل توصلك أخبار اللعبة والتحديثات', ''), async (v) => {
      const cb = pr.querySelector('input'); try { if (v) { await PushN.enable(); this.api.toast('✔ الإشعارات اشتغلت'); } else await PushN.disable(); } catch (e) { cb.checked = false; (e.message === 'denied' && this.pushWait()), this.api.toast(e.message === 'denied' ? 'الإشعارات مقفولة للتطبيق. افتح إعدادات الموبايل ← التطبيقات ← اللعبة ← الإشعارات وشغّلها، وارجع هنا وهتتفعّل لوحدها' : 'فشل التسجيل: ' + String(e.message || e).slice(0, 80)); } });
      PushN.on().then((x) => { pr.querySelector('input').checked = x; }); }
    this.toggle(c, 'lockres', L('ثبّت أعلى جودة للصورة', 'Lock sharp image'), L('الصورة تفضل حادة حتى لو الجهاز تقيل', ''));
  },
  _ui(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('الواجهة', 'Interface'), '▦');
    this.slider(c, 'uiScale', L('حجم الأزرار', 'Button size'), 0.7, 1.4, 0.02, (v) => Math.round(v * 100) + '%');
    this.slider(c, 'uiAlpha', L('شفافية الواجهة', 'Interface opacity'), 0.3, 1, 0.05, (v) => Math.round(v * 100) + '%');
    this.note(c, L('جوه اللعبة: زرار «واجهة» بيخفي ويظهر لوحة القيادة.', 'In the game the "HUD" button hides the dashboard.'));
  },
  /* Download the whole game onto the phone (needs internet once) so it opens and plays with no connection; also checks for a newer version and installs it. */
  _update(m) {
    const apk = (Settings.remote || {}).apkLink || ITCH_URL, chan = (Settings.remote || {}).channelLink || CHANNEL_URL;
    if (apk) { const dc = this.card(m, this.L('حمّل اللعبة', 'Download the app'), '📲'); this.btn(dc, this.L('حمّل اللعبة (APK)', 'Download the game (APK)'), () => this.openExt(apk), 'primary'); }
    if (chan) { const fc = this.card(m, this.L('تابعنا', 'Follow us'), '📣'); this.btn(fc, this.L('تابعنا', 'Follow us'), () => this.openExt(chan), 'primary'); }
    if (Account.d && Account.d.id) {   // invite a friend: share your own link, and once they make an account you both get coins
      const link = Account.referLink(), rc = this.card(m, this.L('ادعُ صحابك', 'Invite friends'), '🎁');
      this.note(rc, this.L('ابعت اللينك ده لصحابك. أول ما يعمل حساب جديد بيه، هتاخد رصيد جنيهات هدية.', 'Share this link. When a friend makes a new account through it, you both get bonus coins.'));
      this.btn(rc, this.L('شارك اللينك', 'Share link'), () => {
        if (navigator.share) navigator.share({ title: 'قطارات مصر', text: this.L('تعال العب معايا قطارات مصر', 'Come play Egypt Trains with me'), url: link }).catch(() => {});
        else { try { navigator.clipboard.writeText(link); this.note(rc, this.L('اتنسخ اللينك ✓', 'Link copied ✓')); } catch (e) { window.open('https://wa.me/?text=' + encodeURIComponent(link), '_blank'); } }
      }, 'primary');
    }
    const Offline_EXT = ['https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js', 'https://fonts.googleapis.com/css2?family=Reem+Kufi:wght@500;700&family=Tajawal:wght@400;500;700&display=swap'];
    const L = (a, e) => this.L(a, e), c = this.card(m, L('تحميل اللعبة على الجهاز', 'Download the game'), '⬇'), BUILD = window.QS_BUILD || '1';
    const st = Menu.el('p', 'u-note', ''), bar = Menu.el('div', 'xpbar', '<i style="width:0"></i>'), fill = bar.firstChild; c.appendChild(st); c.appendChild(bar);
    const key = (f) => (/\.(js|css)$/.test(f) && !/^vendor\//.test(f) ? f + '?v=' + BUILD : f), mb = (n) => (n / 1048576).toFixed(1);
    const plan = async () => { const l = await (await fetch('precache.json', { cache: 'no-store' })).json(); return l.core.map((f) => ['qs-core-' + BUILD, key(f)]).concat(l.assets.map((f) => ['qs-assets', f])).concat(Offline_EXT.map((u) => ['qs-assets', u])); };
    const have = async (items) => { let n = 0; for (const [cn, u] of items) { try { if (await (await caches.open(cn)).match(u)) n++; } catch (e) { /* */ } } return n; };
    const show = async () => {
      try { const it = await plan(), n = await have(it); st.textContent = n >= it.length ? L('✔ كل ملفات اللعبة على جهازك (' + n + ' ملف). تلعب من غير نت.', '✔ All game files are on your device.') : L('على جهازك ' + n + ' من ' + it.length + ' ملف. دوس «حمّل» وانت على النت عشان تلعب من غير نت.', n + ' of ' + it.length + ' files are on the device.'); fill.style.width = Math.round(100 * n / it.length) + '%'; }
      catch (e) { st.textContent = L('محتاج نت عشان نعرف حالة التحميل.', 'Internet needed to check the download state.'); }
    }; show();
    this.btn(c, L('حمّل اللعبة كلها (تلعب من غير نت)', 'Download everything'), async (b) => {
      if (!window.caches) { st.textContent = L('الجهاز ده مبيدعمش التحميل.', 'This device does not support downloads.'); return; }
      b.disabled = true; let done = 0, bytes = 0, fail = 0;
      try {
        const it = await plan();
        for (const [cn, u] of it) {
          try { const cache = await caches.open(cn); if (!(await cache.match(u))) { const r = await fetch(u, /^https:/.test(u) ? { mode: 'no-cors' } : { cache: 'reload' }); if (!r.ok && r.type !== 'opaque') throw new Error(r.status); bytes += r.type === 'opaque' ? 0 : (+(r.headers.get('content-length') || 0) || (await r.clone().blob()).size); await cache.put(u, r); } } catch (e) { fail++; }
          done++; fill.style.width = Math.round(100 * done / it.length) + '%'; st.textContent = L('بنحمّل… ' + done + ' / ' + it.length + ' · ' + mb(bytes) + ' ميجا', 'Downloading… ' + done + ' / ' + it.length);
        }
        st.textContent = fail ? L('خلص، بس ' + fail + ' ملف ماتحملش (النت ضعيف). دوس تاني.', fail + ' files failed, try again.') : L('✔ تم التحميل (' + mb(bytes) + ' ميجا). اللعبة دلوقتي تفتح وتلعب من غير نت.', '✔ Done.');
      } catch (e) { st.textContent = L('النت مش شغال. اتصل وجرّب تاني.', 'No internet. Connect and try again.'); }
      b.disabled = false;
    });
    const u = this.card(m, L('التحديث', 'Update'), '🔄'), us = Menu.el('p', 'u-note', L('النسخة اللي عندك: ' + BUILD, 'Your version: ' + BUILD)); u.appendChild(us);
    this.btn(u, L('شوف فيه تحديث؟', 'Check for updates'), async (b) => {
      b.disabled = true; us.textContent = L('بدوّر…', 'Checking…');
      try {
        const v = (await (await fetch('version.json', { cache: 'no-store' })).json()).v;
        if (v === BUILD) us.textContent = L('✔ عندك آخر نسخة (' + BUILD + ').', '✔ You have the latest version.');
        else { us.textContent = L('فيه نسخة أحدث (' + v + '). بنحمّلها…', 'A newer version (' + v + ') is available. Updating…'); this.updateNow(); }
      } catch (e) { us.textContent = L('محتاج نت عشان نشوف التحديث.', 'Internet needed to check.'); }
      b.disabled = false;
    });
    this.note(u, L('اللعبة نفسها مبتحتاجش نت. النت بس للسباق الأونلاين والتحديث والتحميل.', 'The game itself needs no internet; only the online race, updates and downloads do.'));
  },
  _credits(m) {
    const L = (a, e) => this.L(a, e), row = (c, a, b) => c.appendChild(Menu.el('div', 'set-row', `<span><b>${a}</b>${b ? `<small>${b}</small>` : ''}</span>`));
    const TX = [['name', 'اسم اللعبة', 'لعبة قطارات مصر'], ['made', 'سطر الإعداد', 'إعداد يوسف فرج، ومساعدة يوسف خربوش.'], ['rightsHead', 'عنوان الحقوق', 'حقوق النشر والطباعة محفوظة'], ['rights', 'نص الحقوق', 'حقوق النشر والطباعة ملك ليوسف فرج ويوسف خربوش. © ٢٠٢٦ جميع الحقوق محفوظة.'],
      ['ownersCardTitle', 'عنوان كارت أصحاب اللعبة', 'أعمال أصحاب اللعبة'], ['owners1a', 'السطر 1 - العنوان', 'قطر جنرال 2595 والكابينة الفاخرة'], ['owners1b', 'السطر 1 - الوصف', 'تصميم وكود أصحاب اللعبة، ومدمجين في اللعبة بإذنهم.'],
      ['owners2a', 'السطر 2 - العنوان', 'صوت الأذان وصوت مرور القطر وصور السائق'], ['owners2b', 'السطر 2 - الوصف', 'مقدّمة من صاحب اللعبة للاستخدام داخلها.']];
    const T = (k) => { const t = (Settings.d.texts || {})[k], r = (Settings.remote.texts || {})[k]; const d = TX.find((x) => x[0] === k); return t != null && t !== '' ? t : r ? r : d[2]; };
    let c = this.card(m, L('حقوق النشر والطباعة', 'Copyright'), '©');
    row(c, this.esc(T('name')), this.esc(T('made')));
    row(c, this.esc(T('rightsHead')), this.esc(T('rights')));
    // صاحب اللعبة بس (الجهاز اللي اتفتحت فيه اللعبة مرة بـ ?admin=1) هو اللي يشوف محرر الكتابات ده. أي لاعب تاني مايشوفوش خالص.
    if (Settings.adminPass()) { const e = this.card(m, L('تعديل الكتابات', 'Edit the texts'), '✏️'); this.note(e, L('غيّر أي كتابة من اللي فوق. اللي بتكتبه بيتحفظ على جهازك بس. سيب الخانة فاضية عشان ترجع للأصلي.', 'Edit any text above. Leave a box empty to restore the original.'));
      for (const [k, lab, def] of TX) {
        const w = Menu.el('div', 'set-row', `<span><b>${lab}</b></span>`), inp = document.createElement('textarea'); inp.rows = 2; inp.value = (Settings.d.texts || {})[k] || ''; inp.placeholder = def; inp.style.cssText = 'width:100%;margin-top:6px;border-radius:10px;border:1px solid #556;background:#10151c;color:#fff;padding:8px;font:inherit';
        inp.addEventListener('change', () => { const t = Object.assign({}, Settings.d.texts || {}); t[k] = inp.value.trim(); Settings.set('texts', t); this.render(); });
        w.appendChild(inp); e.appendChild(w); } }
    c = this.card(m, this.esc(T('ownersCardTitle')), '★');
    row(c, this.esc(T('owners1a')), this.esc(T('owners1b'))); row(c, this.esc(T('owners2a')), this.esc(T('owners2b')));
    c = this.card(m, L('أصوات', 'Sounds'), '🔊'); row(c, 'Freight Train Passing By — Alex_Jauk (Pixabay)', ''); row(c, 'Loud Train Horn — u_c0ee1mc2q3 (Pixabay)', 'مرخّصة للاستخدام حسب رخصة Pixabay.');
    c = this.card(m, L('المكتبات المستخدمة', 'Libraries'), '🧩'); row(c, 'three.js (MIT License)', 'مكتبة الرسوم ثلاثية الأبعاد.'); row(c, 'Firebase (Google)', 'الحسابات والتصنيف واللعب الأونلاين.');
    c = this.card(m, L('ممنوع', 'Not allowed'), '⛔');
    for (const t of ['نسخ اللعبة أو أي جزء منها (الكود أو الرسومات أو الأصوات أو النصوص).', 'إعادة نشرها أو رفعها على أي موقع أو متجر تطبيقات باسم غير اسم أصحابها.', 'تعديلها أو فك تغليفها أو استخراج ملفاتها وبيعها أو إعادة استخدامها.', 'بيع حسابات اللاعبين أو العملات أو التلاعب بالرصيد أو الغش بأي طريقة.', 'الطباعة أو التصوير لأغراض تجارية من غير إذن مكتوب.']) row(c, '✖ ' + t, '');
    row(c, 'المخالفة', 'أي نسخ أو استغلال من غير إذن بيعرّض صاحبه للمساءلة القانونية، وبنحتفظ بحقنا في إيقاف أي حساب مخالف.');
    c = this.card(m, L('شروط الاستخدام', 'Terms'), '📜');
    row(c, 'اللعبة للتسلية', 'اللعبة محاكاة ترفيهية. أسماء المحطات والمسافات والمواعيد تقريبية وليست جدول السكك الحديدية الرسمي.');
    row(c, 'العملات داخل اللعبة', '«الجنيه» عملة تتكسب باللعب. «الماسة» عملة للشحن فقط ولا تتكسب باللعب، وهي افتراضية ولا يمكن تحويلها لنقود ولا استرجاعها بعد الشراء.');
    row(c, 'الشحن', 'الشحن يدوي: بتحوّل المبلغ على فودافون كاش ' + ((window.QS_PAY && QS_PAY.vodafone) || '01093706503') + ' وتبعت الـ ID بتاعك، وبنضيف الرصيد لحسابك.');
    row(c, 'اللعب النظيف', 'ممنوع الشتم أو الأسماء المسيئة في اللعب الأونلاين. لو حد ضايقك بلّغنا.');
    c = this.card(m, L('الخصوصية', 'Privacy'), '🔒');
    row(c, 'اللي بنحفظه', 'اسمك المستعار والـ ID ورصيدك ومشترياتك ونتايج المسابقات. مبنطلبش إيميل ولا رقم موبايل ولا موقعك.');
    row(c, 'التواصل', 'رقم التواصل اللي بتكتبه في حسابك اختياري، ومبيظهرش لأي لاعب.');
    c = this.card(m, L('شكر ومصادر', 'Credits'), 'ℹ');
    for (const [a, b] of [['القطارات والمحطات والعربيات والناس والمباني', 'مرسومة بالكود جوه اللعبة نفسها'], ['مكتبة الرسم ثلاثي الأبعاد', 'Three.js (MIT)'], ['الخطوط', 'Reem Kufi · Tajawal (OFL)'], ['الأصوات', 'مولّدة بالكود'], ['اللعبة مستوحاة من', 'السكك الحديدية المصرية — مع احترام كل ملاك العلامات المذكورة']]) row(c, a, b);
    if (typeof Models !== 'undefined') { c = this.card(m, L('موديلات ثلاثية الأبعاد (CC BY 4.0)', '3D models credits (CC BY 4.0)'), '🚆');  for (const t of Models.CREDITS().concat(typeof People !== 'undefined' ? People.CREDITS() : [])) { const r = c.appendChild(Menu.el('div', 'set-row', '<span><small style="font-size:1.2vh;opacity:.6;line-height:1.3">' + this.esc(t) + '</small></span>')); } }
  },
  _reset(m) {
    const L = (a, e) => this.L(a, e), c = this.card(m, L('إعادة تعيين', 'Reset'), '↻');
    this.btn(c, L('رجّع الإعدادات للأصل', 'Reset settings'), () => { Settings.reset(); this.render(); });
    this.note(c, L('بترجّع الرسوميات والصوت والتحكم والواجهة. مبتمسحش حسابك ولا فلوسك.', 'Resets graphics, sound, controls, interface. Your account and coins stay.'));
    const d = this.card(m, L('مسح بيانات الجهاز', 'Erase this device'), '⚠');
    this.btn(d, L('امسح الحساب والتقدم من الجهاز ده', 'Erase account and progress here'), (b) => { if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = L('متأكد؟ دوس تاني للمسح', 'Sure? press again'); return; } try { localStorage.clear(); } catch (e) { /* */ } location.reload(); }, 'danger');
    this.note(d, L('لو الحساب على السيرفر تقدر ترجعه بكود الاسترجاع. الحساب المحلي بيضيع.', 'A server account can be restored with its recovery code. A local one is lost.'));
  },
  _acct(m) {
    const L = (a, e) => this.L(a, e), a = Account.d; if (!a) { this.card(m, L('حسابي', 'My account'), '👤'); return; }
    if (!a.rec) { a.rec = Account.makeRec(); Account.save(); }
    const c = this.card(m, L('حسابي', 'My account'), '👤'), code = (lab, v, sub) => { this.acc(c, lab, v, (body) => { const bt = Menu.el('button', 'u-btn', L('انسخ الكود', 'Copy')); bt.type = 'button'; bt.onclick = () => { Menu.copy(v); bt.textContent = '✔'; setTimeout(() => { bt.textContent = L('انسخ الكود', 'Copy'); }, 1200); }; body.appendChild(bt); if (sub) body.appendChild(Menu.el('p', 'u-note', this.esc(sub))); }); };
    code(L('كودك (ID)', 'Your ID'), a.id); code(L('كود استرجاع الحساب', 'Account recovery code'), a.rec, L('احتفظ بيه في مكان أمين. لو غيّرت موبايلك اكتبه تحت في الموبايل الجديد وفلوسك ومستواك ومشترياتك هيرجعوا.', 'Keep it safe. On a new phone enter it below to get your coins and progress back.'));
    if (!Account.server) this.note(c, 'سبب المشكلة: ' + ({ rules: 'قواعد Firestore بترفض إنشاء الحساب (rules)', offline: 'مفيش اتصال بـ Firebase', lost: 'الحساب القديم مش موجود' }[Account.error] || Account.error || '—') + ' · ' + (FB.error || 'FB ok'));
    if (!Account.server) this.note(c, L('الحساب ده على جهازك بس لأن مفيش إنترنت دلوقتي. الاسترجاع والشحن والمسابقات بتشتغل لما تتصل بالإنترنت وتفتح اللعبة تاني.', 'This account is on this device only (no connection). Recovery, top-up and contests need the internet.'));
    this.field(c, L('إيميل أو رقم موبايل (اختياري)', 'Email or phone (optional)'), a.contact || '', L('01xxxxxxxxx أو إيميل', '01xxxxxxxxx or email'), L('احفظ', 'Save'), async (v) => { return (await Account.setContact(v)) ? L('اتحفظ', 'Saved') : L('مفيش اتصال بالإنترنت', 'No connection'); }, { ltr: true });
    this.note(c, L('بس عشان لو اللعبة اتمسحت نرجّع حسابك. محدش بيشوفه.', 'Only so we can help restore your account.'));
    this.field(c, L('معاك كود من موبايل تاني؟', 'Code from another phone?'), '', L('كود الاسترجاع', 'Recovery code'), L('رجّع بالكود', 'Restore'), async (v) => {
      if (!v) return ''; const r = await Account.recover(v); if (r === 'ok') { this.render(); Hub.show(Hub.scr || 'home'); return L('اتسترجع الحساب', 'Restored'); }
      return { wrong: L('الكود غلط', 'Wrong code'), offline: L('مفيش اتصال بالإنترنت', 'No connection'), noserver: L('الاسترجاع محتاج إنترنت', 'Needs an internet connection') }[r];
    }, { ltr: true, max: 14 });
    const pay = window.QS_PAY || {}, num = String(pay.vodafone || '').replace(/^0/, '20');
    this.btn(c, L('رجّع حسابك بالإيميل أو الرقم', 'Restore by email or phone'), () => { window.open('https://wa.me/' + num + '?text=' + encodeURIComponent('عايز أرجّع حسابي في قطارات مصر. الاسم: ' + a.name + ' ، الـID القديم: '), '_blank'); });
    this.field(c, L('اسمك', 'Your name'), a.name, L('اسمك', 'Name'), L('حفظ', 'Save'), async (v) => { if (!v) return ''; await Account.rename(v); Hub.show(Hub.scr || 'home'); this.render(); return L('اتحفظ', 'Saved'); }, { max: 16 });
  }
};
