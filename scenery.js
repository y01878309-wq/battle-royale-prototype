'use strict';
/* Palms, trees, villages with mosques, telegraph poles and level crossings. */
class Scenery {
  constructor(scene, track, quality, route) {
    this.scene = scene; this.track = track; this.q = quality; this.route = route;
    this.k0 = quality === 'high' ? 1 : quality === 'medium' ? 0.65 : 0.35;
    this.k = this.k0 * Math.min(1.8, 0.6 + 0.4 * route.scale);
    this.R = U.rng(2024);
    this.crossings = []; this.trainS = 0; this.trainLen = 150;
    this.occ = [];   // solid trackside objects (poles, signal posts, buildings) the external cameras must not clip into
  }

  inStation(s) {
    const L = this.track.L;
    return this.route.stations.some((st) => Math.abs(((s - st.s + L / 2) % L + L) % L - L / 2) < st.pl / 2 + 70);
  }

  /* How sandy the ground is at s (0 = green farmland, 1 = desert): Upper Egypt, the coast road to Matrouh and the Red Sea side. */
  sandAt(s) {
    const rg = this.regionAt(s), b = { upper: 0.8, luxor: 0.85, aswan: 0.95, matrouh: 0.9, redsea: 1, newvalley: 1, middle: 0.45, canal: 0.35 }[rg] || 0;
    return b * (0.85 + 0.3 * U.fbm(s / 900, 2.5, 7, 3, 33));
  }

