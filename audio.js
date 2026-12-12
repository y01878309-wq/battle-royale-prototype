'use strict';
/* Procedural sound: diesel engine, wheel noise and rail-joint clacks, wind, horn, brakes, bells. */
const Sound = {
  ctx: null, muted: false, joint: 0, buf: {}, engSrc: null, hornSrc: null,
  prof: { base: 28, span: 17, horn: [320, 382, 439, 498, 643], turbo: 0.06 },

  setProfile(p) { if (p) this.prof = p; },

  /* Browsers only allow sound after a tap: the first tap anywhere creates and resumes the audio engine. */
  unlock() {
    try { this.init(); if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); if ('speechSynthesis' in window) window.speechSynthesis.getVoices(); } catch (e) { /* retry on the next tap */ }
  },

  init() { if (this.dead) return; try { this._init(); } catch (e) { this.dead = true; this.ctx = null; if (window.console) console.warn('sound off', e); } },

  _init() {
    if (this.ctx) { if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(), out = this.master = c.createGain(); out.gain.value = this.muted ? 0 : 0.8 * this.vol('vMaster'); out.connect(c.destination);
    const len = c.sampleRate * 2, nb = c.createBuffer(1, len, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    const noise = (type, freq, q) => {
      const s = c.createBufferSource(); s.buffer = nb; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      const g = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(out); s.start(); return { g, f };
    };
    // engine
    this.eng = { g: c.createGain(), f: c.createBiquadFilter(), o: [] };
    this.eng.g.gain.value = 0; this.eng.f.type = 'lowpass'; this.eng.f.frequency.value = 200;
    const am = c.createGain(); am.gain.value = 1; this.eng.am = am;
    // Diesel firing comb. A recording of a GE loco showed a steady comb at multiples of 41.8 Hz (3x to 6x strongest),
    // so the oscillators are the fundamental plus those harmonics, with a little sub-octave rumble.
    for (const [type, mul, vol] of [['sine', 0.5, 0.5], ['sine', 1, 0.45], ['sine', 2, 0.32], ['sine', 3, 0.2], ['sine', 4, 0.1]]) {
      const o = c.createOscillator(); o.type = type; const g = c.createGain(); g.gain.value = vol * 0.8; o.connect(g); g.connect(this.eng.f); o.start(); this.eng.o.push({ o, mul });
    }
    this.eng.f.connect(am); am.connect(this.eng.g); this.eng.g.connect(out);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 12; lg.gain.value = 0.2; lfo.connect(lg); lg.connect(am.gain); lfo.start(); this.eng.lfo = lfo;
    this.turbo = noise('bandpass', 1800, 2); this.rumble = noise('lowpass', 160, 0.7);
    this.wheel = noise('bandpass', 700, 0.6); this.wind = noise('highpass', 1400, 0.4); this.squeal = noise('bandpass', 2600, 12); this.hiss = noise('highpass', 4200, 0.5);
    // Horn: one saw + one slightly detuned square per chime, through a low-pass, plus a breath of noise.
    // The GE profile uses the five chime pitches measured from a recording (about 320, 382, 439, 498 and 643 Hz).
    // small "outdoor" reverb shared by the horn and the clacks
    const rl = Math.floor(c.sampleRate * 1.4), rb = c.createBuffer(2, rl, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const rd = rb.getChannelData(ch); for (let i = 0; i < rl; i++) rd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 2.6); }
    this.rev = c.createConvolver(); this.rev.buffer = rb; this.revG = c.createGain(); this.revG.gain.value = 0.5; this.rev.connect(this.revG); this.revG.connect(out);
    this.hornOscs = [];
    this.horns = this.prof.horn.map((fq, i) => {
      const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.value = 1300; f.Q.value = 0.5; g.gain.value = 0; f.connect(g); g.connect(out); g.connect(this.rev);
      for (const [type, mul, vol] of [['sawtooth', 1, 0.5], ['sawtooth', 1.006, 0.3], ['square', 0.5, 0.12], ['sine', 2, 0.2]]) { const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = fq * mul; og.gain.value = vol; o.connect(og); og.connect(f); o.start(); this.hornOscs.push({ o, f: fq * mul }); }
      return g;
    });
    const hb = c.createBufferSource(); hb.buffer = nb; hb.loop = true; const hf = c.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 1300; hf.Q.value = 0.8; this.hornBreath = c.createGain(); this.hornBreath.gain.value = 0; hb.connect(hf); hf.connect(this.hornBreath); this.hornBreath.connect(out); hb.start();
    this.loadSamples();
    this.bellG = c.createGain(); this.bellG.gain.value = 0; const bo = c.createOscillator(); bo.type = 'sine'; bo.frequency.value = 1720; bo.connect(this.bellG); this.bellG.connect(out); bo.start();
    this.lastBrake = 0;
  },

  clack(vol) {
    const c = this.ctx; if (!c) return;
    if (this.buf.clack) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf.clack; s.playbackRate.value = 0.92 + Math.random() * 0.16; g.gain.value = Math.min(1, vol * 3); s.connect(g); g.connect(this.master); s.start(); return; }
    const t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 700; f.Q.value = 1.1;
    const g = c.createGain(); g.gain.setValueAtTime(vol * 1.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.1);
    // low thump of the wheel dropping on the joint, and a short metallic ring
    const th = c.createOscillator(), tg = c.createGain(); th.type = 'sine'; th.frequency.setValueAtTime(95, t); th.frequency.exponentialRampToValueAtTime(45, t + 0.12); tg.gain.setValueAtTime(vol * 1.3, t); tg.gain.exponentialRampToValueAtTime(0.001, t + 0.16); th.connect(tg); tg.connect(this.master); th.start(t); th.stop(t + 0.2);
    const rg = c.createGain(), ro = c.createOscillator(); ro.type = 'triangle'; ro.frequency.value = 1180 + Math.random() * 200; rg.gain.setValueAtTime(vol * 0.12, t); rg.gain.exponentialRampToValueAtTime(0.001, t + 0.18); ro.connect(rg); rg.connect(this.master); ro.start(t); ro.stop(t + 0.2);
  },

  /* v m/s, throttle 0..1, brake 0..1, d metres moved this frame */
  update(st) {
    const c = this.ctx; if (!c || !this.eng || c.state !== 'running') { if (c && c.state === 'suspended' && !this.paused) c.resume().catch(() => {}); return; }
    const t = c.currentTime, v = st.v, kmh = v * 3.6, sm = (p, val, tc) => p.setTargetAtTime(val, t, tc || 0.08);
    const rpm = 0.25 + 0.75 * Math.max(st.throttle, Math.min(1, kmh / 140) * 0.35);
    const P = this.prof, quiet = !!this.rollSrc, synth = this.engSrc || quiet ? 0 : 1, base = P.base + rpm * P.span;   // fundamental in Hz, about 42 at a working notch
    for (const o of this.eng.o) sm(o.o.frequency, base * o.mul, 0.15);
    sm(this.eng.lfo.frequency, 4 + rpm * 8, 0.3);
    sm(this.eng.f.frequency, 170 + rpm * 160 + st.throttle * 140, 0.3);
    const ev = this.vol('vEngine'); sm(this.eng.g.gain, ev * synth * (0.16 + 0.22 * st.throttle + 0.05 * rpm), 0.2);
    if (this.engSrc) { sm(this.engSrc.src.playbackRate, 0.55 + 0.9 * rpm, 0.15); sm(this.engSrc.g.gain, ev * (0.35 + 0.55 * st.throttle), 0.2); }
    sm(this.turbo.g.gain, ev * synth * (0.004 + 0.3 * P.turbo * st.throttle * st.throttle), 0.3); sm(this.turbo.f.frequency, 900 + 900 * st.throttle, 0.3);
    const sp = Math.min(1, v / 38);
    if (this.rollSrc) { sm(this.rollSrc.g.gain, this.vol('vEngine') * (v > 0.3 ? Math.min(1.1, 0.05 + 1.0 * sp) : 0), 0.25); sm(this.rollSrc.src.playbackRate, 0.6 + 0.7 * sp, 0.25); }
    sm(this.wheel.g.gain, quiet ? 0 : 0.004 + 0.22 * sp * (0.4 + 0.6 * sp), 0.2); sm(this.wheel.f.frequency, 400 + 1100 * sp, 0.2);
    sm(this.rumble.g.gain, quiet ? 0 : ev * synth * (0.22 + 0.25 * st.throttle) + 0.25 * sp, 0.3);
    sm(this.wind.g.gain, quiet ? 0 : 0.05 * sp + 0.16 * sp * sp * sp, 0.3); sm(this.wind.f.frequency, 900 + 1800 * sp, 0.3);
    sm(this.squeal.g.gain, !quiet && st.brake > 0.15 && v > 0.8 && v < 9 ? 0.03 * st.brake * (1 - v / 9) : 0, 0.1); sm(this.squeal.f.frequency, 2200 + v * 120, 0.1);
    const rel = this.lastBrake - st.brake; if (!quiet && rel > 0.02 && st.brake < this.lastBrake) { this.hiss.g.gain.setTargetAtTime(Math.min(0.12, rel * 3), t, 0.01); this.hiss.g.gain.setTargetAtTime(0, t + 0.05, 0.25); }
    this.lastBrake = st.brake;
    // rail joints: one clack every 18 m for each bogie, two bogies close together
    this.joint += st.d;
    while (this.joint >= 15) { this.joint -= 15; const vol = 0.08 + 0.3 * sp; if (quiet) continue; this.clack(vol); setTimeout(() => this.clack(vol * 0.8), Math.max(30, 2500 / Math.max(v, 1))); }
    sm(this.bellG.gain, st.bell ? (Math.floor(t * 4) % 2 ? 0.17 : 0.0) : 0, 0.005);
    if (st.over && Math.floor(t * 3) % 2) this.beep(1100, 0.1);
  },

  /* Crash: a noise burst with a falling low-pass, a metal screech and a few later bangs. */
  crash() {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3500, t); f.frequency.exponentialRampToValueAtTime(120, t + 3);
    const g = c.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.01, t + 3.2); s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 3.3);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(700, t + 1.6);
    og.gain.setValueAtTime(0.12, t); og.gain.exponentialRampToValueAtTime(0.001, t + 1.7); o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 1.8);
    for (let i = 1; i <= 4; i++) setTimeout(() => this.clack(0.9), i * 380 + Math.random() * 200);
  },

  beep(fq, dur) {
    const c = this.ctx; if (!c || this._beeping) return; this._beeping = true; setTimeout(() => (this._beeping = false), 330);
    const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = fq; g.gain.value = 0.05; o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + dur);
  },

  horn(on) {
    const c = this.ctx; if (!c) return;
    if (this.buf.horn) {
      const t = c.currentTime;
      if (on) {
        if (this.hornSrc) return;
        for (const d of this.hornDying || []) { try { d.g.gain.cancelScheduledValues(t); d.g.gain.setValueAtTime(0, t); d.s.stop(); } catch (e) { /* already stopped */ } }   // a fading horn from a quick earlier press is cut so presses never stack
        this.hornDying = [];
        const s = c.createBufferSource(), g = c.createGain(), h = { s, g }; s.buffer = this.buf.horn; g.gain.value = 1; s.connect(g); g.connect(this.master); s.loop = true; s.loopStart = 0.95; s.loopEnd = 1.85; s.start(0, 0);   /* horn2.wav: the owner's recording; 0.95-1.85 s is a crossfaded sustain that loops while the button is held */ this.hornSrc = h;
        s.onended = () => { if (this.hornSrc === h) this.hornSrc = null; };   // an old source ending must never clear a newer one (that left the horn stuck on)
      } else if (this.hornSrc) { const h = this.hornSrc; this.hornSrc = null; h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(0, t, 0.05); h.s.stop(t + 0.25); (this.hornDying = this.hornDying || []).push(h); }
      return;
    }
    const t = c.currentTime, n = this.horns.length, lvl = 0.5 / Math.sqrt(n);
    if (on) for (const h of this.hornOscs) { h.o.frequency.cancelScheduledValues(t); h.o.frequency.setValueAtTime(h.f * 0.9, t); h.o.frequency.exponentialRampToValueAtTime(h.f, t + 0.22); }   // the blat: pitch rises into the note
    this.horns.forEach((g, i) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(on ? lvl : 0, t + i * 0.02, on ? 0.07 : 0.22); });
    this.hornBreath.gain.cancelScheduledValues(t); this.hornBreath.gain.setTargetAtTime(on ? 0.05 : 0, t, on ? 0.04 : 0.12);
  },

  /* A far-away horn (oncoming train, quieter with distance): plays the player's horn recording once, for about 2.2 s. */
  passHorn(vol) {
    const c = this.ctx; if (!c || !(this.buf.flyby || this.buf.horn) || this.hornFar) return;
    if (this.buf.flyby) {   // the recorded loud horn with a fly-by (audio/flyby.mp3), softer the further away the other train is
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf.flyby; g.gain.value = Math.max(0.05, Math.min(0.9, vol)); s.connect(g); g.connect(this.master); s.start(); this.hornFar = true; setTimeout(() => { this.hornFar = false; }, 9000); return;
    }
    const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.buf.horn; s.playbackRate.value = 0.96; g.gain.value = Math.max(0.05, Math.min(0.8, vol)); s.connect(g); g.connect(this.master); s.start(0, 3.4);
    g.gain.setTargetAtTime(0, t + 1.9, 0.15); s.stop(t + 2.6); this.hornFar = true; setTimeout(() => { this.hornFar = false; }, 2600);
  },

  /* Adhan from a station mosque (audio/adhan.mp3 listed as "adhan" in manifest.json): starts when the train comes within 450 m, gets quieter the further away it is. d = metres to the mosque. */
  adhan(d) {
    const c = this.ctx; if (!c || !this.buf.adhan) return;
    const k = d < 450 ? Math.pow(1 - d / 450, 1.6) : 0, vol = 0.9 * k * (this.vol ? Math.min(1.5, this.vol('vEngine') + 0.3) : 1);
    if (!this.adhanSrc) {
      if (d > 420 || performance.now() - (this.adhanEnd || -1e9) < 240000) return;
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf.adhan; g.gain.value = 0; s.connect(g); g.connect(this.master); s.start();
      s.onended = () => { this.adhanSrc = null; this.adhanEnd = performance.now(); }; this.adhanSrc = { s, g };
    }
    this.adhanSrc.g.gain.setTargetAtTime(vol, c.currentTime, 0.4);
  },

  /* Settings buttons: hear the horn and the rolling sound without starting a trip. Returns false if the recordings aren't loaded. */
  testHorn() { this.unlock(); if (!this.buf.horn) return false; this.horn(true); setTimeout(() => this.horn(false), 2500); return true; },
  testRoll() { this.unlock(); const c = this.ctx; if (!c || !this.buf.roll) return false; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf.roll; g.gain.value = Math.min(1, this.vol('vEngine')); s.connect(g); g.connect(this.master); s.start(0, 0, 5); return true; },
  /* Optional recordings: put audio/manifest.json next to index.html, e.g.
     { "engine": "engine.mp3", "horn": "horn.mp3", "clack": "clack.mp3", "chime": "chime.mp3" }
     engine is looped and pitched by throttle; horn plays while the key is held. Missing files fall back to the synthesised sound. */
  async loadSamples() {
    const c = this.ctx;
    try {
      const r = await fetch('audio/manifest.json'); if (!r.ok) return;
      const m = await r.json();
      for (const k of ['engine', 'horn', 'clack', 'chime', 'roll', 'adhan', 'flyby']) {
        if (!m[k]) continue;
        try { const rr = await fetch('audio/' + m[k]); this.buf[k] = await c.decodeAudioData(await rr.arrayBuffer()); } catch (e) { /* skip this file */ }
      }
      if (this.buf.roll) { const src = c.createBufferSource(), g = c.createGain(); src.buffer = this.buf.roll; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.master); src.start(); this.rollSrc = { src, g }; }   // recorded running sound
      if (this.buf.engine) { const src = c.createBufferSource(), g = c.createGain(); src.buffer = this.buf.engine; src.loop = true; g.gain.value = 0.3; src.connect(g); g.connect(this.master); src.start(); this.engSrc = { src, g }; }
    } catch (e) { /* no recordings, keep the synthesised sounds */ }
  },

  chime(good) {
    const c = this.ctx; if (!c) return;
    if (this.buf.chime && good) { const s = c.createBufferSource(); s.buffer = this.buf.chime; s.connect(this.master); s.start(); return; }
    const seq = good ? [660, 880, 1100] : [440, 330];
    seq.forEach((fq, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.16; o.type = 'sine'; o.frequency.value = fq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.7); });
  },

  vol(k) { return typeof Settings !== 'undefined' && Settings.d ? Settings.d[k] : 1; },
  applyVolumes() { if (this.master) this.master.gain.value = this.muted ? 0 : 0.8 * this.vol('vMaster'); },

  /* Station-announcement chime (ding-dong): used before the voice, and alone when the device has no Arabic voice. */
  paChime() {
    const c = this.ctx; if (!c) return;
    [[784, 0], [622, 0.38]].forEach(([fq, dt]) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + dt; o.type = 'sine'; o.frequency.value = fq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1); o.connect(g); g.connect(this.master); if (this.rev) g.connect(this.rev); o.start(t); o.stop(t + 1.2); });
  },
  voice() {
    const vs = ('speechSynthesis' in window && window.speechSynthesis.getVoices()) || [];
    const ar = vs.filter((v) => /^ar/i.test(v.lang)), male = (v) => /male|naayf|tarik|maged|hamed|shakir|omar|hassan|ahmed|majed|fahed/i.test(v.name) && !/female|hoda|salma|zariyah|laila|amira|fatima/i.test(v.name);
    return ar.find((v) => male(v) && /^ar[-_]EG/i.test(v.lang)) || ar.find(male) || ar.find((v) => /^ar[-_]EG/i.test(v.lang)) || ar[0] || null;
  },
  /* Whether a line is being said right now, through either voice path. */
  isSpeaking() {
    try { if ('speechSynthesis' in window && window.speechSynthesis.speaking) return true; } catch (e) { /* */ }
    return !!(this._au && !this._au.paused && !this._au.ended);
  },
  /* kind: 'pa' (station announcements) always plays and cuts off whatever was being said. Anything else (driving-coach
     tips, radio chatter) is ambient and must never chop an announcement or another line in progress mid-sentence — it's
     simply skipped this time instead, which is what fixed the voice "cutting out" whenever a brake/approach tip fired
     over a station announcement. */
  speak(text, kind) {
    if (this.muted || this.vol('vVoice') <= 0) return;
    if (kind !== 'pa' && this.isSpeaking()) return;
    this.loadVoiceIndex(); this.paChime();
    if (this.hasRecorded(text)) { this.speakOnline(text, kind); return; }
    if (!('speechSynthesis' in window) || !this.voice() || this.ttsBad) { this.speakOnline(text, kind); return; }   // APK/WebView without an Arabic voice: stream the speech instead
    const ss = window.speechSynthesis;
    const go = () => {
      if (kind !== 'pa' && this.isSpeaking()) return;   // something started while we were waiting to begin
      try {
        const v = this.voice(), u = new SpeechSynthesisUtterance(String(text).replace(/\|/g, ' '));
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'ar-EG';   // no Arabic voice listed: still ask for Arabic and let the browser choose
        u.rate = 0.95; u.pitch = 0.55;   // a deep male announcer voice
        u.volume = Math.min(1, this.vol('vVoice'));
        let started = false; u.onstart = () => { started = true; }; u.onerror = () => { if (!started) { this.ttsBad = true; this.speakOnline(text, kind); } };
        setTimeout(() => { if (!started && !ss.speaking) { this.ttsBad = true; try { ss.cancel(); } catch (e) { /* */ } this.speakOnline(text, kind); } }, 3000);   // the phone's own voice never started (common in the APK): stream the speech instead
        const talk = () => { try { ss.resume(); ss.speak(u); } catch (e) { this.ttsBad = true; this.speakOnline(text, kind); } };
        if (ss.speaking || ss.pending) { if (kind === 'pa') { ss.cancel(); setTimeout(talk, 150); } } else talk();
      } catch (e) { /* no voice available */ }
    };
    setTimeout(go, 900);
  },
  /* Streamed Arabic voice. The text is split at '|' marks (and at full stops) into short pieces; each piece comes from /api/tts, is kept by the service worker, and so plays again with no internet. */
  /* Recorded voice files (audio/voice/<hash>.mp3, listed in index.json): used first when every piece of a line has one, so the voice works with no internet and always finishes. */
  loadVoiceIndex() { if (this._vxp) return; this._vxp = fetch('audio/voice/index.json').then((r) => (r.ok ? r.json() : [])).then((l) => { this._vx = new Set((l || []).map((f) => String(f).replace(/\.mp3$/, ''))); }).catch(() => {}); },
  hasRecorded(text) { const p = U.vpieces(text); return !!(this._vx && this._vx.size && p.length && p.every((x) => this._vx.has(U.vhash(x)))); },
  voiceBlob(piece) {
    if (this._vx && this._vx.has(U.vhash(piece))) return Promise.resolve('audio/voice/' + U.vhash(piece) + '.mp3');
    this._vc = this._vc || new Map(); if (this._vc.has(piece)) return this._vc.get(piece);
    const p = fetch('/api/tts?q=' + encodeURIComponent(piece)).then((r) => { if (!r.ok) throw new Error('tts'); return r.blob(); }).then((b) => URL.createObjectURL(b));
    this._vc.set(piece, p); p.catch(() => this._vc.delete(piece)); return p;
  },
  speakOnline(text, kind) {
    if (kind !== 'pa' && this.isSpeaking()) return;   // ambient tip arriving while something else is already playing: skip it, don't chop the other line
    const parts = U.vpieces(text);
    const id = this._sid = (this._sid || 0) + 1; if (kind === 'pa' && this._au) { try { this._au.pause(); } catch (e) { /* */ } }
    const vol = Math.min(1, this.vol('vVoice')), next = async (k) => {
      if (id !== this._sid || k >= parts.length || this.muted) return;
      let url = null; try { url = await this.voiceBlob(parts[k]); } catch (e) { /* not saved and no connection */ }
      if (!url && navigator.onLine) url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ar&q=' + encodeURIComponent(parts[k]);
      if (id !== this._sid) return; if (!url) { next(k + 1); return; }
      if (parts[k + 1]) this.voiceBlob(parts[k + 1]).catch(() => {});   // get the next piece ready while this one plays
      const au = this._au = new Audio(url); au.volume = vol;
      try { au.preservesPitch = false; au.mozPreservesPitch = false; au.webkitPreservesPitch = false; au.playbackRate = /^audio\/voice\//.test(url) ? 1 : 0.86; } catch (e) { /* */ }   // streamed voice played a little slower with the pitch left free: deeper, a male announcer
      au.onended = () => next(k + 1); au.onerror = () => next(k + 1);
      const p = au.play(); if (p && p.catch) p.catch(() => {});
    };
    setTimeout(() => next(0), 700);
  },
  /* Keeps pieces for offline use: called while online with the pieces the game is likely to say. */
  async warmVoice(pieces) { if (!navigator.onLine || this._warm) return; this._warm = true; try { for (const p of pieces) { if (!navigator.onLine) break; try { await this.voiceBlob(p); } catch (e) { /* skip */ } await new Promise((r) => setTimeout(r, 250)); } } finally { this._warm = false; } },
  /* Landline in the cab: stop whatever is being said, and a short ring-back tone while the line connects. */
  stopSpeak() { this._sid = (this._sid || 0) + 1; try { if (this._au) this._au.pause(); } catch (e) { /* */ } try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { /* */ } },
  ring() {
    const c = this.ctx; if (!c || this.muted) return; const t = c.currentTime, g = c.createGain(); g.gain.value = 0; g.connect(this.master);
    for (let k = 0; k < 2; k++) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 425; o.connect(g); o.start(t + k * 0.55); o.stop(t + k * 0.55 + 0.4); g.gain.setValueAtTime(0.16, t + k * 0.55); g.gain.setValueAtTime(0, t + k * 0.55 + 0.4); }
  },
  /* Settings: lets the player hear whether the device can speak Arabic. */
  testVoice() { this.init(); this.speak('السادة الركاب، قطر قطارات مصر يصل بعد قليل. برجاء الابتعاد عن حافة الرصيف.', 'pa'); return !!this.voice() || navigator.onLine; },

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.8 * this.vol('vMaster'); if (m) { this._sid = (this._sid || 0) + 1; if (this._au) { try { this._au.pause(); } catch (e) { /* */ } } if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } }
};
