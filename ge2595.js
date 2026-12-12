/* capture the live scene + camera so a raycast can be cast through the frame the player sees */
/* Egyptian GE "General" 2595 locomotive, built in code (author's own model). Long axis is X in the source; build() returns it rotated so the front points to +z. */
const Ge2595 = (() => {
  const cache = {};
  /* real scanned/AI mesh bodies (models/<name>.mbin: header n,tri; float32 positions; uint8 vertex colours; uint16 indices). Loaded once, shared by every clone. */
  const meshes = {};
  function loadMesh(name) {
    if (!meshes[name]) meshes[name] = fetch('models/' + name + '.mbin').then((r) => r.arrayBuffer()).then((b) => {
      const dv = new DataView(b), n = dv.getUint32(0, true), t = dv.getUint32(4, true);
      const pos = new Float32Array(b.slice(8, 8 + n * 12)), col = new Uint8Array(b.slice(8 + n * 12, 8 + n * 15)), idx = new Uint16Array(b.slice(8 + n * 15, 8 + n * 15 + t * 6));
      const cf = new Float32Array(n * 3); for (let i = 0; i < cf.length; i++) cf[i] = col[i] / 255;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cf, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
      return geo; }).catch(() => null);
    return meshes[name];
  }
  /* painted textures for the mesh body (colours sampled from the reference photo); side / front / rear are separate planar projections */
  function paintSet() {
    const RED = '#ed2120', WHITE = '#f6f6f6', DARK = '#393430', GLASS = '#5c828b';
    const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.08 }); };
    const paintSide = (flip) => (x, w, h) => {
      const X = (fz) => fz * w, Y = (fy) => (1 - fy) * h;
      x.fillStyle = WHITE; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(150,155,160,.35)'; for (let y = Y(0.78); y < Y(0.24); y += 8) x.fillRect(X(0.03), y, X(0.58) - X(0.03), 2);   // hood ribs
      x.fillStyle = RED; x.fillRect(0, 0, w, Y(0.80));
      x.fillStyle = DARK; x.fillRect(0, Y(0.22), w, h - Y(0.22));
      // vertical-slat louvre grille behind the cab + white door panel
      const gx = X(0.60), gw = X(0.80) - X(0.60), gy = Y(0.74), gh = Y(0.30) - Y(0.74);
      x.fillStyle = '#aeaea4'; x.fillRect(gx, gy, gw, gh); x.fillStyle = '#323228'; for (let sx = gx + 6; sx < gx + gw - 4; sx += 10) x.fillRect(sx, gy + 6, 4, gh - 12);
      x.strokeStyle = '#e8e8e8'; x.lineWidth = 8; x.strokeRect(gx, gy, gw, gh);
      x.strokeStyle = '#8f9399'; x.lineWidth = 4; x.strokeRect(X(0.805), Y(0.76), X(0.832) - X(0.805), Y(0.28) - Y(0.76)); x.strokeRect(X(0.81), Y(0.62), X(0.826) - X(0.81), Y(0.42) - Y(0.62));
      // cab window: silver frame, two glass panes
      const wx = X(0.84), ww = X(0.915) - X(0.84), wy = Y(0.78), wh = Y(0.55) - Y(0.78);
      x.fillStyle = '#d3d6da'; x.fillRect(wx - 6, wy - 6, ww + 12, wh + 12); x.fillStyle = GLASS; x.fillRect(wx, wy, ww / 2 - 4, wh); x.fillRect(wx + ww / 2 + 4, wy, ww / 2 - 4, wh);
      x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(wx, wy, ww / 2 - 4, wh * 0.35); x.fillRect(wx + ww / 2 + 4, wy, ww / 2 - 4, wh * 0.35);
      x.strokeStyle = '#8f9399'; x.lineWidth = 4; x.strokeRect(X(0.925), Y(0.80), X(0.955) - X(0.925), Y(0.28) - Y(0.80));   // cab door
      if (!flip) { x.fillStyle = '#111'; x.font = 'bold 54px sans-serif'; x.textAlign = 'center'; x.fillText('ج/4001', X(0.88), Y(0.40)); }
      // zig-zag line
      x.strokeStyle = '#111'; x.lineWidth = 4; x.beginPath(); x.moveTo(X(0.32), Y(0.28)); x.lineTo(X(0.345), Y(0.62)); x.lineTo(X(0.36), Y(0.42)); x.lineTo(X(0.378), Y(0.55)); x.lineTo(X(0.395), Y(0.28)); x.stroke();
      // rear dark window panel
      x.fillStyle = '#2b2a28'; x.fillRect(X(0.035), Y(0.78), X(0.095) - X(0.035), Y(0.50) - Y(0.78)); x.strokeStyle = '#eee'; x.lineWidth = 5; x.strokeRect(X(0.035), Y(0.78), X(0.095) - X(0.035), Y(0.50) - Y(0.78));
      const gr = x.createLinearGradient(0, Y(0.45), 0, h); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(60,50,40,.45)'); x.fillStyle = gr; x.fillRect(0, Y(0.45), w, h - Y(0.45));
    };
    const side = mk(2048, 512, paintSide(false));
    const sideB = mk(2048, 512, (x, w, h) => { paintSide(true)(x, w, h); x.save(); x.translate(0.88 * w, 0); x.scale(-1, 1); x.fillStyle = '#111'; x.font = 'bold 54px sans-serif'; x.textAlign = 'center'; x.fillText('ج/4001', 0, (1 - 0.40) * h); x.restore(); });
    const front = mk(1024, 512, (x, w, h) => {
      const Y = (fy) => (1 - fy) * h, U = (u) => u * w;
      x.fillStyle = '#c7cacd'; x.fillRect(0, 0, w, h); x.fillStyle = RED; x.fillRect(0, 0, w, Y(0.80)); x.fillStyle = '#b81c24'; x.fillRect(0, Y(0.52), w, h - Y(0.52));
      
      [[0.545, 0.915], [0.085, 0.455]].forEach(([a, b]) => { const wx = U(a), ww = U(b) - U(a), wy = Y(0.78), wh = Y(0.56) - Y(0.78);
        x.fillStyle = '#c9ced3'; x.fillRect(wx - 7, wy - 7, ww + 14, wh + 14); x.fillStyle = '#35616b'; x.fillRect(wx, wy, ww, wh); x.fillStyle = '#1b2c31'; for (let sx = wx + 6; sx < wx + ww - 3; sx += 12) x.fillRect(sx, wy, 5, wh); });
      
      
      
      const dg = x.createLinearGradient(0, Y(0.35), 0, h); dg.addColorStop(0, 'rgba(70,52,36,0)'); dg.addColorStop(1, 'rgba(70,52,36,.6)'); x.fillStyle = dg; x.fillRect(0, Y(0.35), w, h - Y(0.35));
    });
    const rear = mk(512, 256, (x, w, h) => { x.fillStyle = WHITE; x.fillRect(0, 0, w, h); x.fillStyle = RED; x.fillRect(0, 0, w, h * 0.2); x.fillStyle = DARK; x.fillRect(0, h * 0.78, w, h * 0.22); x.fillStyle = '#c0151b'; [0.2, 0.8].forEach((u) => { x.beginPath(); x.arc(u * w, h * 0.6, 9, 0, 7); x.fill(); }); });
    const other = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 });
    return { side, sideB, front, rear, other };
  }
  let meshMats = null;
  /* split the triangles into 5 classes (+x side, -x side, front, rear, everything else) with their own planar UVs; returns one geometry with material groups */
  function splitGeo(src) {
    const P = src.getAttribute('position').array, C = src.getAttribute('color').array, I = src.index.array, L = 20.9, H = 4.42, W = 3.07;
    const cls = [[], [], [], [], []];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (Math.max(P[a+1], P[b+1], P[c+1]) < 1.55 && Math.min(P[a+2], P[b+2], P[c+2]) > 8.9) continue;
      let k = 4; if (Math.abs(ny) <= 0.7) { if (Math.abs(nx) >= Math.abs(nz)) k = nx > 0 ? 0 : 1; else k = nz > 0 ? 2 : 3; }
      cls[k].push(I[t], I[t + 1], I[t + 2]);
    }
    const pos = [], uv = [], col = [], idx = [], groups = []; const mats = [0, 1, 2, 3, 4];
    cls.forEach((tris, k) => {
      const map = new Map(), start = idx.length;
      tris.forEach((v) => {
        let n = map.get(v);
        if (n === undefined) {
          n = pos.length / 3; map.set(v, n); const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
          pos.push(x, y, z); { const f = y / H; if (k === 4) { if (f > 0.78) col.push(0.93, 0.13, 0.13); else if (f < 0.3) col.push(0.14, 0.13, 0.12); else col.push(0.72, 0.74, 0.76); } else col.push(C[v * 3], C[v * 3 + 1], C[v * 3 + 2]); }
          const fz = (z + L / 2) / L, fy = y / H, fx = (x + W / 2) / W;
          if (k === 0) uv.push(fz, fy); else if (k === 1) uv.push(fz, fy); else if (k === 2) uv.push(fx, fy); else if (k === 3) uv.push(1 - fx, fy); else uv.push(0, 0);
        }
        idx.push(n);
      });
      groups.push([start, idx.length - start, mats[k]]);
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx.length > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); geo.computeVertexNormals(); groups.forEach((g) => geo.addGroup(g[0], g[1], g[2])); return geo;
  }
  /* clean replacement for the noisy lower nose: dark skirt, red buffers, red/brown posts, coupler (mesh-local axes, front = +z) */
  function cleanFront() {
    const G = new THREE.Group(), mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0 });
    const box = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); G.add(m); return m; };
    const cyl = (r, l, x, y, z, c, ax) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 16), mat(c)); m.position.set(x, y, z); if (ax === 'z') m.rotation.x = Math.PI / 2; G.add(m); return m; };
    box(2.6, 0.95, 0.9, 0, 1.05, 9.75, 0x0f0e0d);                // dark skirt under the face
    box(2.6, 0.1, 0.9, 0, 0.55, 9.75, 0x0f0e0d);                 // bottom plate
    [-1, 1].forEach((s) => {
      cyl(0.09, 0.9, s * 1.0, 0.95, 10.15, 0x4a4a4a, 'z');         // buffer stem
      cyl(0.21, 0.12, s * 1.0, 0.95, 10.62, 0xc4141a, 'z');       // red buffer head
      cyl(0.11, 0.55, s * 0.5, 1.28, 10.3, 0xc4141a);              // post, red upper
      cyl(0.11, 0.5, s * 0.5, 0.78, 10.3, 0x6b4a2a);               // post, brown lower
    });
    box(0.5, 0.14, 0.9, 0, 0.72, 10.25, 0x55575a);                // coupler bar
    box(0.9, 0.05, 0.05, 0, 1.0, 10.45, 0x333333);                // wire
    [-1.15, 1.15].forEach((s) => cyl(0.07, 0.05, s, 1.62, 10.47, 0xfff1b8, 'z')); // headlamps
    return G;
  }
  function attachMesh(root, name, sideTex) {
    const h = root.getObjectByName('meshHolder'); if (!h) return;
    loadMesh(name).then((src) => { if (!src) return;
      if (!src.userData.split) { meshMats = meshMats || paintSet(); src.userData.split = splitGeo(src); }
      const M = meshMats; let sm = [M.sideB, M.side];
      if (sideTex) { const t = new THREE.TextureLoader().load(sideTex); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; const one = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.1 }); sm = [one, one]; }
      const m = new THREE.Mesh(src.userData.split, [sm[0], sm[1], M.front, M.rear, M.other]);
      const grp = new THREE.Group(); grp.rotation.y = Math.PI / 2; grp.add(m); grp.add(cleanFront());
      m.castShadow = true; m.receiveShadow = true; h.add(grp); });
  }
  function make(pal) {
    pal = Object.assign({ base: '#d5dae0', red: '#d9121a', redHex: 0xd9121a, noseBase: '#d9121a', noseStripe: '#d8dde3', num: '٢٥٩٥', wedge: false }, pal || {});
    pal.hullHex = pal.hullHex != null ? pal.hullHex : pal.redHex; pal.cabHex = pal.cabHex != null ? pal.cabHex : pal.redHex; pal.roofHex = pal.roofHex != null ? pal.roofHex : pal.hullHex;
        function add(parent, mesh, x, y, z, rx = 0, ry = 0, rz = 0) {
          mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); parent.add(mesh); return mesh;
        }

        const M = {
          black: new THREE.MeshStandardMaterial({ color: 0x14171b, metalness: 0.12, roughness: 0.85 }),
          navyDark: new THREE.MeshStandardMaterial({ color: 0x11161d, metalness: 0.12, roughness: 0.72 }),
          iron: new THREE.MeshStandardMaterial({ color: 0x14181d, metalness: 0.18, roughness: 0.82 }),
          steel: new THREE.MeshStandardMaterial({ color: 0x3c434b, metalness: 0.45, roughness: 0.45 }),
          brass: new THREE.MeshStandardMaterial({ color: 0xd4a038, metalness: 0.88, roughness: 0.22 }),
          red: new THREE.MeshStandardMaterial({ color: pal.redHex, metalness: 0.18, roughness: 0.28 }),
          hull: new THREE.MeshStandardMaterial({ color: pal.hullHex, metalness: 0.18, roughness: 0.3 }),
          cab: new THREE.MeshStandardMaterial({ color: pal.cabHex, metalness: 0.18, roughness: 0.3 }),
          roofm: new THREE.MeshStandardMaterial({ color: pal.roofHex, metalness: 0.18, roughness: 0.3 }),
          panel: new THREE.MeshStandardMaterial({ color: pal.base, metalness: 0.10, roughness: 0.62 }),   // the paint around the panel, not the hull colour: on a red/white livery the hull is red and the panel sits in the white field
          silver: new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 0.35, roughness: 0.30 }),
          glass: new THREE.MeshStandardMaterial({ color: 0x091422, metalness: 0.95, roughness: 0.06, transparent: true, opacity: 0.85 }),
          wheelDk: new THREE.MeshStandardMaterial({ color: 0x191c1f, metalness: 0.18, roughness: 0.82 }),
          frameDk: new THREE.MeshStandardMaterial({ color: 0x121518, metalness: 0.1, roughness: 0.88 }),
          boxDk: new THREE.MeshStandardMaterial({ color: 0x181c20, metalness: 0.08, roughness: 0.9 }),
          lampW: new THREE.MeshBasicMaterial({ color: 0xfffbeb }),
          lampA: new THREE.MeshBasicMaterial({ color: 0xf97316 }),
          lampR: new THREE.MeshBasicMaterial({ color: 0xef4444 })
        };

        function createDiamondPlateTex() {
          const c = document.createElement('canvas'); c.width=128; c.height=128;
          const ctx = c.getContext('2d'); ctx.fillStyle='#2b313a'; ctx.fillRect(0,0,128,128);
          ctx.fillStyle='#64748b';
          for (let y=8; y<128; y+=16) for (let x=8; x<128; x+=16) {
            ctx.fillRect(x, y, 6, 2); ctx.fillRect(x+8, y+8, 2, 6);
          }
          const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); return t;
        }

        function createLedDotTex(bgCol, dotCol) {
          const c = document.createElement('canvas'); c.width = 128; c.height = 128;
          const ctx = c.getContext('2d'); ctx.fillStyle = bgCol; ctx.fillRect(0,0,128,128); ctx.fillStyle = dotCol;
          for (let y=26; y<=102; y+=19) for (let x=26; x<=102; x+=19) {
            if (Math.hypot(x-64, y-64) < 46) { ctx.beginPath(); ctx.arc(x,y,5.5,0,Math.PI*2); ctx.fill(); }
          }
          return new THREE.CanvasTexture(c);
        }

        function createChevronTex() {
          const c = document.createElement('canvas'); c.width = 512; c.height = 64;
          const ctx = c.getContext('2d'); ctx.fillStyle = '#eab308'; ctx.fillRect(0,0,512,64); ctx.fillStyle = '#111827';
          for (let i=-32; i<256; i+=38) { ctx.beginPath(); ctx.moveTo(i,64); ctx.lineTo(i+19,64); ctx.lineTo(i+44,0); ctx.lineTo(i+25,0); ctx.closePath(); ctx.fill(); }
          for (let i=256; i<544; i+=38) { ctx.beginPath(); ctx.moveTo(i,64); ctx.lineTo(i+19,64); ctx.lineTo(i-6,0); ctx.lineTo(i-25,0); ctx.closePath(); ctx.fill(); }
          return new THREE.CanvasTexture(c);
        }

        function heightToNormal(heightCanvas, strength = 2.6) {
          const w = heightCanvas.width, h = heightCanvas.height;
          const src = heightCanvas.getContext('2d').getImageData(0,0,w,h).data;
          const outC = document.createElement('canvas'); outC.width = w; outC.height = h;
          const oCtx = outC.getContext('2d'), img = oCtx.createImageData(w,h), dst = img.data;
          const smp = (x,y) => src[(Math.max(0,Math.min(h-1,y))*w + Math.max(0,Math.min(w-1,x)))*4]/255;
          for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
            const tl=smp(x-1,y-1), t=smp(x,y-1), tr=smp(x+1,y-1), l=smp(x-1,y), r=smp(x+1,y), bl=smp(x-1,y+1), b=smp(x,y+1), br=smp(x+1,y+1);
            const dx=(tr+2*r+br)-(tl+2*l+bl), dy=(bl+2*b+br)-(tl+2*t+tr);
            let nx=-dx*strength, ny=dy*strength, nz=1.0, len=Math.hypot(nx,ny,nz);
            const i=(y*w+x)*4;
            dst[i]=Math.round((nx/len*0.5+0.5)*255); dst[i+1]=Math.round((ny/len*0.5+0.5)*255); dst[i+2]=Math.round((nz/len*0.5+0.5)*255); dst[i+3]=255;
          }
          oCtx.putImageData(img,0,0); const tex=new THREE.CanvasTexture(outC); tex.anisotropy=8; return tex;
        }

        function create2595SidePBR() {
          const w=2048, h=512;
          const cA=document.createElement('canvas'); cA.width=w; cA.height=h;
          const cH=document.createElement('canvas'); cH.width=w; cH.height=h;
          const cR=document.createElement('canvas'); cR.width=w; cR.height=h;
          const ctxA=cA.getContext('2d'), ctxH=cH.getContext('2d'), ctxR=cR.getContext('2d');

          ctxA.fillStyle=pal.base; ctxA.fillRect(0,0,w,h);
          ctxH.fillStyle='#808080'; ctxH.fillRect(0,0,w,h);
          ctxR.fillStyle='#505050'; ctxR.fillRect(0,0,w,h);

          ctxA.fillStyle=pal.red; if (!pal.noBand) ctxA.fillRect(0,0,w,pal.bandH||52);
          if (pal.ends !== false) { ctxA.beginPath(); ctxA.moveTo(0,0); ctxA.lineTo(310,0); ctxA.lineTo(185,220); ctxA.lineTo(0,220); ctxA.closePath(); ctxA.fill();
          ctxA.beginPath(); ctxA.moveTo(w,0); ctxA.lineTo(w-310,0); ctxA.lineTo(w-185,220); ctxA.lineTo(w,220); ctxA.closePath(); ctxA.fill(); }
          if (pal.stripe === 'ends') { ctxA.fillRect(0,440,760,72); ctxA.fillRect(w-760,440,760,72); } else if (pal.stripe === 'dark') { ctxA.fillStyle='#23262b'; ctxA.fillRect(0,425,w,87); } else ctxA.fillRect(0,415,w,97);
          if (pal.wedge) { ctxA.fillStyle='#f2f2ef'; ctxA.beginPath(); ctxA.moveTo(330,0); ctxA.lineTo(330,440); ctxA.lineTo(760,440); ctxA.closePath(); ctxA.fill(); ctxA.beginPath(); ctxA.moveTo(w-330,0); ctxA.lineTo(w-330,440); ctxA.lineTo(w-760,440); ctxA.closePath(); ctxA.fill(); }
          if (pal.ends !== false) { ctxA.beginPath(); ctxA.moveTo(0,330); ctxA.lineTo(240,330); ctxA.lineTo(360,415); ctxA.lineTo(0,415); ctxA.closePath(); ctxA.fill();
          ctxA.beginPath(); ctxA.moveTo(w,330); ctxA.lineTo(w-240,330); ctxA.lineTo(w-360,415); ctxA.lineTo(w,415); ctxA.closePath(); ctxA.fill(); }

          // أثر عوادم خفيف واقعي قرب السقف والرادياتير
          const soot = ctxA.createRadialGradient(980, 10, 20, 980, 40, 260);
          soot.addColorStop(0, 'rgba(15,15,18,0.35)'); soot.addColorStop(1, 'rgba(15,15,18,0)');
          ctxA.fillStyle = soot; ctxA.fillRect(680, 0, 600, 260);

          const drawWin = (wx, flip) => {
            ctxA.fillStyle='#0f172a'; ctxA.strokeStyle='rgba(233,238,242,0.9)'; ctxA.lineWidth=6;
            ctxA.beginPath();
            if (!flip) { ctxA.moveTo(wx,65); ctxA.lineTo(wx+132,65); ctxA.lineTo(wx+132,196); ctxA.lineTo(wx-24,196); }
            else       { ctxA.moveTo(wx,65); ctxA.lineTo(wx-132,65); ctxA.lineTo(wx-132,196); ctxA.lineTo(wx+24,196); }
            ctxA.closePath(); ctxA.fill(); ctxA.stroke();
            ctxA.fillStyle='#e5e7eb'; ctxA.fillRect(flip?wx-80:wx+76, 65, 6, 131);
            ctxR.fillStyle='#141414'; ctxR.fillRect(flip?wx-132:wx-24, 65, 156, 131);
          };
          drawWin(72, false); drawWin(w-72, true);

          [255, w-315].forEach(lx => {
            ctxA.fillStyle='#6b1414'; ctxA.fillRect(lx,250,58,165); ctxH.fillStyle='#202020'; ctxH.fillRect(lx,250,58,165);
            for (let sy=270; sy<405; sy+=34) { ctxA.fillStyle='#e5e7eb'; ctxA.fillRect(lx+8,sy,42,7); ctxH.fillStyle='#d0d0d0'; ctxH.fillRect(lx+8,sy,42,7); }
          });

          // a real opening: dark recess, shadow across the top, a lit rim at the bottom and side, and glass that reflects the sky
          const recess = (x,y,lw,lh,glass) => {
            ctxA.fillStyle='#0e1216'; ctxA.fillRect(x,y,lw,lh);
            const sh = ctxA.createLinearGradient(0,y,0,y+lh*0.55); sh.addColorStop(0,'rgba(0,0,0,0.85)'); sh.addColorStop(1,'rgba(0,0,0,0)'); ctxA.fillStyle=sh; ctxA.fillRect(x,y,lw,lh*0.55);
            if (glass) { const gl = ctxA.createLinearGradient(0,y,0,y+lh); gl.addColorStop(0,'rgba(163,196,222,0.5)'); gl.addColorStop(0.42,'rgba(70,92,110,0.18)'); gl.addColorStop(1,'rgba(8,12,16,0.05)'); ctxA.fillStyle=gl; ctxA.fillRect(x,y,lw,lh); }
            ctxA.fillStyle='rgba(255,255,255,0.13)'; ctxA.fillRect(x,y+lh-2,lw,2);
            ctxA.fillStyle='rgba(255,255,255,0.07)'; ctxA.fillRect(x,y,1.5,lh);
            ctxA.fillStyle='rgba(0,0,0,0.35)'; ctxA.fillRect(x-2,y-2,lw+4,2); ctxA.fillRect(x-2,y-2,2,lh+4);
            ctxH.fillStyle='#3a3a3a'; ctxH.fillRect(x,y,lw,lh);
            ctxR.fillStyle='#e0e0e0'; ctxR.fillRect(x,y,lw,lh);
          };
          const louver = (x,y,lw,lh) => {
            recess(x,y,lw,lh,false);
            for (let ly=y+6; ly<y+lh-4; ly+=8) { ctxA.fillStyle='#39424f'; ctxA.fillRect(x+4,ly,lw-8,2.5); ctxH.fillStyle='#c8c8c8'; ctxH.fillRect(x+4,ly,lw-8,3); }
          };
          louver(355,60,165,98); louver(w-520,60,165,98);
          [605,695,785,875].forEach(x => louver(x,60,62,54));
          louver(1415,118,185,294);

          for (let x=330; x<1410; x+=155) {
            ctxA.strokeStyle='rgba(0,0,0,0.3)'; ctxA.lineWidth=2; ctxA.strokeRect(x,128,138,285);
            ctxH.strokeStyle='#303030'; ctxH.lineWidth=4; ctxH.strokeRect(x,128,138,285);
            ctxH.fillStyle='#d8d8d8'; ctxH.fillRect(x+118,255,8,26); ctxA.fillStyle='#475569'; ctxA.fillRect(x+118,255,8,26);
          }

          if (pal.ribs) {
            // silver vertical-slat grille + white door panel behind the cab, like the reference
            ctxA.fillStyle='#c9ced4'; ctxA.fillRect(380,100,440,310); ctxA.fillStyle='#6f757c'; for (let sx=388; sx<816; sx+=11) ctxA.fillRect(sx,108,4,294);
            ctxA.strokeStyle='#eef0f2'; ctxA.lineWidth=8; ctxA.strokeRect(380,100,440,310);
            ctxA.fillStyle='#f2f4f6'; ctxA.fillRect(840,100,150,310); ctxA.strokeStyle='#8a9097'; ctxA.lineWidth=4; ctxA.strokeRect(850,112,130,286); ctxA.strokeRect(880,150,70,120);
            // big two-pane cab window with silver frame
            [[40],[w-300]].forEach(([wx]) => { ctxA.fillStyle=pal.red; ctxA.fillRect(wx-10,60,290,62); ctxA.fillStyle=pal.base; ctxA.fillRect(wx-10,122,290,110); if (pal.winCab) return; ctxA.fillStyle='#d6dade'; ctxA.fillRect(wx,45,260,175); ctxA.fillStyle='#2f6b78'; ctxA.fillRect(wx+12,57,114,151); ctxA.fillRect(wx+134,57,114,151); ctxA.fillStyle='rgba(255,255,255,.18)'; ctxA.fillRect(wx+12,57,114,40); ctxA.fillRect(wx+134,57,114,40); });
            // zig-zag mountain line on the hood side
            ctxA.strokeStyle='#111'; ctxA.lineWidth=3; ctxA.beginPath(); ctxA.moveTo(1180,410); ctxA.lineTo(1230,215); ctxA.lineTo(1262,330); ctxA.lineTo(1300,250); ctxA.lineTo(1335,410); ctxA.stroke();
            // grime along the bottom edge
            const gr = ctxA.createLinearGradient(0,380,0,512); gr.addColorStop(0,'rgba(60,50,40,0)'); gr.addColorStop(0.5,'rgba(60,50,40,.18)'); gr.addColorStop(1,'rgba(60,50,40,.6)'); ctxA.fillStyle=gr; ctxA.fillRect(0,380,w,132); for (let i=0;i<160;i++){ ctxA.fillStyle='rgba(70,58,45,'+(0.04+((i*37)%10)/100)+')'; ctxA.fillRect((i*131)%w, 300+((i*53)%110), 2+(i%5), 20+((i*17)%60)); }
          }
          if (pal.ribs) { [[1480,130,150,100]].forEach(([x,y,ww,hh])=>{recess(x,y,ww,hh,false); ctxA.strokeStyle='rgba(240,244,248,0.75)'; ctxA.lineWidth=4; ctxA.strokeRect(x,y,ww,hh); recess(x,y+120,ww,80,false);});  ctxA.fillStyle='rgba(120,125,130,0.35)'; for (let y=150;y<420;y+=14) ctxA.fillRect(1000,y,1000,2); ctxA.fillStyle='#e9ecef'; ctxA.fillRect(1420,118,185,294); for (let y=130;y<410;y+=14){ctxA.fillStyle='rgba(120,125,130,.4)';ctxA.fillRect(1420,y,185,2);} }
          const drawFlag = (fx, fy) => {
            ctxA.fillStyle='#ce1126'; ctxA.fillRect(fx,fy,64,14); ctxA.fillStyle='#ffffff'; ctxA.fillRect(fx,fy+14,64,14); ctxA.fillStyle='#000000'; ctxA.fillRect(fx,fy+28,64,14);
          };
          drawFlag(128,226); drawFlag(w-192,226);
          ctxA.fillStyle='#1e293b'; ctxA.textAlign='center'; ctxA.font='bold 42px Tahoma';
          ctxA.fillText(pal.num, 160, 315); ctxA.fillText(pal.num, w-160, 315);
          ctxA.font='bold 46px Tahoma'; ctxA.fillText('١', 265, 225); ctxA.fillText('٢', w-265, 225);
          ctxA.strokeStyle='#c8102e'; ctxA.lineWidth=6; ctxA.beginPath(); ctxA.arc(1020,295,38,0,Math.PI*2); ctxA.stroke();
          ctxA.fillStyle='#c8102e'; ctxA.font='bold 24px Arial'; ctxA.fillText('ENR', 1020, 303);

          const map=new THREE.CanvasTexture(cA); map.anisotropy=8;
          return { map, normalMap: heightToNormal(cH, 0.55), roughnessMap: new THREE.CanvasTexture(cR) };
        }

        function createNoseTex() {
          const c=document.createElement('canvas'); c.width=512; c.height=512;
          const ctx=c.getContext('2d'); ctx.fillStyle=pal.noseBase; ctx.fillRect(0,0,512,512);
          ctx.fillStyle=pal.noseStripe;
          ctx.beginPath(); ctx.moveTo(0,178); ctx.quadraticCurveTo(256,224,512,178);
          ctx.lineTo(512,336); ctx.quadraticCurveTo(256,382,0,336); ctx.closePath(); ctx.fill();
          ctx.strokeStyle='rgba(0,0,0,0.28)'; ctx.lineWidth=3;
          ctx.beginPath(); ctx.moveTo(96,0); ctx.lineTo(96,512); ctx.moveTo(416,0); ctx.lineTo(416,512); ctx.stroke();
          ctx.fillStyle='#f1f5f9'; ctx.font='bold 16px Arial'; ctx.textAlign='center';
          ctx.fillText('EGYPTIAN NATIONAL RAILWAYS', 256, 170);
          if (pal.noseDark) { const dg = ctx.createLinearGradient(0,150,0,512); dg.addColorStop(0,'rgba(38,40,44,0)'); dg.addColorStop(0.18,'rgba(38,40,44,1)'); dg.addColorStop(1,'rgba(30,26,22,1)'); ctx.fillStyle=dg; ctx.fillRect(0,150,512,362); }
          if (pal.grime) { const gg = ctx.createLinearGradient(0,300,0,512); gg.addColorStop(0,'rgba(70,55,40,0)'); gg.addColorStop(1,'rgba(70,55,40,.55)'); ctx.fillStyle=gg; ctx.fillRect(0,300,512,212); for (let i=0;i<60;i++){ ctx.fillStyle='rgba(60,45,30,'+(0.05+Math.random()*0.12)+')'; ctx.fillRect(Math.random()*512, 380+Math.random()*130, 4+Math.random()*26, 3+Math.random()*14); } }
          const nt = new THREE.CanvasTexture(c); nt.encoding = THREE.sRGBEncoding; return nt;
        }

        const locoRoot = new THREE.Group(); locoRoot.name = 'ENR_General_2595_Ultra';
        const wheelsList = [], fansList = [];

        function createBogie3(posX) {
          const bogie = add(locoRoot, new THREE.Group(), posX, 0, 0);
          [-1.08, 1.08].forEach(z => {
            add(bogie, new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.36, 0.22), M.iron), 0, 0.62, z);
            add(bogie, new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.18), M.iron), 0, 0.40, z);
            add(bogie, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 10), M.black), 0, 0.86, z+(z>0?0.12:-0.12), 0, 0, Math.PI/3);
          });
          [-1.78, 0, 1.78].forEach(ax => {
            add(bogie, new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.72, 12), M.black), ax, 0.52, 0, Math.PI/2, 0, 0);
            add(bogie, new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.88), M.iron), ax+(ax>=0?-0.22:0.22), 0.54, 0);
            [-0.74, 0.74].forEach(wz => {
              const wg = add(bogie, new THREE.Group(), ax, 0.52, wz);
              add(wg, new THREE.Mesh(new THREE.CylinderGeometry(0.485, 0.485, 0.135, 28), M.wheelDk), 0, 0, 0, Math.PI/2, 0, 0);
              add(wg, new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.49, 0.032, 28), M.steel), 0, 0, wz>0?-0.065:0.065, Math.PI/2, 0, 0);
              add(wg, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 14), M.black), 0, 0, 0, Math.PI/2, 0, 0);
              wheelsList.push(wg);
              add(bogie, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.13), M.black), ax+0.49, 0.55, wz);
            });
            [-1.08, 1.08].forEach(sz => {
              add(bogie, new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.30, 0.28), M.black), ax, 0.52, sz);
              [-0.22, 0.22].forEach(cx => add(bogie, new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 10), M.steel), ax+cx, 0.80, sz));
            });
          });
          [-1.08, 1.08].forEach((sz) => {
            [-1.78, 0, 1.78].forEach((ax) => {
              [-0.13, 0.13].forEach((dx) => add(bogie, new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.34, 10), M.steel), ax + dx, 0.84, sz, 0, 0, 0));
              add(bogie, new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.30, 12), M.iron), ax, 0.62, sz + (sz > 0 ? 0.14 : -0.14), Math.PI / 2, 0, 0);
            });
          });
          return bogie;
        }

        if (!pal.mesh) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.30, 2.94), M.black), 0, 0.96, 0);
        add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.62, 2.15), M.black), 0, 0.52, 0);
        [-1.18, 1.18].forEach(z => {
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 0.22), M.iron), -1.7, 0.62, z);
          add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 2.9, 14), M.steel), 1.1, 0.68, z, 0, 0, Math.PI/2);
        });
        createBogie3(5.8); createBogie3(-5.8);

        if (pal.mesh) { const holder = new THREE.Group(); holder.name = 'meshHolder'; holder.position.y = 0.62; locoRoot.add(holder); return { root: locoRoot, wheels: wheelsList, fans: fansList }; }
        if (pal.model === 'c66') {
          const mk = (c, m = 0.12, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r });
          const W = mk(pal.bodyHex || 0xeceff2), R = mk(pal.roofHex), D = mk(0x14181e, 0.3, 0.6), GR = mk(0x2a2f36, 0.4, 0.5), SIL = mk(0xc9ced4, 0.7, 0.3);
          const GL = new THREE.MeshStandardMaterial({ color: 0x142230, metalness: 0.7, roughness: 0.15 });
          const HX0 = -10.2, HX1 = 5.9, CX1 = 10.2, WZ = 1.33;
          // ---- side texture for the hood (ribbed white, big louvre grille behind the cab, doors, number)
          const tw = 2048, th = 340, cv = document.createElement('canvas'); cv.width = tw; cv.height = th; const t = cv.getContext('2d');
          t.fillStyle = '#eceff2'; t.fillRect(0, 0, tw, th);
          t.fillStyle = 'rgba(110,118,126,.33)'; for (let y = 6; y < th; y += 12) t.fillRect(0, y, tw, 2);
          const hoodLen = HX1 - HX0, px = (xm) => tw - (xm - HX0) / hoodLen * tw;          // metres -> px (x grows towards the cab = texture right)
          t.fillStyle = '#d9dde1'; for (let i = 0; i < 7; i++) { const x = px(-9.2 + i * 1.35); t.fillRect(x, 20, 3, 280); }
          t.fillStyle = '#12171d'; t.fillRect(px(1.5), 24, px(4.7) - px(1.5), 268);       // big louvre grille behind the cab
          t.fillStyle = '#272d35'; for (let y = 36; y < 290; y += 14) t.fillRect(px(1.5) + 6, y, px(4.7) - px(1.5) - 12, 3);
          t.fillStyle = '#12171d'; t.fillRect(px(-9.6) - 170, 40, 170, 90); t.fillRect(px(-9.6) - 170, 170, 170, 90);   // dark rear panels
          t.strokeStyle = '#f4f6f8'; t.lineWidth = 5; t.strokeRect(px(-9.6) - 170, 40, 170, 90);
          t.fillStyle = '#c33'; t.fillRect(px(-6.2), 120, 60, 3);
          t.beginPath(); t.arc(px(-3.4), 170, 34, 0, 7); t.lineWidth = 7; t.strokeStyle = '#d33'; t.stroke(); t.fillStyle = '#d33'; t.font = 'bold 22px sans-serif'; t.textAlign = 'center'; t.fillText('ENR', px(-3.4), 178);
          t.fillStyle = '#222'; t.font = 'bold 36px sans-serif'; t.fillText(pal.num, px(5.0), 300);
          t.fillStyle = '#000'; t.fillRect(px(5.0) - 44, 236, 36, 8); t.fillStyle = '#c1121f'; t.fillRect(px(5.0) - 44, 244, 36, 8);
          const sideTex = new THREE.CanvasTexture(cv); sideTex.encoding = THREE.sRGBEncoding; sideTex.anisotropy = 4;
          const sideM = new THREE.MeshStandardMaterial({ map: sideTex, metalness: 0.1, roughness: 0.5 });
          [-1, 1].forEach((sd) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(hoodLen, 2.45), sideM); p.position.set((HX0 + HX1) / 2, 2.3, sd * (WZ + 0.002)); p.rotation.y = sd === 1 ? 0 : Math.PI; locoRoot.add(p); });
          // ---- hood body, cab body, rear face
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(hoodLen, 2.45, 2.66), W), (HX0 + HX1) / 2, 2.3, 0);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(CX1 - HX1, 2.95, 2.66), W), (HX1 + CX1) / 2, 2.57, 0);
          [-1, 1].forEach((sd) => { add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.75, 0.04), D), 7.4, 2.2, sd * 1.345); });
          // ---- curved red roof over the whole hood
          const rs = new THREE.Shape(); rs.moveTo(-1.36, 3.5); rs.lineTo(1.36, 3.5); rs.quadraticCurveTo(1.36, 3.85, 0.9, 4.0); rs.quadraticCurveTo(0, 4.16, -0.9, 4.0); rs.quadraticCurveTo(-1.36, 3.85, -1.36, 3.5);
          const rg = new THREE.ExtrudeGeometry(rs, { depth: hoodLen + 0.04, bevelEnabled: false, curveSegments: 8 }); rg.rotateY(Math.PI / 2); rg.translate(HX0 - 0.02, 0, 0);
          locoRoot.add(new THREE.Mesh(rg, R));
          // ---- cab roof, rounded front lip, fan box with lamps
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(CX1 - HX1 + 0.5, 0.34, 2.74), R), (HX1 + CX1) / 2 + 0.25, 4.17, 0);
          add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.74, 18), R), CX1 + 0.5, 4.2, 0, Math.PI / 2, 0, 0);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.48, 1.9), R), 8.6, 4.58, 0);
          [-0.45, 0.45].forEach((o) => add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), M.lampW), 9.36, 4.6, o, 0, Math.PI / 2, 0));
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 1.2), D), 9.35, 4.6, 0);
          for (let i = 0; i < 6; i++) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.4, 1.7), GR), 8.0 + i * 0.12, 4.58, 0).position.y = 4.58, 0;
          // ---- roof details: skylights + fan housings
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.03, 1.2), GL), 4.0, 4.12, 0);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.03, 1.1), GL), 0.6, 4.14, 0);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.3), mk(0xd9dde1)), -3.2, 4.2, 0);
          [-7.2, -5.2].forEach((x) => { const f = add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 24), D), x, 4.2, 0); fansList.push(f); });
          // ---- cab front: two grille windows, frames, number plate, lamps, bumper
          const fz = [-0.62, 0.62];
          fz.forEach((z) => {
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.08, 1.04), SIL), CX1 + 0.01, 3.2, z);
            add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.96), GL), CX1 + 0.04, 3.2, z, 0, Math.PI / 2, 0);
            for (let b = -0.4; b <= 0.4; b += 0.08) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.96, 0.012), GR), CX1 + 0.05, 3.2, z + b);
            add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.085, 14), M.lampW), CX1 + 0.03, 2.28, z * 0.82, 0, Math.PI / 2, 0);
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.2), new THREE.MeshBasicMaterial({ color: 0x3aa9d6 })), CX1 + 0.02, 1.7, z * 1.9);
          });
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 2.6), D), CX1 + 0.12, 1.45, 0);
          [-0.95, 0.95].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.3, 14), GR), CX1 + 0.4, 1.4, z, 0, 0, Math.PI / 2));
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.62), D), CX1 + 0.02, 2.62, 0);
          const nc = document.createElement('canvas'); nc.width = 256; nc.height = 90; const n = nc.getContext('2d'); n.fillStyle = '#fff'; n.fillRect(0, 0, 256, 90); n.fillStyle = '#111'; n.font = 'bold 54px sans-serif'; n.textAlign = 'center'; n.fillText(pal.num, 128, 66);
          const nt = new THREE.CanvasTexture(nc); nt.encoding = THREE.sRGBEncoding;
          add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.22), new THREE.MeshStandardMaterial({ map: nt })), CX1 + 0.04, 2.62, 0, 0, Math.PI / 2, 0);
          // cab side windows (two panes), grab rails
          [-1, 1].forEach((sd) => {
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.8, 0.04), SIL), 8.6, 3.2, sd * (WZ + 0.01));
            add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.66), GL), 8.4, 3.2, sd * (WZ + 0.035), 0, sd === 1 ? 0 : Math.PI, 0);
            add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.66), GL), 8.85, 3.2, sd * (WZ + 0.035), 0, sd === 1 ? 0 : Math.PI, 0);
            add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.05, 8), SIL), 7.5, 2.2, sd * 1.4);
          });
          // rear (long-hood) end: flat face, lamps, vent
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 1.5), D), HX0 - 0.02, 2.2, 0);
          [-0.9, 0.9].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.09, 14), M.lampR), HX0 - 0.06, 2.0, z, 0, -Math.PI / 2, 0));
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 2.6), D), HX0 - 0.1, 1.45, 0);
          return { root: locoRoot, wheels: wheelsList, fans: fansList };
        }

        const hullShape = new THREE.Shape();
        hullShape.moveTo(-1.40, 1.02); hullShape.lineTo(1.40, 1.02);
        hullShape.lineTo(1.47, 1.10);
        hullShape.lineTo(1.47, 3.78);
        hullShape.lineTo(1.43, 3.94);
        hullShape.quadraticCurveTo(1.30, 4.19, 0.95, 4.26);
        hullShape.quadraticCurveTo(0.00, 4.34, -0.95, 4.26);
        hullShape.quadraticCurveTo(-1.30, 4.19, -1.43, 3.94);
        hullShape.lineTo(-1.47, 3.78);
        hullShape.lineTo(-1.47, 1.10);
        hullShape.closePath();
        const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 16.0, bevelEnabled: false, curveSegments: 8 });
        hullGeo.rotateY(Math.PI/2); hullGeo.translate(-8.0, 0, 0);
        locoRoot.add(new THREE.Mesh(hullGeo, M.hull));

        const sidePBR = create2595SidePBR();
        const sideMat = new THREE.MeshStandardMaterial({ map: sidePBR.map, normalMap: sidePBR.normalMap, roughnessMap: sidePBR.roughnessMap, metalness: 0.22, roughness: 0.55 });
        [-1.475, 1.475].forEach((z, i) => add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(16.0, 2.86), sideMat), 0, 2.45, z, 0, i===0?Math.PI:0, 0));

        // أجنحة الرادياتير البارزة + المراوح + المدخنة + التكييف + 3 أبواق
        add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.44, 3.16), M.roofm), -3.8, 3.92, 0);
        [-4.8, -2.8].forEach(fx => {
          add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.14, 20), M.black), fx, 4.30, 0);
          add(locoRoot, new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.035, 8, 20), M.steel), fx, 4.38, 0, Math.PI/2, 0, 0);
          const bg = add(locoRoot, new THREE.Group(), fx, 4.34, 0);
          for (let b=0; b<3; b++) add(bg, new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.025, 0.15), M.steel), 0, 0, 0, 0, (b*Math.PI)/3, 0);
          fansList.push(bg);
        });
        add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.65), M.black), 0.6, 4.34, 0);
        [-6.7, 6.7].forEach(ax => {
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.20, 1.24), M.silver), ax, 4.34, 0);
          const hc = add(locoRoot, new THREE.Group(), ax>0?5.4:-5.4, 4.35, 0);
          [-0.14, 0, 0.14].forEach((hz, idx) => add(hc, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, 0.34+idx*0.08, 10), M.brass), 0, 0, hz, 0, 0, ax>0?-Math.PI/2:Math.PI/2));
        });

        // large side panels: painted in body colour, set inside a dark recessed shadow gap
        [-1.48, 1.48].forEach(z => {
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.50, 1.70, 0.02), M.frameDk), -3.8, 2.35, z);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.62, 0.03), M.panel), -3.8, 2.35, z * 1.006);
        });

        function createArchedCab(dir) {
          const ringSpec = [
            { y: 1.02, xF: 10.28, xB: 8.00, zW: 1.47, ch: 0.28, bow: 0.06, crown: 0.00 },
            { y: 2.48, xF: 10.20, xB: 8.00, zW: 1.47, ch: 0.28, bow: 0.06, crown: 0.00 },
            { y: pal.cabLow ? 3.72 : 3.92, xF: pal.flat ? 10.12 : 9.64,  xB: 8.00, zW: 1.45, ch: 0.30, bow: 0.05, crown: 0.00 },
            { y: pal.cabLow ? 4.0 : 4.24, xF: pal.flat ? 9.98 : 9.42,  xB: 8.00, zW: 1.15, ch: 0.20, bow: 0.04, crown: 0.08 }
          ];
          const makeRing = (r) => {
            const zC = r.zW - r.ch;
            return [
              [dir*(r.xF+r.bow*0.3), r.y+r.crown*0.5, +zC], [dir*(r.xF+r.bow), r.y+r.crown, 0], [dir*(r.xF+r.bow*0.3), r.y+r.crown*0.5, -zC],
              [dir*(r.xF-r.ch), r.y, -r.zW], [dir*r.xB, r.y, -r.zW], [dir*r.xB, r.y, +r.zW], [dir*(r.xF-r.ch), r.y, +r.zW]
            ];
          };
          const rings = ringSpec.map(makeRing), pos=[], uvs=[];
          const pushTri = (a,b,c) => { if(dir===1) pos.push(...a,...b,...c); else pos.push(...a,...c,...b); uvs.push(0,0,1,0,1,1); };
          const addQuad = (a,b,c,d) => { pushTri(a,b,c); pushTri(a,c,d); };
          for (let r=0; r<rings.length-1; r++) for (let k=0; k<7; k++) addQuad(rings[r][k], rings[r][(k+1)%7], rings[r+1][(k+1)%7], rings[r+1][k]);
          const top=rings[rings.length-1], bot=rings[0];
          for (let i=1; i<6; i++) pushTri(top[0], top[i], top[i+1]);
          for (let i=1; i<6; i++) pushTri(bot[0], bot[i+1], bot[i]);
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geo.computeVertexNormals(); return geo;
        }

        const noseMat = new THREE.MeshStandardMaterial({ map: createNoseTex(), roughness: 0.30, metalness: 0.18 });
        const chevronMat = new THREE.MeshStandardMaterial({ map: createChevronTex(), roughness: 0.5 });
        const diamondMat = new THREE.MeshStandardMaterial({ map: createDiamondPlateTex(), metalness: 0.7, roughness: 0.4 });
        const ledWhiteMat = new THREE.MeshBasicMaterial({ map: createLedDotTex('#e2e8f0', '#fffbeb') });
        const ledAmberMat = new THREE.MeshBasicMaterial({ map: createLedDotTex('#7c2d12', '#fb923c') });
        const winTilt = pal.flat ? 0.04 : Math.atan2(0.56, 1.44), fo = pal.flat ? 0.27 : 0;

        [1, -1].forEach(dir => {
          locoRoot.add(new THREE.Mesh(createArchedCab(dir), M.cab));
          if (pal.cabRoof) { add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 2.0), M.hull), dir*8.9, 4.5 - (pal.cabLow?0.22:0), 0); }
          const nf = add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(pal.refFront ? 2.74 : 2.34, pal.refFront ? 1.9 : 1.42), noseMat), dir*(pal.refFront ? 10.31 : 10.285), pal.refFront ? 1.85 : 1.75, 0);
          nf.rotation.order='YXZ'; nf.rotation.y=dir===1?Math.PI/2:-Math.PI/2; nf.rotation.x=-0.055; if (pal.hideNose) nf.visible = false;

          for (let r=0; r<(pal.refFront?0:3); r++) for (let col=-1; col<=1; col++) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.036, 0.24), M.iron), dir*10.30, 1.56+r*0.11, col*0.34);
          (pal.refFront ? [] : [-0.86, 0.86]).forEach(sz => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.16), M.red), dir*10.29, 1.24, sz));

          const visor = add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.62, 0.05), pal.visorHex!=null ? (M.visor = M.visor || new THREE.MeshStandardMaterial({ color: pal.visorHex, metalness: 0.15, roughness: 0.35 })) : M.navyDark), dir*(9.95+fo), 3.24 - (pal.cabLow?0.12:0), 0);
          visor.rotation.order='YXZ'; visor.rotation.y=dir===1?Math.PI/2:-Math.PI/2; visor.rotation.x=-winTilt;

          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.44), M.silver), dir*(9.56+(pal.flat?0.4:0)), 4.10, 0);
          [-0.10, 0.10].forEach(lz => add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), ledWhiteMat), dir*(9.65+(pal.flat?0.4:0)), 4.10, lz, 0, dir===1?Math.PI/2:-Math.PI/2, 0));

          (pal.wide ? [-0.6, 0.6] : [-0.52, 0.52]).forEach(wz => {
            const glass = add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(pal.wide ? 1.06 : 0.92, pal.flat ? 1.3 : 1.06), pal.glassHex!=null ? (M.glass2 = M.glass2 || new THREE.MeshStandardMaterial({ color: pal.glassHex, metalness: 0.2, roughness: 0.5 })) : M.glass), dir*(9.98+fo), pal.flat ? 3.3 - (pal.cabLow?0.12:0) : 3.20, wz);
            glass.rotation.order='YXZ'; glass.rotation.y=dir===1?Math.PI/2:-Math.PI/2; glass.rotation.x=-winTilt;

            for (let b=-(pal.wide?0.47:0.40); b<=(pal.wide?0.47:0.40); b+=0.088) {
              const bar = add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(pal.refFront ? 0.016 : 0.007, pal.refFront ? 0.016 : 0.007, 1.04, 6), M.black), dir*(10.00+fo), pal.flat ? 3.3 - (pal.cabLow?0.12:0) : 3.20, wz+b);
              bar.rotation.order='YXZ'; bar.rotation.y=dir===1?Math.PI/2:-Math.PI/2; bar.rotation.x=-winTilt;
            }

            // windscreen frame standing proud of the glass, so the pane sits in an opening instead of on a painted panel
            { const gy = pal.flat ? 3.3 - (pal.cabLow?0.12:0) : 3.20;
              [[0, 0.55, 0.99, 0.06], [0, -0.55, 0.99, 0.06], [0.505, 0, 0.06, 1.17], [-0.505, 0, 0.06, 1.17]].forEach(([dz, dy, w, h]) => {
                add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.055, h, w), M.black), dir*(10.005+fo), gy + dy, wz + dz);
              });
            }

            const wiper = add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.64, 0.025), M.black), dir*(9.99+fo), 3.44, wz+(wz>0?-0.08:0.08));
            wiper.rotation.order='YXZ'; wiper.rotation.y=dir===1?Math.PI/2:-Math.PI/2; wiper.rotation.x=-winTilt; wiper.rotation.z=wz>0?0.35:-0.35;

            add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 8), M.steel), dir*10.26, 2.52, wz, Math.PI/2, 0, 0);
          });

          (pal.refFront ? [] : [-0.92, 0.92]).forEach(lz => {
            add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 16), M.silver), dir*10.27, 2.34, lz, 0, 0, Math.PI/2);
            add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), dir===1?ledAmberMat:M.lampR), dir*10.305, 2.34, lz, 0, dir===1?Math.PI/2:-Math.PI/2, 0);
            add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16), M.silver), dir*10.27, 2.16, lz+(lz>0?-0.13:0.13), 0, 0, Math.PI/2);
            add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.068, 16), dir===1?ledWhiteMat:M.lampR), dir*10.305, 2.16, lz+(lz>0?-0.13:0.13), 0, dir===1?Math.PI/2:-Math.PI/2, 0);
          });

          [-1.33, 1.33].forEach(cz => {
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.05), M.silver), dir*10.10, 1.72, cz, 0, dir*(cz>0?-Math.PI/4:Math.PI/4), 0);
            add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 8), M.steel), dir*10.14, 1.88, cz+(cz>0?0.05:-0.05));
          });

          // دواستين صاج البقلاوة المخرم
          [-0.74, 0.74].forEach(sz => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.54), diamondMat), dir*10.34, 1.06, sz));

          [-1.50, 1.50].forEach(mz => {
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.16), M.black), dir*9.02, 3.00, mz+(mz>0?0.06:-0.06));
            add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 8), M.steel), dir*9.85, 1.75, mz>0?1.48:-1.48);
          });

          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 2.90), M.black), dir*10.22, 0.74, 0);
          [-0.86, 0.86].forEach(bz => {
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.44), M.iron), dir*10.46, 0.78, bz);
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.16), M.red), dir*10.40, 0.92, bz);
          });

          // القطرة + الخطاف الأزرق + ذراع فك القطرة المعدني + 4 خراطيم هواء بمشابك
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.20, 0.26), M.steel), dir*10.36, 0.72, 0);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.08), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 })), dir*10.48, 0.65, 0);
          add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.8, 8), M.steel), dir*10.38, 0.88, 0, Math.PI/2, 0, 0);

          [-0.42, -0.28, 0.28, 0.42].forEach(hz => {
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(dir*10.36, 0.84, hz),
              new THREE.Vector3(dir*10.46, 0.62, hz*0.9),
              new THREE.Vector3(dir*10.38, 0.42, hz*0.7)
            ]);
            locoRoot.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.020, 8, false), M.black));
          });

          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 2.66), chevronMat), dir*10.16, 0.28, 0, 0, 0, dir*0.22);
        });

    /* ---- additions: details of the real General that were missing from the base model ---- */
    const baseM = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 0.2, roughness: 0.4 });
    // walkway plate along both sides at frame level, with its edge lip, so the grab-rails stand on a real walkway
    [-1.5, 1.5].forEach((z) => {
      add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.06, 0.30), M.frameDk), 0, 1.18, z);
      add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.10, 0.06), M.steel), 0, 1.14, z * 1.02);
    });
    // continuous grab-rails on both sides along the walkway, with their posts
    [-1.5, 1.5].forEach((z) => {
      add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 14.6, 8), M.steel), 0, 1.22, z, 0, 0, Math.PI / 2);
      for (let x = -7.2; x <= 7.2; x += 1.8) add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), M.steel), x, 1.1, z);
    });
    // under-frame: a dark frame line the body sits on, boxes and air tanks, and a shadow gap, as on the reference
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.30, 2.98), M.frameDk), 0, 1.08, 0);
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(19.1, 0.08, 3.04), M.black), 0, 1.26, 0);
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.56, 2.0), M.boxDk), -4.6, 0.78, 0);
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.44, 1.7), M.boxDk), 4.7, 0.8, 0);
    [-1, 1].forEach((sz) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.9, 16), M.frameDk), 2.6, 0.74, sz * 0.62, 0, 0, Math.PI / 2));
    // the underframe is a dark recessed mass: the boxes sit inside it, so the gaps between them read as shadow
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.62, 2.26), M.black), 0, 0.70, 0);
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.10, 2.30), M.frameDk), 0, 0.40, 0);
    // fuel tank and under-frame pipes with brake cylinders
    add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 5.6, 20), M.black), 0, 0.62, 0, 0, 0, Math.PI / 2);
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.1, 1.3), M.iron), 0, 0.3, 0);
    [-1, 1].forEach((sz) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 12.5, 8), M.steel), 0, 0.82, sz * 0.72, 0, 0, Math.PI / 2); add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 12), M.iron), sz * 3.2, 0.66, sz * 1.05, Math.PI / 2, 0, 0); });
    // roof: radio antennas, strobe, bell and the cooling-fan cage rails
    [[-6.0, 0.55], [2.6, -0.55]].forEach(([x, z]) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 6), M.black), x, 4.88, z); add(locoRoot, new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M.red), x, 5.44, z); });
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), M.black), 8.7, 4.34, 0.6);
    add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), M.black), -8.7, 4.34, -0.6);
    [-1.2, 1.2].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 4.2, 6), M.steel), -3.8, 4.46, z, 0, 0, Math.PI / 2));
    [1, -1].forEach((dir) => {

      if (pal.flat) {
        const sg = dir === 1 ? 1 : -1;
        // twin top lamps on a bracket (Abara) / red rounded roof lip (Class)
        if (pal.twinLamp) { add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.5), M.black), dir*10.05, 4.36, -0.75); [-0.12, 0.12].forEach((o) => add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), M.lampW), dir*10.21, 4.36, -0.75+o, 0, dir===1?Math.PI/2:-Math.PI/2, 0)); }
        if (pal.lip) { const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.9, 20), M.hull); add(locoRoot, lip, dir*9.9, 4.1 - (pal.cabLow?0.2:0), 0, Math.PI/2, 0, 0); }
        // red buffer / coupler cylinders low on the pilot
        if (pal.redBuf) [-0.95, 0.95].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.42, 14), new THREE.MeshStandardMaterial({ color: 0xc8161c, roughness: 0.5 })), dir*10.42, 1.05, z, 0, 0, Math.PI/2));
        // teal marker lamps on the lower corners (Class)
        if (pal.tealLamp) [-1.2, 1.2].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.22), new THREE.MeshBasicMaterial({ color: 0x3aa9d6 })), dir*10.33, 1.55, z));
        // door outline on the lower front panel
        if (pal.doorLine) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 0.04), M.black), dir*10.31, 1.85, -0.45), add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 0.04), M.black), dir*10.31, 1.85, 0.45);
        // dark roof skylight strip just behind the cab (Class)
        if (pal.cabRoof && !pal.roofLight) { [-0.4, 0.4].forEach((o) => add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), M.lampW), dir*9.66, 4.62 - (pal.cabLow?0.22:0), o, 0, dir===1?Math.PI/2:-Math.PI/2, 0)); add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 1.1), M.black), dir*9.64, 4.62 - (pal.cabLow?0.22:0), 0); }
        if (pal.tanks && dir === 1) [-1, 1].forEach((sd) => {
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.62, 0.5), new THREE.MeshStandardMaterial({ color: 0x35312e, metalness: 0.2, roughness: 0.8 })), -0.6, 0.86, sd * 1.5);
          [-2.9, 2.0].forEach((x) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x35312e })), x, 0.9, sd * 1.72, Math.PI/2, 0, 0));
        });
        if (pal.hood) {
          const hs = new THREE.Shape(); hs.moveTo(7.9, 3.9); hs.lineTo(7.9, 4.26); hs.lineTo(9.3, 4.3); hs.quadraticCurveTo(10.3, 4.3, 10.55, 3.95); hs.lineTo(10.55, 3.78); hs.lineTo(10.3, 3.86); hs.quadraticCurveTo(10.0, 4.04, 9.3, 4.04); hs.lineTo(7.9, 3.9);
          const hg = new THREE.ExtrudeGeometry(hs, { depth: 2.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 10 });
          hg.translate(0, 0, -1.15);
          const hm = new THREE.Mesh(hg, M.hull); hm.scale.x = dir; locoRoot.add(hm);
          if (dir === -1) hm.position.x = 0;
        }
        if (pal.winCab) [-1, 1].forEach((sd) => {
          const zz = sd * 1.495;
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.92, 0.05), new THREE.MeshStandardMaterial({ color: 0xd6dade, metalness: 0.5, roughness: 0.3 })), dir*8.95, 3.02, zz);
          [8.5, 9.4].forEach((x) => { const p = add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.78), new THREE.MeshStandardMaterial({ color: 0x2f6b78, metalness: 0.7, roughness: 0.15 })), dir*x, 3.02, zz + sd * 0.03); p.rotation.y = sd === 1 ? 0 : Math.PI; });
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.06), new THREE.MeshStandardMaterial({ color: 0xd6dade })), dir*8.95, 3.02, zz);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.1), new THREE.MeshStandardMaterial({ color: 0xf2f4f6 })), dir*7.75, 2.45, sd * 1.5);
        });
        if (pal.refFront) {
          const wh = new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.5 }), dk2 = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.4, roughness: 0.6 });
          [-1, 1].forEach((sd) => {
            // cab-door ladder steps and handle
            [1.25, 1.62, 1.99].forEach((y) => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.16), wh), dir*7.75, y, sd * 1.58));
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), wh), dir*7.45, 1.7, sd * 1.56);
            add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), wh), dir*8.05, 1.7, sd * 1.56);
            // amber side marker + silver trim line along the hood foot
            add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), new THREE.MeshBasicMaterial({ color: 0xf59e0b })), dir*9.95, 1.5, sd * 1.485, Math.PI/2, 0, 0);
          });
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.04, 2.98), new THREE.MeshStandardMaterial({ color: 0xaeb4bb, metalness: 0.7, roughness: 0.3 })), dir === 1 ? -1.1 : -1.1, 1.0, 0);
          // vent ribs across the red roof behind the cab
          if (dir === 1) for (let i = 0; i < 6; i++) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 1.5), dk2), 5.2 + i * 0.28, 4.2, 0);
        }
        if (pal.roofLight) {
          const cdy = pal.cabLow ? 0.22 : 0, by = 4.5 - cdy;
          const rm = M.hull, dk = new THREE.MeshStandardMaterial({ color: 0x241a30, metalness: 0.5, roughness: 0.25 });
          // taller front housing with an angled dark lens + two roof lamps, and the red L-shaped fin behind it (as in the reference)
          const hy = by + 0.42;
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 1.5), rm), dir*8.75, hy, -0.15);
          const lens = add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.5), dk), dir*9.32, hy + 0.04, -0.3, 0, dir===1?Math.PI/2:-Math.PI/2, 0);
          lens.rotation.order = 'YXZ'; lens.rotation.x = -0.5;
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 1.5), rm), dir*9.15, hy - 0.08, -0.15);
          [-0.6, -0.15].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), M.lampW), dir*9.41, hy + 0.06, z, 0, dir===1?Math.PI/2:-Math.PI/2, 0));
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), rm), dir*8.45, hy + 0.55, 0.45);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.14), rm), dir*8.8, hy + 0.8, 0.45);
        }
        if (pal.refFront) {
          // red ball buffers on sticks, rust/pipe cluster under the face, tilted dark window on the roof box, heavier bogie frames
          [-1.45, 1.45].forEach((z) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), M.iron), dir*10.5, 1.2, z, 0, 0, Math.PI/2); add(locoRoot, new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0xc8141a, roughness: 0.4 })), dir*10.78, 1.2, z); });
          [-1.0, 1.0].forEach((z) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0xc8141a, roughness: 0.5 })), dir*10.5, 1.3, z); add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.9 })), dir*10.5, 1.07, z); });
          [0.95, 0.8, 0.65].forEach((yy, i) => { const pts = [new THREE.Vector3(dir*10.5, yy + 0.35, -1.0), new THREE.Vector3(dir*10.62, yy - 0.05 - i*0.03, -0.35), new THREE.Vector3(dir*10.6, yy - 0.1, 0.35), new THREE.Vector3(dir*10.5, yy + 0.35, 1.0)]; add(locoRoot, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 5), M.black), 0, 0, 0); });
          [-0.4, 0, 0.4].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 8), M.iron), dir*10.45, 0.85, z, 0, 0, Math.PI/2));
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.3), M.iron), dir*10.42, 0.95, 0);
          const tw = pal.roofLight ? { rotation: { order: '', x: 0 } } : add(locoRoot, new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.34), new THREE.MeshStandardMaterial({ color: 0x1b2a3a, metalness: 0.6, roughness: 0.3 })), dir*9.7, 4.5 - (pal.cabLow?0.22:0), 0, 0, dir===1?Math.PI/2:-Math.PI/2, 0);
          tw.rotation.order='YXZ'; tw.rotation.x = -0.35;
          if (dir === 1) [-5.8, 5.8].forEach((bx) => [-1, 1].forEach((sd) => { add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 0.45), new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.3, roughness: 0.8 })), bx, 0.72, sd * 1.15); [-1.0, 1.0].forEach((o) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.4, roughness: 0.7 })), bx + o, 0.55, sd * 0.95, Math.PI/2, 0, 0)); }));
          const ring = new THREE.MeshStandardMaterial({ color: 0xaab0b8, metalness: 0.8, roughness: 0.3 });
          const fy = dir === 1 ? 1 : 1, rotY = dir === 1 ? Math.PI/2 : -Math.PI/2;
          [-0.15, 0.05].forEach((z) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 18), ring), dir*10.33, 2.4, z, 0, 0, Math.PI/2); add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.052, 18), M.lampW), dir*10.36, 2.4, z, 0, rotY, 0); });
          [-1.22, 1.22].forEach((z) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14), ring), dir*10.3, 2.3, z, 0, 0, Math.PI/2); add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.058, 14), new THREE.MeshBasicMaterial({ color: 0x8a1420 })), dir*10.33, 2.3, z, 0, rotY, 0); });
          add(locoRoot, new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), new THREE.MeshBasicMaterial({ color: 0x7a4a22 })), dir*10.34, 2.17, -0.05, 0, rotY, 0);
        }
        if (pal.pipes) { [-0.55, 0.55].forEach((z) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8), M.iron), dir*10.5, 0.95, z); if (!pal.refFront) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.3), new THREE.MeshStandardMaterial({ color: 0x2a2c30 })), dir*10.45, 1.2, z*1.9); }); add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8), M.black), dir*10.5, 0.8, 0, Math.PI/2, 0, 0); (pal.refFront ? [] : [-1.28, 1.28]).forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.3), M.steel), dir*10.2, 1.15, z)); }
        if (pal.tanks && dir === 1) [-1, 1].forEach((sd) => [-5.8, 5.8].forEach((bx) => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 0.55), new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.3, roughness: 0.8 })), bx, 0.82, sd * 1.35)));
        if (pal.tanks && dir === 1) [-5.8, 5.8].forEach((bx) => [-1, 1].forEach((sd) => {
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.34, 0.2), new THREE.MeshStandardMaterial({ color: 0x1a1c1f, metalness: 0.4, roughness: 0.7 })), bx, 0.74, sd * 1.0);
          [-1.6, 0, 1.6].forEach((o) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x8a8f96, metalness: 0.8, roughness: 0.3 })), bx + o, 0.95, sd * 0.95));
        }));
        if (pal.pipes) { for (let i = 0; i < 6; i++) { const z = -0.9 + i * 0.36; add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55 + (i % 3) * 0.1, 6), M.black), dir*10.55, 0.8, z, 0, 0, 0.25 * (i % 2 ? 1 : -1)); } [-0.45, 0.45].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x3a3d42 })), dir*10.5, 1.0, z, 0, 0, Math.PI/2));  }
        if (pal.tanks && dir === 1) {
          const uf = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.3, roughness: 0.8 });
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.5, 2.1), uf), 0, 0.7, 0);
          [-1, 1].forEach((sd) => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.34, 0.06), uf), 0, 0.82, sd * 1.4));
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 2.7), uf), 9.2, 0.75, 0);
          add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 2.7), uf), -9.2, 0.75, 0);
        }
        if (pal.skylight) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.03, 1.5), M.navyDark), dir*6.3, 4.27, 0), add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.03, 1.2), M.navyDark), dir*2.2, 4.27, 0);
      }
      // cab-door grab handles
      [-1.52, 1.52].forEach((z) => { add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.05, 8), baseM), dir * 8.6, 2.2, z); add(locoRoot, new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.05, 8), baseM), dir * 8.18, 2.2, z); });
      // number board and flag on the nose
      const nb = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.26), new THREE.MeshStandardMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 108; const g = c.getContext('2d'); g.fillStyle = pal.numBg || '#111'; g.fillRect(0, 0, 256, 108); g.fillStyle = '#fff'; g.font = 'bold 74px Tahoma'; g.textAlign = 'center'; g.fillText(pal.num, 128, 84); return new THREE.CanvasTexture(c); })(), roughness: 0.5 }));
      add(locoRoot, nb, dir * 10.3, 2.62, pal.numZ || 0.0, 0, dir === 1 ? Math.PI / 2 : -Math.PI / 2, 0); nb.rotation.x = -0.055; if (pal.refFront) nb.visible = false;
      // front step plates with edge grips either side of the coupler
      [-1.2, 1.2].forEach((z) => add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.4), diamondMat), dir * 10.2, 1.28, z));
      // grey louvre band under the windscreen (as on the real nose)
      for (let r = 0; r < (pal.refFront ? 0 : 5); r++) add(locoRoot, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 1.1), M.iron), dir * 10.31, 1.96 + r * 0.055, 0);
    });
    // every part of the underframe reads as one near-black mass: anything sitting below the body waist is knocked down to
    // 40% of its value, so the boxes, pipes and walkway sit in shadow and only their up-facing edges catch light
    { const seen = new Map();
      locoRoot.traverse((o) => {
        if (!o.isMesh || o.position.y >= 1.35) return;
        const m = o.material; if (!m || !m.color || m.isMeshBasicMaterial) return;
        if (!seen.has(m)) { const c = m.clone(); c.color.multiplyScalar(0.40); c.needsUpdate = true; seen.set(m, c); }
        o.material = seen.get(m);
      });
    }
    // the body is solid steel: no part of the loco may blend or skip the depth buffer, or the bogies show through the paint
    { const seen = new Set();
      locoRoot.traverse((o) => {
        if (!o.isMesh) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
          if (!m || seen.has(m)) return; seen.add(m);
          if (m.transparent || m.opacity < 1 || m.depthWrite === false || m.alphaTest) {
            m.transparent = false; m.opacity = 1; m.depthWrite = true; m.alphaTest = 0; m.needsUpdate = true;
          }
        });
      });
    }
    // the painted canvas textures are sRGB images: tell the game's sRGB pipeline, otherwise the orange washes out to pink
    { const seen = new Set(); locoRoot.traverse((o) => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map && !seen.has(m.map)) { seen.add(m.map); m.map.encoding = THREE.sRGBEncoding; m.map.needsUpdate = true; m.needsUpdate = true; } }); }); }
    return { root: locoRoot, wheels: wheelsList, fans: fansList };
  }
  return {
    build(len, pal) {
      const key = pal ? JSON.stringify(pal) : '';
      if (!cache[key]) cache[key] = make(pal);
      const g = cache[key].root.clone(true), wrap = new THREE.Group(); g.rotation.y = -Math.PI / 2; wrap.add(g); if (!window.__loco) window.__loco = wrap; if (pal && pal.mesh) attachMesh(g, pal.mesh, pal.sideTex);
      const s = (len || 21) / 20.9, sy = (pal && pal.sy) || 1; wrap.scale.set(s, s * sy, s);
      wrap.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return wrap;
    }
  };
})();
