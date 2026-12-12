'use strict';
/* The game needs the internet, so every account lives on the server (nothing is kept only on the phone any more).
 * Player account: name, numeric ID, coins, bought trains, experience and claimed rewards.
 * With Firebase reachable the account lives in Firestore (players/{ID}); the security rules in firebase/firestore.rules are the
 * only thing that decides what a player may change, and the owner tops players up by ID from admin.html.
 * Without Firebase (offline, or the SDK blocked) the account is local to this device: it works, but cannot be topped up. */
const Account = {
  d: null, error: '',

  get server() { return !!FB.ok && !!this.d && !this.d.local; },

  load() { try { const v = JSON.parse(localStorage.getItem('qs-acct') || 'null'); if (v && v.name) this.d = v; } catch (e) { /* no storage */ } return this.d; },
  save() { if (this.d && this.d.guest) return; try { localStorage.setItem('qs-acct', JSON.stringify(this.d)); } catch (e) { /* no storage */ } },

  col(n) { return FB.db.collection(n); },

  /* The owner's price list (admin.html) overrides the default prices and the top-up packages in the store. */
  /* Hides the trains/cabs the owner marked «مخفي». Also run from a saved copy, so a slow or failed server read can't bring them back. */
  applyHidden(arr, fromServer) {
    if (!this._orig) this._orig = { t: TRAIN_TYPES.slice(), c: CABS.slice() };
    if (fromServer) { for (const [list, o] of [[TRAIN_TYPES, this._orig.t], [CABS, this._orig.c]]) { for (const t of o) if (!list.includes(t)) list.push(t); } }   // the server's list wins: bring back anything the saved copy hid but the owner has since un-hidden
    if (!Array.isArray(arr) || !arr.length) return;
    const hid = new Set(arr);
    for (const [list, kind] of [[TRAIN_TYPES, 'train'], [CABS, 'cab']]) {
      const keep = list.filter((t) => !hid.has(kind + ':' + t.id));
      if (keep.length && keep.length !== list.length) { list.length = 0; list.push(...keep); }
    }
  },
  /* A train the owner designed in admin.html: a copy of a base train (its loco shape) with new colours, name, car count and speed.
   * Optional: x.coach = another train whose coaches to pull, x.cab = the driver's-cab interior to force for this train (ge | desiro | lux | terra). */
  customTrain(x) {
    const b = x && TRAIN_TYPES.find((t) => t.id === x.base);
    if (!b || !x.id || !x.name || TRAIN_TYPES.some((t) => t.id === x.id)) return null;
    const hx = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? parseInt(v.slice(1), 16) : d;
    const n = JSON.parse(JSON.stringify(b)); n.snd = b.snd; n.id = String(x.id); n.name = String(x.name); n.price = 0; n.gems = 0; n.custom = true;
    n.loco.top = hx(x.top, b.loco.top); n.loco.low = hx(x.low, b.loco.low);
    const cs = x.coach && x.coach !== x.base ? TRAIN_TYPES.find((t) => t.id === x.coach) : null;
    if (cs && cs.coach) {   // pull the coaches of another train
      n.coach = JSON.parse(JSON.stringify(cs.coach)); n.vehMass = cs.vehMass; if (cs.real) n.real = JSON.parse(JSON.stringify(cs.real)); else delete n.real;
      const pat = cs.consist.slice(), kind = pat.find((k) => k !== 'cab') || 'coach', tail = pat[pat.length - 1] === 'cab' ? ['cab'] : [];
      n.consist = x.cars > 0 ? Array(Math.min(12, x.cars)).fill(kind).concat(tail) : pat;
    } else {
      if (n.coach) n.coach.band = n.loco.top;
      if (x.cars > 0) n.consist = Array(x.cars).fill('coach');
    }
    if (x.vmax > 0) n.vmax = x.vmax;
    if (['ge', 'desiro', 'lux', 'terra'].includes(x.cab)) n.cab = x.cab;
    return n;
  },
  async applyCatalog() {
    try { this.applyHidden(JSON.parse(localStorage.getItem('qs-shopHidden') || '[]')); } catch (e) { /* */ }
    if (!FB.ok) return;
    try { const g = await this.col('config').doc('game').get(); if (g.exists) { Settings.remote = g.data() || {}; try { localStorage.setItem('qs-remote', JSON.stringify(Settings.remote)); } catch (e) { /* */ } } Settings.fresh = true; Settings.maint(); } catch (e) { /* keep the saved copy */ }
    try {
      const s = await this.col('config').doc('shop').get();
      if (s.exists) {
        const sd = s.data();
        if (Array.isArray(sd.packs) && window.QS_PAY) window.QS_PAY.packs = sd.packs;
        // stickers the owner added from the admin page
        if (Array.isArray(sd.stickers)) for (const x of sd.stickers) { if (x && x.id && x.name && !STICKERS.some((t) => t.id === x.id)) STICKERS.push({ id: String(x.id), item: 'sticker', price: 0, emoji: x.emoji || '⭐', img: typeof x.img === 'string' && x.img.startsWith('data:image/') ? x.img : '', name: x.name, desc: x.desc || 'ملصق' }); }
      // trains the owner designed in the admin page: a copy of a base train with new colours and name
      if (Array.isArray(sd.trains)) for (const x of sd.trains) { const n = this.customTrain(x); if (n) TRAIN_TYPES.push(n); }
      }
      // trains/cabs the owner hid from the admin page ("مخفي"): remove them from the live lists so they vanish from the store and the picker.
      // Arrays are filtered in place (never reassigned) since other modules hold a reference to the same TRAIN_TYPES/CABS array.
      // Guarded so the owner can never accidentally hide every train or every cab.
      try { localStorage.setItem('qs-shopHidden', JSON.stringify(Array.isArray(sd.hidden) ? sd.hidden : [])); } catch (e) { /* */ }
      this.applyHidden(sd.hidden, true);
      const c = await this.col('config').doc('catalog').get();
      if (c.exists) {
        const d = c.data(), pr = d.prices || {}, gm = d.gems || {};
        for (const [list, kind] of [[TRAIN_TYPES, 'train'], [STICKERS, 'sticker'], [CABS, 'cab']]) for (const t of list) {
          const k = kind + ':' + t.id;
          if (gm[k] > 0) { t.gems = gm[k]; t.price = 0; } else if (k in pr) { t.price = pr[k]; t.gems = 0; }
        }
        if (d.rewards) for (const m of [...MISSIONS, ...ACHIEVEMENTS, ...COMP_DAYS]) if (m.id in d.rewards) m.reward = d.rewards[m.id];
      }
    } catch (e) { /* the default prices stay */ }
  },
  pref(id) { return FB.db.collection('players').doc(String(id || this.d.id)); },
  code10(rec) { return String(rec || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); },
  take(j) {
    const d = this.d;
    Object.assign(d, { name: j.name, coins: j.coins || 0, gems: j.gems || 0, owned: j.owned || [], xp: j.xp || 0, claimed: j.claimed || [], rec: j.rec || d.rec || '', contact: j.contact || '', earnedDay: j.earnedDay || 0, earnedSum: j.earnedSum || 0, compDay: j.compDay || 0, compLast: j.compLast != null ? j.compLast : -1 });
    this.save();
  },
  /* Reload the player's document from Firestore. */
  async refresh() { const s = await this.pref().get(); if (s.exists) this.take(s.data()); return s.exists; },

  /* Called once at start. Returns false when there is no account yet (the menu then asks for a name). */
  async init() {
    this.load(); this.error = '';
    await FB.init();
    if (this.d && this.d.local && !this.d.guest) { this.d = null; try { localStorage.removeItem('qs-acct'); } catch (e) { /* */ } }   // old offline-only accounts are gone
    if (!FB.ok) {   // no connection: play offline with the last saved profile (or as a guest); buying, top-ups and the online race wait for the internet
      this.error = 'offline';
      if (!this.d || !this.d.name) this.d = { id: '', name: 'ضيف', coins: 0, gems: 0, xp: 0, owned: [], claimed: [], local: true, guest: true, rec: '', compDay: 0, compLast: -1 };
      try { const pn = localStorage.getItem('qs-pname'); if (pn && this.d.guest) this.d.name = pn; } catch (e) { /* */ }
      return true;
    }
    try {
      let snap = null;
      if (this.d && !this.d.local && this.d.id) { try { const s = await this.pref(this.d.id).get(); if (s.exists) snap = s; } catch (e) { /* not ours any more: look it up below */ } }
      if (!snap) { const q = await this.col('players').where('owner', '==', FB.uid).limit(1).get(); if (!q.empty) snap = q.docs[0]; }
      if (snap) { this.d = { id: snap.id, local: false }; this.take(snap.data()); this.presenceInit(); return true; }
    } catch (e) { this.error = 'offline'; return false; }
    if (this.d) { this.error = 'lost'; this.d = null; try { localStorage.removeItem('qs-acct'); } catch (e) { /* */ } }
    return false;
  },

  /* Live online/offline presence for the admin panel (Realtime Database: onDisconnect flips it back off the moment the tab/app closes,
   * no polling needed). "status" is whatever screen/activity the player is on right now so the admin can see it live. */
  status: 'idle',
  /* Keyed by the Firebase Auth uid (not the 6-digit player id): the security rules can only let someone write their
   * own node by checking auth.uid === the key, and the player id alone can't be verified that way from the rules. */
  presenceInit() {
    if (!FB.rt || !FB.uid || !this.d || !this.d.id || this._presenceOn) return; this._presenceOn = true;
    try {
      const ref = FB.rt.ref('presence/' + FB.uid);
      FB.rt.ref('.info/connected').on('value', (snap) => {
        if (snap.val() !== true) return;
        ref.onDisconnect().update({ online: false, status: 'offline', t: firebase.database.ServerValue.TIMESTAMP });
        ref.update({ online: true, id: this.d.id, name: this.d.name, status: this.status, t: firebase.database.ServerValue.TIMESTAMP });
      });
    } catch (e) { /* presence is best-effort, never blocks the game */ }
  },
  setStatus(status, extra) {
    this.status = status;
    if (!FB.rt || !FB.uid || !this.d || !this.d.id) return;
    try { FB.rt.ref('presence/' + FB.uid).update(Object.assign({ online: true, id: this.d.id, name: this.d.name, status, t: firebase.database.ServerValue.TIMESTAMP }, extra || {})); } catch (e) { /* */ }
  },

  makeRec() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = ''; for (let i = 0; i < 10; i++) r += A[Math.floor(Math.random() * A.length)]; return r.slice(0, 5) + '-' + r.slice(5); },

  async register(name) {
    name = String(name || '').trim().slice(0, 16) || 'سواق';
    if (await FB.init()) {
      for (let i = 0; i < 8; i++) {
        const id = String(Math.floor(100000 + Math.random() * 900000)), rec = this.makeRec(), pref = this.pref(id), rrf = this.col('recov').doc(this.code10(rec));
        const doc = { owner: FB.uid, name, coins: 50, gems: 0, xp: 0, owned: [], claimed: [], rec, contact: '', earnedDay: 0, earnedSum: 0, lastEarn: FB.now(), compDay: 0, compLast: -1 };
        try {
          await FB.db.runTransaction(async (tx) => { const s = await tx.get(pref); if (s.exists) throw new Error('taken'); tx.set(pref, doc); tx.set(rrf, { pid: id }); });
          this.d = { id, local: false }; this.take({ name, coins: 50, gems: 0, xp: 0, owned: [], claimed: [], rec, contact: '', earnedDay: 0, earnedSum: 0 }); this.error = ''; this.presenceInit(); this.claimReferral(id); return true;
        } catch (e) { if (!/taken/.test(String(e && e.message))) { this.error = (e && e.code) === 'permission-denied' ? 'rules' : 'offline'; break; } }
      }
    } else this.error = 'offline';
    return false;   // no internet or the rules refused: no account is made on the phone
  },

  /* "Invite a friend": the link is just ?ref=<their 6-digit ID>. The code is kept from the URL until a fresh account
   * is actually created, then the person who shared it gets a reward (best-effort; never blocks registration). */
  stashReferral() {
    try {
      const m = new URLSearchParams(location.search).get('ref');
      if (m && /^[0-9]{6}$/.test(m)) localStorage.setItem('qs-ref', m);
    } catch (e) { /* no storage */ }
  },
  referLink() { try { return this.d && this.d.id ? location.origin + location.pathname + '?ref=' + this.d.id : ''; } catch (e) { return ''; } },
  async claimReferral(newId) {
    if (!this.server) return;
    let ref = ''; try { ref = localStorage.getItem('qs-ref') || ''; } catch (e) { /* */ }
    if (!/^[0-9]{6}$/.test(ref) || ref === newId) return;
    try {
      const reward = Math.max(0, Math.min(50, (Settings.remote && Settings.remote.referralReward) || 20));
      const refPref = this.pref(ref), s = await refPref.get(); if (!s.exists) return;
      const b = FB.db.batch();
      b.set(this.col('referrals').doc(newId), { by: ref, at: FB.now() });
      b.update(refPref, { coins: (s.data().coins || 0) + reward, lastRef: newId });
      await b.commit();
      try { localStorage.removeItem('qs-ref'); } catch (e) { /* */ }
    } catch (e) { /* best-effort: no reward if the rules or the network refuse it */ }
  },

  /* ---- friends: a request is one doc frq/{to}_{from}; accepting copies each side into fr/{id}/list/{friend} and deletes the request ---- */
  async friendAdd(toId) {
    toId = String(toId || '').trim().replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));
    if (!this.server || !this.d.id) return 'login';
    if (!/^[0-9]{6}$/.test(toId)) return 'bad';
    if (toId === this.d.id) return 'self';
    try { await this.col('frq').doc(toId + '_' + this.d.id).set({ to: toId, from: this.d.id, fromName: String(this.d.name || 'سواق').slice(0, 16), at: FB.now() }); return 'ok'; } catch (e) { return 'err'; }
  },
  async friendReqs() {
    if (!this.server || !this.d.id) return [];
    try { const q = await this.col('frq').where('to', '==', this.d.id).get(); return q.docs.map((x) => Object.assign({ key: x.id }, x.data())); } catch (e) { return []; }
  },
  async friendList() {
    if (!this.server || !this.d.id) return [];
    try { const q = await this.col('fr').doc(this.d.id).collection('list').get(); return q.docs.map((x) => Object.assign({ id: x.id }, x.data())); } catch (e) { return []; }
  },
  async friendAccept(r) {
    try {
      const me = this.d.id, b = FB.db.batch(), at = FB.now();
      b.set(this.col('fr').doc(me).collection('list').doc(r.from), { name: String(r.fromName || '').slice(0, 16), at });
      b.set(this.col('fr').doc(r.from).collection('list').doc(me), { name: String(this.d.name || 'سواق').slice(0, 16), at });
      b.delete(this.col('frq').doc(r.key)); await b.commit(); return true;
    } catch (e) { return false; }
  },
  async friendDecline(r) { try { await this.col('frq').doc(r.key).delete(); return true; } catch (e) { return false; } },
  async friendRemove(fid) {
    try { const b = FB.db.batch(); b.delete(this.col('fr').doc(this.d.id).collection('list').doc(fid)); b.delete(this.col('fr').doc(fid).collection('list').doc(this.d.id)); await b.commit(); return true; } catch (e) { return false; }
  },

  async rename(name) {
    name = String(name || '').trim().slice(0, 16); if (!name) return;
    if (this.server) { try { await this.pref().update({ name }); this.d.name = name; this.save(); return; } catch (e) { /* offline: keep it local below */ } }
    this.d.name = name; this.save();
  },

  /* Another device: get the account back with its recovery code. Returns 'ok' | 'wrong' | 'offline' | 'noserver'. */
  async recover(code) {
    if (!(await FB.init())) return 'noserver';
    const c = this.code10(code); if (c.length !== 10) return 'wrong';
    try {
      const r = await this.col('recov').doc(c).get(); if (!r.exists) return 'wrong';
      const pid = r.data().pid, nrec = this.makeRec(), old = this.d && !this.d.local ? this.d : null;
      const b = FB.db.batch();
      b.update(this.pref(pid), { owner: FB.uid, xfer: c, rec: nrec });
      b.delete(r.ref); b.set(this.col('recov').doc(this.code10(nrec)), { pid });
      await b.commit();
      if (old && old.id !== pid && (old.coins || 0) <= 50 && !(old.xp || 0)) {   // the empty account this phone had just made is no longer needed
        try { const o = FB.db.batch(); o.delete(this.pref(old.id)); o.delete(this.col('recov').doc(this.code10(old.rec))); await o.commit(); } catch (e) { /* harmless leftovers */ }
      }
      this.d = { id: pid, local: false }; const s = await this.pref(pid).get(); this.take(s.data()); return 'ok';
    } catch (e) { return e && e.code === 'permission-denied' ? 'wrong' : 'offline'; }
  },
  async setContact(c) {
    c = String(c || '').trim().slice(0, 60);
    if (this.server) { try { await this.pref().update({ contact: c }); this.d.contact = c; this.save(); return true; } catch (e) { return false; } }
    this.d.contact = c; this.save(); return true;
  },

  /* A gift code. The admin sets how many times one person may use it (per, default 1) and how many uses in total (max, 0 = unlimited).
   * Returns { ok, coins } or { ok: false, why: 'invalid' | 'used' | 'gone' | 'offline' | 'noserver' }. */
  async gift(code) {
    if (!this.server) return { ok: false, why: 'noserver' };
    code = String(code || '').trim().toUpperCase().slice(0, 24); if (!/^[A-Z0-9_-]{3,24}$/.test(code)) return { ok: false, why: 'invalid' };
    const gref = this.col('gifts').doc(code), pref = this.pref(), pid = this.d.id; let got = 0;
    try {
      await FB.db.runTransaction(async (tx) => {
        const g = await tx.get(gref); if (!g.exists) throw new Error('invalid');
        const gd = g.data(), by = gd.by || {}, n = gd.n || 0, per = gd.per || 1, max = gd.max || 0, mine = by[pid] || 0;
        if (mine >= per) throw new Error('used');
        if (max > 0 && n >= max) throw new Error('gone');
        const p = await tx.get(pref); got = gd.coins;
        tx.update(pref, { coins: p.data().coins + gd.coins, lastGift: code });
        tx.update(gref, { n: n + 1, last: pid, ['by.' + pid]: mine + 1 });
      });
    } catch (e) { const m = String((e && e.message) || ''); return { ok: false, why: /used/.test(m) ? 'used' : /gone/.test(m) ? 'gone' : (e && e.code === 'permission-denied') || /invalid/.test(m) ? 'invalid' : 'offline' }; }
    await this.refresh().catch(() => {}); return { ok: true, coins: got };
  },

  /* The contests: from Firestore when online, otherwise only this player's own numbers on this device. */
  async contests() {
    if (!this.server) return { online: false, list: null };
    const TZ = FB.TZ, day = FB.dayIdx(), wk = FB.weekIdx(), dEnd = (day + 1) * 86400000 - TZ, wEnd = (wk + 1) * 7 * 86400000 - TZ;
    try {
      const out = [];
      for (const [id, key, end] of [['daily', 'daily-' + day, dEnd], ['score', 'score-' + day, dEnd], ['marathon', 'marathon-' + wk, wEnd]]) {
        const [qs, rs] = await Promise.all([this.col('board').doc(key).collection('rows').orderBy('v', 'desc').limit(25).get(), this.col('results').doc(id).get()]);
        const rows = qs.docs.map((x) => Object.assign({ pid: x.id }, x.data())), i = rows.findIndex((r) => r.pid === this.d.id);
        out.push({ id, endsAt: end, top: rows.slice(0, 10).map((r) => ({ n: r.n, v: Math.round(r.v) })), count: rows.length, me: i < 0 ? null : { rank: i + 1, v: Math.round(rows[i].v) }, last: rs.exists ? (rs.data().rows || []) : [] });
      }
      return { online: true, list: out };
    } catch (e) { return { online: false, list: null }; }
  },

  upId(trainId, u) { return 'up:' + trainId + '.' + u.id; },
  hasUp(trainId, u) { return !!(this.d && this.d.owned && this.d.owned.includes(this.upId(trainId, u))); },
  /* Combined effect of the workshop upgrades bought for a train. */
  upgradeFx(trainId) { const r = { power: 1, vmax: 1, brake: 1 }; if (typeof UPGRADES === 'undefined') return r; for (const u of UPGRADES) if (this.hasUp(trainId, u)) { r.power *= u.power || 1; r.vmax *= u.vmax || 1; r.brake *= u.brake || 1; } return r; },
  owns(t) { return isFree(t) || this.d.owned.includes((t.item || 'train') + ':' + t.id); },

  /* Buys a train (game coins, or gems for the gem-only trains). Returns 'ok' | 'coins' | 'gems' | 'offline'.
   * The answer comes from the phone's own copy of the account, so the shop opens the train the moment it is pressed:
   * an unaffordable item is refused at once, an affordable one is marked owned at once. The server write runs behind
   * it; if the server refuses (it is the one that decides), the local copy is put back and the player is told. */
  async buy(t) {
    if (this.owns(t)) return 'ok';
    const item = (t.item || 'train') + ':' + t.id, gem = !!t.gems, cost = gem ? t.gems : (t.price || 0);
    if (!this.d) return 'offline';
    const have = gem ? (this.d.gems || 0) : (this.d.coins || 0);
    if (have < cost) return gem ? 'gems' : 'coins';   // refused here, before anything is sent
    if (!this.server) {
      if (gem) return 'offline';                       // gems are topped up on the server, so they cannot be spent offline
      this.d.coins -= cost; this.d.owned.push(item); this.save(); return 'ok';
    }
    const before = { coins: this.d.coins || 0, gems: this.d.gems || 0, owned: this.d.owned.slice() };
    if (gem) this.d.gems -= cost; else this.d.coins -= cost;
    this.d.owned.push(item); this.save();
    this._persist(item, gem, cost).then((r) => {
      if (r === 'ok') { this.refresh().catch(() => {}); return; }   // quietly take the server's numbers
      this.d.coins = before.coins; this.d.gems = before.gems; this.d.owned = before.owned; this.save();
      try { Menu.refresh(); } catch (e) { /* */ }
      try {
        const msg = r === 'offline' ? 'الشراء موصلش للسيرفر، جرّب تاني' : 'رصيدك مش كفاية';
        if (window.Hub && Hub.api && Hub.api.toast) Hub.api.toast(msg); else Menu.refresh();
      } catch (e) { /* */ }
    });
    return 'ok';
  },

  /* The server side of a purchase: one transaction, and it decides (the rules and the stored balance win). */
  async _persist(item, gem, cost) {
    const pref = this.pref();
    try {
      return await FB.db.runTransaction(async (tx) => {
        const p = (await tx.get(pref)).data();
        if (p.owned.includes(item)) return 'ok';
        if (gem) { if ((p.gems || 0) < cost) return 'gems'; tx.update(pref, { gems: (p.gems || 0) - cost, owned: [...p.owned, item] }); return 'ok'; }
        if ((p.coins || 0) < cost) return 'coins';
        tx.update(pref, { coins: p.coins - cost, owned: [...p.owned, item] }); return 'ok';
      });
    } catch (e) { return 'offline'; }
  },

  /* Small workshop fine after a derailment: coins only ever go down, and never below 0. Returns the amount actually taken. */
  async payFine(amount) {
    amount = Math.max(0, Math.min(200, Math.floor(+amount || 0)));
    if (!amount) return 0;
    if (this.server) {
      const pref = this.pref();
      try {
        let taken = 0;
        await FB.db.runTransaction(async (tx) => {
          const p = (await tx.get(pref)).data(), take = Math.min(amount, p.coins || 0);
          tx.update(pref, { coins: (p.coins || 0) - take }); taken = take;
        });
        await this.refresh().catch(() => {}); return taken;
      } catch (e) { return 0; }
    }
    const take = Math.min(amount, this.d.coins || 0); this.d.coins -= take; this.save(); return take;
  },

  /* Coins and experience for a finished trip. Also records the trip in today's contests. Returns the coins actually paid. */
  async trip(coins, xp, extra) {
    if (!this.d) return 0;   // no account on this device (lost or never made): the trip still ends, nothing is paid
    const before = this.d.coins; extra = extra || {};
    const cl = (v, m) => Math.max(0, Math.min(m, Math.floor(+v || 0)));
    if (this.server) {
      coins = cl(coins, 400); xp = cl(xp, 500);
      const day = FB.dayIdx(), wk = FB.weekIdx(), pid = this.d.id, pref = this.pref(), board = (k) => this.col('board').doc(k).collection('rows').doc(pid);
      const rd = board('daily-' + day), rs = board('score-' + day), rm = board('marathon-' + wk);
      try {
        await FB.db.runTransaction(async (tx) => {
          const p = (await tx.get(pref)).data(), s0 = await tx.get(rs), m0 = await tx.get(rm);
          const base = p.earnedDay === day ? p.earnedSum : 0, gain = Math.max(0, Math.min(coins, 3000 - base)), sum = base + gain;
          tx.update(pref, { coins: p.coins + gain, xp: (p.xp || 0) + xp, earnedDay: day, earnedSum: sum, lastEarn: FB.now() });
          tx.set(rd, { n: p.name, v: sum, owner: FB.uid });
          tx.set(rs, { n: p.name, v: Math.max(s0.exists ? s0.data().v : 0, cl(extra.score, 2000)), owner: FB.uid });
          tx.set(rm, { n: p.name, v: Math.min(6000, (m0.exists ? m0.data().v : 0) + cl(extra.km, 800)), owner: FB.uid });
        });
      } catch (e) { /* too soon after the last trip, or offline: nothing is paid, like a refused request */ }
      await this.refresh().catch(() => {}); return this.d.coins - before;
    }
    this.d.coins += coins; this.d.xp = (this.d.xp || 0) + xp; this.save(); return coins;
  },

  /* Claims a finished mission (key 'id@day') or achievement (key 'id'). */
  async claim(key, reward) {
    if (this.d.claimed.includes(key)) return false;
    if (this.server) {
      const pref = this.pref();
      try {
        this._compErr = '';
        const tr = FB.db.runTransaction(async (tx) => {
          const p = (await tx.get(pref)).data(); if (p.claimed.includes(key)) return false;
          tx.update(pref, { claimed: [...p.claimed, key], coins: p.coins + reward }); return true;
        });
        await this.refresh().catch(() => {}); return true;
      } catch (e) { return false; }
    }
    this.d.claimed.push(key); this.d.coins += reward; this.save(); return true;
  },

  /* ===== حملة تعويض: 7 أيام، مكافأة واحدة في اليوم بالترتيب (من admin.html: تشغيل/إيقاف + اسم الحملة + مبلغ كل يوم) ===== */
  compAvailable() {
    const g = (Settings && Settings.remote) || {};
    if (!g.compOn || !this.d) return false;
    const day = this.d.compDay || 0, last = this.d.compLast != null ? this.d.compLast : -1;
    return day < 7 && last < FB.dayIdx();
  },
  compNextDay() { return (this.d && this.d.compDay || 0) + 1; },
  async claimComp() {
    if (!this.compAvailable()) return false;
    const day = this.compNextDay(), key = 'comp_d' + day, today = FB.dayIdx();
    const reward = (COMP_DAYS[day - 1] && COMP_DAYS[day - 1].reward) || 0;
    if (this.server) {
      const pref = this.pref();
      try {
        this._compErr = '';
        const tr = FB.db.runTransaction(async (tx) => {
          const p = (await tx.get(pref)).data();
          const curDay = p.compDay || 0, curLast = p.compLast != null ? p.compLast : -1;
          if (curDay >= 7 || curLast >= today || p.claimed.includes(key)) return false;
          tx.update(pref, { claimed: [...p.claimed, key], coins: p.coins + reward, compDay: curDay + 1, compLast: today });
          return true;
        });
        const ok = await Promise.race([tr, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout: السيرفر مردش (النت ضعيف؟)')), 20000))]);
        await this.refresh().catch(() => {}); if (!ok) this._compErr = 'اتسلّمت قبل كده أو مش متاحة النهارده'; return ok;
      } catch (e) { this._compErr = ((e && (e.code || '')) + ' ' + ((e && e.message) || '')).trim().slice(0, 120); return false; }
    }
    this.d.claimed.push(key); this.d.coins += reward; this.d.compDay = day; this.d.compLast = today; this.save(); return true;
  },
  /* شاشة الاستلام: شعاع دوّار + هدية بتنفجر + عدّاد فلوس بيطلع + مطر عملات + 7 نقط تقدّم + نغمة */
  compCelebrate(el, day, reward) {
    if (!document.getElementById('compFxCss')) {
      const st = document.createElement('style'); st.id = 'compFxCss';
      st.textContent = '@keyframes cfRays{to{transform:translate(-50%,-50%) rotate(360deg)}}@keyframes cfPop{0%{transform:scale(0) rotate(-25deg)}55%{transform:scale(1.35) rotate(8deg)}100%{transform:scale(1) rotate(0)}}'
        + '@keyframes cfFall{0%{transform:translateY(-12vh) rotate(0);opacity:1}100%{transform:translateY(112vh) rotate(720deg);opacity:.9}}@keyframes cfUp{0%{opacity:0;transform:translateY(24px) scale(.8)}100%{opacity:1;transform:none}}'
        + '@keyframes cfGlow{0%,100%{text-shadow:0 0 18px #ffb300,0 0 42px #ff8a00}50%{text-shadow:0 0 30px #ffe066,0 0 70px #ffb300}}@keyframes cfDot{0%{transform:scale(0)}70%{transform:scale(1.5)}100%{transform:scale(1)}}';
      document.head.appendChild(st);
    }
    let coins = ''; for (let i = 0; i < 46; i++) coins += '<i style="position:absolute;top:0;left:' + (Math.random() * 100).toFixed(1) + '%;font-style:normal;font-size:' + (18 + Math.random() * 26).toFixed(0) + 'px;animation:cfFall ' + (1.8 + Math.random() * 2.2).toFixed(2) + 's linear ' + (Math.random() * 1.6).toFixed(2) + 's both">🪙</i>';
    let dots = ''; for (let i = 1; i <= 7; i++) dots += '<span style="width:15px;height:15px;border-radius:50%;display:inline-block;margin:0 4px;background:' + (i <= day ? '#ffd35c;box-shadow:0 0 10px #ffb300;animation:cfDot .5s ease ' + (0.9 + i * 0.07).toFixed(2) + 's both' : 'rgba(255,255,255,.2)') + '"></span>';
    el.style.background = 'radial-gradient(circle at 50% 45%,rgba(90,52,0,.92),rgba(8,5,0,.96) 70%)';
    el.innerHTML = '<div style="position:absolute;left:50%;top:44%;width:150vmax;height:150vmax;transform:translate(-50%,-50%);animation:cfRays 14s linear infinite;opacity:.35;background:repeating-conic-gradient(from 0deg,#ffd35c 0 6deg,transparent 6deg 18deg);-webkit-mask-image:radial-gradient(circle,#000 0,transparent 55%);mask-image:radial-gradient(circle,#000 0,transparent 55%);pointer-events:none"></div>'
      + '<div style="position:absolute;inset:0;overflow:hidden;pointer-events:none">' + coins + '</div>'
      + '<div style="position:relative;max-width:440px;width:100%">'
      + '<div style="font-size:92px;animation:cfPop .8s cubic-bezier(.2,1.4,.4,1) both">🎁</div>'
      + '<div style="font-size:19px;color:#ffe9a8;margin-top:4px;animation:cfUp .5s ease .5s both">مبروك! استلمت مكافأة اليوم ' + day + '</div>'
      + '<div id="cfNum" style="font-size:68px;font-weight:900;color:#ffd35c;margin:6px 0;animation:cfGlow 1.6s ease-in-out infinite,cfUp .5s ease .6s both;direction:ltr">+0</div>'
      + '<div style="font-size:30px;animation:cfUp .5s ease .7s both">🪙🪙🪙</div>'
      + '<div style="margin:16px 0 6px;animation:cfUp .5s ease .8s both">' + dots + '</div>'
      + '<div style="font-size:15px;color:#d8c58a;animation:cfUp .5s ease .9s both">' + (day < 7 ? 'ارجع بكرة تستلم اليوم ' + (day + 1) + ' من 7' : 'خلّصت الـ7 أيام كلها 👑') + '</div>'
      + '<button id="cfOk" style="margin-top:20px;padding:14px 46px;border:0;border-radius:16px;background:linear-gradient(#ffe066,#ffb300);color:#1a1208;font:800 20px inherit;cursor:pointer;box-shadow:0 6px 26px rgba(255,179,0,.55);animation:cfUp .5s ease 1.1s both">تمام 👌</button></div>';
    document.getElementById('cfOk').onclick = () => { delete el.dataset.busy; el.remove(); };
    const num = document.getElementById('cfNum'), t0 = performance.now(), dur = 1500;
    const tick = (t) => { if (!document.body.contains(num)) return; const p = Math.min(1, Math.max(0, (t - t0 - 600) / dur)), e = 1 - Math.pow(1 - p, 3); num.textContent = '+' + Math.round(reward * e); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    try { if (navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 140]); } catch (e) { /* */ }
    try {
      const C = (window.Sound && Sound.ctx) || new (window.AudioContext || window.webkitAudioContext)(); if (C.state === 'suspended') C.resume();
      [523, 659, 784, 1047, 1319].forEach((f, i) => { const o = C.createOscillator(), g = C.createGain(); o.type = 'triangle'; o.frequency.value = f; const s = C.currentTime + 0.5 + i * 0.09; g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.18, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.45); o.connect(g); g.connect(C.destination); o.start(s); o.stop(s + 0.5); });
    } catch (e) { /* no audio */ }
  },
  /* يعرض/يخفي كارت الحملة؛ بيتنادى بعد ما يجهز الحساب والكتالوج، وبعد أي استلام */
  compBox() {
    let el = document.getElementById('compBox');
    if (!this.compAvailable()) { if (el && !el.dataset.busy) el.remove(); return; }
    // لو اللاعب دوس "لاحقًا" النهاردة، منزعجوش بيها تاني كل مرة يفتح فيها اللعبة في نفس اليوم؛ هتظهر تاني بكرة أو لو جه يفتح
    // شاشة الحساب بنفسه. بتتخزن بتاريخ اليوم الحقيقي (FB.dayIdx) مش بس "عدم استلام" عشان ميفضلش متأجل أكتر من يوم.
    try { if (localStorage.getItem('qs-compSkipDay') === String(FB.dayIdx())) { if (el) el.remove(); return; } } catch (e) { /* no storage */ }
    const g = (Settings && Settings.remote) || {}, day = this.compNextDay(), reward = (COMP_DAYS[day - 1] && COMP_DAYS[day - 1].reward) || 0;
    const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    if (!el) {
      el = document.createElement('div'); el.id = 'compBox';
      el.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(10,8,6,.78);display:grid;place-items:center;text-align:center;color:#fff;padding:24px;direction:rtl;font-family:inherit';
      document.body.appendChild(el);
    }
    el.innerHTML = '<div style="max-width:420px;width:100%;background:#201a12;border:.3vh solid #ffd35c;border-radius:18px;padding:28px 22px">'
      + '<div style="font-size:52px">🎁</div><h2 style="margin:10px 0;color:#ffd35c">' + esc(g.compTitle || 'حملة تعويض') + '</h2>'
      + '<p style="font-size:20px;margin:6px 0">اليوم ' + day + ' من 7</p>'
      + '<p style="font-size:26px;margin:10px 0;font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px">' + reward + ' ' + U.coinHTML(reward) + '</p>'
      + '<div style="display:flex;gap:10px;justify-content:center;margin-top:14px;flex-wrap:wrap">'
      + '<button id="compClaimBtn" style="padding:14px 30px;border:0;border-radius:14px;background:#ffd35c;color:#1a1208;font:700 19px inherit;cursor:pointer">استلم المكافأة</button>'
      + '<button id="compSkipBtn" style="padding:14px 22px;border:.2vh solid rgba(255,255,255,.4);border-radius:14px;background:transparent;color:#ddd;font:600 16px inherit;cursor:pointer">لاحقًا</button></div></div>';
    // الهدية مش إجبارية: زرار "لاحقًا" بيقفل الكارت من غير ما يستلم حاجة، ومش هيظهر تاني إلا بكرة.
    document.getElementById('compSkipBtn').onclick = () => { el.remove(); try { localStorage.setItem('qs-compSkipDay', String(FB.dayIdx())); } catch (e) { /* no storage */ } };
    document.getElementById('compClaimBtn').onclick = async (ev) => {
      ev.target.disabled = true; ev.target.textContent = 'جاري...'; el.dataset.busy = '1';
      const ok = await this.claimComp(); if (!ok) delete el.dataset.busy;
      if (ok) { this.compCelebrate(el, day, reward); } else {
        ev.target.disabled = false; ev.target.textContent = 'استلم المكافأة';
        let er = document.getElementById('compErr'); if (!er) { er = document.createElement('div'); er.id = 'compErr'; er.style.cssText = 'margin-top:12px;color:#ff9a9a;font:600 14px inherit;direction:ltr;word-break:break-word'; ev.target.parentNode.appendChild(er); }
        er.textContent = 'مقدرتش أسلّمها: ' + (this._compErr || 'سبب غير معروف');
      }
    };
  }
};