  /* Sand either side of the line where the ground is desert, replacing the farmland pattern. */
  buildSand() {
    const tr = this.track, L = tr.L, step = 30, pos = [], uv = [], idx = [], fr = Track.makeFrame();
    let n = 0, runStart = -1;
    const flush = () => { runStart = -1; };
    const strips = [];
    let cur = null;
    for (let s = 0; s < L; s += step) { const on = this.sandAt(s) > 0.5; if (on) { if (!cur) cur = [s, s]; cur[1] = s + step; } else if (cur) { strips.push(cur); cur = null; } }
    if (cur) strips.push(cur);
    for (const [a, b] of strips) {
      const base = pos.length / 3, m = Math.max(1, Math.round((b - a) / step));
      for (let k = 0; k <= m; k++) {
        const sc = a + (b - a) * k / m, riverEdge = World.riverLat(sc) - World.riverWidth(sc) / 2 - 14;
        const left = -700, right = Math.min(700, riverEdge);
        for (const [lat, u] of [[left, 0], [-26, 1], [26, 2], [right, 3]]) { const w = tr.at(sc, lat, 0.04); pos.push(w.x, w.y, w.z); uv.push(lat / 40, sc / 40); }
      }
      for (let k = 0; k < m; k++) for (const q of [0, 2]) { const i = base + k * 4 + q, j = i + 4; idx.push(i, j, i + 1, i + 1, j, j + 1); }
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const t = Tex.sand(); t.repeat.set(1, 1);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, color: 0xffe6b8, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    m.receiveShadow = true; this.scene.add(m);
  }

  /* Region of the nearest station to s (see regionOf in data.js). */
  regionAt(s) {
    const L = this.track.L; let best = 'delta', bd = 1e12;
    for (const st of this.route.stations) { const d = Math.abs(((s - st.s + L / 2) % L + L) % L - L / 2); if (d < bd) { bd = d; best = regionOf(st.name); } }
    return best;
  }

  /* A random place beside the line that is not on the track, a station or the river. */
  spot(minLat, maxLeft, R) {
    for (let i = 0; i < 40; i++) {
      const s = R() * this.track.L, left = R() < 0.62;
      let lat;
      if (left) lat = -(minLat + Math.pow(R(), 1.6) * maxLeft);
      else { const edge = World.riverLat(s) - World.riverWidth(s) / 2 - 28; if (edge <= minLat + 8) continue; lat = minLat + R() * (edge - minLat); }
      if (R() < this.sandAt(s) * 0.55) continue;   // fewer trees and houses in the desert
      if (left && lat > -42 && this.urban(s) > 0.4) continue;   // keep the highway strip beside built-up stretches free of trees
      if (Math.abs(lat) < 14 + 0 && this.inStation(s)) continue;
      if (this.inStation(s) && Math.abs(lat) < 60) continue;
      return { s, lat };
    }
    return null;
  }

  async build() {
    // Cairo metro lines 1-3 are underground end to end: no desert, palms, villages, level crossings, apartment blocks, highway or overpasses
    // (nothing of the surface railway), only the tunnel with the line's own masts and signals inside it
    if (['metro1', 'metro2', 'metro3'].includes(this.route.line && this.route.line.id)) {
      U.setProgress(0.8, 'النفق…'); this.buildPoles(); await U.tick(); this.buildTunnels(); U.setProgress(0.95, 'النفق…'); await U.tick(); return;
    }
    U.setProgress(0.52, 'الرمال…'); this.buildSand(); U.setProgress(0.55, 'النخيل والشجر…'); this.buildPalms(); await U.tick();
    U.setProgress(0.68, 'القرى والمآذن…'); this.buildVillages(); await U.tick();
    this.buildShubra();
    U.setProgress(0.82, 'أعمدة التلغراف والمزلقانات…'); this.buildPoles(); this.buildCrossings(); this.buildValley(); await U.tick();
    U.setProgress(0.9, 'العمارات والطريق السريع…'); this.buildBlocks(); this.buildTraffic(); this.buildOverpasses(); this.buildTunnels(); await U.tick();
  }

  buildPalms() {
    const R = this.R, n = Math.floor(2000 * this.k), tr = this.track;
    // frond crown: 14 arched leaves around the top of the trunk
    const parts = [];
    for (let i = 0; i < 14; i++) {
      const g = new THREE.PlaneGeometry(1.9, 5, 2, 6), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v), y = p.getY(v), t = (y + 2.5) / 5;
        p.setXYZ(v, x * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.05))), 1.5 * t - 3.1 * t * t + (i % 3) * 0.25, t * 5);
      }
      g.rotateY((i / 14) * Math.PI * 2 + (i % 2) * 0.2); g.computeVertexNormals(); parts.push(g);
    }
    const crown = U.merge(parts);
    const trunkG = new THREE.CylinderGeometry(0.2, 0.34, 1, 7, 1, true); trunkG.translate(0, 0.5, 0);
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x6d5a40, roughness: 1 }), n);
    const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ map: Tex.frond(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, color: 0xdfeacb }), n);
    const o = new THREE.Object3D(), top = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const clusters = []; for (let i = 0; i < 70; i++) { const p = this.spot(18, 420, R); if (p) clusters.push(p); }
    let c = 0;
    for (let i = 0; i < n; i++) {
      let s, lat;
      if (R() < 0.6 && clusters.length) { const cl = clusters[Math.floor(R() * clusters.length)]; s = cl.s + (R() - 0.5) * 90; lat = cl.lat + (R() - 0.5) * 70; }
      else { const p = this.spot(16, 420, R); if (!p) continue; s = p.s; lat = p.lat; }
      if (lat > 0 && lat > World.riverLat(s) - World.riverWidth(s) / 2 - 22) continue;
      if (Math.abs(lat) < 11 || (this.inStation(s) && Math.abs(lat) < 60)) continue;
      if (lat < 0 && lat > -42 && this.urban(s) > 0.4) continue;   // no palms on the highway
      const w = tr.at(s, lat, 0), h = 6 + R() * 9, sc = 0.8 + R() * 0.5;
      const lx = (R() - 0.5) * 0.12, lz = (R() - 0.5) * 0.12;
      o.position.copy(w); o.rotation.set(lx, R() * 6.28, lz); o.scale.set(sc, h, sc); o.updateMatrix(); trunk.setMatrixAt(c, o.matrix);
      top.copy(up).applyEuler(o.rotation).multiplyScalar(h).add(w);
      o.position.copy(top); o.scale.setScalar(sc * (0.9 + h / 20)); o.updateMatrix(); crowns.setMatrixAt(c, o.matrix);
      c++;
    }
    trunk.count = crowns.count = c;
    trunk.castShadow = crowns.castShadow = true; trunk.receiveShadow = true;
    this.scene.add(trunk, crowns);

    // Broadleaf trees (ficus, eucalyptus) for variety.
    const tn = Math.floor(450 * this.k);
    const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.95 }), tn);
    const tg = new THREE.CylinderGeometry(0.15, 0.25, 1, 6); tg.translate(0, 0.5, 0);
    const stem = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), tn);
    const col = new THREE.Color(); c = 0;
    for (let i = 0; i < tn; i++) {
      const p = this.spot(14, 380, R); if (!p) continue;
      if (p.lat > 0 && p.lat > World.riverLat(p.s) - World.riverWidth(p.s) / 2 - 22) continue;
      const w = tr.at(p.s, p.lat, 0), h = 3 + R() * 4, r = 2 + R() * 2.4;
      o.position.copy(w); o.rotation.set(0, 0, 0); o.scale.set(1, h, 1); o.updateMatrix(); stem.setMatrixAt(c, o.matrix);
      o.position.set(w.x, h + r * 0.6, w.z); o.scale.set(r, r * 0.85, r); o.rotation.y = R() * 6; o.updateMatrix(); canopy.setMatrixAt(c, o.matrix);
      canopy.setColorAt(c, col.setHSL(0.24 + R() * 0.07, 0.4, 0.2 + R() * 0.1)); c++;
    }
    canopy.count = stem.count = c; canopy.instanceColor.needsUpdate = true;
    canopy.castShadow = stem.castShadow = true; this.scene.add(canopy, stem);
    this.realTrees(R, tr);
  }

  /* real Sketchfab trees (date palm, oak, maple) as instanced meshes on top of the procedural ones; skipped when the models are not loaded */
  realTrees(R, tr) {
    if (typeof Models === 'undefined') return;
    const o = new THREE.Object3D(), sets = [['palm3d', 190, false], ['oak3d', 70, true], ['maple3d', 30, true]];
    for (const [name, n0, damp] of sets) {
      const b = Models.ready[name] && Models.bake(name, Models.DEFS[name].len); if (!b) continue;
      const n = Math.floor(n0 * this.k), list = [];
      for (let i = 0; i < n; i++) {
        const p = this.spot(14, 380, R); if (!p) continue;
        if (p.lat > 0 && p.lat > World.riverLat(p.s) - World.riverWidth(p.s) / 2 - 22) continue;
        if (damp && R() < this.sandAt(p.s) * 0.85) continue;
        if (Math.abs(p.lat) < 11 || (this.inStation(p.s) && Math.abs(p.lat) < 60)) continue;
        if (p.lat < 0 && p.lat > -42 && this.urban(p.s) > 0.4) continue;
        const w = tr.at(p.s, p.lat, 0), sc = 0.8 + R() * 0.5;
        o.position.copy(w); o.rotation.set(0, R() * 6.28, 0); o.scale.setScalar(sc); o.updateMatrix(); list.push(o.matrix.clone());
      }
      chunkInstances(b.geo, b.mats, list, null, 260, { maxScale: 1.4 }).forEach((im) => this.scene.add(im));   // only the groups in view are drawn
    }
  }

  buildVillages() {
    const R = this.R, tr = this.track, nv = Math.floor(22 * Math.max(this.k0, 0.5) * Math.min(2.5, this.route.scale)), wallTex = Tex.wall(), roofTex = Tex.roof();
    const wallM = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
    const roofM = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 1 });
    const mats = [wallM, wallM, roofM, roofM, wallM, wallM];
    const per = [[], [], [], []];
    const grid = new Map(), o = new THREE.Object3D(), fr = Track.makeFrame();
    const tanks = [], rebar = [];
    for (let v = 0; v < nv; v++) {
      const p = this.spot(50, 200, R); if (!p) continue; p.rg = this.regionAt(p.s);
      const cnt = Math.floor((24 + R() * 30) * Math.max(this.k, 0.5));
      tr.frame(p.s, fr); const yaw = Math.atan2(fr.fwd.x, fr.fwd.z);
      for (let i = 0; i < cnt; i++) {
        const dx = (R() - 0.5) * 150, dz = (R() - 0.5) * 120;
        const w = tr.at(p.s + dz, p.lat + dx, 0);
        const lat = p.lat + dx, s = p.s + dz;
        if (Math.abs(lat) < 24 || (this.inStation(s) && Math.abs(lat) < 70)) continue;
        if (lat > 0 && lat > World.riverLat(s) - World.riverWidth(s) / 2 - 30) continue;
        const key = Math.round(w.x / 12) + ',' + Math.round(w.z / 12); if (grid.has(key)) continue; grid.set(key, 1);
        const rg = p.rg, f = rg === 'upper' || rg === 'aswan' ? (R() < 0.6 ? 1 : 2) : rg === 'cairo' || rg === 'alex' ? (R() < 0.15 ? 2 : 3) : R() < 0.4 ? 1 : R() < 0.65 ? 2 : 3, sx = 6 + R() * 5, sz = 6 + R() * 4;
        const a = yaw + (R() < 0.15 ? (R() - 0.5) * 1.2 : 0);
        o.position.copy(w); o.rotation.set(0, a, 0); o.scale.set(sx, 1, sz); o.updateMatrix();
        per[f].push({ m: o.matrix.clone(), t: R(), rg });
        const roofY = 3.2 * f;
        if (R() < 0.4) { o.position.set(w.x, roofY + 0.6, w.z); o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); o.updateMatrix(); tanks.push(o.matrix.clone()); }
        if (f > 1 && R() < 0.35) for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const lx = ox * sx * 0.45, lz = oz * sz * 0.45, c = Math.cos(a), sn = Math.sin(a);
          o.position.set(w.x + lx * c + lz * sn, roofY + 0.8, w.z - lx * sn + lz * c); o.rotation.set(0, a, 0); o.scale.set(1, 1, 1); o.updateMatrix(); rebar.push(o.matrix.clone());
        }
      }
      this.addMosque(p.s + 10, p.lat + (R() - 0.5) * 30, yaw);
    }
    const tints = [[1, .93, .8], [.95, .82, .7], [.82, .88, .9], [.96, .9, .62], [.85, .84, .82], [1, 1, .97], [.9, .72, .62]];
    // house colours by region: red brick in the Delta, mud and sand in Upper Egypt, bright Nubian colours near Aswan
    const RT = {
      delta: [[.95, .42, .3], [.88, .34, .24], [.8, .3, .21], [.92, .45, .33], [.75, .27, .19], [.85, .33, .25], [.9, .52, .4], [.85, .84, .82]],
      cairo: [[.85, .84, .82], [.95, .88, .75], [.9, .8, .7], [.8, .82, .85]],
      alex: [[1, 1, .97], [.95, .95, .9], [.85, .9, .95], [.92, .88, .8]],
      canal: [[1, .93, .6], [.95, .85, .55], [.9, .9, .85], [.9, .7, .55]],
      middle: [[.9, .78, .6], [.85, .72, .55], [.95, .85, .7], [.8, .7, .58]],
      upper: [[.82, .68, .5], [.78, .62, .45], [.88, .74, .56], [.7, .6, .48]],
      luxor: [[.9, .76, .55], [.85, .7, .5], [.95, .85, .65]],
      matrouh: [[1, 1, .95], [.95, .93, .85], [.85, .9, .95]],
      redsea: [[.92, .85, .7], [.85, .8, .7]],
      newvalley: [[.85, .7, .52], [.78, .64, .48]],
      aswan: [[1, .55, .4], [1, .85, .35], [.4, .75, .8], [.95, .9, .85], [.75, .5, .7], [.5, .75, .5]]
    };
    const col = new THREE.Color();
    for (let f = 1; f <= 3; f++) {
      const list = per[f]; if (!list.length) continue;
      const g = new THREE.BoxGeometry(1, 3.2 * f, 1); g.translate(0, 1.6 * f, 0);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * f);
      const im = new THREE.InstancedMesh(g, mats, list.length);
      list.forEach((h, i) => { im.setMatrixAt(i, h.m); const pal = RT[h.rg] || tints, t = pal[Math.floor(h.t * pal.length) % pal.length]; im.setColorAt(i, col.setRGB(t[0], t[1], t[2])); });
      im.instanceColor.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; this.scene.add(im);
    }
    if (tanks.length) {
      const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 0.7, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.5 }), tanks.length);
      tanks.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; this.scene.add(im);
    }
    if (rebar.length) {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 1.6, 0.28), new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 1 }), rebar.length);
      rebar.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; this.scene.add(im);
    }
  }

  /* Shubra El-Namla (between Tanta and Kafr El-Zayat): a canal with palms along the line, red-brick houses with rebar and water tanks, a minaret, the level crossing just past the halt. */
  buildShubra() {
    const st = this.route.stations.find((x) => x.name === 'شبرا النملة'); if (!st) return;
    const tr = this.track, R = U.rng(77), s0 = st.s + st.pl / 2 + 380, L = tr.L, yawAt = (s) => { const a = tr.at(s, 0, 0), b = tr.at(s + 6, 0, 0); return Math.atan2(b.x - a.x, b.z - a.z); };
    // irrigation canal on the left, 430 m long, with grassy banks
    { const pos = [], idx = [], N = 36, lats = [-17, -20.5, -26.5, -30];
      for (let k = 0; k <= N; k++) { const sc = s0 - 215 + 430 * k / N; for (const lat of lats) { const w = tr.at(sc, lat, 0.07); pos.push(w.x, w.y, w.z); } }
      for (let k = 0; k < N; k++) for (let q = 0; q < 3; q++) { const i = k * 4 + q, j = i + 4; idx.push(i, j, i + 1, i + 1, j, j + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const mats = [new THREE.MeshStandardMaterial({ color: 0x5d8f3a, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x3b7f93, roughness: 0.15, metalness: 0.4 }), new THREE.MeshStandardMaterial({ color: 0x5d8f3a, roughness: 1 })];
      g.clearGroups(); for (let q = 0; q < 3; q++) g.addGroup(q * 6, 6, q);   // (per-quad groups are rebuilt below)
      g.clearGroups(); const per = N * 6; for (let k = 0; k < N; k++) for (let q = 0; q < 3; q++) g.addGroup(k * 18 + q * 6, 6, q);
      const m = new THREE.Mesh(g, mats); m.receiveShadow = true; this.scene.add(m); }
    // a row of palms on the far bank (merged leaf crowns on thin trunks)
    { const parts = []; for (let i = 0; i < 14; i++) { const g = new THREE.PlaneGeometry(1.9, 5, 2, 6), p = g.attributes.position;
        for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), t = (y + 2.5) / 5; p.setXYZ(v, x * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.05))), 1.5 * t - 3.1 * t * t + (i % 3) * 0.25, t * 5); }
        g.rotateY((i / 14) * Math.PI * 2 + (i % 2) * 0.2); g.computeVertexNormals(); parts.push(g); }
      const crown = U.merge(parts), cm = new THREE.MeshStandardMaterial({ map: Tex.frond(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, color: 0xdfeacb }), tm = new THREE.MeshStandardMaterial({ color: 0x6d5a40, roughness: 1 });
      for (let i = 0; i < 16; i++) { const sc = s0 - 200 + i * 26 + R() * 10, lat = -33 - R() * 5, h = 9 + R() * 5, w = tr.at(sc, lat, 0), grp = new THREE.Group();
        const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, h, 7), tm); tk.position.y = h / 2; grp.add(tk); const cr = new THREE.Mesh(crown, cm); cr.position.y = h; cr.rotation.y = R() * 6; grp.add(cr);
        grp.position.copy(w); this.scene.add(grp); } }
    const faceTrack = (g, w, sc) => { const p0 = tr.at(sc, 0, 0); g.rotation.y = Math.atan2(p0.x - w.x, p0.z - w.z); };   // local +z points at the line
    const shade = (g) => g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    const label = (txt, w, h, bg, fg) => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.max(64, Math.round(512 * h / w)); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = fg; x.font = 'bold ' + Math.round(c.height * 0.58) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText(txt, c.width / 2, c.height / 2);
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); };
    const ribbon = (sA, sB, lat0, lat1, y, color, rough, metal) => { const pos = [], idx = [], N = 24; for (let k = 0; k <= N; k++) { const sc = sA + (sB - sA) * k / N; for (const lat of [lat0, lat1]) { const w = tr.at(sc, lat, y); pos.push(w.x, w.y, w.z); } }
      for (let k = 0; k < N; k++) { const i = k * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal || 0, side: THREE.DoubleSide })); m.receiveShadow = true; this.scene.add(m); };
    // red-brick houses: ONE straight row on the right, side by side, every house facing the line
    const brick = [0xa3432c, 0x9b3d28, 0xb2502f, 0x8f3a26], roof = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 1 }), tank = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.5 }), bar = new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 1 });
    const ROWLAT = 38, HW = 11;
    for (let i = 0; i < 18; i++) {
      const sc = s0 - 230 + i * (HW + 1.6), fl = 1 + Math.floor(R() * 3), wd = HW, dp = 9, hh = 3.1 * fl;
      const w = tr.at(sc, ROWLAT, 0), g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(wd, hh, dp), new THREE.MeshStandardMaterial({ color: brick[i % brick.length], roughness: 0.95 })); b.position.y = hh / 2; g.add(b);
      const r = new THREE.Mesh(new THREE.BoxGeometry(wd + 0.4, 0.3, dp + 0.4), roof); r.position.y = hh + 0.15; g.add(r);
      for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const rb = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.5, 0.25), bar); rb.position.set(ox * wd * 0.45, hh + 1.0, oz * dp * 0.45); g.add(rb); }
      if (R() < 0.6) { const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.2, 12), tank); tk.position.set(wd * 0.2, hh + 0.9, 0); g.add(tk); }
      for (let k = 0; k < fl; k++) for (let q = -1; q <= 1; q += 2) { const wi = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), new THREE.MeshStandardMaterial({ color: 0x23323f, roughness: 0.2, metalness: 0.3 })); wi.position.set(q * wd * 0.22, 1.7 + k * 3.1, dp / 2 + 0.02); g.add(wi); }
      g.position.copy(w); faceTrack(g, w, sc); shade(g); this.scene.add(g);
    }
    // wedding hall at the end of the row: cream box, glowing coloured light strips and a sign
    { const sc = s0 + 14, w = tr.at(sc, ROWLAT + 4, 0), g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(26, 11, 17), new THREE.MeshStandardMaterial({ color: 0xf0e2c0, roughness: 0.85 })); body.position.y = 5.5; g.add(body);
      const cols = [0xff3b6b, 0xffd23b, 0x3bd1ff, 0x7dff5a, 0xb35bff];
      for (let k = 0; k < 5; k++) { const L = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 0.2), new THREE.MeshBasicMaterial({ color: cols[k] })); L.position.set(-10.4 + k * 5.2, 9.6, 8.6); g.add(L); const L2 = L.clone(); L2.position.y = 1.2; g.add(L2); }
      const door = new THREE.Mesh(new THREE.BoxGeometry(5, 5.5, 0.3), new THREE.MeshStandardMaterial({ color: 0xc8a24a, metalness: 0.5, roughness: 0.4 })); door.position.set(0, 2.75, 8.6); g.add(door);
      const sign = label('قاعة أفراح', 12, 2.6, '#7a1230', '#ffe08a'); sign.position.set(0, 12.6, 8.6); g.add(sign);
      g.position.copy(w); faceTrack(g, w, sc); shade(g); this.scene.add(g); }
    // factory beyond it: long grey shed with a saw-tooth roof and a striped chimney
    { const sc = s0 + 62, w = tr.at(sc, ROWLAT + 8, 0), g = new THREE.Group();
      const shed = new THREE.Mesh(new THREE.BoxGeometry(40, 9, 22), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.7, metalness: 0.3 })); shed.position.y = 4.5; g.add(shed);
      for (let k = 0; k < 4; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(9, 2.6, 22), new THREE.MeshStandardMaterial({ color: 0x6f787d, roughness: 0.6, metalness: 0.4 })); t.position.set(-15 + k * 10, 10.3, 0); g.add(t); }
      for (let k = 0; k < 6; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(1.15 - k * 0.04, 1.25 - k * 0.04, 4, 12), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xeeeeee : 0xc8321e, roughness: 0.8 })); st.position.set(18, 11 + k * 4, -6); g.add(st); }
      const sign = label('مصنع', 7, 2.2, '#1d3b6e', '#ffffff'); sign.position.set(0, 7.2, 11.05); g.add(sign);
      g.position.copy(w); faceTrack(g, w, sc); shade(g); this.scene.add(g); }
    // behind the houses: the expressway (real road mesh and moving cars, built in buildTraffic) and then the canal
    this.xRuns = (this.xRuns || []).concat([[s0 - 300, s0 + 300, 68, 14]]);
    ribbon(s0 - 300, s0 + 300, 80, 94, 0.07, 0x3b7f93, 0.15, 0.4);   // canal
    this.addMosque(s0 - 120, -62, yawAt(s0), 'جامع الحصري');
  }

  addMosque(s, lat, yaw, name) {
    (this.mosques = this.mosques || []).push(s);
    const w = this.track.at(s, lat, 0), g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 });
    const dome = new THREE.MeshStandardMaterial({ color: 0x4f7f6c, roughness: 0.45, metalness: 0.2 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(13, 8, 13), stone); body.position.y = 4; g.add(body);
    const d = new THREE.Mesh(new THREE.SphereGeometry(4.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), dome); d.position.y = 8; g.add(d);
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 2, 6), new THREE.MeshStandardMaterial({ color: 0xd8b04a, metalness: 0.8, roughness: 0.3 })); fin.position.y = 14; g.add(fin);
    const mx = 8, shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 24, 12), stone); shaft.position.set(mx, 12, mx); g.add(shaft);
    const bal = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.5, 0.6, 12), stone); bal.position.set(mx, 19, mx); g.add(bal);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 5, 12), stone); top.position.set(mx, 22, mx); g.add(top);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3, 12), dome); cone.position.set(mx, 26, mx); g.add(cone);
    const cres = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.07, 6, 12, Math.PI * 1.5), fin.material); cres.position.set(mx, 28.2, mx); g.add(cres);
    if (name) { const c = document.createElement('canvas'); c.width = 512; c.height = 112; const x = c.getContext('2d'); x.fillStyle = '#1f5d4a'; x.fillRect(0, 0, 512, 112); x.fillStyle = '#ffffff'; x.font = 'bold 66px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText(name, 256, 58);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); sg.position.set(0, 9.4, 6.6); g.add(sg); }
    g.position.copy(w); { const p0 = this.track.at(s, 0, 0); g.rotation.y = name ? Math.atan2(p0.x - w.x, p0.z - w.z) : yaw; } g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    this.scene.add(g);
  }

  /* Metro tunnels: a closed concrete tube (walls, roof, light strips) around the line between two named stations, with a portal frame at each mouth.
     It is a wide, tall tube so the masts, signals and platforms inside it stay inside. */
  buildTunnels() {
    const id = this.route.line && this.route.line.id, stn = this.route.stations, full = ['metro1', 'metro2', 'metro3'].includes(id);
    // the three Cairo metro lines run underground end to end here (a metro is a tunnel, not a surface railway); light rail and monorail stay on the surface
    if (!full || !stn || stn.length < 2) return;
    const A = stn[0], B = stn[stn.length - 1];
    const tr = this.track, sA = Math.max(0, A.s - 160), sB = Math.min(tr.L - 2, B.s + B.pl + 160), W = 8.5, H = 9.6;
    const concrete = new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.95, side: THREE.DoubleSide }), roofM = new THREE.MeshStandardMaterial({ color: 0x4b4944, roughness: 1, side: THREE.DoubleSide });
    const strip = (lat0, y0, lat1, y1, mat) => { const n = Math.ceil((sB - sA) / 12), pos = [], idx = [];
      for (let k = 0; k <= n; k++) { const sc = sA + (sB - sA) * k / n; for (const [lt, yy] of [[lat0, y0], [lat1, y1]]) { const w = tr.at(sc, lt, yy); pos.push(w.x, w.y, w.z); } }
      for (let k = 0; k < n; k++) { const i = k * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; this.scene.add(m); };
    strip(-W, 0, -W, H, concrete); strip(W, 0, W, H, concrete); strip(-W, H, W, H, roofM);
    // light strips: two rows of warm glowing bars along the roof
    const nl = Math.floor((sB - sA) / 16), bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.12, 4), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }), nl * 2), o = new THREE.Object3D(); let c = 0;
    for (let k = 0; k < nl; k++) { const sc = sA + 8 + k * 16, a = tr.at(sc, 0, 0), b = tr.at(sc + 4, 0, 0), yaw = Math.atan2(b.x - a.x, b.z - a.z); for (const lt of [-3.2, 3.2]) { const w = tr.at(sc, lt, H - 0.1); o.position.set(w.x, w.y, w.z); o.rotation.set(0, yaw, 0); o.updateMatrix(); bars.setMatrixAt(c++, o.matrix); } }
    bars.count = c; bars.frustumCulled = false; this.scene.add(bars);
    // lower walls: pale tile band, so the tube reads as a metro and not as a plain pipe
    const tile = new THREE.MeshStandardMaterial({ color: 0xd9d4c4, roughness: 0.6, side: THREE.DoubleSide });
    strip(-W + 0.06, 0, -W + 0.06, 3.4, tile); strip(W - 0.06, 0, W - 0.06, 3.4, tile);
    // stations: bright ceiling panels over the platform and a name board on both walls
    const sign = (txt) => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#0b3d91'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#fff'; x.font = 'bold 74px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText(txt, 256, 68);
      return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) }); };
    const panelN = stn.reduce((n, st) => n + Math.ceil((st.pl + 20) / 6), 0), panels = new THREE.InstancedMesh(new THREE.BoxGeometry(5.5, 0.12, 1.4), new THREE.MeshBasicMaterial({ color: 0xffffff }), panelN), po = new THREE.Object3D(); let pc = 0;
    for (const st of stn) {
      if (st.s < sA - 5 || st.s > sB) continue;
      for (let sc = st.s - 10; sc <= st.s + st.pl + 10 && pc < panelN; sc += 6) { const a = tr.at(sc, 0, 0), b = tr.at(sc + 3, 0, 0), w = tr.at(sc, 0, H - 0.08); po.position.set(w.x, w.y, w.z); po.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0); po.updateMatrix(); panels.setMatrixAt(pc++, po.matrix); }
      const mat = sign(st.name);
      for (const side of [-1, 1]) for (const off of [0.2, 0.8]) { const sc = st.s + st.pl * off, w = tr.at(sc, side * (W - 0.15), 5.2), p0 = tr.at(sc, 0, 5.2), m = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.75), mat); m.position.set(w.x, w.y, w.z); m.rotation.y = Math.atan2(p0.x - w.x, p0.z - w.z); this.scene.add(m); }
    }
    panels.count = pc; panels.frustumCulled = false; this.scene.add(panels);
    // portals: two piers and a lintel at each mouth
    const portal = (sc) => { const a = tr.at(sc, 0, 0), b = tr.at(sc + 4, 0, 0), yaw = Math.atan2(b.x - a.x, b.z - a.z), mk = (lat, y, w, h) => { const q = tr.at(sc, lat, y + h / 2), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), concrete); m.position.set(q.x, q.y, q.z); m.rotation.y = yaw; m.castShadow = true; m.receiveShadow = true; this.scene.add(m); };
      mk(-W - 1.2, 0, 2.6, H + 2.4); mk(W + 1.2, 0, 2.6, H + 2.4); mk(0, H, 2 * W + 5.2, 2.4); };
    portal(sA); portal(sB);
  }

  /* How built-up the ground beside the line is at s (0..1): rows of apartment blocks appear where it is high. */
  urban(s) {
    const rg = this.regionAt(s), base = { cairo: 0.75, delta: 0.55, alex: 0.7, canal: 0.5, middle: 0.38, matrouh: 0.3, upper: 0.2, luxor: 0.25, aswan: 0.15, redsea: 0.1, newvalley: 0.15 }[rg] || 0.4;
    let u = base * (0.45 + 1.1 * U.fbm(s / 700, 0.5, 5, 3, 21));
    if (this._shub === undefined) { const st = this.route.stations.find((x) => x.name === 'شبرا النملة'); this._shub = st ? st.s + st.pl / 2 + 380 : null; }
    if (this._shub !== null) { const L = this.track.L, d = Math.abs(((s - this._shub + L / 2) % L + L) % L - L / 2), k = U.clamp((d - 500) / 500, 0, 1); u *= 0.05 + 0.95 * k * k * (3 - 2 * k); }   // Shubra El-Namla is open farmland and brick houses, not tower blocks
    return u;
  }

  /* Rows of tall apartment blocks along both sides, with shops on the ground floor, and a highway beside them. */
  /* Concrete road overpasses across the tracks in built-up areas: deck, railings, piers and two sloped approaches. */
  buildOverpasses() {
    const tr = this.track, L = tr.L, R = U.rng(515), H = 6.4, W = 60;
    const conc = new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.95 }), road = new THREE.MeshStandardMaterial({ color: 0x3a3b3d, roughness: 0.95 }), rail = new THREE.MeshStandardMaterial({ color: 0xb4b0a6, roughness: 0.9 });
    const a = new THREE.Vector3(), b = new THREE.Vector3(), grp = new THREE.Group(), add = (g, m, x, y, z, ry, rx) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry, 0, 'YXZ'); grp.add(o); return o; };
    for (let s = 600; s < L - 600; s += 650 + R() * 500) {
      if (this.inStation(s) || this.urban(s) < 0.4 || this.crossings.some((c) => Math.abs(c.s - s) < 120)) continue;
      tr.at(s - 2, 0, 0, a); tr.at(s + 2, 0, 0, b); const ry = Math.atan2(b.x - a.x, b.z - a.z), c = tr.at(s, 0, 0, new THREE.Vector3()), cs = Math.cos(ry), sn = Math.sin(ry);
      const place = (lat, y, g, m, rz) => add(g, m, c.x + cs * lat, y, c.z - sn * lat, ry, rz);
      place(0, H, new THREE.BoxGeometry(W, 0.9, 10), conc); place(0, H + 0.47, new THREE.BoxGeometry(W, 0.06, 7.6), road);
      for (const sd of [-1, 1]) {
        const o1 = (z) => { const o = add(new THREE.BoxGeometry(W, 0.9, 0.35), rail, c.x + sn * z, H + 0.9, c.z + cs * z, ry); return o; }; o1(sd * 4.6);
        for (const px of [-1, 1]) {   // piers at both ends and a ramp down to the ground
          const lat = px * (W / 2 - 4); add(new THREE.BoxGeometry(2.2, H, 8), conc, c.x + cs * lat + sn * sd * 0, H / 2, c.z - sn * lat, ry);
        }
      }
      for (const px of [-1, 1]) {
        const len = 38, ang = Math.atan(H / len), lat = px * (W / 2 + len / 2 * Math.cos(ang) - 0.5), o = add(new THREE.BoxGeometry(len, 0.9, 10), conc, c.x + cs * lat, H / 2 - 0.2, c.z - sn * lat, ry);
        o.rotation.set(0, ry, 0, 'YXZ'); o.rotateZ(-px * ang);
      }
    }
    this.scene.add(grp);
  }

  buildBlocks() {
    const tr = this.track, L = tr.L, R = U.rng(909), fr = Track.makeFrame(), o = new THREE.Object3D();
    const aptM = new THREE.MeshStandardMaterial({ map: Tex.apt(), roughness: 0.95 }), shopM = new THREE.MeshStandardMaterial({ map: Tex.shops(), roughness: 0.9 });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 1 });
    const per = {}, shops = [], tanks = [], runs = [];
    let run = null;
    const step = 14;
    for (let s = 60; s < L - 60; s += step) {
      const u = this.urban(s), on = u > 0.5 && !this.inStation(s);
      if (!on) { if (run) { if (run[1] - run[0] > 120) runs.push(run); run = null; } continue; }
      if (!run) run = [s, s];
      run[1] = s;
      tr.frame(s, fr); const yaw = Math.atan2(fr.fwd.x, fr.fwd.z);
      for (const side of [-1, 1]) {
        const lat = side * (side < 0 ? 44 : 40) + (R() - 0.5) * 3;
        if (side > 0 && lat > World.riverLat(s) - World.riverWidth(s) / 2 - 36) continue;
        if (R() < 0.12) continue;                                                                           // gap between blocks
        const rg = this.regionAt(s), tall = rg === 'cairo' || rg === 'alex' ? 6 : 4, F = tall + Math.floor(R() * 4), w = tr.at(s, lat, 0);
        o.position.copy(w); o.rotation.set(0, yaw, 0); o.scale.set(14, 1, 11 + R() * 2); o.updateMatrix();
        (per[F] = per[F] || []).push({ m: o.matrix.clone(), t: R() });
        o.position.y = 0; o.scale.set(14.2, 1, 11.2); o.updateMatrix(); shops.push(o.matrix.clone());
        if (R() < 0.5) { o.position.set(w.x, F * 3.2 + 0.7, w.z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); tanks.push(o.matrix.clone()); }
      }
    }
    if (run && run[1] - run[0] > 120) runs.push(run);
    this.runs = runs;
    const tints = [[1, .9, .8], [.95, .78, .62], [.85, .8, .72], [.9, .7, .55], [1, .95, .85], [.78, .72, .65], [.92, .82, .6]], col = new THREE.Color();
    for (const F of Object.keys(per)) {
      const list = per[F], n = +F, g = new THREE.BoxGeometry(1, 3.2 * n, 1); g.translate(0, 1.6 * n, 0);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * n / 2);
      const im = new THREE.InstancedMesh(g, [aptM, aptM, roofM, roofM, aptM, aptM], list.length);
      list.forEach((h, i) => { im.setMatrixAt(i, h.m); const t = tints[Math.floor(h.t * tints.length) % tints.length]; im.setColorAt(i, col.setRGB(t[0], t[1], t[2])); });
      im.instanceColor.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; this.scene.add(im); this.occ.push(im);
    }
    if (shops.length) {
      const g = new THREE.BoxGeometry(1, 3.4, 1); g.translate(0, 1.7, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i));
      const im = new THREE.InstancedMesh(g, shopM, shops.length); shops.forEach((m, i) => im.setMatrixAt(i, m)); im.receiveShadow = true; this.scene.add(im); this.occ.push(im);
    }
    if (tanks.length) {
      const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.8, 0.8, 1.3, 12), new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.5 }), tanks.length);
      tanks.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; this.scene.add(im);
    }
  }

  /* Highway beside the line through the built-up stretches, with cars driving both ways, plus cars waiting at level crossings. */
  buildTraffic() {
    const tr = this.track, runs = this.runs || [], HW = 24, LAT = -22;
    this.cars = [];
    const roadM = new THREE.MeshStandardMaterial({ map: Tex.road(), roughness: 0.95, side: THREE.DoubleSide });
    for (const [a, b] of runs) {
      const a2 = a - 60, b2 = b + 60, n = Math.ceil((b2 - a2) / 10), pos = [], uv = [], idx = [];
      for (let k = 0; k <= n; k++) { const s = a2 + (b2 - a2) * k / n; for (const sd of [-1, 1]) { const w = tr.at(s, LAT + sd * HW / 2, 0.32); pos.push(w.x, w.y, w.z); uv.push(sd < 0 ? 0 : 1, (s - a2) / 12); } }
      for (let k = 0; k < n; k++) { const i = k * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, roadM); m.receiveShadow = true; this.scene.add(m);
    }
    for (const [a, b, lat, hw] of this.xRuns || []) {   // extra roads placed by a scene (Shubra El-Namla): same road material, own lateral position
      const a2 = a - 60, b2 = b + 60, n = Math.ceil((b2 - a2) / 10), pos = [], uv = [], idx = [];
      for (let k = 0; k <= n; k++) { const sc = a2 + (b2 - a2) * k / n; for (const sd of [-1, 1]) { const w = tr.at(sc, lat + sd * hw / 2, 0.32); pos.push(w.x, w.y, w.z); uv.push(sd < 0 ? 0 : 1, (sc - a2) / 12); } }
      for (let k = 0; k < n; k++) { const i = k * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, roadM); m.receiveShadow = true; this.scene.add(m);
    }
    const R = U.rng(321), q = this.q === 'high' ? 1 : this.q === 'medium' ? 0.6 : 0.3;
    for (const [a, b] of runs) { const cnt = Math.min(14, Math.floor((b - a) / 60 * q)); for (let i = 0; i < cnt; i++) this.cars.push({ kind: 'road', a: a - 60, b: b + 60, s: a + R() * (b - a), dir: R() < 0.5 ? 1 : -1, v: 10 + R() * 12, k: Math.floor(R() * 5) }); }
    for (const [a, b, lat] of this.xRuns || []) { const cnt = Math.max(4, Math.min(14, Math.floor((b - a) / 60 * q * 2))); for (let i = 0; i < cnt; i++) this.cars.push({ kind: 'road', r0: lat, a: a - 60, b: b + 60, s: a + R() * (b - a), dir: i % 2 ? 1 : -1, v: 12 + R() * 12, k: Math.floor(R() * 5) }); }
    for (let ci = 0; ci < this.crossings.length; ci++) for (let i = 0; i < 3; i++) this.cars.push({ kind: 'x', c: this.crossings[ci], lat: (i - 1) * 30 + R() * 10, dir: i % 2 ? 1 : -1, v: 6 + R() * 3, k: Math.floor(R() * 5), cur: 0 });
    if (!this.cars.length) return;
    // three vehicle classes (sedan / pickup / bus), each a body that takes the paint colour plus fixed glass, wheels and lights
    const mk = (parts) => {
      const pos = [], nor = [], col = [], idx = []; let off = 0; const c = new THREE.Color();
      for (const [g, hex, mat] of parts) {
        c.setHex(hex); const p = g.attributes.position, n = g.attributes.normal;
        for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
        if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < p.count; i++) idx.push(i + off);
        off += p.count;
      }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); o.setIndex(idx); return o;
    };
    const box = (w, h, l, x, y, z) => { const g = new THREE.BoxGeometry(w, h, l); g.translate(x, y, z); return g; };
    const wheel = (x, y, z, r) => { const g = new THREE.CylinderGeometry(r, r, 0.26, 14); g.rotateZ(Math.PI / 2); g.translate(x, y, z); return g; };
    // cabin with sloped windscreen and rear window (a tapered box)
    const cabin = (wB, wT, h, lB, lT, y, z) => {
      const g = new THREE.BufferGeometry(), a = [[-wB / 2, 0, -lB / 2], [wB / 2, 0, -lB / 2], [wB / 2, 0, lB / 2], [-wB / 2, 0, lB / 2], [-wT / 2, h, -lT / 2], [wT / 2, h, -lT / 2], [wT / 2, h, lT / 2], [-wT / 2, h, lT / 2]];
      const f = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]], pos = [], idx = [];
      f.forEach((q) => { const b = pos.length / 3; q.forEach((i) => pos.push(a[i][0], a[i][1] + y, a[i][2] + z)); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); });
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const glass = 0x16222c, tire = 0x141414, hl = 0xfff1c0, tl = 0xc01818;
    const sedan = mk([[box(1.8, 0.55, 4.3, 0, 0.62, 0), 0xffffff], [cabin(1.64, 1.46, 0.55, 2.3, 1.35, 0.9, -0.1), glass], [cabin(1.6, 1.42, 0.5, 2.2, 1.25, 0.94, -0.1), 0xffffff],
      [wheel(-0.86, 0.33, 1.4, 0.33), tire], [wheel(0.86, 0.33, 1.4, 0.33), tire], [wheel(-0.86, 0.33, -1.4, 0.33), tire], [wheel(0.86, 0.33, -1.4, 0.33), tire],
      [box(0.4, 0.14, 0.05, -0.62, 0.74, 2.16), hl], [box(0.4, 0.14, 0.05, 0.62, 0.74, 2.16), hl], [box(0.4, 0.14, 0.05, -0.62, 0.78, -2.16), tl], [box(0.4, 0.14, 0.05, 0.62, 0.78, -2.16), tl], [box(1.7, 0.18, 0.2, 0, 0.36, 2.15), 0x222222], [box(1.7, 0.18, 0.2, 0, 0.36, -2.15), 0x222222]]);
    const pick = mk([[box(1.9, 0.6, 5.0, 0, 0.7, 0), 0xffffff], [cabin(1.72, 1.55, 0.62, 1.9, 1.2, 1.0, 0.85), 0xffffff], [cabin(1.74, 1.57, 0.4, 1.88, 1.1, 1.05, 0.85), glass], [box(1.8, 0.45, 2.1, 0, 1.15, -1.45), 0xb9bcc0],
      [wheel(-0.9, 0.38, 1.6, 0.38), tire], [wheel(0.9, 0.38, 1.6, 0.38), tire], [wheel(-0.9, 0.38, -1.5, 0.38), tire], [wheel(0.9, 0.38, -1.5, 0.38), tire],
      [box(0.4, 0.16, 0.05, -0.65, 0.85, 2.52), hl], [box(0.4, 0.16, 0.05, 0.65, 0.85, 2.52), hl], [box(0.3, 0.16, 0.05, -0.7, 0.85, -2.52), tl], [box(0.3, 0.16, 0.05, 0.7, 0.85, -2.52), tl]]);
    const bus = mk([[box(2.5, 2.5, 11, 0, 1.55, 0), 0xffffff], [box(2.54, 0.9, 9.6, 0, 1.95, -0.1), glass], [box(2.3, 0.9, 0.05, 0, 1.95, 5.52), glass], [box(2.56, 0.12, 11.02, 0, 1.15, 0), 0x2a7a3a],
      [wheel(-1.2, 0.5, 3.5, 0.5), tire], [wheel(1.2, 0.5, 3.5, 0.5), tire], [wheel(-1.2, 0.5, -3.2, 0.5), tire], [wheel(1.2, 0.5, -3.2, 0.5), tire], [wheel(-1.2, 0.5, -4.4, 0.5), tire], [wheel(1.2, 0.5, -4.4, 0.5), tire],
      [box(0.5, 0.2, 0.05, -0.9, 0.9, 5.52), hl], [box(0.5, 0.2, 0.05, 0.9, 0.9, 5.52), hl], [box(0.4, 0.2, 0.05, -1.0, 0.9, -5.52), tl], [box(0.4, 0.2, 0.05, 1.0, 0.9, -5.52), tl]]);
    // paint is applied by instance colour to white vertices only: glass/tires stay dark because they multiply by their own vertex colour
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35, envMapIntensity: 1.1 });
    const paints = [0xf0c020, 0xf2f2ee, 0x2a2a2d, 0xc43a2e, 0x3a6ac4, 0x8a9096, 0x2f7a4a];
    const classOf = (k) => (k === 1 ? 1 : k === 5 ? 2 : 0), geos = [sedan, pick, bus, null, null], cnt = [0, 0, 0, 0, 0];
    // real vehicles replace the box ones: Honda sedan, Toyota Hiace microbus (the old white bus slot), tuk-tuks and mopeds mixed into the road traffic
    const REAL = [['honda', 4.5], null, ['hiace', 5.3], ['tuktuk', 2.7], ['moped', 1.9]], rb = REAL.map((r) => (r && typeof Models !== 'undefined' && Models.ready[r[0]] ? Models.bake(r[0], r[1]) : null));
    // lots of tuk-tuks and mopeds in the traffic, like real Egyptian roads
    this.cars.forEach((car) => { { if (rb[3] && car.k % 3 === 1) car.k = 8; else if (rb[4] && car.k % 4 === 2) car.k = 9; else if (car.kind === 'road' && car.k % 7 === 6) car.k = 5; }  car.cls = car.k === 8 ? 3 : car.k === 9 ? 4 : classOf(car.k); if (!geos[car.cls] && !rb[car.cls]) car.cls = 0; car.ci = cnt[car.cls]++; });
    const hb = rb[0];
    this.carMesh = geos.map((g, i) => { const r = rb[i], m = new THREE.InstancedMesh(r ? r.geo : (g || sedan), r ? r.mats : mat, Math.max(1, cnt[i])); m.count = cnt[i]; m.frustumCulled = false; m.castShadow = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.visible = cnt[i] > 0; return m; });   // a vehicle class with no cars still needs its colour buffer, or the whole frame stops drawing at this mesh
    const c = new THREE.Color();
    this.cars.forEach((car) => { const m = this.carMesh[car.cls]; m.setColorAt(car.ci, c.setHex(rb[car.cls] ? 0xffffff : car.k === 5 ? 0xf2f2ee : paints[car.k % 5])); });
    this.carMesh.forEach((m) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; this.scene.add(m); });
    this.carH = [0, 0, 0]; this._o = new THREE.Object3D(); this._p = new THREE.Vector3(); this._p2 = new THREE.Vector3();
  }

  updateTraffic(dt) {
    if (!this.cars || !this.cars.length || !this.carMesh) return;
    const tr = this.track, o = this._o, p = this._p, p2 = this._p2;
    this.cars.forEach((car, i) => {
      let yaw;
      if (car.kind === 'road') {
        car.s += car.dir * car.v * dt; if (car.s > car.b) car.s = car.a; else if (car.s < car.a) car.s = car.b;
        const lat = (car.r0 !== undefined ? car.r0 : -22) + car.dir * 3.2; tr.at(car.s, lat, 0.32, p); tr.at(car.s + car.dir, lat, 0.32, p2); yaw = Math.atan2(p2.x - p.x, p2.z - p.z);
      } else {
        const gate = car.c, stopAt = 10; let v = car.v;
        if (gate.closed) { const sr = stopAt + TX();   // right-hand queue waits beyond the second track
          if (car.dir > 0 && car.lat < -stopAt - 2 && car.lat > -stopAt - 14 && -stopAt - car.lat < 5) v = 0;
          else if (car.dir < 0 && car.lat > sr + 2 && car.lat < sr + 14 && car.lat - sr < 5) v = 0; }
        car.lat += car.dir * v * dt; if (car.lat > 55) car.lat = -55; else if (car.lat < -55) car.lat = 55;
        const fr = this._fr || (this._fr = Track.makeFrame()); tr.frame(gate.s, fr);
        p.copy(fr.pos).addScaledVector(fr.right, car.lat).setY(0.5 + 0.06); yaw = Math.atan2(fr.right.x, fr.right.z) + (car.dir > 0 ? 0 : Math.PI);
        p.addScaledVector(fr.fwd, car.dir > 0 ? 1.6 : -1.6);
      }
      o.position.copy(p); o.position.y = p.y; o.rotation.set(0, yaw, 0); o.scale.set(1, 1, 1); o.updateMatrix(); this.carMesh[car.cls].setMatrixAt(car.ci, o.matrix);
    });
    this.carMesh.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }

  /* Nile-valley look: a hazy desert ridge on the horizon, trackside grass, signal masts with lamps and kilometre posts. */
  buildValley() {
    const R = this.R, tr = this.track, k = this.k;
    // ridge ring that follows the camera (main.js moves it): jagged limestone hills fading into the haze
    const seg = 240, g = new THREE.CylinderGeometry(2900, 2900, 1, seg, 1, true), p = g.attributes.position, cols = [];
    const ph = [R() * 6, R() * 6, R() * 6];
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), top = p.getY(i) > 0;
      const hgt = 130 + 120 * (0.5 + 0.5 * Math.sin(a * 3 + ph[0])) + 70 * Math.sin(a * 7 + ph[1]) + 35 * Math.sin(a * 17 + ph[2]);
      p.setY(i, top ? Math.max(40, hgt) : -20); cols.push(...(top ? [0.74, 0.68, 0.58] : [0.86, 0.8, 0.68]));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.ridge = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: true, depthWrite: false }));
    this.ridge.frustumCulled = false; this.ridge.renderOrder = -1; this.scene.add(this.ridge);
    // grass tufts beside the track
    const n = Math.floor(1800 * k), tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 0.8, 5), new THREE.MeshStandardMaterial({ roughness: 1 }), n), o = new THREE.Object3D(), col = new THREE.Color();
    tuft.geometry.translate(0, 0.4, 0); let c = 0;
    for (let i = 0; i < n; i++) {
      const s = R() * tr.L, lat = (R() < 0.5 ? -1 : 1) * (7 + R() * 14);
      if (this.inStation(s) || R() < this.sandAt(s) * 0.7) continue;
      if (lat > 0 && lat > World.riverLat(s) - World.riverWidth(s) / 2 - 10) continue;
      const w = tr.at(s, lat, 0); o.position.copy(w); o.rotation.set(0, R() * 6, 0); o.scale.set(0.8 + R() * 1.1, 0.7 + R() * 1.4, 0.8 + R() * 1.1); o.updateMatrix(); tuft.setMatrixAt(c, o.matrix);
      tuft.setColorAt(c, col.setHSL(0.17 + R() * 0.1, 0.45, 0.28 + R() * 0.12)); c++;
    }
    tuft.count = c; if (tuft.instanceColor) tuft.instanceColor.needsUpdate = true; this.scene.add(tuft);
    // signal masts with three lamps (red, amber, green), and kilometre posts
    const ns = Math.max(1, Math.floor(tr.L / 900)), mast = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 5.2, 6), new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.6, metalness: 0.5 }), ns);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 1.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.7 }), ns);
    const lamps = [0xd02020, 0xe0a820, 0x20b84a].map((cc, j) => new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12), new THREE.MeshStandardMaterial({ color: cc, emissive: cc, emissiveIntensity: j === 2 ? 0.9 : 0.15 }), ns));
    const fr = Track.makeFrame(); let m = 0;
    for (let i = 0; i < ns; i++) {
      const s = 300 + i * 900 + R() * 200; if (s > tr.L - 50 || this.inStation(s)) continue;
      tr.frame(s, fr); const x = fr.pos.x + fr.right.x * 6.2, z = fr.pos.z + fr.right.z * 6.2, yaw = Math.atan2(fr.fwd ? fr.fwd.x : 0, fr.fwd ? fr.fwd.z : 1);
      o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.position.set(x, 2.6, z); o.updateMatrix(); mast.setMatrixAt(m, o.matrix);
      o.rotation.set(0, yaw, 0); o.position.set(x, 5.3, z); o.updateMatrix(); head.setMatrixAt(m, o.matrix);
      lamps.forEach((l, j) => { o.rotation.set(Math.PI / 2, yaw, 0); o.position.set(x + (fr.fwd ? fr.fwd.x : 0) * -0.22, 5.75 - j * 0.45, z + (fr.fwd ? fr.fwd.z : 1) * -0.22); o.updateMatrix(); l.setMatrixAt(m, o.matrix); });
      m++;
    }
    mast.count = head.count = m; lamps.forEach((l) => { l.count = m; this.scene.add(l); }); mast.castShadow = true; this.scene.add(mast, head);
    const nk = Math.floor(tr.L / 1000), km = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.9, 0.12), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.8 }), nk); let q = 0;
    for (let i = 1; i <= nk; i++) { const s = i * 1000; if (this.inStation(s)) continue; tr.frame(s, fr); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.position.set(fr.pos.x + fr.right.x * 5.4, 0.45, fr.pos.z + fr.right.z * 5.4); o.updateMatrix(); km.setMatrixAt(q++, o.matrix); }
    km.count = q; this.scene.add(km);
  }

  buildPoles() {
    const tr = this.track, step = 55, n = Math.floor(tr.L / step), fr = Track.makeFrame();
    const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
    const pg = new THREE.CylinderGeometry(0.1, 0.16, 8.4, 6); pg.translate(0, 4.2, 0);
    const poles = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: 0x5b4a38, roughness: 1 }), n);
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x4a3c2e, roughness: 1 }), n);
    const wires = [], tops = [];
    for (let i = 0; i < n; i++) {
      tr.frame(i * step, fr);
      const lat = -8.5, x = fr.pos.x + fr.right.x * lat, z = fr.pos.z + fr.right.z * lat;
      o.position.set(x, 0, z); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.updateMatrix(); poles.setMatrixAt(i, o.matrix);
      Track.basis(m, fr, up); m.setPosition(x, 7.9, z); arms.setMatrixAt(i, m);
      tops.push([x, z, fr.right.x, fr.right.z]);
    }
    poles.castShadow = true; this.scene.add(poles, arms); this.occ.push(poles, arms);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = tops[i], b = tops[(i + 1) % n];
      for (const off of [-0.95, 0, 0.95]) {
        let px = a[0] + a[2] * off, pz = a[1] + a[3] * off;
        for (let k = 1; k <= 6; k++) {
          const t = k / 6, qx = U.lerp(a[0] + a[2] * off, b[0] + b[2] * off, t), qz = U.lerp(a[1] + a[3] * off, b[1] + b[3] * off, t);
          const y0 = 7.85 - Math.sin(((k - 1) / 6) * Math.PI) * 0.7, y1 = 7.85 - Math.sin((t) * Math.PI) * 0.7;
          pts.push(px, y0, pz, qx, y1, qz); px = qx; pz = qz;
        }
      }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1b1b1b })));
  }

  buildCrossings() {
    const tr = this.track, fr = Track.makeFrame(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
    const road = new THREE.MeshStandardMaterial({ color: 0x3b3935, roughness: 0.95 });
    const sc = U.canvas(64, 8), g = sc.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4f0e6' : '#c8372b'; g.fillRect(i * 8, 0, 8, 8); }
    const st = new THREE.CanvasTexture(sc); st.encoding = THREE.sRGBEncoding;
    const armM = new THREE.MeshStandardMaterial({ map: st, roughness: 0.6 });
    const postM = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.6 });
    for (const s of this.route.crossings) {
      tr.frame(s, fr);
      const q = new THREE.Quaternion().setFromRotationMatrix(Track.basis(m, fr, up));
      const slab = new THREE.Mesh(new THREE.BoxGeometry(110, 0.14, 5.6), road);
      slab.position.set(fr.pos.x, 0.43, fr.pos.z); slab.quaternion.copy(q); slab.receiveShadow = true; this.scene.add(slab);
      const lamps = [], arms = [];
      for (const side of [-1, 1]) {
        const p = new THREE.Vector3().copy(fr.pos).addScaledVector(fr.right, side * 5.2 + (side > 0 ? TX() : 0));
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), postM); post.position.set(p.x, 1.7, p.z); post.castShadow = true; this.scene.add(post); this.occ.push(post);
        const grp = new THREE.Group(); grp.position.set(p.x, 1.1, p.z).addScaledVector(fr.fwd, -3.2); grp.quaternion.copy(q);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 6.4), armM); arm.position.z = 3.2; arm.castShadow = true;
        const pivot = new THREE.Group(); pivot.add(arm); grp.add(pivot);
        this.scene.add(grp); arms.push(pivot);
        for (const k of [-1, 1]) {
          const lm = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2010, emissiveIntensity: 0, roughness: 0.4 });
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lm);
          lamp.position.set(p.x, 3.5, p.z).addScaledVector(fr.fwd, k * 0.35); this.scene.add(lamp); lamps.push({ lm, k });
        }
      }
      if (typeof Models !== 'undefined' && Models.ready.signal) for (const side of [-1, 1]) {   // real road traffic lights beside the road, facing the oncoming cars
        const sg = Models.get('signal', 4.6), px = fr.pos.x + fr.right.x * (side * 8.6 + (side > 0 ? TX() : 0)) - fr.fwd.x * 3.9, pz = fr.pos.z + fr.right.z * (side * 8.6 + (side > 0 ? TX() : 0)) - fr.fwd.z * 3.9;
        sg.position.set(px, 0.43, pz); sg.rotation.y = Math.atan2(-side * fr.right.x, -side * fr.right.z); this.scene.add(sg); this.occ.push(sg);
      }
      if (typeof Models !== 'undefined' && Models.ready.xbuck) for (const side of [-1, 1]) {   // real railway-crossing sign (crossbuck with the tracks tablet) on each side of the road
        const xb = Models.get('xbuck', 3.6), px = fr.pos.x + fr.right.x * (side * 6.4 + (side > 0 ? TX() : 0)) + fr.fwd.x * 2.4, pz = fr.pos.z + fr.right.z * (side * 6.4 + (side > 0 ? TX() : 0)) + fr.fwd.z * 2.4;
        xb.position.set(px, 0.43, pz); xb.rotation.y = Math.atan2(fr.right.x, fr.right.z) + (side > 0 ? Math.PI : 0); this.scene.add(xb); this.occ.push(xb);
      }
      this.crossings.push({ s, arms, lamps, ang: 0, closed: false });
    }
  }

  update(dt, time) {
    const L = this.track.L;
    this._tt = (this._tt || 0) + dt; if (this._tt > 0.033) { this.updateTraffic(this._tt); this._tt = 0; }
    for (const c of this.crossings) {
      const ahead = ((c.s - this.trainS) % L + L) % L;
      const closed = ahead < 650 || ahead > L - this.trainLen - 14;
      const target = closed ? 0 : -1.35;
      const moving = Math.abs(c.ang - target) > 0.01;
      if (closed !== c.closed) c.closed = closed;
      c.ang += Math.sign(target - c.ang) * Math.min(Math.abs(target - c.ang), dt * 0.3);
      for (const a of c.arms) a.rotation.x = c.ang;
      const flash = closed || moving;
      for (const l of c.lamps) l.lm.emissiveIntensity = flash ? (((Math.floor(time * 2.5) + (l.k > 0 ? 1 : 0)) % 2) ? 3 : 0.1) : 0;
    }
  }
}
