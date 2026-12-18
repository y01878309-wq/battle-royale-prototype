'use strict';
/* Boot, render loop, cameras and glue between the game logic, the 3D world, sound and the HUD. */
(function () {
  const ui = new UI();
  let renderer, scene, camera, track, route, sky, world, stations, train, game, type, line, crowd, traffic, weather, net = null, online = false, tiltBound = false, tiltN = 0, cineT = 0, atcAct = false, tilt0 = null;
  let started = false, paused = false, camIdx = 0, last = 0, sideS = -1e9, lastBoard = -1, baseFov = 62, sideLat = 13, sideSnap = false, sidePos = null;
  const cam = { yaw: 0, pitch: 0, zoom: 1 };
  let mosqueSts = [];
  const occRay = new THREE.Raycaster(), occDir = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), tgt = new THREE.Vector3(), want = new THREE.Vector3(), eq = new THREE.Quaternion(), oq = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');

  /* Fire + smoke at the loco once it derails, so the crash actually looks like one before the workshop prompt comes up. */
  const derailFX = {
    active: false, parts: [], group: null, tex: {}, t: 0,
    mkTex(kind) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      if (kind === 'fire') { r.addColorStop(0, 'rgba(255,240,180,.95)'); r.addColorStop(.35, 'rgba(255,140,30,.85)'); r.addColorStop(.7, 'rgba(200,40,10,.35)'); r.addColorStop(1, 'rgba(200,40,10,0)'); }
      else { r.addColorStop(0, 'rgba(90,90,90,.55)'); r.addColorStop(.6, 'rgba(55,55,55,.35)'); r.addColorStop(1, 'rgba(55,55,55,0)'); }
      g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
    },
    start() { this.active = true; if (!this.group) { this.group = new THREE.Group(); scene.add(this.group); this.tex.fire = this.mkTex('fire'); this.tex.smoke = this.mkTex('smoke'); } },
    stop() { this.active = false; },
    spawn(kind) {
      const mat = new THREE.SpriteMaterial({ map: this.tex[kind], transparent: true, depthWrite: false, blending: kind === 'fire' ? THREE.AdditiveBlending : THREE.NormalBlending });
      const s = new THREE.Sprite(mat), b = train.loco.body; b.getWorldPosition(v4); b.getWorldDirection(this.fw || (this.fw = new THREE.Vector3()));
      const along = (Math.random() - 0.5) * 16;   // flames and smoke spread along the whole locomotive, not one dot at its centre
      s.position.set(v4.x + this.fw.x * along + (Math.random() - 0.5) * 3, v4.y + (kind === 'fire' ? 0.8 : 1.8) + Math.random() * 1.6, v4.z + this.fw.z * along + (Math.random() - 0.5) * 3);
      const sc = kind === 'fire' ? 2.6 + Math.random() * 2.6 : 3.5 + Math.random() * 3.5; s.scale.set(sc, sc, 1); s.renderOrder = 20;
      s.userData = { life: 0, max: kind === 'fire' ? 0.8 + Math.random() * 0.6 : 3 + Math.random() * 2, vy: kind === 'fire' ? 1.8 + Math.random() * 1.4 : 2 + Math.random() * 1.5, sc, kind };
      this.group.add(s); this.parts.push(s);
    },
    update(dt) {
      if (!this.group) return;
      if (this.active) { this.t += dt; while (this.t > 0.05) { this.t -= 0.05; this.spawn('fire'); this.spawn('fire'); if (Math.random() < 0.6) this.spawn('smoke'); } }
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const s = this.parts[i], u = s.userData; u.life += dt; const k = u.life / u.max;
        s.position.y += u.vy * dt; s.material.opacity = Math.max(0, (u.kind === 'fire' ? 1 : 0.6) * (1 - k));
        const grow = u.sc * (1 + k * (u.kind === 'fire' ? 0.3 : 1.1)); s.scale.set(grow, grow, 1);
        if (k >= 1) { this.group.remove(s); s.material.dispose(); this.parts.splice(i, 1); }
      }
    }
  };

  /* Wallet view over the player's account (js/account.js) */
  const wallet = { load() { return Account.d || { coins: 0, owned: [] }; }, owns(t) { return Account.d ? Account.owns(t) : isFree(t); } };
  function refreshMenu() {
    const e = ui.el, x = TRAIN_TYPES.find((y) => y.id === e.optTrain.value), w = wallet.load();
    [...e.optTrain.options].forEach((o) => { const t = TRAIN_TYPES.find((y) => y.id === o.value); o.textContent = t.name + (wallet.owns(t) ? '' : ' 🔒 ' + priceTag(t)); });
    e.trainDesc.textContent = `${x.desc} السرعة القصوى ${x.vmax} كم/س. رصيدك: ${w.coins} جنيه لعبة · ${w.gems || 0} ماسة.` + (wallet.owns(x) ? '' : ` القطر ده مقفول، سعره ${priceTag(x)}${x.gems ? ' (بالشحن فقط)' : ''}. الشراء من المتجر.`);
    e.startBtn.textContent = wallet.owns(x) ? 'ابدأ الرحلة' : '🔒 اشتريه من المتجر';
  }

  /* The game is played in landscape: ask for fullscreen and lock the orientation (works on Android after a tap). */
  function goLandscape() { try { const d = document.documentElement; (d.requestFullscreen ? d.requestFullscreen() : Promise.resolve()).catch(() => {}).then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }); } catch (err) { /* not supported */ } }
  /* The first tap or key press anywhere wakes the sound engine (browsers refuse sound before that) and asks for fullscreen + landscape. */
  function firstTouch() {
    Sound.unlock();
    if (!firstTouch.done) { firstTouch.done = true; goLandscape(); }
  }
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach((ev) => window.addEventListener(ev, firstTouch, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Sound.ctx && !paused) Sound.ctx.resume().catch(() => {}); });

  /* The game needs the internet: this blocking screen shows until the connection to the server works, and again if it drops. */
  const Gate = {
    el: null, busy: false,
    show(msg) {
      if (!this.el) {
        const d = document.createElement('div'); d.id = 'netgate';
        d.innerHTML = '<div class="ng-card"><div class="ng-ic">📡</div><h2>محتاج إنترنت</h2><p id="ngMsg"></p><button id="ngRetry" class="primary" type="button">جرّب تاني</button></div>';
        document.body.appendChild(d); this.el = d; d.querySelector('#ngRetry').onclick = () => this.retry();
      }
      this.el.hidden = false; this.el.querySelector('#ngMsg').textContent = msg || 'اللعبة مش بتفتح من غير إنترنت. وصّل النت وبعدين دوس «جرّب تاني».';
      if (started && !paused) togglePause();
    },
    hide() { if (this.el) this.el.hidden = true; },
    async retry() {
      if (this.busy) return; this.busy = true; const b = this.el.querySelector('#ngRetry'); b.disabled = true; b.textContent = 'بحاول…';
      let ok = false; try { FB._p = null; ok = navigator.onLine !== false && await FB.init(); } catch (e) { ok = false; }
      b.disabled = false; b.textContent = 'جرّب تاني'; this.busy = false;
      if (ok) { this.hide(); if (!started) location.reload(); } else this.show('لسه مفيش اتصال بالسيرفر. اتأكد من النت وجرّب تاني.');
    },
    check() { return navigator.onLine !== false && FB.ok; }
  };
  window.addEventListener('offline', () => { if (started && online) Gate.show('النت اتقطع. سباق الأونلاين بيقف لحد ما يرجع.'); });
  window.addEventListener('online', () => { if (Gate.el && !Gate.el.hidden) Gate.retry(); });

  /* ---- private "play with friends" rooms: a 4-digit code, the same Firebase Realtime Database that public online play
     already uses (see net.js), just keyed by the code instead of the line id. A small lobby (its own DB node, separate
     from the per-player race state Online writes) holds who's joined and the host's line choice while everyone waits,
     then the host's "ابدأ" fans out a start signal every client in the lobby is listening for. ---- */
  const Lobby = {
    el: null, code: '', host: false, started: false, memberRef: null, metaRef: null, pendingRoom: null,
    build() {
      if (this.el) return this.el;
      const d = document.createElement('div'); d.id = 'lobbyBox';
      d.style.cssText = 'position:fixed;inset:0;z-index:410;overflow-y:auto;-webkit-overflow-scrolling:touch;box-sizing:border-box;display:grid;place-items:center;padding:16px;'
        + 'background:radial-gradient(90% 55% at 50% 0%,rgba(200,16,46,.16),transparent 62%),linear-gradient(180deg,rgba(8,11,15,.97),rgba(6,8,12,.99))';
      d.innerHTML = '<div id="lbIn">'
        + '<div class="u-card" style="display:grid;gap:8px;justify-items:center;width:100%">'
        + '<h2>غرفة الأصحاب</h2>'
        + '<p id="lbCode"></p>'
        + '<p id="lbHint"></p>'
        + '<button id="lbStart" class="primary" type="button" hidden>▶ ابدأ الرحلة للجميع</button>'
        + '</div>'
        + '<div id="lbList"></div>'
        + '<button id="lbShare" type="button">ابعت الكود لصاحبك</button>'
        + '<button id="lbVoice" type="button">شغّل المايك (تكلم صحابك)</button>'
        + '<button id="lbLeave" type="button">خروج</button></div>';
      document.body.appendChild(d); this.el = d;
      d.querySelector('#lbStart').onclick = () => this.triggerStart();
      d.querySelector('#lbVoice').onclick = () => voiceTap();
      d.querySelector('#lbShare').onclick = () => { const msg = 'تعالى نلعب قطارات مصر مع بعض! ادخل اللعبة واكتب كود الغرفة: ' + this.code + '  https://egypt-trains.vercel.app';
        try { if (navigator.clipboard) navigator.clipboard.writeText(msg).catch(() => {}); } catch (e) { /* */ }
        if (navigator.share) { navigator.share({ text: msg }).catch(() => {}); return; }
        /* A hidden frame opens WhatsApp without navigating the game page away (location.href / window.open used to reload the game on return). */
        try { const f = document.createElement('iframe'); f.style.display = 'none'; f.src = 'whatsapp://send?text=' + encodeURIComponent(msg); document.body.appendChild(f); setTimeout(() => f.remove(), 4000); } catch (e) { /* */ }
        ui.toast('📋 الرسالة اتنسخت. لو الواتساب معفتحش، الصقها عند صاحبك', 'good', 4500); };
      d.querySelector('#lbLeave').onclick = () => { this.leave(); ui.el.menu.hidden = false; };
      return d;
    },
    code4() { return String(1000 + Math.floor(Math.random() * 9000)); },
    async create(pname, lineId, trainId) {
      if (!FB.ok || !FB.rt) { ui.toast('محتاج إنترنت عشان تعمل غرفة', 'bad', 3000); return false; }
      const rt = FB.rt, SV = firebase.database.ServerValue;
      let code = '';
      for (let i = 0; i < 6; i++) {
        const c = this.code4(), snap = await rt.ref('lobbies/' + c + '/meta').once('value');
        if (!snap.exists()) { code = c; break; }
      }
      if (!code) { ui.toast('مقدرتش ألاقي كود فاضي، جرّب تاني', 'bad', 3000); return false; }
      this.code = code; this.host = true; this.started = false;
      this.metaRef = rt.ref('lobbies/' + code + '/meta');
      this.memberRef = rt.ref('lobbies/' + code + '/members/' + FB.uid);
      await this.metaRef.set({ hostUid: FB.uid, hostName: pname, line: lineId, train: trainId, start: 0, at: SV.TIMESTAMP });
      await this.memberRef.set({ name: pname, t: SV.TIMESTAMP }); this.memberRef.onDisconnect().remove();
      this.listen(); this.show(); return true;
    },
    async join(pname, code) {
      if (!FB.ok || !FB.rt) { ui.toast('محتاج إنترنت عشان تدخل غرفة', 'bad', 3000); return false; }
      if (!/^\d{4}$/.test(code)) { ui.toast('الكود 4 أرقام', 'bad', 2500); return false; }
      const rt = FB.rt, SV = firebase.database.ServerValue;
      const snap = await rt.ref('lobbies/' + code + '/meta').once('value');
      const meta = snap.val();
      if (!meta) { ui.toast('الكود ده مش موجود. اتأكد منه مع صاحبك', 'bad', 3500); return false; }
      if (meta.start || (meta.at && Date.now() - meta.at > 10800000)) { ui.toast('الغرفة دي خلصت. اطلب كود جديد', 'bad', 3500); return false; }
      this.code = code; this.host = false; this.started = false;
      this.metaRef = rt.ref('lobbies/' + code + '/meta');
      this.memberRef = rt.ref('lobbies/' + code + '/members/' + FB.uid);
      await this.memberRef.set({ name: pname, t: SV.TIMESTAMP }); this.memberRef.onDisconnect().remove();
      this.listen(); this.show(); return true;
    },
    listen() {
      /* If the connection drops (e.g. the app sits in WhatsApp for a while) the server wipes our member entry: put it back on reconnect. */
      try { if (this._cn) this._cn.off(); this._cn = firebase.database().ref('.info/connected'); let first = true;
        this._cn.on('value', (s) => { if (s.val() === true) { if (first) { first = false; return; } if (this.code && !this.started && this.memberRef) { const nm = (Account.d && Account.d.name) || 'سواق'; this.memberRef.set({ name: nm, t: firebase.database.ServerValue.TIMESTAMP }).catch(() => {}); this.memberRef.onDisconnect().remove(); } } }); } catch (e) { /* */ }
      this.metaRef.on('value', (snap) => {
        const v = snap.val(); if (!v) return;
        const hint = this.el && this.el.querySelector('#lbHint'); if (hint) hint.textContent = (this.host ? 'الكود اتعمل لوحده. ابعته لصاحبك وهو يكتبه في «ادخل بالكود». ابدأ لما يظهر اسمه تحت' : 'الخط: ' + ((LINES.find((l) => l.id === v.line) || {}).name || v.line)) ;
        if (v.start && !this.started) { this.started = true; this.onStart(v); }
      });
      firebase.database().ref('lobbies/' + this.code + '/members').on('value', (snap) => {
        const v = snap.val() || {}, names = Object.values(v).map((p) => p && p.name).filter(Boolean);
        const box = this.el && this.el.querySelector('#lbList'); if (box) box.innerHTML = names.length ? names.map((n) => '👤 ' + n.replace(/[&<>]/g, '')).join('<br>') : 'في انتظار اللاعبين…';
      });
    },
    show() {
      this.build(); ui.el.menu.hidden = true; this.el.hidden = false;
      this.el.querySelector('#lbCode').textContent = this.code;
      this.el.querySelector('#lbStart').hidden = !this.host;
    },
    triggerStart() { if (this.metaRef) this.metaRef.update({ start: firebase.database.ServerValue.TIMESTAMP }); },
    /* Fires for every member of the lobby (host included) once the host's start signal lands: hide the lobby, lock the
       line to the host's choice (so every device builds the same track), and hand off to the normal trip start. */
    onStart(meta) {
      try { if (this.memberRef) this.memberRef.remove(); } catch (e) { /* */ }
      if (this.el) this.el.hidden = true;
      this.pendingRoom = 'code-' + this.code;
      const e = ui.el; e.optOnline.value = '1'; if (meta.line && LINES.some((l) => l.id === meta.line)) { if (window.ensureKindHook) window.ensureKindHook(meta.line); e.optLine.value = meta.line; }
      startGame();
    },
    leave() {
      try { Voice.stop(); } catch (e) { /* */ }
      try { if (this._cn) this._cn.off(); } catch (e) { /* */ }
      try { if (this.memberRef) { this.memberRef.off(); this.memberRef.remove(); } if (this.metaRef) { this.metaRef.off(); if (this.host) this.metaRef.remove(); } firebase.database().ref('lobbies/' + this.code + '/members').off(); } catch (e) { /* */ }
      this.code = ''; this.host = false; this.started = false; if (this.el) this.el.hidden = true;
    }
  };

  /* ---- junctions: the siding branches off before a station gap's crossing; the driver decides with the «تحويلة» button ---- */
  let jwant = null, jbtn = null;
  function planJunctions() {
    track.junctions = []; jwant = null; const L = track.L, sts = route.stations, cr = route.crossings || []; let made = 0;
    for (let i = 0; i + 1 < sts.length && made < 3; i++) {
      const a = sts[i].s + sts[i].pl / 2, b = sts[i + 1].s - sts[i + 1].pl / 2, g = b - a;
      if (g < 2200 || (made && i % 2)) continue;
      const s0 = a + g * 0.12 + 150, len = Math.min(620, g * 0.28);
      if (cr.some((c) => c > s0 - 80 && c < s0 + len + 80)) continue;
      track.addJunction(scene, s0, len); made++;
    }
    if (!jbtn) {
      jbtn = document.createElement('button'); jbtn.id = 'jbtn'; jbtn.type = 'button'; jbtn.hidden = true; document.body.appendChild(jbtn);
      const tog = (ev) => { ev && ev.preventDefault(); toggleJunction(); };
      jbtn.addEventListener('click', tog); window.addEventListener('keydown', (ev) => { if (ev.code === 'KeyJ' && started) toggleJunction(); });
    }
  }
  function toggleJunction() {
    if (!started || !track || !game) return;
    const ah = track.junctionAhead(game.s, 900);
    if (!ah && !jwant) return;
    if (jwant) { jwant = null; ui.toast('هتكمل على السكة الأساسية', '', 1800); } else { jwant = ah.j; ui.toast('هتدخل السكة الفرعية. السرعة جوّه التحويلة 45 كم/س', 'good', 2600); }
  }
  /* Speed limit through the siding (and the approach to it) when the driver chose to take it. */
  function junctionLimit(s, base) {
    const j = (train && train.divJ) || jwant; if (!j) return base;
    const rel = track.wrap(s - (j.s0 - 150)); return rel < j.len + 170 + 20 ? Math.min(base, 45) : base;
  }
  function updateJunction() {
    if (!track.junctions || !track.junctions.length) return;
    const L = track.L, sh = game.s;
    if (jwant && !train.divJ) { const rel = track.wrap(sh - jwant.s0); if (rel < 40) { train.divJ = jwant; } else if (rel < L / 2) jwant = null; }
    if (train.divJ) { const rel = track.wrap(sh - train.divJ.s0); if (rel > train.divJ.len + train.length + 20 && rel < L / 2) { train.divJ = null; jwant = null; } }
    const ah = !train.divJ && track.junctionAhead(sh, 700);
    if (ah) { jbtn.hidden = false; jbtn.textContent = jwant ? '✔ داخل التحويلة · ' + Math.round(ah.dist) + ' م (دوس للإلغاء)' : '↗ تحويلة بعد ' + Math.round(ah.dist) + ' م · دوس عشان تدخل'; jbtn.classList.toggle('on', !!jwant); }
    else if (train.divJ) { jbtn.hidden = false; jbtn.textContent = '🛤️ على السكة الفرعية · 45 كم/س'; jbtn.classList.add('on'); }
    else jbtn.hidden = true;
  }



  /* Colourful start screen: one tap unlocks sound, goes fullscreen + landscape, then shows the main menu. */
  function splash(done) {
    const d = document.createElement('div'); d.id = 'splash';
    /* Start screen in the game's own identity: a station nameplate, the two rails, and one clear way in. */
    d.innerHTML = '<div class="u-rails"></div>'
      + '<div class="u-loco"><svg width="240" height="64" viewBox="0 0 240 64" fill="none" aria-hidden="true">'
      + '<rect x="0" y="44" width="240" height="3" fill="#f5ecd8" opacity=".18"/>'
      + '<rect x="118" y="8" width="96" height="30" rx="5" fill="#c8102e"/><rect x="118" y="26" width="96" height="12" fill="#f5ecd8"/>'
      + '<rect x="196" y="12" width="16" height="12" rx="2" fill="#141a20"/><circle cx="132" cy="44" r="6" fill="#0b0e12" stroke="#f5ecd8" stroke-opacity=".4"/>'
      + '<circle cx="200" cy="44" r="6" fill="#0b0e12" stroke="#f5ecd8" stroke-opacity=".4"/>'
      + '<rect x="14" y="16" width="88" height="26" rx="4" fill="#e6d9bd"/><rect x="14" y="16" width="88" height="7" fill="#c8102e"/>'
      + '<circle cx="30" cy="44" r="5" fill="#0b0e12" stroke="#f5ecd8" stroke-opacity=".4"/><circle cx="86" cy="44" r="5" fill="#0b0e12" stroke="#f5ecd8" stroke-opacity=".4"/>'
      + '</svg></div>'
      + '<div class="u-sp"><div class="u-plate"><b>قطارات مصر</b><small>QITARAT MISR</small></div>'
      + '<div class="u-tagline">سوّاق القطر على سكك حديد مصر</div>'
      + '<button class="u-go2" type="button">▶ ابدأ الرحلة</button>'
      + '<small class="u-hint">المس الشاشة للبدء</small></div>';
    document.body.appendChild(d);
    const go = () => { d.removeEventListener('click', go); Sound.unlock(); goLandscape(); try { Sound.chime(true); } catch (e) { /* */ } d.hidden = true; setTimeout(() => d.remove(), 300); done(); };
    d.addEventListener('click', go);
  }
  async function boot() {
    Commentary.init();
    const t = (id) => document.getElementById(id);
    if (!window.THREE) { t('loadMsg').textContent = 'تعذر تحميل مكتبة Three.js. اتأكد من الاتصال أو حط الملف في vendor/three.min.js'; return; }
    try { await Promise.race([Promise.all([document.fonts.load('800 40px Cairo'), document.fonts.load('600 20px Cairo'), document.fonts.load('700 40px "Reem Kufi"')]), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* fonts are optional */ }
    const e = ui.el;
    /* The start menu first asks "train or metro", and the line and train lists show only what belongs to that choice. */
    const METRO_TRAINS = new Set(['waratah', 'emuyellow', 'silver-emu']);
    const trainKind = (id) => (METRO_TRAINS.has(id) ? 'metro' : 'train'), lineKind = (l) => (l.cat === 'metro' ? 'metro' : 'train');
    let menuKind = 'train';
    const fillKind = (kind, line, train) => {
      menuKind = kind; const keepL = line || e.optLine.value, keepT = train || e.optTrain.value;
      e.optLine.innerHTML = LINES.filter((l) => lineKind(l) === kind && !l.stage).map((l) => `<option value="${l.id}">${l.name} (${l.stations.length} محطة)</option>`).join('');
      e.optTrain.innerHTML = TRAIN_TYPES.filter((x) => trainKind(x.id) === kind).map((x) => `<option value="${x.id}">${x.name}</option>`).join('');
      if ([...e.optLine.options].some((o) => o.value === keepL)) e.optLine.value = keepL;
      if (window.__tkEnds) window.__tkEnds();
      if ([...e.optTrain.options].some((o) => o.value === keepT)) e.optTrain.value = keepT;
      document.querySelectorAll('#kindSeg button').forEach((b) => b.classList.toggle('on', b.dataset.kind === kind));
      try { const s = JSON.parse(localStorage.getItem('qs-opts') || '{}'); s.kind = kind; localStorage.setItem('qs-opts', JSON.stringify(s)); } catch (err) { /* */ }
    };
    const ensureKind = (lineId, trainId) => { let k = menuKind; const l = lineId && LINES.find((x) => x.id === lineId); if (l) k = lineKind(l); else if (trainId) k = trainKind(trainId); if (k !== menuKind) fillKind(k, lineId, trainId); };
    window.ensureKindHook = (lineId) => ensureKind(lineId, null);
    { let k0 = 'train'; try { const s = JSON.parse(localStorage.getItem('qs-opts') || '{}'), l = LINES.find((x) => x.id === s.line); k0 = l ? lineKind(l) : (s.kind || 'train'); } catch (err) { /* */ } fillKind(k0); }
    document.querySelectorAll('#kindSeg button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.kind === menuKind) return; fillKind(b.dataset.kind); refreshMenu(); }));
    const showDesc = () => refreshMenu();
    const netToggle = () => {
      document.querySelectorAll('.net-only').forEach((el) => { el.hidden = e.optOnline.value !== '1'; }); const friends = e.optOnline.value === '1' && e.optRoomMode.value === 'private'; e.roomRow.hidden = !friends;
      const mode = e.optOnline.value !== '1' ? 'solo' : friends ? 'friends' : 'public';
      document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
      const sb = document.getElementById('startBtn'); if (sb) sb.hidden = friends;   // with friends the room button below starts everything
    };
    document.querySelectorAll('#modeSeg button').forEach((b) => b.addEventListener('click', () => { const m = b.dataset.mode; e.optOnline.value = m === 'solo' ? '0' : '1'; e.optRoomMode.value = m === 'friends' ? 'private' : 'public'; netToggle(); }));
    e.optOnline.addEventListener('change', netToggle); e.optRoomMode.addEventListener('change', netToggle);
    e.roomCreateBtn.addEventListener('click', async () => {
      const pname = (Account.d && Account.d.name) || (e.optName.value || '').trim() || 'سواق'; e.roomCreateBtn.disabled = true;
      try { await Lobby.create(pname, e.optLine.value, e.optTrain.value); } catch (err) { ui.toast('معرفتش أعمل الغرفة: ' + ((err && err.message) || 'خطأ').slice(0, 60), 'bad', 4500); }
      e.roomCreateBtn.disabled = false;
    });
    e.roomJoinBtn.addEventListener('click', async () => {
      // an Arabic keyboard's number row often types ٠١٢٣٤٥٦٧٨٩, which is a different character to the game's own 0-9 codes
      const pname = (Account.d && Account.d.name) || (e.optName.value || '').trim() || 'سواق', code = (e.roomCodeIn.value || '').trim().replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06F0));
      e.roomJoinBtn.disabled = true; try { await Lobby.join(pname, code); } catch (err) { ui.toast('معرفتش أدخل الغرفة: ' + ((err && err.message) || 'خطأ').slice(0, 60), 'bad', 4500); } e.roomJoinBtn.disabled = false;
    });
    try { const sv = JSON.parse(localStorage.getItem('qs-opts') || '{}'); if (sv.online) e.optOnline.value = sv.online; if (sv.name) e.optName.value = sv.name; } catch (err) { /* no storage */ }
    netToggle();
    // The ticket header: the two ends of the chosen line, so من and إلى are the biggest thing on the start sheet.
    const tkEnds = () => { const l = LINES.find((x) => x.id === e.optLine.value), f = document.getElementById('tkFrom'), t = document.getElementById('tkTo'); if (!l || !f || !t || !l.stations || !l.stations.length) return; f.textContent = l.stations[0][0]; t.textContent = l.stations[l.stations.length - 1][0]; };
    window.__tkEnds = tkEnds; e.optLine.addEventListener('change', tkEnds); setTimeout(tkEnds, 0);
    e.optTrain.addEventListener('change', showDesc);
    try { const s = JSON.parse(localStorage.getItem('qs-opts') || '{}'); for (const [k, el] of [['time', e.optTime], ['q', e.optQuality], ['line', e.optLine], ['train', e.optTrain]]) if (s[k] && [...el.options].some((o) => o.value === s[k])) el.value = s[k]; } catch (err) { /* no storage */ }
    showDesc();
    t('loading').hidden = true; Settings.apply();
    Menu.init(() => { refreshMenu(); if (!Hub.root.hidden) Hub.show(Hub.scr || 'home'); });
    Hub.init({
      trainId: () => e.optTrain.value,
      setTrain: (id) => { ensureKind(null, id); e.optTrain.value = id; refreshMenu(); try { const s = JSON.parse(localStorage.getItem('qs-opts') || '{}'); s.train = id; localStorage.setItem('qs-opts', JSON.stringify(s)); } catch (err) { /* */ } },
      setKind: (k) => fillKind(k === 'metro' ? 'metro' : 'train'),
      toast: (msg) => ui.toast(msg, 'bad', 3500),
      /* A stage from the notebook: a slice of a real line, always solo, straight into the game. */
      stage: (lv, trainId) => {
        if (!lv) return;
        if (!LINES.some((l) => l.id === lv.id)) LINES.push(lv);
        if (trainId) ensureKind(null, trainId);
        if (![...e.optLine.options].some((o) => o.value === lv.id)) e.optLine.insertAdjacentHTML('beforeend', '<option value="' + lv.id + '">' + lv.name + '</option>');
        e.optLine.value = lv.id;
        if (trainId && [...e.optTrain.options].some((o) => o.value === trainId)) e.optTrain.value = trainId;
        e.optOnline.value = '0'; e.optRoomMode.value = 'public'; netToggle();
        refreshMenu(); e.menu.hidden = true; Hub.hide();
        startGame();
      },
      setup: (online, pre) => { if (window.Levels) Levels.st = null; e.optOnline.value = online ? '1' : '0'; netToggle(); if (pre) ensureKind(pre.line, pre.train); if (pre && pre.line && LINES.some((l) => l.id === pre.line)) e.optLine.value = pre.line; if (pre && pre.train && [...e.optTrain.options].some((o) => o.value === pre.train)) e.optTrain.value = pre.train; if (Settings.d.autoDN) e.optTime.value = 'auto'; refreshMenu(); e.menu.hidden = false; }
    });
    t('setupBack').onclick = () => { e.menu.hidden = true; };
    t('pResume').onclick = () => { if (paused) togglePause(); };
    t('pSettings').onclick = () => SetUI.open();
    t('pLeave').onclick = (ev) => { const b = ev.currentTarget; if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'متأكد؟ دوس تاني عشان تنزل'; return; } location.reload(); };
    t('pCine').onclick = () => { Settings.set('cine', !Settings.d.cine); pauseLabels(); };
    t('pAtc').onclick = () => { Settings.set('atc', !Settings.d.atc); pauseLabels(); };
    t('homeBtn').onclick = () => location.reload();
    Account.stashReferral();
    const hasAcct = await Account.init();
    await Account.applyCatalog();
    // the admin may have hidden the train the player had last selected, or added a custom one after the dropdown was first
    // built: rebuild it from the (now final) TRAIN_TYPES list and fall back to the first train if the old choice is gone
    { const keep = e.optTrain.value; e.optTrain.innerHTML = TRAIN_TYPES.filter((x) => trainKind(x.id) === menuKind).map((x) => `<option value="${x.id}">${x.name}</option>`).join('');
      e.optTrain.value = keep; if (e.optTrain.value !== keep && e.optTrain.options[0]) e.optTrain.value = e.optTrain.options[0].value; }
    refreshMenu(); Hub.show('home');
    try { Account.compBox(); } catch (e) { /* */ }
    splash(() => {
      let pn = ''; try { pn = localStorage.getItem('qs-pname') || ''; } catch (e) { /* */ }
      /* A stage picked in the notebook goes straight into the game, before anything asks for a name again. */
      let intoStage = false;
      try {
        const pend = localStorage.getItem('qs-stage');
        if (pend && typeof Levels !== 'undefined') {
          const st = Levels.byId(pend), named = pn || (Account.d && !Account.d.guest && Account.d.name);
          if (st && named) { localStorage.removeItem('qs-stage'); intoStage = Levels.begin(st); }
        }
      } catch (e) { /* */ }
      if (!intoStage) {
        try { localStorage.removeItem('qs-stage'); } catch (e) { /* no stage left waiting for a name */ }
        if (!pn && !(Account.d && !Account.d.guest && Account.d.name)) Menu.firstName(!hasAcct);
        else if (!hasAcct) Menu.askName();
        try { Account.compBox(); } catch (e) { /* */ }
      }
    });
    e.optTrain.addEventListener('change', () => { try { const s = JSON.parse(localStorage.getItem('qs-opts') || '{}'); s.train = e.optTrain.value; localStorage.setItem('qs-opts', JSON.stringify(s)); } catch (err) { /* */ } });
    ui.on({
      start: startGame, restart: restart, camera: (i) => cycleCamera(i), paxCam: () => togglePaxCam(), resetCam: () => resetCam(), pause: togglePause, autoPause: () => { if (started && !paused) togglePause(); },
      mute: () => { Sound.setMuted(!Sound.muted); ui.setMuteLabel(Sound.muted); },
      cabLight: (v) => { Settings.d.cabLight = v; if (Settings.save) Settings.save(); train.setCabLight(v); },
      doors: () => { if (game && game.toggleDoors()) ui.toast(game.doorWant ? 'فتح الأبواب' : 'قفل الأبواب', '', 1200); else ui.toast('الأبواب بتتفتح وانت واقف في المحطة بس', '', 1800); },
      radio: () => radioToggle(),
      chat: () => radioOpen(),
      voice: () => voiceTap(),
      reverse: () => {   // the reverser dial: أمام ← محايد ← خلف (tap steps through neutral, like the real lever)
        if (!game) return; const cur = game.gear || 'F', nx = cur === 'N' ? (game._lastG === 'F' ? 'R' : 'F') : 'N';
        if (!game.setGear(nx)) { ui.toast(nx === 'R' && game.phase !== 'running' ? 'الرجوع للخلف وانت ماشي بين المحطات بس، مش وانت في المحطة' : 'وقّف القطر تمامًا الأول وبعدين غيّر العكاس', 'bad', 2600); return; }
        if (cur !== 'N') game._lastG = cur; gearUi();
        ui.toast(nx === 'F' ? '▶ أمام' : nx === 'R' ? '⏪ خلف (سرعة بطيئة)' : '⏸ محايد (القطر مش بيسحب)', nx === 'N' ? '' : 'good', 2200);
      },
      voiceOff: () => voiceOff(),
      headlight: () => { lightsOn = !lightsOn; train.setHeadlights(lightsOn); ui.toast(lightsOn ? 'الكشاف اتولع' : 'الكشاف اتقفل', '', 1200); },
      comm: () => { ui.toast(Commentary.toggle() ? 'التعليق شغال' : 'التعليق مقفول', '', 1200); },
      horn: (on) => { Sound.horn(on); if (on && net && net.on) net.horn(); }
    });
  }

  async function startGame() {
    Sound.unlock(); goLandscape();
    const e = ui.el, S = Settings.d, quality = Settings.quality(), time = e.optTime.value === 'auto' ? Settings.autoTime() : e.optTime.value;
    line = LINES.find((l) => l.id === e.optLine.value); const baseType = TRAIN_TYPES.find((x) => x.id === e.optTrain.value); type = Settings.paintType(baseType);
    const wantOnline = e.optOnline.value === '1';
    if (wantOnline && !Gate.check()) { ui.toast('سباق الأونلاين محتاج إنترنت. وصّل النت وجرّب تاني', 'bad', 3500); return; }   // only the online race needs a connection
    const pname = (Account.d && Account.d.name) || (e.optName.value || '').trim() || 'سواق';
    online = wantOnline && FB.ok;
    try { localStorage.setItem('qs-opts', JSON.stringify({ time: e.optTime.value, q: quality, line: line.id, train: type.id, online: e.optOnline.value, name: pname })); } catch (err) { /* no storage */ }
    if (!wallet.owns(baseType)) { ui.toast('القطر ده مقفول. اشتريه من المتجر الأول', 'bad', 3000); Menu.shop(); return; }   // trains are bought in the store only
    Sound.setProfile(type.snd); Sound.init(); Sound.applyVolumes();
    Hub.killBg(); Hub.hide(); e.menu.hidden = true; e.loading.hidden = false; U.setProgress(0.02, 'جاري تجهيز السكة…');
    await U.tick();

    renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: S.detail >= 1, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Settings.pixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = S.shadows > 0; renderer.shadowMap.type = S.shadows >= 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;   // the soft (blurred) shadow filter is noticeably heavier on weak GPUs; only use it at the higher quality presets
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.3, 9000);
    window.addEventListener('resize', onResize); bindPointer(renderer.domElement);

    route = new Route(line, online ? Math.max(ONLINE_REF_LEN, Train.lengthOf(type)) : Train.lengthOf(type));   // online: everyone builds the same track
    NTRACKS = Math.max(2, Math.min(4, +S.tracks || 3)); track = new Track(route.Ltarget); route.bind(track);
    sky = new Sky(renderer, scene); sky.setShadowQuality(Settings.shadowQ()); sky.apply(time, S.reflect > 0);
    scene.fog.density *= Settings.fogMul(); weather = new Weather(scene, sky); weather.rebase(); weather.on = !!S.weather;
    track.buildMeshes(scene, quality); await U.tick();
    if (typeof Models !== 'undefined') await Models.preload(quality !== 'low' ? ['honda', 'signal', 'hiace', 'tuktuk', 'moped', 'palm3d', 'oak3d', 'maple3d', 'xbuck'] : ['honda', 'signal', 'tuktuk', 'moped', 'palm3d', 'oak3d', 'xbuck']);   // the small real models (tuk-tuk, moped, palms, signs) load even on Low graphics
    world = new World(scene, track, sky, quality, route); await world.build();
    U.setProgress(0.9, 'المحطات والقطر…'); await U.tick();
    stations = new Stations(scene, track, quality, route, type.vmax, type.brake); stations.build();
    planJunctions();
    if (typeof Models !== 'undefined') { const names = type.real ? [type.real.head].concat(type.real.mid) : [Models.pickFor(type)].filter(Boolean).concat((type.consist.indexOf('coach') >= 0 || type.consist.indexOf('old') >= 0 || type.consist.indexOf('talgo') >= 0) ? ['coach1'] : []).concat(type.consist.some((k) => ['tank','box','flat','cont'].includes(k)) ? ['wbox'] : []).concat(type.consist.some((k) => ['hopper','gond','tank'].includes(k)) ? ['whop'] : []); if (type.cab === 'wabtec') names.push('wabtec_cab'); if (names.length) await Models.preload(names); }
    if (typeof People !== 'undefined') await Promise.all([People.load('father'), People.load('police')]).catch(() => null);
    train = new Train(scene, track, quality, type); train.setCabLight(Settings.d.cabLight || 'off');
    try { const sid = localStorage.getItem('qs-cabsticker'), sk = sid && STICKERS.find((x) => x.id === sid); if (sk && Account.d && Account.owns(sk)) train.setCabSticker(sk.emoji); } catch (e) { /* */ }
    try { CabPhoto.toast = (m) => ui.toast(m, 'good', 3500); if (!CabPhoto._i) { CabPhoto._i = 1; CabPhoto.init(); } CabPhoto.apply(train); } catch (e) { console.error('CABPHOTO ' + e.message); }
    crowd = new Crowd(scene, track, quality, stations, train.length); crowd.prepare(0);
    traffic = new Traffic(scene, track, quality);
    lightsOn = time === 'sunset' || time === 'night' || time === 'overcast'; train.setHeadlights(lightsOn); train.setNight(time === 'night'); stations.setNight(time === 'night');
    const up = Account.upgradeFx(type.id), phys = { mass: (type.locoMass + type.vehMass * type.consist.length) * 1000, fmax: type.fmax * 1350 * up.power, power: type.power * 1.7e6 * up.power, brake: type.brake * 1.1 * up.brake, vmax: Math.round(type.vmax * 1.15 * up.vmax), tolerance: type.id.startsWith('cargo') || type.id === 'freight' ? 18 : 25, faultPer100km: Math.max(0, Math.min(5, (Settings.remote && Settings.remote.faultChance) || 0)) };
    mosqueSts = stations.list.filter((st) => { let h = 7; for (const ch of st.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; st.mosque = h % 3 === 0; return st.mosque; });
    mosqueSts.forEach((st) => world.scenery.addMosque(st.s + 35, 62, 0));
    game = new Game(track.L, stations.list, (s) => junctionLimit(s, stations.limitAt(s)), phys); gearUi();
    stations.list.forEach((_, i) => stations.setSignal(i, i === 0));
    try { Commentary.warm(stations.list.map((s) => s.name), [Commentary.trainNo(type, line)]); } catch (err) { /* voice pieces are optional */ }
    let netNote = wantOnline && !FB.ok ? 'اللعب أونلاين محتاج إنترنت. هلعب لوحدي دلوقتي' : '';
    if (online) {
      U.setProgress(0.95, 'بتتصل بالسيرفر…'); net = new Online(scene, track, game); net.onEvent = onNet;
      const joinArgs = { name: pname, line: line.id, type: type.id }; if (Lobby.pendingRoom) joinArgs.room = Lobby.pendingRoom;
      if (!(await net.connect(joinArgs))) { net.close(); net = null; try { Voice.stop(); } catch (e) { /* */ } netNote = 'مقدرتش أتصل. هلعب لوحدي'; }
      else netNote = Lobby.pendingRoom ? 'دخلت غرفة الأصحاب. اللي معاك بالكود هيظهروا قدامك' : 'دخلت الأونلاين. القطارات التانية على نفس الخط هتظهر قدامك';
    }
    Lobby.pendingRoom = null;
    renderer.compile(scene, camera);
    U.setProgress(1, 'جاهز');
    e.loading.hidden = true; e.hud.hidden = false; started = true;
    Account.setStatus('driving', { line: line.name, train: type.name });
    applyCamera(S.cam || 0); ui.setMuteLabel(Sound.muted); bindTilt();
    if (netNote) setTimeout(() => ui.toast(netNote, net ? 'good' : 'bad', 4500), 6200);
    ui.toast('اضغط W علشان تزود القوة، وابدأ الفرملة قبل علامة «قف» بـ 300 م', '', 5600);
    window.__game = { game, ui, track, train, stations, world, sky, renderer, scene, camera, route, cam, cams: () => camIdx }; Object.defineProperty(window.__game, 'crowd', { get: () => crowd });
    last = performance.now(); requestAnimationFrame(frame);
  }

  /* Tilt control: the phone's side-to-side tilt in landscape (gamma) sets the power, relative to how it was held at the start. */
  function bindTilt() {
    if (tiltBound) return; tiltBound = true; tilt0 = null;
    const on = (ev) => {
      if (Settings.d.ctl !== 'tilt' || paused || !started || ev.gamma == null) return;
      if (tilt0 === null) tilt0 = ev.gamma;
      const d = (ev.gamma - tilt0) * (Settings.d.invert ? -1 : 1), n = U.clamp(Math.round(d / (7 / Settings.d.sens)), 0, 8);
      if (n !== ui.input.notch) ui.setNotch(n);
    };
    try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then((r) => { if (r === 'granted') window.addEventListener('deviceorientation', on); }).catch(() => {}); else window.addEventListener('deviceorientation', on); } catch (err) { /* no sensor */ }
  }
  function pauseLabels() {
    const t = (id) => document.getElementById(id), S = Settings.d;
    t('pCine').textContent = 'لقطات سينما: ' + (S.cine ? 'شغالة' : 'مقفولة'); t('pAtc').textContent = 'حماية السرعة (ATC): ' + (S.atc ? 'شغال' : 'مقفول');
    t('pLeave').textContent = 'انزل من القطر (من غير مرتب)'; delete t('pLeave').dataset.sure;
  }

  function restart() {
    ui.el.result.hidden = true; train.divJ = null; jwant = null; game.reset(); orbit.psi = null; ui.input.notch = 0; ui.input.brakeHeld = false; ui.input.emergency = false;
    stations.list.forEach((st, i) => stations.setSignal(i, i === 0)); crowd.cur = -1; crowd.hideAll(); crowd.prepare(0);
    train.setDoors(0); sideS = -1e9; ui.last = {};
    ui.toast('رحلة جديدة. بالتوفيق!', '', 3000);
  }

  function onResize() { renderer.setSize(window.innerWidth, window.innerHeight); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); }
  /* Automatic performance rescue: if the device is still struggling after the resolution trick alone, turn shadows off by
     itself (the single heaviest setting) instead of leaving the player to hunt through the graphics menu, and remember it. */
  let autoQualityDone = false;
  function autoLowerQuality() {
    if (autoQualityDone || Settings.d.shadows <= 0) return; autoQualityDone = true;
    Settings.d.shadows = 0; Settings.save();
    renderer.shadowMap.enabled = false; if (sky) sky.setShadowQuality('low');
    ui.toast('الجهاز مش لاحق، قفلنا الظلال تلقائي عشان اللعبة تبقى أسرع. ترجعها من إعدادات الرسوميات لو حبيت', '', 5600);
  }
  function togglePause() { paused = !paused; ui.el.pause.hidden = !paused; if (paused) pauseLabels(); if (Sound.ctx) { paused ? Sound.ctx.suspend() : Sound.ctx.resume(); } last = performance.now(); }

  /* Controls inside the cab: click a button, drag the throttle lever, hold the brake lever. */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let cabDrag = null, lightsOn = false;
  const PHONE = [
    (n) => 'ألو، هنا ناظر المحطة. القطر ماشي كويس، والمحطة الجاية ' + n + '. الطريق مفتوح قدامك.',
    () => 'غرفة التحكم معاك. الإشارات مفتوحة قدامك. كمّل بحذر وخلّي عينك على السرعة.',
    () => 'مفتش الحركة بيسلّم عليك. الركاب مبسوطين بالرحلة، وربنا يسهّل عليك.',
    () => 'هنا ورشة الصيانة. القطر شغال تمام، ولو حصل أي عطل بلّغنا فوراً.'
  ]; let phoneN = 0;
  function phoneTalk() {
    const nx = (stations.list[Math.min(game.nextIdx, stations.list.length - 1)] || {}).name || '', text = PHONE[phoneN++ % PHONE.length](nx), box = document.getElementById('caption');
    try { Sound.init && Sound.init(); Sound.ring(); } catch (e) { /* */ }
    if (box) { box.textContent = '📞 ' + text; box.className = 'caption radio'; box.hidden = false; clearTimeout(phoneTalk.t); phoneTalk.t = setTimeout(() => { box.hidden = true; }, 9000); }
    setTimeout(() => { if (train && train.lux && train.lux.phone.lifted) Sound.speak(text); }, 1300);
  }
  function phoneHang() { try { Sound.stopSpeak(); } catch (e) { /* */ } const box = document.getElementById('caption'); if (box) box.hidden = true; }
  function cabPress(ev, down) {
    if (!down) { if (cabDrag && cabDrag.id === ev.pointerId) { const a = cabDrag.act; cabDrag = null; if (a === 'brake') ui.input.brakeHeld = false; else if (a === 'horn') ui.api.horn(false); return true; } return false; }
    if (CabPhoto.placing && train && CAMERAS[camIdx][0] === 'cab' && !paused) return CabPhoto.place(ev, ray, ndc, camera, train);
    if (!train || !train.cabHits || CAMERAS[camIdx][0] !== 'cab' || paused) return false;
    ndc.set(ev.clientX / window.innerWidth * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(train.cabHits, false)[0]; if (!hit) return false;
    const act = hit.object.userData.act;
    if (act === 'throttle') cabDrag = { id: ev.pointerId, act, y0: ev.clientY, n0: ui.input.notch };
    else if (act === 'brake') { cabDrag = { id: ev.pointerId, act }; ui.input.brakeHeld = true; }
    else if (act === 'horn') { cabDrag = { id: ev.pointerId, act }; ui.api.horn(true); }
    else if (act === 'door') ui.handlers.doors && ui.handlers.doors();
    else if (act === 'emerg') ui.api.emerg(!ui.input.emergency);
    else if (act === 'light') { lightsOn = !lightsOn; train.setHeadlights(lightsOn); }
    else if (act === 'phone' || act === 'handset') {   // the landline: pick up, talk to the next person, hang up
      const L = train.lux, up = L && L.phone.lifted;
      if (act === 'handset' && up) { L.togglePhone(false); phoneHang(); } else { L && L.togglePhone(true); phoneTalk(); }
    }
    return true;
  }

  /* Cameras: drag to look around or orbit, wheel / pinch to zoom, V to reset. */
  function bindPointer(el) {
    const ptr = new Map(); let pinch = 0;
    el.addEventListener('pointerdown', (ev) => {
      if (cabPress(ev, true)) { ev.preventDefault(); el.setPointerCapture(ev.pointerId); return; }
      ptr.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); el.setPointerCapture(ev.pointerId); pinch = 0; cam.held = true;
    });
    el.addEventListener('pointermove', (ev) => { if (cabDrag && cabDrag.id === ev.pointerId) { const n = U.clamp(cabDrag.n0 + Math.round((cabDrag.y0 - ev.clientY) / (16 / Settings.d.sens)), 0, 8); if (cabDrag.act === 'throttle') ui.setNotch(n); } });
    el.addEventListener('pointermove', (ev) => {
      const p = ptr.get(ev.pointerId); if (!p) return;
      const dx = ev.clientX - p.x, dy = ev.clientY - p.y; p.x = ev.clientX; p.y = ev.clientY;
      if (ptr.size === 2) {
        const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch && pinch > 0) zoomBy(pinch / Math.max(d, 1)); pinch = d; return;
      }
      // locked cameras: only the cab view can be glanced around (a little, and it springs back when the finger lifts); every other view stays put
      if (CAMERAS[camIdx][0] === 'inside' || CAMERAS[camIdx][0] === 'inside2') { cam.yaw = U.clamp(cam.yaw - dx * 0.004, -2.6, 2.6); cam.pitch = U.clamp(cam.pitch - dy * 0.003, -0.6, 0.5); } else if (CAMERAS[camIdx][0] === 'cab') { cam.yaw = U.clamp(cam.yaw - dx * 0.004, -0.9, 0.9); cam.pitch = U.clamp(cam.pitch - dy * 0.003, -0.4, 0.4); } else if (!(line && line.cat === 'metro')) { cam.yaw -= dx * 0.006; cam.pitch = U.clamp(cam.pitch + dy * 0.005, -0.12, 1.5); cam.free = true; }   // outside views: drag to look from any direction
    });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (ev) => { ptr.delete(ev.pointerId); pinch = 0; if (!ptr.size) cam.held = false; cabPress(ev, false); });
    el.addEventListener('wheel', (ev) => { ev.preventDefault(); zoomBy(ev.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    el.addEventListener('dblclick', resetCam);
  }

  function zoomBy(f) { const k = CAMERAS[camIdx][0]; if (k === 'cab' || k === 'inside' || k === 'inside2') { cam.zoom = U.clamp(cam.zoom / f, 0.6, 2.2); return; } if (line && line.cat === 'metro') return; cam.zoom = U.clamp(cam.zoom * f, 0.45, 2.4); }
  const DEFAULT = { cab: [0, 0], inside: [0, -0.05], inside2: [0, -0.05], chase: [0, 0.24], top: [0, 1.15], front: [0.15, 0.12], side: [0, 0], flank: [0, 0] };
  function resetCam() { const kk = CAMERAS[camIdx][0], d = (line && line.cat === 'metro' && kk === 'top') ? [0, 0.5] : DEFAULT[kk]; cam.yaw = d[0]; cam.pitch = d[1]; cam.zoom = 1; cam.free = false; }
  function cycleCamera(i) { applyCamera(typeof i === 'number' ? i : (camIdx + 1) % CAMERAS.length); }
  /* Standalone "passenger camera" button: jumps straight to the passenger-cabin view, and jumps back to whatever
     camera was active before if pressed again, instead of making the player cycle through every view to reach it. */
  let paxPrevCam = 0;
  function togglePaxCam() {
    const paxIdx = CAMERAS.findIndex((c) => c[0] === 'inside');
    if (paxIdx < 0) return;
    if (camIdx === paxIdx) applyCamera(paxPrevCam);
    else { paxPrevCam = camIdx; applyCamera(paxIdx); }
  }
  function applyCamera(i) {
    camIdx = U.clamp(i, 0, CAMERAS.length - 1); const k = CAMERAS[camIdx][0];
    train.setCabView(k === 'cab'); CabPhoto.onCam(k === 'cab'); train.setInside(k === 'inside' || k === 'inside2'); ui.setCamLabel((camIdx + 1) + '/' + CAMERAS.length + ' · ' + CAMERAS[camIdx][1]); baseFov = k === 'cab' ? 70 : 60; resetCam(); sideS = -1e9; orbit.fresh = true;   // snap straight to the new view instead of sliding from the old camera's position and angle
  }

  function orbit(dist, headingOffset, dt, height, minF) {
    const mf = minF || 0.3;
    const body = train.loco.body; body.getWorldPosition(tgt); tgt.y += height;
    body.getWorldDirection(v3); const psi0 = Math.atan2(v3.x, v3.z); if (!game.derailed || orbit.psi == null || !isFinite(orbit.psi)) orbit.psi = psi0; const psi = orbit.psi,   /* after a derailment the loco tumbles: keep the last heading along the track so the camera doesn't swing off to the side */
      a = psi + headingOffset + cam.yaw, p = cam.pitch, d = dist * cam.zoom;
    want.set(tgt.x + Math.sin(a) * Math.cos(p) * d, tgt.y + Math.sin(p) * d + 1.2, tgt.z + Math.cos(a) * Math.cos(p) * d);
    if (want.y < tgt.y - height + 1.8) want.y = tgt.y - height + 1.8;   // never below the roof line of the rails
    { const dd = want.distanceTo(tgt), lo = d * 0.9, hi = d * 1.1; if (dd > hi) want.sub(tgt).multiplyScalar(hi / dd).add(tgt); else if (dd < lo) want.sub(tgt).multiplyScalar(lo / Math.max(dd, 0.01)).add(tgt); }   // fixed distance: no one can get closer or further
    // keep the camera in front of roofs, canopies and the footbridge when the train is in a station
    for (const st of stations.list) {
      const f = st.fr; if (!f || !st.occ.length) continue; const dx = tgt.x - f.pos.x, dz = tgt.z - f.pos.z;
      if (Math.abs(dx * f.fwd.x + dz * f.fwd.z) > st.pl / 2 + 120 || Math.abs(dx * f.right.x + dz * f.right.z) > 120) continue;
      occDir.copy(want).sub(tgt); const dd = occDir.length(); if (dd < 0.01) break; occDir.multiplyScalar(1 / dd);
      occRay.set(tgt, occDir); occRay.far = dd; const hit = occRay.intersectObjects(st.occ, false);
      // pull in only as far as this view's own distance allows: a floor of "3" made sense for the close chase cam but was
      // dragging the far top/front views in to just a few units from the train (right against a sign or canopy post) any
      // time a station roof blocked the line of sight, which is what made them look "broken" near stations
      if (hit.length) { const floorD = Math.max(dist * mf, hit[0].distance - 0.7); want.copy(tgt).addScaledVector(occDir, floorD); }
      break;
    }
    // same safety away from stations too: telegraph poles, signal posts and apartment blocks line the whole route, not just platforms
    if (world && world.scenery && world.scenery.occ.length) {
      occDir.copy(want).sub(tgt); const dd = occDir.length();
      if (dd > 0.01) {
        occDir.multiplyScalar(1 / dd); occRay.set(tgt, occDir); occRay.far = dd;
        const hit = occRay.intersectObjects(world.scenery.occ, false);
        if (hit.length) { const floorD = Math.max(dist * mf, hit[0].distance - 0.7); want.copy(tgt).addScaledVector(occDir, floorD); }
      }
    }
    // smooth the offset from the train (not the world position), so the camera can never lag behind or drift away from a fast train
    { const o = orbit.off || (orbit.off = new THREE.Vector3()); want.sub(tgt); if (orbit.fresh || o.distanceTo(want) > 40) o.copy(want); else o.lerp(want, 1 - Math.exp(-9 * dt)); camera.position.copy(tgt).add(o); }
    { const q0 = camera.quaternion.clone(); camera.lookAt(tgt); if (!orbit.fresh) { const qt = camera.quaternion.clone(); camera.quaternion.copy(q0).slerp(qt, 1 - Math.exp(-8 * dt)); } orbit.fresh = false; }   // (slerp towards a saved copy of the target: slerping towards camera.quaternion itself after copy(q0) never turned the camera, so on curves the train drifted out of frame)   // smooth turning of the view
  }

  function updateCamera(dt) {
    const k = CAMERAS[camIdx][0], body = train.loco.body; body.updateMatrixWorld(true);
    { const d = (line && line.cat === 'metro' && k === 'top') ? [0, 0.5] : DEFAULT[k], q = 1 - Math.exp(-7 * dt); if (!cam.held && !cam.free) { cam.yaw += (d[0] - cam.yaw) * q; cam.pitch += (d[1] - cam.pitch) * q; } }   // the view always eases back to its fixed angle
    baseFov = (k === 'cab' ? 70 : 48) * Settings.d.fov; camera.fov = baseFov; camera.near = k === 'cab' || k === 'inside' || k === 'inside2' ? 0.12 : 0.8; const f = Math.min(1, game.v / 25) * (Settings.d.shake ? 1 : 0);
    if (k === 'cab') {
      train.eye.getWorldPosition(camera.position); train.eye.getWorldQuaternion(camera.quaternion);
      camera.position.y += Math.sin(game.t * 17) * 0.0012 * f + Math.sin(game.t * 5.3) * 0.0025 * f; camera.position.x += Math.sin(game.t * 3.1) * 0.0015 * f;
      if (game.derailed) { const q = Math.min(1, game.derailT) * 0.12 * Math.max(0, 1 - game.derailT / 4); camera.position.x += (Math.random() - 0.5) * q; camera.position.y += (Math.random() - 0.5) * q; camera.rotateZ(Math.min(1, game.derailT / 1.5) * 0.5); }
      eq.setFromEuler(eu.set(cam.pitch, cam.yaw + Math.PI * 0, 0, 'YXZ')); camera.quaternion.multiply(eq); camera.fov = U.clamp(baseFov / cam.zoom, 28, 100);
    } else if ((k === 'inside' || k === 'inside2') && train.inside) {
      const fr = k === 'inside2', b = train.inside.body; b.updateMatrixWorld(true); camera.position.copy(b.localToWorld(v3.set(0.02, 2.5, train.insideZ + (fr ? 1 : -1) * (train.insideLen / 2 - 1.5)))); b.getWorldQuaternion(camera.quaternion);
      camera.position.y += Math.sin(game.t * 17) * 0.002 * f; eq.setFromEuler(eu.set(cam.pitch, cam.yaw + (fr ? 0 : Math.PI), 0, 'YXZ')); camera.quaternion.multiply(eq); camera.fov = U.clamp(baseFov / cam.zoom, 40, 100);
    } else if (line && line.cat === 'metro') {
      /* (minF 1: the usual pull-in toward the train for poles/platform roofs would drag the camera INTO the train here, where poles stand inside the tube.) Metro runs in a tunnel only ~8.5 wide and 9.6 high: the normal cameras sit outside it (sky, void). These stay inside the tube. */
      if (k === 'front') orbit(8, 0, dt, 1.8, 1);
      else if (k === 'chase') orbit(11, Math.PI, dt, 2.0, 1);
      else if (k === 'top') orbit(13, Math.PI, dt, 1.2, 1);
      else orbit(10, Math.PI * 0.88, dt, 1.8, 1);   // side + flank inside the tunnel
    } else if (k === 'flank') { orbit(26, Math.PI / 2, dt, 2.6, 1); }   // side-on, travels beside the train; poles and canopies can't pull it in against the train
    else if (k === 'front') { orbit(10.5, 0, dt, 2.2, 1); }
    else if (k === 'chase') { orbit(23, Math.PI, dt, 3.0, 1); }   // floors: a pole/canopy in the way may pull the camera in, but never down to a few units from the train
    else if (k === 'top') { orbit(60, Math.PI, dt, 1.0, 1); }   // minF 1: poles, canopies and buildings below can no longer drag the overhead camera in close to the train
    else {
      /* Trackside camera: waits beside the line a little AHEAD of the train, watches it arrive and go by, then hops ahead to the other side and waits again. */
      body.getWorldPosition(tgt); const sT = game.s, vv = game.v;
      if (sideS < -1e8 || sT - sideS > 45 || sideS - sT > 260) {
        sideS = sT + (vv < 2 ? 14 : U.clamp(60 + vv * 3.2, 60, 160)); sideLat = (sideLat > 0 ? -1 : 1) * (vv < 2 ? 15 : 13); sideSnap = true;
      }
      const sp = sidePos || (sidePos = new THREE.Vector3()); track.at(sideS, sideLat, tgt.y + 2.3, sp); camera.position.copy(sp);
      const q0 = camera.quaternion.clone(); camera.lookAt(tgt.x, tgt.y + 1.6, tgt.z);
      if (!sideSnap && !orbit.fresh) { const qt = camera.quaternion.clone(); camera.quaternion.copy(q0).slerp(qt, 1 - Math.exp(-7 * dt)); } sideSnap = false; orbit.fresh = false;
    }   // side view: poles/canopies may pull it in only to ~15 units, never down to the train's own width   // side view travels alongside the locomotive (the old fixed trackside spot made the train a speck, then jumped ahead as it passed)
    camera.updateProjectionMatrix();
    sky.update(camera, body.getWorldPosition(v4), game.t);
  }

  /* The cab radio plays a Quran radio stream (no songs). Tapping the button opens a list of reciters to pick from; the choice is remembered. */
  const Q = 'https://qurango.net/radio/';
  const RECITERS = [['إذاعة المختارات (قرّاء متنوعين)', Q + 'mix'], ['مشاري العفاسي', Q + 'mishary_alafasi'], ['ماهر المعيقلي', Q + 'maher_al_meaqli'], ['سعد الغامدي', Q + 'saad_alghamdi'], ['سعود الشريم', Q + 'saud_alshuraim'], ['عبدالرحمن السديس', Q + 'abdulrahman_alsudaes'],
    ['ياسر الدوسري', Q + 'yasser_aldosari'], ['ناصر القطامي', Q + 'nasser_alqatami'], ['عبدالباسط عبدالصمد', Q + 'abdulbasit_abdulsamad'], ['عبدالباسط عبدالصمد (مجوّد)', Q + 'abdulbasit_abdulsamad_mojawwad'], ['محمود خليل الحصري', Q + 'mahmoud_khalil_alhussary'],
    ['الحصري (مجوّد)', Q + 'mahmoud_khalil_alhussary_mojawwad'], ['محمد صديق المنشاوي', Q + 'mohammed_siddiq_alminshawi'], ['المنشاوي (مجوّد)', Q + 'mohammed_siddiq_alminshawi_mojawwad'], ['إذاعة القرآن الكريم من القاهرة', 'https://stream.radiojar.com/8s5u5tpdtwzuv']];
  const RADIO = { el: null, on: false, i: 0 };
  try { const v = parseInt(localStorage.getItem('qs-reciter'), 10); if (v >= 0 && v < RECITERS.length) RADIO.i = v; } catch (e) { /* */ }
  function radioStop() { RADIO.on = false; try { if (RADIO.el) { RADIO.el.pause(); RADIO.el.removeAttribute('src'); RADIO.el.load(); } } catch (e) { /* */ } const b = (ui.rh && ui.rh.rhRadio); if (b) b.classList.remove('on'); }
  function radioPlay(i) {
    RADIO.i = i; try { localStorage.setItem('qs-reciter', String(i)); } catch (e) { /* */ }
    if (!RADIO.el) { RADIO.el = new Audio(); RADIO.el.preload = 'none'; RADIO.el.volume = 0.55; RADIO.el.addEventListener('error', () => { if (!RADIO.on) return; radioStop(); ui.toast('القارئ ده مش شغال دلوقتي. جرّب قارئ تاني أو اتأكد من النت', 'bad', 3800); }); }
    RADIO.on = true; RADIO.el.src = RECITERS[i][1]; RADIO.el.play().then(() => ui.toast('📻 ' + RECITERS[i][0], 'good', 2200)).catch(() => { /* the error handler reports a stream that cannot load */ });
    const b = (ui.rh && ui.rh.rhRadio); if (b) b.classList.add('on');
  }
  function radioToggle() {
    const old = document.getElementById('radioPanel'); if (old) { old.remove(); return; }
    const p = document.createElement('div'); p.id = 'radioPanel'; p.className = 'radio-panel';
    p.innerHTML = '<div class="rp-h"><b>📻 إذاعة القرآن الكريم</b><button type="button" class="rp-x" aria-label="إغلاق">✕</button></div><div class="rp-list">' + RECITERS.map((r, i) => '<button type="button" data-i="' + i + '" class="' + (RADIO.on && RADIO.i === i ? 'on' : '') + '">' + r[0] + '</button>').join('') + '</div>' + (RADIO.on ? '<button type="button" class="rp-stop">⏹ إيقاف الراديو</button>' : '');
    document.body.appendChild(p);
    p.querySelector('.rp-x').onclick = () => p.remove();
    p.querySelectorAll('.rp-list button').forEach((b) => { b.onclick = () => { radioPlay(+b.dataset.i); p.remove(); }; });
    const st = p.querySelector('.rp-stop'); if (st) st.onclick = () => { radioStop(); ui.toast('📻 الراديو اتقفل', '', 1800); p.remove(); };
  }
  /* Voice in the friends' room: first tap turns the mic on, next taps mute/unmute, a long press switches voice off. */
  function gearUi() { const b = ui.rh && ui.rh.rhRev; if (!b || !game) return; const g = game.gear || 'F'; b.dataset.g = g; const s = b.querySelector('small'); if (s) s.textContent = g === 'F' ? 'أمام' : g === 'R' ? 'خلف' : 'محايد'; }
  function voiceUi() { const b = ui.rh && ui.rh.rhVoice, lb = Lobby.el && Lobby.el.querySelector('#lbVoice'); if (b) { b.classList.toggle('on', Voice.on && !Voice.muted); b.classList.toggle('muted', Voice.on && Voice.muted); }
    if (lb) lb.textContent = !Voice.on ? '🎙 شغّل المايك (تكلم صحابك)' : Voice.muted ? '🔇 المايك مكتوم. دوس عشان تتكلم' : '🎙 المايك شغال. دوس عشان تكتم'; }
  async function voiceTap() {
    if (!Lobby.code) { ui.toast('الصوت بيشتغل في غرفة الأصحاب بس (افتح غرفة من «مع صاحبي»)', '', 3200); return; }
    if (!Voice.on) { let pn = ''; try { pn = localStorage.getItem('qs-pname') || ''; } catch (e) { /* */ } const ok = await Voice.start(Lobby.code, pn || 'سواق'); if (ok) ui.toast('🎙 المايك شغال. اللي شغّل المايك في الغرفة هتسمعه', 'good', 3200); }
    else { Voice.setMuted(!Voice.muted); ui.toast(Voice.muted ? '🔇 المايك مكتوم' : '🎙 المايك شغال', '', 1800); }
    voiceUi();
  }
  function voiceOff() { if (!Voice.on) return; Voice.stop(); ui.toast('🎙 الصوت اتقفل', '', 2000); voiceUi(); }
  /* The chat box: in an online room it sends one line to everyone in the room. */
  function radioOpen() {
    if (!net || !net.on) { ui.toast('الشات بيشتغل لما تكون في غرفة أونلاين مع صحابك', '', 2800); return; }
    let bar = document.getElementById('radioBar');
    if (bar) { bar.remove(); return; }
    bar = document.createElement('div'); bar.id = 'radioBar'; bar.className = 'radio-bar';
    bar.innerHTML = '<input id="radioIn" maxlength="80" placeholder="📻 اكتب رسالة لصحابك في الغرفة" autocomplete="off"><button type="button">ابعت</button>';
    document.body.appendChild(bar); const inp = bar.querySelector('input');
    const send = () => { const t = inp.value.trim(); if (t && net && net.on) { net.chat(t); ui.toast('📻 انت: ' + t, '', 3000); } bar.remove(); };
    bar.querySelector('button').onclick = send; inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') send(); }); setTimeout(() => inp.focus(), 50);
  }

  function onNet(ev) {
    if (ev.type === 'join') ui.toast(ev.name + ' دخل على الخط', 'good', 2500);
    else if (ev.type === 'leave') ui.toast(ev.name + ' خرج من اللعبة', '', 2500);
    else if (ev.type === 'full') ui.toast('الغرفة مليانة. جرّب خط تاني', 'bad', 3500);
    else if (ev.type === 'disconnected') { ui.toast('اتقطع الاتصال بالسيرفر. كمّل لوحدك', 'bad', 4500); if (net) { net.close(); net = null; ui.el.netBox.hidden = true; } }
    else if (ev.type === 'chat') { ui.toast('📻 ' + ev.name + ': ' + ev.text, 'good', 6000); try { Sound.beep(880, 0.15); } catch (e) { /* */ } }
    else if (ev.type === 'horn' && net) { const r = net.remote.get(ev.id); if (r && Math.abs(r.sDisp - game.s) < 700 && !ui.input.horn) { Sound.horn(true); setTimeout(() => Sound.horn(false), 650); } }
  }

  function updateNetBox() {
    const b = ui.el.netBox; if (!net) { b.hidden = true; return; }
    const a = net.ahead; let html = `أونلاين: <b>${net.count}</b> لاعب`; b.classList.remove('warn');
    if (a && a.gap < 900) { html += `<br>${a.derail ? 'قطر واقع' : 'قطر قدامك'} (${a.name}) على ${Math.round(a.gap)} م`; if (a.gap < 250 && (game.v - a.v > 3 || a.derail)) b.classList.add('warn'); }
    if (b.innerHTML !== html) b.innerHTML = html; b.hidden = false;
  }

  function handle(ev) {
    for (const e of ev) {
      const st = stations.list[e.idx];
      if (e.type === 'arrive') {
        const ae = Math.abs(e.err), word = ae <= 1.5 ? 'وقفة مظبوطة!' : ae <= 4 ? 'وقفة ممتازة' : ae <= 8 ? 'وقفة كويسة' : e.err > 0 ? 'وقفت قبل العلامة' : 'عديت العلامة';
        ui.toast(`${st.name}: ${word} (${ae.toFixed(1)} م) +${e.pts + e.bonus} نقطة`, 'good', 4500);
        Sound.chime(true); Commentary.say('وصلنا محطة|' + st.name + '.|' + word, 'pa', 'at' + e.idx);
      } else if (e.type === 'depart') { stations.setSignal(e.idx, true); stations.setBoarding(e.idx, 1); Sound.chime(true); if (!game.finished) ui.toast('الإشارة خضرا. تقدر تتحرك', 'good'); }
      else if (e.type === 'missed') { ui.toast('فوّتّ محطة ' + st.name + '. خصم 50 نقطة', 'bad', 4500); Sound.chime(false); }
      else if (e.type === 'moved') { Commentary.tip('الأبواب مفتوحة، متتحركش.', 'moved'); ui.toast('اتحركت والأبواب مفتوحة! خصم 30 نقطة', 'bad'); Sound.chime(false); }
      else if (e.type === 'over') { Commentary.tip('انتبه، السرعة أعلى من المسموح. خفّف القوة.', 'over'); ui.toast('السرعة أعلى من المسموح', 'bad', 2200); }
      else if (e.type === 'tooFar') { ui.toast('بعيد عن الرصيف. قرّب لحد علامة قف', '', 3500); }
      else if (e.type === 'danger') { ui.toast('خطر! السرعة عالية جدًا والقطر ممكن يقلب. فرمل حالًا', 'bad', 2500); Sound.beep(1400, 0.2); }
      else if (e.type === 'spad') { ui.toast('عديت إشارة حمرا! خصم 100 نقطة', 'bad', 4000); Sound.chime(false); }
      else if (e.type === 'derail') { Sound.crash(); Sound.horn(true); setTimeout(() => Sound.horn(false), 2500); ui.toast(e.why === 'signal' ? 'عديت الإشارة الحمرا بسرعة والقطر خرج عن القضبان عند التحويلة' : e.why === 'collision' ? 'اتصادمت بقطر تاني! القطر خرج عن القضبان' : 'السرعة كانت أعلى من اللي القطر يستحمله. القطر قلب', 'bad', 6000); derailFX.start(); { const ck = CAMERAS[camIdx][0]; if (ck === 'cab' || ck === 'inside' || ck === 'inside2') applyCamera(1); }   // from inside the cab the fire is out of sight, so cut to the view from behind
        setTimeout(() => showWorkshop(e.why), 9000); }
      else if (e.type === 'fault') { Sound.beep(300, 0.4); ui.toast('عطل فني مفاجئ! القطر وقف لوحده', 'bad', 4000); setTimeout(() => showWorkshop('fault'), 1200); }
      else if (e.type === 'finish') { setTimeout(showResults, 3500); }
    }
  }

  function showResults() {
    const rows = game.rec.map((r) => [r.name, `${r.pts} + ${r.bonus} نقطة (انحراف ${Math.abs(r.err).toFixed(1)} م)`]);
    if (game.derailed) rows.unshift(['انقلاب القطر', game.derailWhy === 'signal' ? 'عدّيت إشارة حمرا بسرعة' : game.derailWhy === 'collision' ? 'اصطدام بقطر تاني' : 'تجاوز السرعة المسموحة']);
    if (game.penalty.speed) rows.push(['تجاوز السرعة', '−' + game.penalty.speed]);
    if (game.missed) rows.push(['محطات فاتت', game.missed]);
    let best = 0, key = 'qs-best-' + line.id + '-' + type.id;
    try { best = +localStorage.getItem(key) || 0; if (game.score > best) { best = Math.round(game.score); localStorage.setItem(key, String(best)); } } catch (err) { /* no storage */ }
    rows.push(['أفضل نتيجة ليك على الخط ده', best]);
    {
      const mult = Hub.mult(), earn = game.derailed ? 0 : Math.max(0, Math.round(game.score / 5)) * mult, st = line.stations, km = Math.max(0, st[Math.min(game.rec.length, st.length - 1)][1] - st[0][1]);
      Stats.record(game, type, { earn, score: Math.round(game.score), km });
      Account.trip(earn, Math.round(game.score / 4), { score: Math.round(game.score), km }).then(() => { Menu.refresh(); refreshMenu(); });
      try { if (!game.derailed || game.rec.length) localStorage.setItem('qs-last', JSON.stringify({ line: line.id, train: type.id, lineName: line.name, trainName: type.name, score: Math.round(game.score), t: Date.now() })); } catch (err) { /* no storage */ }
      if (earn) rows.push([mult > 1 ? 'جنيه لعبة اتكسبت (×2 أجازة)' : 'جنيه لعبة اتكسبت', '+' + earn]); rows.push(['رصيدك (قبل الإضافة)', wallet.load().coins]);
    }
    if (typeof Levels !== 'undefined' && Levels.st) {
      const res = Levels.finish(game, type);
      if (res) { Levels.showResult(res, rows); Account.setStatus('menu'); return; }
    }
    ui.results(rows, Math.round(game.score), game.grade(), line.name);
    Account.setStatus('menu');
  }

  function showWorkshop(why) {
    const isFault = why === 'fault';
    const fine = isFault ? Math.max(0, Math.min(150, (Settings.remote && Settings.remote.faultFine) || 15)) : Math.max(0, Math.min(200, (Settings.remote && Settings.remote.derailFine) || 40));
    const coins = wallet.load().coins || 0;
    Account.setStatus('workshop', { line: line.name });
    ui.workshop(why, fine, coins,
      async () => {   // paid: the train gets back on the rails and the same trip carries on
        const taken = await Account.payFine(fine); Menu.refresh(); refreshMenu();
        ui.toast(taken ? `اتدفعت الغرامة (${taken} جنيه لعبة) والقطر رجع يمشي` : 'القطر رجع يمشي', 'good', 3500);
        Account.setStatus('driving', { line: line.name, train: type.name });
        if (isFault) { game.clearFault(); } else { derailFX.stop(); game.derailed = false; game.derailT = 0; game.brakeCmd = 0; game.risk = 0; game.phase = 'running'; game.v = 0; }
      },
      () => { derailFX.stop(); showResults(); });   // left the train where it fell: trip ends and scores as before
  }

  const afr = { t: 0, n: 0 };
  const afq = { bad: 0 };   // automatic quality step-down: if the resolution trick alone isn't enough, lower detail/shadows for good
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused) return;
    /* adaptive resolution: if the phone can't keep up, draw fewer pixels (and give them back when it can) */
    afr.t += dt; afr.n++; if (afr.t > 2.5) { const fps = afr.n / afr.t, pr = renderer.getPixelRatio(), top = Settings.pixelRatio(); afr.t = 0; afr.n = 0;
      if (fps < 30 && !Settings.d.lockres && pr > Math.min(top, 1.0)) { renderer.setPixelRatio(Math.max(Math.min(top, 1.0), pr - 0.1)); onResize(); } else if (fps > 56 && pr < top) { renderer.setPixelRatio(Math.min(top, pr + 0.1)); onResize(); }
      // still struggling even at the lowest resolution: turn the heaviest setting (shadows) off by itself instead of asking the player to dig through the settings
      if (fps < 24 && pr <= Math.min(top, 1.0) + 0.001) { afq.bad++; if (afq.bad >= 3) autoLowerQuality(); } else if (fps > 40) afq.bad = 0; }
    const inp = Object.assign({}, ui.input);
    if (Settings.d.atc && !game.derailed && game.phase === 'running') {   // ATC: brake alone when over the limit, or when the train could not stop before the starter signal
      const dd = game.distToStop(), need = dd > -26 && dd < 1600 && game.v * game.v > 2 * 0.75 * type.brake * Math.max(0, dd + 24);
      if (game.over || need) { inp.notch = 0; inp.brakeHeld = true; if (!atcAct) { atcAct = true; ui.toast('ATC: فرملة تلقائية', 'bad', 1800); } } else atcAct = false;
    } else atcAct = false;
    if (Settings.d.cine && game.phase === 'running' && game.kmh > 25 && !game.derailed) { cineT -= dt; if (cineT <= 0) { cineT = 9 + Math.random() * 6; const c = [1, 3, 4].filter((i) => i !== camIdx); applyCamera(c[Math.floor(Math.random() * c.length)]); } }
    /* admin test speed: run the simulation several times per frame (small steps so the physics stay stable) */
    const tx = Math.max(1, Math.min(8, +Settings.d.tx || 1));
    let ev = game.step(dt, inp);
    for (let k = 1; k < tx; k++) { const e2 = game.step(dt, inp); if (e2.length) ev = ev.concat(e2); }
    if (ev.length) handle(ev);
    updateJunction(); train.place(game.s, game.t, game.v, game.derailT); train.spin(game.d || 0); train.setDoors(game.doors);
    train.setDials(game.kmh, game.brake, game.power);
    train.tickCabLight(game.t); train.setCabState({ notch: inp.notch, brake: game.brake, doors: game.doors, emerg: inp.emergency, lights: lightsOn, horn: inp.horn, kmh: game.kmh, limit: game.limit, dist: game.phase === 'dwell' ? 'واقف' : Math.round(Math.max(0, game.distToStop())) + ' م', name: (stations.list[Math.min(game.nextIdx, stations.list.length - 1)] || {}).name });
    if (weather) weather.update(dt, camera, world.scenery.sandAt(game.s));
    world.update(dt, game.t); world.scenery.trainS = game.s; world.scenery.trainLen = train.length; if (world.scenery.ridge) world.scenery.ridge.position.set(camera.position.x, 0, camera.position.z);
    derailFX.update(dt);
    if (net) { net.setState(game, train.length); const hit = net.update(dt, game.t, train.length); if (hit && !game.derailed) handle(game.derail([], 'collision')); updateNetBox(); }
    { const idn = game.nextIdx, dd = game.distToStop(); if (idn < stations.list.length && dd < 1200 && dd > -150) crowd.prepare(idn); crowd.update(dt, game, train); }
    if (traffic) { traffic.update(dt, game.s, game.t); if (traffic.horn) Sound.passHorn(traffic.horn); }
    if (game.phase === 'running' && !game.derailed) Commentary.chatter({ kmh: game.kmh, next: (stations.list[game.nextIdx] || {}).name });
    { const nx = stations.list[game.nextIdx]; if (nx && game.phase === 'running') { const dd = game.distToStop(); if (dd < 900 && dd > 500) Commentary.arriving(nx, line, type, dd / Math.max(8, game.v), stations.list[stations.list.length - 1].name); else if (dd < 350 && dd > 60 && game.kmh > 70) Commentary.tip('قرّب من المحطة. فرمل دلوقتي.', 'brk' + game.nextIdx); }
      if (game.phase === 'dwell' && game.dwellT > 9 && game.doors > 0.5 && stations.list[game.nextIdx + 1]) Commentary.depart(stations.list[game.nextIdx + 1].name, type, line, 10, stations.list[stations.list.length - 1].name); }
    const L = track.L, near = world.scenery.crossings.some((c) => { const a = ((c.s - game.s) % L + L) % L; return a < 320 || a > L - train.length - 20; });
    if (mosqueSts.length) { let dm = 1e9; for (const q of mosqueSts) dm = Math.min(dm, Math.hypot(((q.s - game.s) % track.L + track.L * 1.5) % track.L - track.L / 2, 60)); Sound.adhan(dm); }
    Sound.update({ v: game.v, throttle: game.power, brake: game.brake, d: game.d || 0, bell: near, over: game.over });
    updateCamera(dt);
    const idx = Math.min(game.nextIdx, stations.list.length - 1), st = stations.list[idx], dwell = game.phase === 'dwell';
    const m = Math.floor(game.t / 60), s = Math.floor(game.t % 60);
    const TK = 4, T0 = 6 * 3600 + 45 * 60, hm = (sec) => { sec = Math.round(sec) % 86400; return String(Math.floor(sec / 3600)).padStart(2, '0') + ':' + String(Math.floor(sec % 3600 / 60)).padStart(2, '0'); };
    const sch = game.schedule(), ni = Math.min(game.nextIdx, stations.list.length - 1), nowSec = T0 + game.t * TK, lateMin = Math.round((game.t - sch.arr[ni]) * TK / 60);
    let nextLimit = '', sd = 0; { const L0 = game.limit; for (let d = 50; d <= 1500; d += 50) { const l2 = stations.limitAt(game.s + d); if (l2 !== L0) { nextLimit = 'بعد ' + d + ' م · الحد ' + l2; break; } } }
    { const dd = game.distToStop(); sd = Math.round(Math.max(0, dd)); }
    const dsg = game.distToStop(), sigState = dwell || game.finished ? 'r' : dsg < 700 ? 'y' : 'g';
    const fines = Math.round((game.penalty.speed + game.penalty.other) * 10);
    let pax = 40; for (let i = 0; i < game.nextIdx && i < stations.list.length; i++) pax += (stations.list[i].crowdN || 10) * 2;
    let routeHtml = ''; { const a = Math.max(0, Math.min(ni - 1, stations.list.length - 4)); for (let i = a; i < Math.min(stations.list.length, a + 4); i++) routeHtml += `<div class="${i === ni ? 'cur' : ''}"><b>${stations.list[i].name}</b>${hm(T0 + sch.arr[i] * TK)}</div>`; }
    ui.update({
      rh: {
        nextLimit, sigDist: sd + ' م', sig: sigState, times: 'الوصول ' + hm(T0 + sch.arr[ni] * TK) + ' · القيام ' + hm(T0 + sch.dep[ni] * TK),
        now: 'الساعة ' + hm(nowSec) + ' · ' + (lateMin > 0 && !dwell ? 'متأخر ' + lateMin + ' د' : 'في الميعاد'), late: lateMin > 0 && !dwell,
        salary: Math.round(game.score * 10), fines, pax, mood: Math.round(game.mood), title: type.name.replace(/\s*GE\s*/g, ' ').replace(/\s+/g, ' ').trim() + ' · ' + line.name, routeHtml
      },
      kmh: game.kmh, vmax: type.vmax, limit: game.limit, over: game.over && game.phase === 'running', notch: inp.notch, brake: game.brake,
      doorsOpen: game.doors > 0.5, lightsOn, nextName: st.name, nextLabel: dwell ? 'واقف في محطة' : game.finished ? 'وصلنا' : 'المحطة الجاية',
      dist: dwell ? Math.max(0, Math.ceil(16 - game.dwellT)) + ' ث' : Math.round(Math.max(0, game.distToStop())) + ' م',
      score: Math.round(game.score), clock: String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
    });
    renderer.render(scene, camera);
  }

  boot();
})();
