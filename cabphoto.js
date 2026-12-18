'use strict';
/* CabPhoto: a photo (anyone's picture) the player sticks anywhere inside the cab: pick a picture, tap the wall / desk / ceiling where it should hang, then make it bigger, smaller or turn it.
 * Kept on this phone only (localStorage 'qs-cabphoto'); shown in the cab camera. The 🖼 button sits in the top bar and only shows in the cab view. */
const CabPhoto = {
  placing: false, st: null, train: null,
  load() { if (this.st) return this.st; try { this.st = JSON.parse(localStorage.getItem('qs-cabphoto') || 'null'); } catch (e) { /* */ } return this.st || (this.st = {}); },
  save() { try { localStorage.setItem('qs-cabphoto', JSON.stringify(this.st)); } catch (e) { if (this.toast) this.toast('مفيش مساحة تكفي لحفظ الصورة'); } },
  toast(m) { /* replaced by main.js */ },
  apply(train) { this.train = train || this.train; if (this.train && this.train.setCabPhoto) this.train.setCabPhoto(this.load()); },
  onCam(isCab) { const b = document.getElementById('photoBtn'); if (b) b.hidden = !isCab; if (!isCab) { this.placing = false; this.hidePanel(); } },
  /* picture file -> small JPEG data URL (max 512 px) */
  pick(file) {
    if (!file) return; const rd = new FileReader();
    rd.onload = () => { const im = new Image(); im.onload = () => {
      const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const st = this.load(); st.img = c.toDataURL('image/jpeg', 0.85); if (!st.p) { st.p = null; } st.w = st.w || 0.4; this.save(); this.apply();
      if (st.p) this.toast('تم تغيير الصورة'); else { this.toast('دوس على المكان اللي عايز تحط فيه الصورة'); this.placing = true; this.hidePanel(); }
    }; im.onerror = () => this.toast('الصورة دي مش شغالة، جرّب غيرها'); im.src = rd.result; };
    rd.readAsDataURL(file);
  },
  /* called by main.js on a tap in the cab while placing: sticks the picture to the surface under the finger */
  place(ev, ray, ndc, camera, train) {
    const cab = train && train.cab; if (!cab) return true;
    ndc.set(ev.clientX / window.innerWidth * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const objs = []; cab.traverse((o) => { if (o.isMesh && o.visible && !o.userData.photo && !(o.parent && o.parent.userData && o.parent.userData.photo) && o.geometry) objs.push(o); });
    const h = ray.intersectObjects(objs, false)[0];
    if (!h || !h.face) { this.toast('دوس على حيطة أو سطح جوه الكابينة'); return true; }
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize(); if (n.dot(ray.ray.direction) > 0) n.negate();
    cab.updateMatrixWorld(true);
    const p = cab.worldToLocal(h.point.clone().addScaledVector(n, 0.015)), qc = new THREE.Quaternion(); cab.getWorldQuaternion(qc);
    const nl = n.clone().applyQuaternion(qc.invert()), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nl);
    const st = this.load(); st.p = p.toArray(); st.q = q.toArray(); st.r = 0; this.save(); this.placing = false; this.apply(train); this.toast('اتحطت ✓');
    return true;
  },
  tweak(k) {
    const st = this.load(); if (!st.img) return this.toast('اختار صورة الأول');
    if (k === 'big') st.w = Math.min(1.4, (st.w || 0.4) * 1.2); else if (k === 'small') st.w = Math.max(0.1, (st.w || 0.4) / 1.2); else if (k === 'turn') st.r = ((st.r || 0) + Math.PI / 12) % (Math.PI * 2);
    this.save(); this.apply();
  },
  remove() { this.st = {}; try { localStorage.removeItem('qs-cabphoto'); } catch (e) { /* */ } this.apply(); this.toast('اتشالت الصورة'); },
  showPanel() {
    this.hidePanel(); const d = document.createElement('div'); d.id = 'photoPanel';
    d.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:60;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:92vw;padding:8px;border-radius:14px;background:rgba(15,20,25,.92);border:1px solid rgba(255,255,255,.18);font-family:inherit';
    const mk = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:#1f2a33;color:#fff;font:inherit;font-size:14px'; b.onclick = (e) => { e.stopPropagation(); f(); }; d.appendChild(b); };
    const fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.style.display = 'none'; fi.onchange = () => { this.pick(fi.files[0]); fi.value = ''; }; d.appendChild(fi);
    mk('📷 اختار صورة', () => fi.click());
    mk('📍 حطها في مكان', () => { if (!this.load().img) return this.toast('اختار صورة الأول'); this.placing = true; this.hidePanel(); this.toast('دوس على المكان اللي عايز تحط فيه الصورة'); });
    mk('➕', () => this.tweak('big')); mk('➖', () => this.tweak('small')); mk('↻', () => this.tweak('turn')); mk('🗑 شيل', () => this.remove()); mk('✕', () => this.hidePanel());
    d.addEventListener('pointerdown', (e) => e.stopPropagation()); document.body.appendChild(d);
  },
  hidePanel() { const d = document.getElementById('photoPanel'); if (d) d.remove(); },
  init() { const b = document.getElementById('photoBtn'); if (b) b.addEventListener('click', () => { document.getElementById('photoPanel') ? this.hidePanel() : this.showPanel(); }); }
};
