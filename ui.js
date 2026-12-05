'use strict';
/* Input (keyboard, mouse, touch) and the HUD. */
const CAMERAS = [['cab', 'داخل الكابينة'], ['chase', 'من ورا'], ['top', 'من فوق'], ['side', 'من جنب السكة'], ['flank', 'جنب القطر'], ['inside', 'ركاب'], ['inside2', 'ركاب من قدام']];

class UI {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.$ = $;
    this.rh = {}; for (const k of ['rhNext','rhDist','rhName','rhTimes','rhNow','rhPause','rhBack','rhSalary','rhFines','rhPax','rhRoute','rhTitle','rhLine','rhHorn','rhDoor','rhLux','rhLight','rhRadio','rhChat','rhVoice','rhRev','rhDial','rhLimit','rhNextLim','rhSigD','rhBrakeDial','rhBrakeBtn','rhEmerg','rhLever','rhKnob','rhPow','rhToggle','rhUp','rhDn']) this.rh[k] = $(k);
    this.el = {
      menu: $('menu'), hud: $('hud'), result: $('result'), pause: $('pause'), loading: $('loading'), toast: $('toast'), help: $('help'),
      speedNum: $('speedNum'), speedBar: $('speedBar'), limitMark: $('limitMark'), limitNum: $('limitNum'), limitSign: $('limitSign'),
      notches: $('notches'), brakeFill: $('brakeFill'), doorState: $('doorState'), nextName: $('nextName'), nextDist: $('nextDist'), nextLabel: $('nextLabel'),
      score: $('score'), clock: $('clock'), camBtn: $('camBtn'), paxCamBtn: $('paxCamBtn'), muteBtn: $('muteBtn'), helpBtn: $('helpBtn'), helpClose: $('helpClose'),
      startBtn: $('startBtn'), againBtn: $('againBtn'), optLine: $('optLine'), optTrain: $('optTrain'), optTime: $('optTime'), optQuality: $('optQuality'), optOnline: $('optOnline'), optName: $('optName'), optServer: $('optServer'), netBox: $('netBox'), trainDesc: $('trainDesc'),
      optRoomMode: $('optRoomMode'), roomRow: $('roomRow'), roomCreateBtn: $('roomCreateBtn'), roomCodeIn: $('roomCodeIn'), roomJoinBtn: $('roomJoinBtn'),
      btnUp: $('btnUp'), btnDown: $('btnDown'), btnBrake: $('btnBrake'), btnHorn: $('btnHorn'), btnDoor: $('btnDoor'), btnEmerg: $('btnEmerg'),
      resTable: $('resTable'), resGrade: $('resGrade'), resTitle: $('resTitle'), resEyebrow: $('resEyebrow'),
      workshop: $('workshop'), wsWhy: $('wsWhy'), wsFine: $('wsFine'), wsPay: $('wsPay'), wsEnd: $('wsEnd')
    };
    for (let i = 0; i < 8; i++) this.el.notches.appendChild(document.createElement('i'));
    this.notchEls = [...this.el.notches.children];
    this.input = { notch: 0, brakeHeld: false, emergency: false, horn: false };
    this.handlers = {}; this.toastTimer = 0; this.last = {};
  }

  on(h) { this.handlers = h; this.bind(); }

  setNotch(n) { this.input.notch = U.clamp(n, 0, 8); }

  bind() {
    const I = this.input, H = this.handlers, e = this.el;
    const horn = (on) => { if (I.horn !== on) { I.horn = on; H.horn && H.horn(on); e.btnHorn.classList.toggle('on', on); } };
    this.api = {};
    const emerg = (on) => { I.emergency = on; e.btnEmerg.classList.toggle('on', on); if (on) this.toast('فرملة طوارئ', 'bad', 1800); };
    this.api.horn = horn; this.api.emerg = emerg;
    window.addEventListener('keydown', (ev) => {
      if (ev.repeat && ev.code !== 'KeyW' && ev.code !== 'KeyS' && ev.code !== 'ArrowUp' && ev.code !== 'ArrowDown') return;
      switch (ev.code) {
        case 'KeyW': case 'ArrowUp': this.setNotch(I.notch + 1); ev.preventDefault(); break;
        case 'KeyS': case 'ArrowDown': this.setNotch(I.notch - 1); ev.preventDefault(); break;
        case 'Space': I.brakeHeld = true; e.btnBrake.classList.add('on'); ev.preventDefault(); break;
        case 'KeyE': emerg(!I.emergency); break;
        case 'KeyH': horn(true); break;
        case 'KeyU': this.cycleHud(); break;
        case 'KeyN': H.comm && H.comm(); break;
        case 'KeyO': H.doors && H.doors(); break;
        case 'KeyC': H.camera && H.camera(); break;
        case 'KeyV': H.resetCam && H.resetCam(); break;
        case 'KeyP': H.pause && H.pause(); break;
        case 'KeyM': H.mute && H.mute(); break;
        case 'KeyK': this.toggleHelp(); break;
        case 'Digit0': this.setNotch(0); break;
        case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5': H.camera && H.camera(+ev.code.slice(5) - 1); break;
      }
    });
    window.addEventListener('keyup', (ev) => {
      if (ev.code === 'Space') { I.brakeHeld = false; e.btnBrake.classList.remove('on'); }
      if (ev.code === 'KeyH') horn(false);
    });
    const hold = (el, on, off) => { el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); el.setPointerCapture && el.setPointerCapture(ev.pointerId); on(); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, off); };
    hold(e.btnBrake, () => { I.brakeHeld = true; e.btnBrake.classList.add('on'); }, () => { I.brakeHeld = false; e.btnBrake.classList.remove('on'); });
    hold(e.btnHorn, () => horn(true), () => horn(false));
    e.btnEmerg.addEventListener('click', () => emerg(!I.emergency));
    const r = this.rh;
    hold(r.rhBrakeBtn, () => { I.brakeHeld = true; r.rhBrakeBtn.classList.add('on'); }, () => { I.brakeHeld = false; r.rhBrakeBtn.classList.remove('on'); });
    hold(r.rhHorn, () => horn(true), () => horn(false));
    r.rhEmerg.addEventListener('click', () => emerg(!I.emergency));
    r.rhDoor.addEventListener('click', () => H.doors && H.doors());
    r.rhLight.addEventListener('click', () => H.headlight && H.headlight());
    r.rhRev.addEventListener('click', () => H.reverse && H.reverse());
    r.rhRadio.addEventListener('click', () => H.radio && H.radio());
    r.rhChat.addEventListener('click', () => H.chat && H.chat());
    { let lp = null, long = false; const vb = r.rhVoice;
      vb.addEventListener('pointerdown', () => { long = false; lp = setTimeout(() => { long = true; H.voiceOff && H.voiceOff(); }, 700); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) vb.addEventListener(ev, () => clearTimeout(lp));
      vb.addEventListener('click', () => { if (long) { long = false; return; } H.voice && H.voice(); }); }
    { const pan = document.getElementById('luxPanel'), set = (v) => { H.cabLight && H.cabLight(v); r.rhLux.classList.toggle('on', v !== 'off'); pan.querySelectorAll('.lx[data-c]').forEach((b) => b.classList.toggle('sel', b.dataset.c === v)); };
      r.rhLux.addEventListener('click', () => { pan.hidden = !pan.hidden; });
      pan.querySelectorAll('.lx[data-c]').forEach((b) => b.addEventListener('click', () => { set(b.dataset.c); pan.hidden = true; }));   // picking a preset (or «إيقاف») closes the panel
      pan.querySelector('#luxPick').addEventListener('input', (ev) => set(ev.target.value)); }
    r.rhPause.addEventListener('click', () => H.pause && H.pause());
    r.rhBack.addEventListener('click', () => H.camera && H.camera());
    r.rhToggle.addEventListener('click', () => this.cycleHud());
    r.rhUp.addEventListener('click', () => this.setNotch(I.notch + 1)); r.rhDn.addEventListener('click', () => this.setNotch(I.notch - 1));
    const lv = (ev) => { const b = r.rhLever.getBoundingClientRect(); this.setNotch(Math.round((1 - (ev.clientY - b.top) / b.height) * 8)); };
    let drag = false; r.rhLever.addEventListener('pointerdown', (ev) => { drag = true; r.rhLever.setPointerCapture && r.rhLever.setPointerCapture(ev.pointerId); lv(ev); ev.preventDefault(); });
    r.rhLever.addEventListener('pointermove', (ev) => { if (drag) lv(ev); }); r.rhLever.addEventListener('pointerup', () => { drag = false; });
    this.hudMode = 0; try { this.hudMode = +localStorage.getItem('qs-hud') || 0; } catch (err) { /* */ } this.applyHud();
    e.btnDoor.addEventListener('click', () => H.doors && H.doors());
    e.btnUp.addEventListener('click', () => this.setNotch(I.notch + 1));
    e.btnDown.addEventListener('click', () => this.setNotch(I.notch - 1));
    this.notchEls.forEach((n, i) => n.addEventListener('click', () => this.setNotch(I.notch === i + 1 ? i : i + 1)));
    e.camBtn.addEventListener('click', () => H.camera && H.camera());
    e.paxCamBtn.addEventListener('click', () => H.paxCam && H.paxCam());
    e.muteBtn.addEventListener('click', () => H.mute && H.mute());
    e.helpBtn.addEventListener('click', () => this.toggleHelp());
    e.helpClose.addEventListener('click', () => this.toggleHelp());
    e.startBtn.addEventListener('click', () => H.start && H.start());
    e.againBtn.addEventListener('click', () => H.restart && H.restart());
    document.addEventListener('visibilitychange', () => { if (document.hidden && H.autoPause) H.autoPause(); });
  }

  /* 0 = full HUD like the reference, 1 = hidden (only the toggle stays) */
  cycleHud() { this.hudMode = this.hudMode ? 0 : 1; try { localStorage.setItem('qs-hud', String(this.hudMode)); } catch (e) { /* */ } this.applyHud(); }
  applyHud() { this.el.hud.classList.toggle('rh-off', this.hudMode === 1); }

  /* The gauge face (rim, gradient, red zone, ticks, labels) never changes while playing, so it's painted once onto an
     offscreen canvas and just blitted every frame; only the needle and the digital number are redrawn live. This avoids
     rebuilding a radial gradient and redrawing ~20 tick marks + text 60 times a second, which was a real stutter source
     on weaker phones. */
  dialFace(W) {
    if (this._dialFace && this._dialFace.width === W) return this._dialFace;
    const R = W / 2 - 8, a0 = 0.75 * Math.PI, sweep = 1.5 * Math.PI, vmax = 160;
    const oc = document.createElement('canvas'); oc.width = oc.height = W; const g = oc.getContext('2d');
    g.save(); g.translate(W / 2, W / 2);
    const gr = g.createRadialGradient(0, 0, 10, 0, 0, R); gr.addColorStop(0, '#6a6e72'); gr.addColorStop(1, '#3d4044');
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = '#d8dadc'; g.fill(); g.beginPath(); g.arc(0, 0, R - 9, 0, 7); g.fillStyle = gr; g.fill();
    g.beginPath(); g.arc(0, 0, R - 22, a0 + sweep * 120 / vmax, a0 + sweep, false); g.strokeStyle = '#e24a3a'; g.lineWidth = 9; g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.font = '600 24px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let v = 0; v <= vmax; v += 10) { const a = a0 + sweep * v / vmax, big = v % 20 === 0, r1 = R - 12, r2 = R - (big ? 28 : 20); g.lineWidth = big ? 3 : 1.5; g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.stroke(); if (big) g.fillText(v, Math.cos(a) * (R - 48), Math.sin(a) * (R - 48)); }
    g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fillStyle = '#aaa'; g.fill();
    g.fillStyle = '#f0b43a'; g.font = '700 26px sans-serif'; g.fillText('السرعة', 0, R * 0.38); g.fillStyle = '#ddd'; g.font = '16px sans-serif'; g.fillText('كم/ساعة', 0, R * 0.38 + 24);
    g.restore();
    this._dialFace = oc; return oc;
  }
  drawDial(h) {
    const c = this.rh.rhDial, g = c.getContext('2d'), W = c.width, R = W / 2 - 8, a0 = 0.75 * Math.PI, sweep = 1.5 * Math.PI, vmax = 160;
    g.clearRect(0, 0, W, W); g.drawImage(this.dialFace(W), 0, 0); g.save(); g.translate(W / 2, W / 2);
    const a = a0 + sweep * Math.min(1, h.kmh / vmax); g.strokeStyle = '#ff5a3c'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * (R - 26), Math.sin(a) * (R - 26)); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 62px sans-serif'; g.fillText(Math.round(h.kmh), 0, R * 0.38 + 66);
    g.restore();
  }

  /* Same idea for the brake dial: the housing, coloured zones and pin are static; only the needle rotates. */
  brakeFace(W, H) {
    if (this._brakeFace && this._brakeFace.width === W) return this._brakeFace;
    const R = 112; const oc = document.createElement('canvas'); oc.width = W; oc.height = H; const g = oc.getContext('2d');
    g.save(); g.translate(W / 2, H - 14);
    g.beginPath(); g.arc(0, 0, R, Math.PI, 2 * Math.PI); g.closePath(); g.fillStyle = '#4a4d51'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#cfd1d3'; g.stroke();
    const col = ['#58c26a', '#e8c63a', '#e24a3a']; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 0, R - 14, Math.PI + i * Math.PI / 3, Math.PI + (i + 1) * Math.PI / 3); g.strokeStyle = col[i]; g.lineWidth = 8; g.stroke(); }
    g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fillStyle = '#e8d9a0'; g.fill(); g.restore();
    this._brakeFace = oc; return oc;
  }
  drawBrake(b) {
    const c = this.rh.rhBrakeDial, g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H); g.drawImage(this.brakeFace(W, H), 0, 0); g.save(); g.translate(W / 2, H - 14);
    const R = 112, a = Math.PI + Math.PI * (0.08 + 0.84 * b); g.strokeStyle = '#eee'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * (R - 22), Math.sin(a) * (R - 22)); g.stroke();
    g.beginPath(); g.arc(Math.cos(a) * (R - 22), Math.sin(a) * (R - 22), 12, 0, 7); g.fillStyle = '#d33'; g.fill(); g.restore();
  }

  toggleHelp() { this.el.help.hidden = !this.el.help.hidden; }

  toast(msg, kind, ms) {
    if (typeof Settings !== 'undefined' && Settings.d && !Settings.d.notif && kind !== 'bad') return;
    const t = this.el.toast; t.textContent = msg; t.className = 'toast ' + (kind || ''); t.hidden = false;
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => (t.hidden = true), ms || 3200);
  }

  set(key, fn, val) { if (this.last[key] !== val) { this.last[key] = val; fn(val); } }

  update(h) {
    const e = this.el, r = this.rh;
    if (this.hudMode === 0 && h.rh) {
      const q = h.rh;
      this.set('rd', () => this.drawDial(h), Math.round(h.kmh));
      this.set('rb', () => this.drawBrake(h.brake), Math.round(h.brake * 20));
      this.set('rl', (v) => { r.rhLimit.firstChild.textContent = v; }, h.limit); r.rhLimit.classList.toggle('over', h.over);
      this.set('rnl', (v) => { r.rhNextLim.textContent = v; r.rhNextLim.hidden = !v; }, q.nextLimit);
      this.set('rsd', (v) => { r.rhSigD.textContent = v; }, q.sigDist);
      this.set('rsig', (v) => { r.rhSigD.parentNode.dataset.s = v; }, q.sig);
      this.set('rdn', (v) => { r.rhName.textContent = v; }, h.nextName);
      this.set('rdd', (v) => { r.rhDist.textContent = v; }, h.dist);
      this.set('rt', (v) => { r.rhTimes.textContent = v; }, q.times);
      this.set('rn', (v) => { r.rhNow.textContent = v; r.rhNow.classList.toggle('late', q.late); }, q.now);
      this.set('rs', (v) => { r.rhSalary.innerHTML = v; }, 'المرتب ' + q.salary + ' ' + U.coinHTML(q.salary, 'sm'));
      this.set('rf', (v) => { r.rhFines.innerHTML = v; }, 'غرامات −' + q.fines + ' ' + U.coinHTML(q.fines, 'sm'));
      this.set('rp', (v) => { r.rhPax.textContent = v; r.rhPax.dataset.m = q.mood >= 70 ? 'g' : q.mood >= 40 ? 'y' : 'r'; }, (q.mood >= 70 ? '😊' : q.mood >= 40 ? '😐' : '😠') + ' ' + q.pax + ' راكب');   // passenger mood face
      this.set('rti', (v) => { r.rhTitle.textContent = v; }, q.title);
      this.set('rr', (v) => { r.rhLine.innerHTML = v; }, q.routeHtml);
      this.set('rk', (v) => { r.rhKnob.style.bottom = (v / 8 * 100) + '%'; r.rhPow.textContent = 'الباور ' + v; }, h.notch);
      r.rhDoor.classList.toggle('on', h.doorsOpen); r.rhHorn.classList.toggle('on', !!this.input.horn); r.rhLight.classList.toggle('on', !!h.lightsOn);
    }
    this.set('spd', (v) => (e.speedNum.textContent = v), Math.round(h.kmh));
    e.speedBar.style.width = Math.min(100, h.kmh / h.vmax * 100) + '%';
    this.set('lim', (v) => { e.limitNum.textContent = v; e.limitMark.style.left = (v / h.vmax * 100) + '%'; }, h.limit);
    e.limitSign.classList.toggle('over', h.over);
    this.set('notch', (v) => this.notchEls.forEach((n, i) => n.classList.toggle('on', i < v)), h.notch);
    e.brakeFill.style.width = Math.round(h.brake * 100) + '%';
    this.set('door', (v) => { e.doorState.textContent = v ? 'الأبواب مفتوحة' : 'الأبواب مقفولة'; e.doorState.classList.toggle('open', v); }, h.doorsOpen);
    this.set('nn', (v) => (e.nextName.textContent = v), h.nextName);
    this.set('nl', (v) => (e.nextLabel.textContent = v), h.nextLabel);
    this.set('nd', (v) => (e.nextDist.textContent = v), h.dist);
    this.set('sc', (v) => (e.score.textContent = v), h.score);
    this.set('clk', (v) => (e.clock.textContent = v), h.clock);
  }

  setCamLabel(txt) { this.el.camBtn.textContent = txt; }
  setMuteLabel(m) { this.el.muteBtn.textContent = m ? 'صامت' : 'صوت'; }

  results(rows, total, grade, title) {
    const e = this.el;
    e.resTitle.textContent = title || 'الرحلة خلصت';
    e.resTable.innerHTML = rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('') + `<tr><td><b>المجموع</b></td><td>${total}</td></tr>`;
    e.resGrade.textContent = grade; e.result.hidden = false;
  }
  workshop(why, fine, coins, onPay, onEnd) {
    const e = this.el;
    e.wsWhy.textContent = why === 'signal' ? 'عديت إشارة حمرا بسرعة والقطر خرج عن القضبان عند التحويلة.' : why === 'collision' ? 'اتصادمت بقطر تاني والقطر خرج عن القضبان.' : why === 'fault' ? 'عطل فني مفاجئ في القطر، لازم يتصلّح قبل ما يكمّل.' : 'السرعة كانت أعلى من اللي القطر يستحمله.';
    const take = Math.min(fine, Math.max(0, coins));
    e.wsPay.innerHTML = `ادفع الغرامة وكمّل (${take} ${U.coinHTML(take, 'sm')})`;
    e.wsPay.onclick = () => { e.workshop.hidden = true; onPay(); };
    e.wsEnd.onclick = () => { e.workshop.hidden = true; onEnd(); };
    e.workshop.hidden = false;
  }
}
