'use strict';
/* Voice chat for the friends' room: every phone that turns the mic on talks to every other phone that has it on, directly (WebRTC), with the
   signalling messages passed through the room's own Realtime Database node (lobbies/<code>/sig/<uid>). No server of ours carries the audio.
   Only Google STUN is used, so on a few mobile networks two phones may not be able to reach each other. */
const Voice = {
  on: false, muted: false, code: '', stream: null, peers: {}, queue: {}, audios: {}, refs: [],
  ICE: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] },
  async start(code, name) {
    if (this.on) return true;
    if (!FB.ok || !FB.rt || !FB.uid) { ui.toast('محتاج إنترنت عشان الصوت', 'bad', 3000); return false; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) { ui.toast('الموبايل أو التطبيق ده مش بيدعم الصوت', 'bad', 3500); return false; }
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); }
    catch (e) { ui.toast('ما قدرتش أفتح المايك. اسمح للتطبيق بالميكروفون من إعدادات الموبايل', 'bad', 4500); return false; }
    this.code = code; this.on = true; this.muted = false;
    const rt = FB.rt, me = FB.uid, base = 'lobbies/' + code, SV = firebase.database.ServerValue;
    const mine = rt.ref(base + '/voice/' + me); await mine.set({ name: String(name || 'سواق').slice(0, 16), t: SV.TIMESTAMP }); mine.onDisconnect().remove(); this.refs.push(mine);
    const sig = rt.ref(base + '/sig/' + me); this.refs.push(sig);
    sig.on('child_added', (snap) => { const v = snap.val(); try { snap.ref.remove(); } catch (e) { /* */ } if (v && v.from && typeof v.d === 'string') this.handle(v.from, v.d).catch(() => {}); });
    const vref = rt.ref(base + '/voice'); this.refs.push(vref);
    vref.on('child_removed', (snap) => this.drop(snap.key));
    const snap = await vref.once('value'); const others = Object.keys(snap.val() || {}).filter((u) => u !== me);
    for (const u of others) this.call(u).catch(() => {});   // the one who joins calls everyone already in; the others just answer
    return true;
  },
  setMuted(m) { this.muted = !!m; if (this.stream) this.stream.getAudioTracks().forEach((t) => { t.enabled = !this.muted; }); },
  send(to, obj) { try { FB.rt.ref('lobbies/' + this.code + '/sig/' + to).push({ from: FB.uid, d: JSON.stringify(obj) }); } catch (e) { /* */ } },
  pc(uid) {
    if (this.peers[uid]) return this.peers[uid];
    const pc = new RTCPeerConnection(this.ICE); this.peers[uid] = pc; this.queue[uid] = [];
    if (this.stream) this.stream.getTracks().forEach((t) => pc.addTrack(t, this.stream));
    pc.onicecandidate = (e) => { if (e.candidate) this.send(uid, { t: 'ice', c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => {
      let a = this.audios[uid]; if (!a) { a = document.createElement('audio'); a.autoplay = true; a.playsInline = true; a.style.display = 'none'; document.body.appendChild(a); this.audios[uid] = a; }
      a.srcObject = e.streams[0]; const p = a.play(); if (p && p.catch) p.catch(() => {});
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.drop(uid); };
    return pc;
  },
  async call(uid) { const pc = this.pc(uid); await pc.setLocalDescription(await pc.createOffer()); this.send(uid, { t: 'offer', s: pc.localDescription.toJSON() }); },
  async handle(from, raw) {
    if (!this.on) return; const m = JSON.parse(raw);
    if (m.t === 'offer') {
      if (this.peers[from]) this.drop(from);
      const pc = this.pc(from); await pc.setRemoteDescription(m.s); for (const c of this.queue[from] || []) await pc.addIceCandidate(c).catch(() => {}); this.queue[from] = [];
      await pc.setLocalDescription(await pc.createAnswer()); this.send(from, { t: 'answer', s: pc.localDescription.toJSON() });
    } else if (m.t === 'answer') {
      const pc = this.peers[from]; if (!pc) return; await pc.setRemoteDescription(m.s); for (const c of this.queue[from] || []) await pc.addIceCandidate(c).catch(() => {}); this.queue[from] = [];
    } else if (m.t === 'ice') {
      const pc = this.peers[from]; if (pc && pc.remoteDescription) await pc.addIceCandidate(m.c).catch(() => {}); else (this.queue[from] = this.queue[from] || []).push(m.c);
    }
  },
  drop(uid) { const pc = this.peers[uid]; if (pc) { try { pc.close(); } catch (e) { /* */ } } delete this.peers[uid]; delete this.queue[uid]; const a = this.audios[uid]; if (a) { try { a.srcObject = null; a.remove(); } catch (e) { /* */ } } delete this.audios[uid]; },
  stop() {
    if (!this.on) return; this.on = false;
    Object.keys(this.peers).forEach((u) => this.drop(u));
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
    try { for (const r of this.refs) r.off(); if (this.refs[0]) this.refs[0].remove(); if (this.refs[1]) this.refs[1].remove(); } catch (e) { /* */ }
    this.refs = []; this.code = '';
  }
};
