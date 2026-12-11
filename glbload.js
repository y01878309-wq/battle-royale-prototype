/* Glb: a tiny glTF-binary (.glb) loader for the game's cab console. Parses the file by hand (no GLTFLoader in the vendored three.js),
 * bakes node transforms into the vertices and merges every mesh that shares a material into ONE mesh (36k triangles -> ~24 draw calls).
 * Nodes named in opts.dynamic are kept as separate groups so the game can move them (levers): { key: { names: [...], pivot: 'bottom' } }.
 * Returns { root, dyn } where dyn[key] is a THREE.Group whose origin is the pivot (bottom centre of the parts) and whose parts are children. */
const Glb = (() => {
  const cache = {};
  const MUL = (a, c) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { let s = 0; for (let m = 0; m < 4; m++) s += a[m * 4 + k] * c[i * 4 + m]; o[i * 4 + k] = s; } return o; };
  const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  function local(n) {
    if (n.matrix) return n.matrix;
    const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], x = q[0], y = q[1], z = q[2], w = q[3];
    const m = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, t[0], t[1], t[2], 1];
    for (let i = 0; i < 3; i++) { m[i] *= s[0]; m[4 + i] *= s[1]; m[8 + i] *= s[2]; }
    return m;
  }
  function parse(buf) {
    const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('not a glb');
    const jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bo = 20 + jl + 8;
    return { j: json, bin: new Uint8Array(buf, bo), buf, bo };
  }
  function accessor(g, i) {
    const j = g.j, a = j.accessors[i], v = j.bufferViews[a.bufferView], nc = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array, 5120: Int8Array, 5122: Int16Array }[a.componentType], bytes = T.BYTES_PER_ELEMENT;
    const off = g.bo + (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || nc * bytes, out = new (T === Uint32Array ? Uint32Array : T)(a.count * nc);
    if (stride === nc * bytes && off % bytes === 0) return new T(g.buf.slice(off, off + a.count * nc * bytes));
    const dv = new DataView(g.buf), get = { 5126: 'getFloat32', 5123: 'getUint16', 5125: 'getUint32', 5121: 'getUint8', 5120: 'getInt8', 5122: 'getInt16' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < nc; c++) out[k * nc + c] = dv[get](off + k * stride + c * bytes, true);
    return out;
  }
  function materials(g, THREE_, gamma) {
    const j = g.j, texCache = {};
    const tex = (ti, srgb) => {
      if (ti == null) return null; const key = ti + (srgb ? 's' : 'l'); if (texCache[key]) return texCache[key];
      const t = j.textures[ti], im = j.images[t.source], v = j.bufferViews[im.bufferView];
      const blob = new Blob([new Uint8Array(g.buf, g.bo + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType || 'image/png' });
      const T = new THREE_.Texture(); const img = new Image(); img.onload = () => { T.image = img; T.needsUpdate = true; URL.revokeObjectURL(img.src); }; img.src = URL.createObjectURL(blob);
      T.flipY = false; T.wrapS = T.wrapT = THREE_.RepeatWrapping; T.anisotropy = 4; if (srgb) T.encoding = THREE_.sRGBEncoding; return (texCache[key] = T);
    };
    const toDisp = (c) => Math.pow(Math.max(0, Math.min(1, c)), 1 / gamma);
    return (j.materials || [{}]).map((m) => {
      const p = m.pbrMetallicRoughness || {}, bc = p.baseColorFactor || [1, 1, 1, 1], em = m.emissiveFactor || [0, 0, 0];
      const o = { color: new THREE_.Color(toDisp(bc[0]), toDisp(bc[1]), toDisp(bc[2])), roughness: p.roughnessFactor == null ? 0.6 : Math.max(0.25, p.roughnessFactor), metalness: Math.min(0.6, p.metalnessFactor == null ? 0 : p.metalnessFactor), side: m.doubleSided ? THREE_.DoubleSide : THREE_.FrontSide };
      const bt = p.baseColorTexture && tex(p.baseColorTexture.index, true); if (bt) o.map = bt;
      const et = m.emissiveTexture && tex(m.emissiveTexture.index, true);
      if (et) { o.emissiveMap = et; o.emissive = new THREE_.Color(1, 1, 1); o.emissiveIntensity = 0.9; }
      else if (em[0] + em[1] + em[2] > 0) { o.emissive = new THREE_.Color(toDisp(em[0]), toDisp(em[1]), toDisp(em[2])); o.emissiveIntensity = 0.8; }
      if (m.alphaMode === 'BLEND' || bc[3] < 0.99) { o.transparent = true; o.opacity = bc[3]; o.depthWrite = false; }
      return new THREE_.MeshStandardMaterial(o);
    });
  }
  async function build(url, opts) {
    opts = opts || {};
    const buf = await (await fetch(url)).arrayBuffer(), g = parse(buf), j = g.j, mats = materials(g, THREE, opts.gamma || 1);
    const dynOf = {}; for (const k in (opts.dynamic || {})) for (const nm of opts.dynamic[k].names) dynOf[nm] = k;
    const stat = {}, dyn = {};   // stat[mat] / dyn[key][mat] = { P, N, U, I, n }
    const bucket = (store, mi) => store[mi] || (store[mi] = { P: [], N: [], U: [], I: [], n: 0 });
    const walk = (ni, pm, key) => {
      const n = j.nodes[ni]; if (opts.skip && opts.skip.test(n.name || '')) return;
      const m = MUL(pm, local(n)), k = dynOf[n.name] || key;
      if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
        if (p.mode != null && p.mode !== 4) continue;
        const P = accessor(g, p.attributes.POSITION), N = p.attributes.NORMAL != null ? accessor(g, p.attributes.NORMAL) : null, U = p.attributes.TEXCOORD_0 != null ? accessor(g, p.attributes.TEXCOORD_0) : null;
        const cnt = P.length / 3, mi = p.material == null ? 0 : p.material, store = k ? (dyn[k] || (dyn[k] = {})) : stat, B = bucket(store, mi), base = B.n;
        for (let i = 0; i < cnt; i++) {
          const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
          B.P.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
          if (N) { const a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2]; B.N.push(m[0] * a + m[4] * b + m[8] * c, m[1] * a + m[5] * b + m[9] * c, m[2] * a + m[6] * b + m[10] * c); } else B.N.push(0, 1, 0);
          B.U.push(U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0);
        }
        const idx = p.indices != null ? accessor(g, p.indices) : null, tn = idx ? idx.length : cnt;
        for (let t = 0; t < tn; t++) B.I.push(base + (idx ? idx[t] : t));
        B.n += cnt;
      }
      (n.children || []).forEach((c) => walk(c, m, k));
    };
    j.scenes[j.scene || 0].nodes.forEach((r) => walk(r, IDENT, null));
    const mk = (B, mi, pivot) => {
      const geo = new THREE.BufferGeometry(), P = Float32Array.from(B.P);
      if (pivot) for (let i = 0; i < P.length; i += 3) { P[i] -= pivot[0]; P[i + 1] -= pivot[1]; P[i + 2] -= pivot[2]; }
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(B.N), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(B.U), 2));
      const n = B.n, I = n > 65535 ? Uint32Array.from(B.I) : Uint16Array.from(B.I); geo.setIndex(new THREE.BufferAttribute(I, 1));
      const me = new THREE.Mesh(geo, mats[mi]); me.frustumCulled = false; return me;
    };
    const root = new THREE.Group(), dynG = {};
    for (const mi in stat) root.add(mk(stat[mi], +mi, null));
    for (const key in dyn) {
      let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const mi in dyn[key]) { const P = dyn[key][mi].P; for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i + c]); hi[c] = Math.max(hi[c], P[i + c]); } }
      const pv = (opts.dynamic[key].pivot || [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]), grp = new THREE.Group(); grp.position.set(pv[0], pv[1], pv[2]);
      for (const mi in dyn[key]) grp.add(mk(dyn[key][mi], +mi, pv));
      root.add(grp); dynG[key] = grp;
    }
    const bb = new THREE.Box3().setFromObject(root);
    return { root, dyn: dynG, bounds: bb };
  }
  return { get: (url, opts) => cache[url] || (cache[url] = build(url, opts)) };
})();
