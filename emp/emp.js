'use strict';
/* موظف المحطة — طبقة لعب جديدة للعبة «قطارات مصر»: العامل بيوصل المحطة، بياخد أمر، بيمشي على الرصيف،
 * بينفّذ ٣ مهام (تذكرة + ختم، قطر بالاسم، قبض المرتب)، ومعه موبايل فيه أوامره وخريطة المحطة.
 * ملف مستقل بالكامل: مبيلمسش شاشات اللعبة ولا ملفاتها المشتركة، وبيستخدم محرك اللعبة نفسه (Track/Train/Sky/People). */
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const PI = Math.PI;
  function dampAng(a, b, k, dt) { let d = ((b - a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; return a + d * (1 - Math.exp(-k * dt)); }
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const fmt = (n) => String(n).replace(/\d/g, (d) => AR[+d]);

  /* إحداثيات المحطة: مسافة على السكة (s) + إزاحة جانبية بالمتر (lat) + ارتفاع (y). */
  const ST = { S0: 400, HALF: 88, LAT0: 1.7, LAT1: 8.7, Y: 1.05, TB: 10.4, S_MIN: 400 - 88 + 2, S_MAX: 400 + 88 - 2 };
  const G = { t: 0, playing: false, ready: false };
  const FR = () => (G.fr || (G.fr = Track.makeFrame()));

  /* ---------- أدوات هندسية على امتداد السكة ---------- */
  /* شريحة (سطح + وشّين + قاع) ماشية مع انحناء السكة من sA لـ sB. */
  function stripGeo(sA, sB, latA, latB, yTop, yBot, uvS, uvL) {
    const N = Math.max(2, Math.ceil(Math.abs(sB - sA) / 3)), fr = FR();
    const pos = [], uv = [], idx = [], dl = Math.abs(latB - latA), ds = Math.abs(sB - sA) / N;
    for (let i = 0; i <= N; i++) {
      const s = sA + (sB - sA) * i / N; G.track.frame(s, fr);
      const px = (l) => fr.pos.x + fr.right.x * l, pz = (l) => fr.pos.z + fr.right.z * l, u = i * ds / uvS;
      pos.push(px(latA), yTop, pz(latA)); uv.push(u, 0);
      pos.push(px(latB), yTop, pz(latB)); uv.push(u, dl / uvL);
      pos.push(px(latB), yBot, pz(latB)); uv.push(u, 0);
      pos.push(px(latA), yBot, pz(latA)); uv.push(u, dl / uvL);
    }
    for (let i = 0; i < N; i++) {
      const a = i * 4, b = (i + 1) * 4;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
      idx.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
      idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
      idx.push(a + 3, a, b + 3, a, b, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  /* نقطة عالمية من (s، lat، y) */
  function at(s, lat, y) {
    const fr = FR(); G.track.frame(s, fr);
    return new THREE.Vector3(fr.pos.x + fr.right.x * lat, y || 0, fr.pos.z + fr.right.z * lat);
  }
  /* اتجاه السكة عند s (راديان) لتدوير الأجسام اللي وشّها +z */
  function yawAt(s) { const fr = FR(); G.track.frame(s, fr); return Math.atan2(fr.fwd.x, fr.fwd.z); }
  /* جسم (صندوق) واقف على الرصيف، وشّه ناحية السكة (lat0) أو بعيد عنها */
  function box(w, h, d, mat, x, y, z, parent) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; if (parent) parent.add(m); return m;
  }
  /* جسم مركّب على الرصيف عند (s، lat) ومدوّر ليواجه جهة معيّنة */
  function propAt(s, lat, y, faceIn) {
    const g = new THREE.Group();
    g.position.copy(at(s, lat, y || ST.Y));
    g.rotation.y = yawAt(s) + (faceIn === false ? PI : 0);
    G.scene.add(g); return g;
  }
  /* جسم على الرصيف ووشّه ناحية الرصيف (+lat) أو ناحية السكة (-lat) */
  function propLat(s, lat, dir) {
    const fr = FR(); G.track.frame(s, fr);
    const g = new THREE.Group();
    g.position.set(fr.pos.x + fr.right.x * lat, ST.Y, fr.pos.z + fr.right.z * lat);
    const d = dir >= 0 ? fr.right : fr.right.clone().negate();
    g.rotation.y = Math.atan2(d.x, d.z);
    G.scene.add(g); return g;
  }
  /* بلاط الرصيف: خرسانة فاتحة بفواصل وحواف متهالكة */
  function paverTex() {
    if (G.paverT) return G.paverT;
    const c = U.canvas(512, 512), x = c.getContext('2d');
    x.fillStyle = '#9c968b'; x.fillRect(0, 0, 512, 512);
    let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 6000; i++) { const v = 150 + rn() * 70 | 0; x.fillStyle = 'rgba(' + v + ',' + (v - 4) + ',' + (v - 12) + ',0.25)'; x.fillRect(rn() * 512, rn() * 512, 2 + rn() * 3, 2 + rn() * 3); }
    x.strokeStyle = 'rgba(90,86,80,0.55)'; x.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 512); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(512, i * 128); x.stroke(); }
    for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(70,64,55,' + (0.03 + rn() * 0.06) + ')'; const w = 20 + rn() * 90, h = 20 + rn() * 70; x.beginPath(); x.ellipse(rn() * 512, rn() * 512, w, h, rn() * 3, 0, 6.3); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    G.paverT = t; return t;
  }
  function label(text, w, h, bg, fg, fontPx) {
    const t = Tex.sign(text, w, h, bg || '#1b1712', fg || '#f2e8d5', fontPx ? fontPx + 'px' : '');
    return new THREE.MeshStandardMaterial({ map: t, roughness: .75, metalness: 0 });
  }

  /* ---------- المشهد ---------- */
  function initScene() {
    const canvas = $('gl');
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setSize(window.innerWidth, window.innerHeight);
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.82;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 9000);
    const sky = new Sky(r, scene); sky.setShadowQuality('medium'); sky.apply('morning', true);
    /* sky.apply بيحدد التعريض بتاعه، فبعد ما يخلص بنخفّضه شوية عشان الأبيض ميقصّش */
    r.toneMappingExposure = 0.82;
    /* الضوء الأساسي جاي من sky.js وهو اللي بيبيّض الأسطح: بنخففه من هنا بدل ما نلمس الملف المشترك.
       المالّي (Hemisphere) مش هو السبب: نصّفه حرّك العمود ١٠ وحدات بس. */
    let keyLights = 0;
    scene.traverse((o) => { if (o.isDirectionalLight) { o.intensity *= 0.62; keyLights++; } });
    G.keyLights = keyLights;
    G.r = r; G.scene = scene; G.camera = camera; G.sky = sky;

    /* سكة واحدة من محرك اللعبة، والسكة التانية بتتبني هنا عشان الرصيف يبقى جزيرة بينهم */
    NTRACKS = 1;
    const track = new Track(5200); track.buildMeshes(scene, 'medium');
    G.track = track;

    const gTex = Tex.sand(); gTex.repeat.set(220, 220);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000),
      new THREE.MeshStandardMaterial({ map: gTex, color: 0x8f8672, roughness: 1, metalness: 0 }));
    ground.rotation.x = -PI / 2; ground.position.y = -0.06; ground.receiveShadow = true; scene.add(ground);
    /* شريط ترابي/أسمنتي حوالين المحطة عشان الأرض متبقىاش مسطحة لآخر الأفق */
    const apron = new THREE.Mesh(stripGeo(ST.S0 - 150, ST.S0 + 150, -12, 24, 0.02, -0.2, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x7d7568, roughness: 1 }));
    apron.receiveShadow = true; scene.add(apron);

    const fill = new THREE.HemisphereLight(0xcfdae6, 0x4a3f2e, 0.16); scene.add(fill);
    /* ضوء دافي من ناحية المبنى يكسر الرمادي-على-رمادي على الرصيف */
    for (const s of [ST.S0 - 70, ST.S0 - 30, ST.S0 + 10, ST.S0 + 50]) {
      const wl = new THREE.PointLight(0xffc890, 0.42, 24, 2);
      wl.position.copy(at(s, 11.5, 3.1)); scene.add(wl);
    }
    const warmDir = new THREE.DirectionalLight(0xffd2a4, 0.22);
    warmDir.position.copy(at(ST.S0, 17, 9)); warmDir.target.position.copy(at(ST.S0, 3.5, 2.0));
    scene.add(warmDir.target); scene.add(warmDir);
    for (const s of [ST.S0 - 60, ST.S0 - 10, ST.S0 + 40]) {
      const pl = new THREE.PointLight(0xffe8c8, 0.42, 26, 2);
      pl.position.copy(at(s, 5.2, 4.4)); scene.add(pl);
    }
    /* لوحات السقف المعلّقة بتيجي من ملفات اللعبة بلون بيج من غير خامة، فبتبان كألواح فاضية.
       بنعملها لمبات بيضاء دافية (كودي هنا، مش في الملفات المشتركة). */
    const fixPanels = () => {
      scene.traverse((o) => {
        if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.map) return;
        if (!o.material.color || o.material.color.getHex() !== 0xd6c38a) return;
        o.material = new THREE.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xffe6bd, emissiveIntensity: 0.6, roughness: .45, metalness: 0 });
      });
    };
    addSecondTrack(scene);
    buildStation(scene);
    scenery(scene);
    buildTrains(scene);
    fixPanels();
    /* أرضية الرصيف كانت مربعات صغيرة عالية التباين: نكبّر البلاط ونقلل التباين */
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.map) return;
      const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
      if (sz.x < 60 || sz.y > 0.4) return;
      const m = o.material;
      if (!(m.color && m.color.getHex() === 0xbdb8ae)) return;
      const t = m.map;
      if (t.repeat) { t.repeat.multiplyScalar(0.32); t.needsUpdate = true; }
      m.color = new THREE.Color(0xcfc9bd);
      m.roughness = 0.95;
    });
    /* شبابيك التذاكر والكاشير: كانت صناديق كريمي من غير خامة */
    const kioskTex = (() => {
      const w = 512, h = 512, c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      x.fillStyle = '#e6dcc6'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 64) { x.fillStyle = 'rgba(120,105,80,.16)'; x.fillRect(i, 0, 2, h); }
      x.fillStyle = '#b9a888'; x.fillRect(0, h * 0.62, w, h * 0.06);
      x.fillStyle = '#cfc2a6'; x.fillRect(0, h * 0.68, w, h * 0.32);
      for (let i = 0; i < w; i += 128) { x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(i + 8, h * 0.70, 112, h * 0.02); }
      x.fillStyle = 'rgba(90,80,62,.35)'; x.fillRect(0, h - 26, w, 26);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.encoding = THREE.sRGBEncoding;
      t.repeat.set(2, 1); t.anisotropy = 4; return t;
    })();
    /* أسقف ومظلات المحطة الجاية من ملفات اللعبة خضرا مسطحة: نوحّدها مع لون الكانوبي */
    const stationRoofMat = new THREE.MeshStandardMaterial({ color: 0xb9bfc3, roughness: .85, metalness: .15, emissive: 0x272b2d, emissiveIntensity: 0.8 });
    const stationWallMat = new THREE.MeshStandardMaterial({ color: 0x8d9a90, roughness: .9, metalness: .05 });
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.map) return;
      const c = o.material.color; if (!c) return;
      const r = c.r, g2 = c.g, b2 = c.b;
      if (!(g2 > r * 1.15 && g2 > b2 * 1.15 && g2 > 0.12 && g2 < 0.55)) return;
      const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
      if (sz.x < 0.45 && sz.z < 0.45) return;
      if (sz.y > 1.6) { o.material = stationWallMat; return; }
      o.material = stationRoofMat;
    });
    /* لسه فيه ألواح خضرا جوه خامات ملفات اللعبة: بنقيس متوسط لون الخامة نفسها
       ولو طلعت خضرا قوية بنستبدلها بلون جدار هادي */
    const avgOf = (tex) => {
      try {
        const im = tex && tex.image; if (!im) return null;
        const cv = document.createElement('canvas'); cv.width = 8; cv.height = 8;
        const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0, 8, 8);
        const d = cx.getImageData(0, 0, 8, 8).data;
        let r = 0, g2 = 0, b2 = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g2 += d[i + 1]; b2 += d[i + 2]; }
        const n = d.length / 4;
        return [r / n, g2 / n, b2 / n];
      } catch (e) { return null; }
    };
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.map) return;
      /* لوحات الشبابيك بتتساب زي ما هي: كانت بتمسحها الخريطة الخضرا وتطلع لوح فاضي */
      if (o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters && o.material.map.image && o.material.map.image.width === 700) return;
      const a = avgOf(o.material.map); if (!a) return;
      if (!(a[1] > a[0] * 1.22 && a[1] > a[2] * 1.22 && a[1] > 40)) return;
      const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
      if (Math.max(sz.x, sz.y, sz.z) < 0.8) return;
      o.material = new THREE.MeshStandardMaterial({ color: 0x93a096, roughness: .88, metalness: .05 });
    });
    /* وش المظلة من تحت: كان رمادي فلات، دلوقتي شرائح صاج بخطوط وصل وبراغي */
    /* كشافات القطر: كانت أقراص أبيض فلات، بقى ليها قزاز وإطار */
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.geometry.type !== 'CircleGeometry') return;
      const pr = o.geometry.parameters || {};
      if (!(pr.radius > 0.3 && pr.radius < 0.6)) return;
      if (!o.material || !o.material.map) return;
      o.material = new THREE.MeshStandardMaterial({ color: 0xe9e4cf, emissive: 0x4a3d18, emissiveIntensity: .6, roughness: .22, metalness: .35 });
      if (o.parent) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(pr.radius * 1.02, pr.radius * 0.09, 8, 20), new THREE.MeshStandardMaterial({ color: 0x2b2c2e, metalness: .7, roughness: .35 }));
        rim.position.copy(o.position); rim.quaternion.copy(o.quaternion); rim.scale.copy(o.scale);
        o.parent.add(rim);
      }
    });
    const ceilTex = (() => {
      const S = 256, c = document.createElement('canvas');
      c.width = S; c.height = S;
      const x = c.getContext('2d'), R = U.rng(41);
      x.fillStyle = '#c6cacd'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 900; i++) {
        const px = R() * S, py = R() * S, a = 0.03 + R() * 0.05;
        x.fillStyle = R() < 0.5 ? 'rgba(255,255,255,' + a + ')' : 'rgba(90,96,100,' + a + ')';
        x.fillRect(px, py, 2 + R() * 26, 1 + R() * 2);
      }
      x.strokeStyle = '#9aa0a4'; x.lineWidth = 3;
      for (let i = 0; i <= S; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke(); }
      x.strokeStyle = '#aeb3b7'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(0, 128); x.lineTo(S, 128); x.stroke();
      x.fillStyle = '#8e9498';
      for (let i = 8; i < S; i += 64) for (let j = 12; j < S; j += 32) { x.beginPath(); x.arc(i, j, 1.6, 0, Math.PI * 2); x.fill(); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
      t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
      return t;
    })();
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.color) return;
      if (o.material.map || o.material.color.getHex() !== 0xc6cacd) return;
      o.material = new THREE.MeshStandardMaterial({ color: 0xa4aaae, map: ceilTex, roughness: .92, metalness: .05 });
    });
    /* المظلة بتحجب الشمس: نلوشها ترش ظل، والأرض تستقبله */
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.color) return;
      const h = o.material.color.getHex();
      if (h === 0xa4aaae || h === 0xc6cacd || h === 0x4a4744 || h === 0xb3b9bd || h === 0xc2c8cc || h === 0x474c50) o.castShadow = true;
      if (h === 0xcfc9bd || h === 0xbdb6a8 || h === 0xbdb8ae) o.receiveShadow = true;
    });
    const kioskMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: kioskTex, roughness: .8, metalness: 0 });
    /* سطح المنضدة/الكاونتر: كان لون كريمي مسطح */
    const benchTex = (() => {
      const w = 256, h = 256, c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      x.fillStyle = '#9c8a68'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        x.strokeStyle = 'rgba(70,58,40,' + (0.05 + Math.random() * 0.12).toFixed(2) + ')';
        x.lineWidth = 1 + Math.random() * 2;
        const y0 = Math.random() * h;
        x.beginPath(); x.moveTo(0, y0); x.bezierCurveTo(w * 0.3, y0 + 6, w * 0.6, y0 - 6, w, y0 + 2); x.stroke();
      }
      x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(0, 0, w, 10);
      x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, h - 12, w, 12);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
    })();
    const benchMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: benchTex, roughness: .85, metalness: 0 });
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.map) return;
      if (!o.material.color || o.material.color.getHex() !== 0x8a7a5e) return;
      const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
      if (sz.x < 0.6 || sz.y > 0.4) return;
      o.material = benchMat;
    });
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.map) return;
      if (!o.material.color || o.material.color.getHex() !== 0xd8cfb8) return;
      const sz = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
      if (Math.max(sz.x, sz.y, sz.z) > 1.2) o.material = kioskMat;
    });
    /* لوحات اسم المحطة: خامة مرسومة هنا بدل الجاهزة */
    /* لو الخامة بتتقرا من ضهر اللوحة النص يطلع معكوس، فبنقلبها لو اللوحة مديّالة بعيد */
    /* الخامة بتترسم صح، فالانعكاس كان جاي من اتجاه اللوحة نفسها. بنظبط الاتجاه تحت. */
    const faceText = (o, tex) => tex;
    const nameTex = signTex('محطة قطارات مصر', '#24512f', '#f6efdd', 1024, 192, 96);
    const depTex = boardTex();
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return;
      const pr = o.geometry.parameters || {};
      if (Math.abs(pr.width - 7.4) < 0.01 && Math.abs(pr.height - 1.4) < 0.01) {
        const t = signTex('محطة قطارات مصر', '#24512f', '#f6efdd', 1024, 192, 96);
        o.material = new THREE.MeshStandardMaterial({ map: faceText(o, t), roughness: .85, metalness: 0 });
      }
      if (Math.abs(pr.width - 4.3) < 0.01 && Math.abs(pr.height - 1.25) < 0.01) {
        const t = boardTex();
        o.material = new THREE.MeshBasicMaterial({ map: faceText(o, t) });
      }
    });
    void nameTex; void depTex;
    /* لوحة شباك التذاكر: هي لوحة الكشك نفسه اللي فوق الشباك، مش لوحة طايرة في الهوا */
    G.signs = [];
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return;
      if (!o.material || !o.material.map) return;
      const pr = o.geometry.parameters || {};
      if (Math.abs(pr.width - 7.4) < 0.01) G.signs.push({ o, kind: 'station-name' });
      if (Math.abs(pr.width - 4.3) < 0.01) G.signs.push({ o, kind: 'departures' });
    });
    /* لوحة الاسم اللي جاية من ملفات اللعبة (خضرا فاتحة والنص مقصوص): نرسمها هنا */
    /* لوحة الاسم اللي جاية من ملفات اللعبة نصها مقصوص: بنحط لوحتنا قدامها
       بنفس المقاس بالظبط بدل ما نعتمد على خامتها */
    const boards = [];
    scene.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.map) return;
      const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
      if (sz.x > 2.5 && sz.x < 6 && sz.y > 1.1 && sz.y < 1.7 && b.max.y > 3.5) boards.push({ o, sz });
    });
    for (const { o, sz } of boards) {
      const pr = (o.geometry && o.geometry.parameters) || {};
      const w = (pr.width || Math.min(sz.x, sz.z)) * 0.99;
      const h = (pr.height || sz.y) * 0.99;
      const cw = 1024, ch = Math.max(96, Math.round(1024 * h / w));
      const tex = signTex('محطة قطارات مصر', '#24512f', '#f6efdd', cw, ch, Math.round(ch * 0.5));
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: .85, metalness: 0 }));
      const q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
      o.matrixWorld.decompose(pv, q, sv);
      /* لازم اللوحة تبقى مقلوبة ناحية اللاعب، وإلا النص العربي يطلع معكوس */
      const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const ref = G.player ? G.player.g.position : at(SPOTS.ticket.s, SPOTS.ticket.lat, 0);
      const toPlayer = new THREE.Vector3().subVectors(ref, pv).setY(0).normalize();
      if (nrm.clone().setY(0).normalize().dot(toPlayer) < 0) {
        q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
        nrm.negate();
      }
      plane.position.copy(pv).addScaledVector(nrm, 0.06);
      plane.quaternion.copy(q);
      scene.add(plane);
      G.signs.push({ o: plane, kind: 'station-name-overlay' });
    }

    /* لوحات اسم المحطة الأصلية عالية ورا الكانوبي ومحدش بيشوفها من الرصيف.
       بنحط لوحتين على وش الكانوبي فوق حرف الرصيف، وشهم على الرصيف. */
    {
      const mat = new THREE.MeshStandardMaterial({ color: 0x24211a, roughness: .85 });
      for (const s of [362, 438]) {
        const fr = FR(); G.track.frame(s, fr);
        const y = 3.15, lat = 2.30;
        const px = fr.pos.x + fr.right.x * lat, pz = fr.pos.z + fr.right.z * lat;
        const yaw = Math.atan2(fr.right.x, fr.right.z);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(5.36, 1.18, 0.10), mat);
        frame.position.set(px, y, pz); frame.rotation.y = yaw; frame.castShadow = true;
        G.scene.add(frame);
        const t = signTex('محطة قطارات مصر', '#24512f', '#f6efdd', 1024, 224, 108);
        const bd = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.05), new THREE.MeshStandardMaterial({ map: t, roughness: .8, metalness: .05 }));
        bd.position.set(px + fr.right.x * 0.06, y, pz + fr.right.z * 0.06); bd.rotation.y = yaw;
        G.scene.add(bd);
        G.signs.push({ o: bd, kind: 'station-name-fascia' });
      }
      /* اللوحات القديمة العالية: مش بتتشاف من الرصيف (٠/٤٢) وبتطلع مقصوصة من تحت المظلة */
      for (const sg of G.signs) if (sg.kind === 'station-name' || sg.kind === 'station-name-overlay') sg.o.visible = false;
    }
    /* كل لوحة لازم وشها يبقى ناحية الرصيف. الوش الضهر هو اللي كان بيطلّع العربي معكوس. */
    {
      /* لوحات شبابيك التذاكر بتتعمل جوه kiosk()، فبنجمعها هنا بعد ما المشهد يخلص */
      scene.traverse((o) => {
        if (!o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return;
        const pr = o.geometry.parameters || {};
        if (Math.abs(pr.width - 2.9) < 0.01 && Math.abs(pr.height - 0.62) < 0.01 && o.material && o.material.map) {
          G.signs.push({ o, kind: 'ticket-window' });
        }
      });
      const ref = at(ST.S0, 5.2, 0).setY(0);
      for (const sg of G.signs) {
        const o = sg.o;
        if (!o || !o.material || !o.material.map) continue;
        o.updateMatrixWorld(true);
        const q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
        o.matrixWorld.decompose(pv, q, sv);
        const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
        const toRef = ref.clone().sub(pv).setY(0).normalize();
        sg.facing = +nrm.dot(toRef).toFixed(2);
        /* مبنلفّش اللوحات: اللف حوالين مركز الرصيف كسر لوحات الشبابيك. الاتجاه بيتظبط في مكانه. */
      }
    }
    const fitCam = () => {
      const W = window.innerWidth, H = window.innerHeight;
      r.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
      /* الوضع الطولي: كاميرا أبعد وأعلى شوية، واللاعب يبقى في التلت التحتاني والمحطة تبان قدامه */
      const portrait = W / H < 1;
      G.camDist = portrait ? 7.4 : 3.9;
      G.camPitch = portrait ? 0.27 : 0.2;
    };
    fitCam();
    window.addEventListener('resize', fitCam);
    window.addEventListener('orientationchange', () => setTimeout(fitCam, 120));
  }

  /* سكة تانية على إزاحة جانبية، بنفس شكل سكة اللعبة (بالاست + قضيبين + عوارض) */
  function addSecondTrack(scene) {
    const L = ST.TB, grp = new THREE.Group();
    const bt = Tex.ballast();
    const bal = new THREE.Mesh(G.track.ribbon([[L - 2.6, -0.2], [L - 2.3, 0.30], [L + 2.3, 0.30], [L + 2.6, -0.2]], 4, false, 3),
      new THREE.MeshStandardMaterial({ map: bt, roughness: 1, metalness: 0 }));
    bal.receiveShadow = true; grp.add(bal);
    const rp = [[-.075, 0], [.075, 0], [.075, .03], [.02, .04], [.02, .13], [.04, .15], [.04, .17], [-.04, .17], [-.04, .15], [-.02, .13], [-.02, .04], [-.075, .03]];
    const railMat = new THREE.MeshStandardMaterial({ color: 0x74665c, roughness: .5, metalness: .8, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const prof = rp.map(([l, y]) => [l + side * GAUGE / 2 + L, y + RAIL_TOP - 0.17]);
      const rail = new THREE.Mesh(G.track.ribbon(prof, 2, true, 10), railMat);
      rail.receiveShadow = true; grp.add(rail);
    }
    const spacing = 0.65, n = Math.floor(G.track.L / spacing);
    const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.2, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: .95 }), n);
    const fr = Track.makeFrame(), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), R = U.rng(23);
    for (let i = 0; i < n; i++) {
      G.track.frame(i * spacing, fr); Track.basis(m, fr, up);
      m.setPosition(fr.pos.x + fr.right.x * L, 0.32, fr.pos.z + fr.right.z * L);
      sl.setMatrixAt(i, m); const k = 0.8 + R() * 0.3; sl.setColorAt(i, col.setRGB(k, k, k));
    }
    sl.instanceMatrix.needsUpdate = true; sl.instanceColor.needsUpdate = true; sl.receiveShadow = true; grp.add(sl);
    scene.add(grp); G.trackB = grp;
  }
  /* ---------- حوالين المحطة: سور، نخيل، عمارات، برج مياه ---------- */
  function scenery(scene) {
    /* سور المحطة: كان بيبان كلوح بيج فاضي من بعيد، فبقى خرسانة غامقة بأعمدة وكوبينج */
    const wallTex = Tex.wall();
    if (wallTex && wallTex.repeat) wallTex.repeat.set(60, 1.4);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0x8d8574, roughness: .98 });
    const wall = new THREE.Mesh(stripGeo(ST.S0 - 170, ST.S0 + 170, 21, 21.6, 2.7, 0, 6, 6), wallMat);
    wall.castShadow = true; wall.receiveShadow = true; scene.add(wall);
    const cap = new THREE.Mesh(stripGeo(ST.S0 - 170, ST.S0 + 170, 20.85, 21.75, 2.85, 2.7, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x5f5a4e, roughness: .95 }));
    scene.add(cap);
    const pilMat = new THREE.MeshStandardMaterial({ color: 0x7c7466, roughness: .95 });
    for (let ws = ST.S0 - 168; ws <= ST.S0 + 168; ws += 12) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.0, 0.75), pilMat);
      pil.position.copy(at(ws, 21.3, 0)); pil.position.y = 1.5;
      pil.castShadow = true; scene.add(pil);
    }
    const frond = Tex.frond();
    const frondMat = new THREE.MeshStandardMaterial({ map: frond, color: 0x6a8a3a, roughness: .9, side: THREE.DoubleSide, transparent: true, alphaTest: 0.4 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5334, roughness: .95 });
    const R = U.rng(31);
    for (let i = 0; i < 9; i++) {
      const s = ST.S0 - 140 + i * 35 + R() * 8, lat = 15.5 + R() * 4;
      const g = propAt(s, lat, 0, true);
      const h = 5 + R() * 3;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, h, 8), trunkMat);
      tr.position.y = h / 2; tr.castShadow = true; g.add(tr);
      for (let k = 0; k < 7; k++) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), frondMat);
        f.position.set(0, h, 0); f.rotation.y = k / 7 * PI * 2; f.rotation.z = -0.55 - R() * 0.25;
        f.translateY(0.5); g.add(f);
      }
    }
    const apt = new THREE.MeshStandardMaterial({ map: aptTex(), color: 0xd6ccb6, roughness: .95 });
    for (let i = 0; i < 10; i++) {
      const s = ST.S0 - 150 + i * 34 + R() * 10, lat = 30 + R() * 22, h = 9 + R() * 12, w = 9 + R() * 7;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.8), apt);
      const p = at(s, lat, 0); b.position.set(p.x, h / 2, p.z);
      b.rotation.y = yawAt(s) + (R() - 0.5) * 0.4; b.castShadow = true; b.receiveShadow = true; scene.add(b);
    }
    const tw = propAt(ST.S0 - 110, 26, 0, true);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 6),
        new THREE.MeshStandardMaterial({ color: 0x59606a, metalness: .6, roughness: .5 }));
      leg.position.set(x, 4.5, z); leg.castShadow = true; tw.add(leg);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 2.6, 18),
      new THREE.MeshStandardMaterial({ color: 0xb9b2a2, roughness: .9 }));
    tank.position.y = 10.4; tank.castShadow = true; tw.add(tank);
    const lid = new THREE.Mesh(new THREE.ConeGeometry(2.5, 0.9, 18),
      new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: .9 }));
    lid.position.y = 12.1; tw.add(lid);
  }

  /* ---------- المحطة ---------- */
  function buildStation(scene) {
    const s0 = ST.S0, H = ST.HALF, y = ST.Y;
    const tile = paverTex(); tile.repeat.set(30, 2.2);
    const conc = new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: .95, metalness: 0 });
    const tileMat = new THREE.MeshStandardMaterial({ map: tile, color: 0xbdb8ae, roughness: .9, metalness: 0 });
    const coping = new THREE.MeshStandardMaterial({ color: 0xbdb6a8, roughness: .9 });

    /* جسم الرصيف + سطحه */
    const body = new THREE.Mesh(stripGeo(s0 - H, s0 + H, ST.LAT0, ST.LAT1, y - 0.04, 0.12, 6, 6), conc);
    body.receiveShadow = true; body.castShadow = true; scene.add(body);
    const top = new THREE.Mesh(stripGeo(s0 - H, s0 + H, ST.LAT0, ST.LAT1, y, y - 0.05, 4, 4), tileMat);
    top.receiveShadow = true; scene.add(top);
    for (const [a, b] of [[ST.LAT0, ST.LAT0 + 0.45], [ST.LAT1 - 0.45, ST.LAT1]]) {
      const c = new THREE.Mesh(stripGeo(s0 - H, s0 + H, a, b, y + 0.012, y - 0.02, 3, 3), coping);
      c.receiveShadow = true; scene.add(c);
    }
    /* الشريط الأصفر (تحذير حافة الرصيف) */
    const tac = Tex.tactile(); tac.repeat.set(60, 1);
    const tacMat = new THREE.MeshStandardMaterial({ map: tac, color: 0xe8c43a, roughness: .8 });
    for (const a of [ST.LAT0 + 0.5, ST.LAT1 - 0.95]) {
      const t = new THREE.Mesh(stripGeo(s0 - H, s0 + H, a, a + 0.45, y + 0.02, y - 0.01, 3, 3), tacMat);
      t.receiveShadow = true; scene.add(t);
    }
    /* سقف الرصيف (كانوبي) + كمراته: نفس لون سقف المبنى مع خامة صاج مضلّع */
    const roofTex = (() => {
      const w = 256, h = 256, c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#6b7175'); gr.addColorStop(.55, '#565c60'); gr.addColorStop(1, '#42474a');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 32) {
        x.fillStyle = 'rgba(0,0,0,.30)'; x.fillRect(i, 0, 3, h);
        x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(i + 3, 0, 2, h);
      }
      for (let j = 0; j < h; j += 64) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, j, w, 2); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.encoding = THREE.sRGBEncoding;
      t.repeat.set(26, 7); t.anisotropy = 4; return t;
    })();
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb3b9bd, map: roofTex, roughness: .85, metalness: .15, emissive: 0x2a2f31, emissiveIntensity: 0.22 });
    const roof = new THREE.Mesh(stripGeo(s0 - 82, s0 + 82, 2.35, 8.25, 5.18, 5.02, 6, 6), roofMat);
    roof.castShadow = false; roof.receiveShadow = true; scene.add(roof);
    const fascia = new THREE.MeshStandardMaterial({ color: 0x474c50, roughness: .75, metalness: .2 });
    for (const l of [2.35, 8.25]) {
      const f = new THREE.Mesh(stripGeo(s0 - 82, s0 + 82, l - 0.06, l + 0.06, 5.02, 4.55, 6, 6), fascia);
      f.castShadow = true; scene.add(f);
    }
    const steel = new THREE.MeshStandardMaterial({ color: 0x2b3037, metalness: .22, roughness: .72 });
    /* وصل الكمرات بالسقف: كوابيل مائلة حقيقية بدل ما الكمرة تخلص في الهوا */
    for (let s = s0 - 80; s <= s0 + 80; s += 20) {
      for (const l of [3.05, 7.5]) {
        for (const dir of [-1, 1]) {
          const p0 = at(s, l, y + 3.72), p1 = at(s, l + dir * 1.0, y + 4.86);
          const br = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, p0.distanceTo(p1)), steel);
          br.position.copy(p0.clone().add(p1).multiplyScalar(0.5));
          br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), p1.clone().sub(p0).normalize());
          br.castShadow = true; scene.add(br);
          const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.26), steel);
          shoe.position.copy(p1); scene.add(shoe);
        }
      }
    }
    /* مزراب على حرف الكانوبي + ماسورة نازلة، عشان الحرف يبقى مشته حاجة مش حتة صاج طايرة */
    const zinc = new THREE.MeshStandardMaterial({ color: 0x4b5155, metalness: .55, roughness: .55 });
    for (const l of [2.35, 8.25]) {
      const gut = new THREE.Mesh(stripGeo(s0 - 82, s0 + 82, l - 0.16, l + 0.16, 5.16, 4.98, 6, 6), zinc);
      gut.castShadow = true; scene.add(gut);
    }
    for (let s = s0 - 70; s <= s0 + 70; s += 28) {
      for (const l of [2.2, 8.4]) {
        const dp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.9, 8), zinc);
        dp.position.copy(at(s, l, y + 2.45)); dp.castShadow = true; scene.add(dp);
        const brk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.18), zinc);
        brk.position.copy(at(s, l + (l < 5 ? 0.09 : -0.09), y + 3.4)); scene.add(brk);
      }
    }
    for (let s = s0 - 80; s <= s0 + 80; s += 20) {
      for (const l of [3.05, 7.5]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 4.0, 10), steel);
        c.position.copy(at(s, l, y + 2.0)); c.castShadow = true; scene.add(c);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.18, 10), steel);
        base.position.copy(at(s, l, y + 0.09)); scene.add(base);
      }
    }
    /* لافتة اسم المحطة على الكانوبي */
    const nameMat = label('محطة قطارات مصر', 1024, 192, '#24512f', '#f2e8d5', 96);
    for (const s of [s0 - 40, s0 + 40]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.4), nameMat);
      b.position.copy(at(s, 2.33, 4.8)); b.rotation.y = yawAt(s) + PI; scene.add(b);
    }
    /* نمرة الرصيف */
    const numMat = label('رصيف ١', 512, 512, '#1b1712', '#e8b34a', 150);
    for (const s of [s0 - 84, s0 + 84]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), numMat);
      p.position.copy(at(s, 5.2, 3.2)); p.rotation.y = yawAt(s) + (s < s0 ? 0 : PI); scene.add(p);
    }
    /* لوحة القيام (شاشة القطرات) */
    const board = propAt(s0 + 2, 5.2, y, true);
    box(4.6, 0.1, 0.12, steel, 0, 3.62, 0, board);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 1.25), boardMat());
    scr.position.set(0, 3.0, 0.03); board.add(scr);
    box(4.6, 1.35, 0.1, new THREE.MeshStandardMaterial({ color: 0x14110d, roughness: .6 }), 0, 3.0, -0.05, board);
    for (const z of [-1.9, 1.9]) box(0.08, 0.6, 0.08, steel, z, 3.9, 0, board);
    /* ساعة المحطة على عمود */
    const clockMat = new THREE.MeshStandardMaterial({ map: Tex.clock(), roughness: .6 });
    const clk = propAt(s0 - 20, 3.05, y, true);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), clockMat);
    face.position.set(0, 3.05, 0.16); clk.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.045, 8, 24), steel);
    ring.position.copy(face.position); clk.add(ring);
    /* شبابيك التذاكر والخزنة */
    kiosk(s0 - 56, 'التذاكر', '#24512f');
    kiosk(s0 + 58, 'الخزنة والمرتبات', '#5a2d3a');
    endBuilding(s0 + H - 2);
    /* دكات، سلال، شنط، عربية شاي */
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: .85 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: .6, roughness: .5 });
    for (const s of [s0 - 34, s0 - 12, s0 + 14, s0 + 36]) {
      const b = propLat(s, 2.95, -1);
      box(1.9, 0.09, 0.52, wood, 0, 0.46, 0, b);
      box(1.9, 0.5, 0.07, wood, 0, 0.72, -0.24, b);
      for (const x of [-0.8, 0.8]) box(0.08, 0.46, 0.46, metal, x, 0.23, 0, b);
    }
    for (const s of [s0 - 46, s0 - 4, s0 + 26, s0 + 62]) {
      const bin = propLat(s, 6.45, 1);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.66, 12), metal);
      c.position.y = 0.33; c.castShadow = true; bin.add(c);
    }
    const tea = propLat(s0 + 44, 7.1, -1);
    box(1.5, 0.9, 0.8, wood, 0, 0.45, 0, tea);
    box(1.6, 0.08, 0.9, new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: .8 }), 0, 0.92, 0, tea);
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.28, 12), metal);
    kettle.position.set(0.35, 1.1, 0); tea.add(kettle);
    for (let i = 0; i < 4; i++) {
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.1, 8),
        new THREE.MeshStandardMaterial({ color: 0xdfe6e6, roughness: .2, metalness: .1, transparent: true, opacity: .55 }));
      gl.position.set(-0.5 + i * 0.28, 1.0, 0.18); tea.add(gl);
    }
    for (const [s, l, w, h] of [[s0 - 24, 2.55, 0.7, 0.55], [s0 - 23.4, 2.55, 0.5, 0.4], [s0 + 20, 7.6, 0.8, 0.5]]) {
      const crate = propLat(s, l, 1);
      box(w, h, 0.6, wood, 0, h / 2, 0, crate);
    }
    /* سور بسيط عند طرفي الرصيف */
    const railMat2 = new THREE.MeshStandardMaterial({ color: 0x7a7f86, metalness: .5, roughness: .5 });
    for (const s of [s0 - H + 1, s0 + H - 1]) {
      const f = propAt(s, 5.2, y, true);
      box(6.8, 0.06, 0.06, railMat2, 0, 1.05, 0, f);
      for (const x of [-3.2, -1.1, 1.1, 3.2]) box(0.06, 1.05, 0.06, railMat2, x, 0.52, 0, f);
    }
  }

  /* شباك خدمة على الرصيف: جسم + شباك زجاجي + لافتة */
  /* لوحة شباك: الكلمة بتتملى على عرض اللوحة، وتحتها سطر لاتيني رفيع */
  function kioskLabel(text, bg, fg, sub) {
    const W = 700, H = 150, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(246,239,221,.30)'; x.lineWidth = 3; x.strokeRect(7, 7, W - 14, H - 14);
    const font = (v) => 'bold ' + v + 'px "Segoe UI",Tahoma,system-ui,sans-serif';
    let fs = 124; x.font = font(fs);
    let tw = x.measureText(text).width;
    const maxW = W * 0.74;
    if (tw > maxW) { fs = Math.max(40, Math.floor(fs * maxW / tw)); x.font = font(fs); tw = x.measureText(text).width; }
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, W / 2, 62);
    x.strokeStyle = 'rgba(246,239,221,.55)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(W / 2 - 84, 100); x.lineTo(W / 2 + 84, 100); x.stroke();
    x.fillStyle = 'rgba(246,239,221,.86)'; x.font = '600 26px "Segoe UI",Tahoma,sans-serif';
    x.fillText(sub, W / 2, 126);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: .75, metalness: 0 });
  }
  function kiosk(s, text, color) {
    const g = propLat(s, 7.05, -1);
    const wall = new THREE.MeshStandardMaterial({ color: 0xd8cfb8, roughness: .9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x24211a, roughness: .8 });
    const accent = new THREE.MeshStandardMaterial({ color: color === '#24512f' ? 0x2c6042 : 0x6a3542, roughness: .75 });
    box(3.3, 0.18, 2.7, new THREE.MeshStandardMaterial({ color: 0x7a7468, roughness: .95 }), 0, 0.09, 0, g);
    box(3.1, 2.45, 2.4, wall, 0, 1.4, 0, g);
    box(2.0, 0.95, 0.12, new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 1 }), 0, 1.62, 1.19, g);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xbfd8e6, roughness: .05, metalness: .6, transparent: true, opacity: .42 }));
    glass.position.set(0, 1.62, 1.26); g.add(glass);
    box(2.5, 0.1, 0.5, new THREE.MeshStandardMaterial({ color: 0x8a7a5e, roughness: .8 }), 0, 1.06, 1.4, g);
    box(2.2, 0.06, 0.06, accent, 0, 2.06, 1.3, g);
    for (let i = -4; i <= 4; i++) box(0.022, 0.95, 0.022, new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: .6, roughness: .45 }), i * 0.24, 1.62, 1.3, g);
    box(3.7, 0.16, 3.0, dark, 0, 2.7, 0.1, g);
    box(3.7, 0.06, 0.5, accent, 0, 2.62, 1.55, g);
    /* إطار معدني حوالين لوحة الشباك عشان تبان متعلقة على الحيطة مش طايرة */
    box(3.0, 0.72, 0.06, dark, 0, 2.36, 1.21, g);
    box(0.05, 0.05, 0.22, dark, -1.24, 2.36, 1.10, g);
    box(0.05, 0.05, 0.22, dark, 1.24, 2.36, 1.10, g);
    const sub = color === '#24512f' ? 'TICKETS' : 'CASHIER';
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.62), kioskLabel(text, color, '#f6efdd', sub));
    sign.position.set(0, 2.36, 1.245); g.add(sign);
    if (G.signs) G.signs.push({ o: sign, kind: 'ticket-window' });
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.06), new THREE.MeshBasicMaterial({ color: 0xffe9c0 }));
    lamp.position.set(0, 2.08, 1.15); g.add(lamp);
    const backSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.55), kioskLabel(text, color, '#f6efdd', sub));
    backSign.position.set(0, 2.3, -1.22); backSign.rotation.y = PI; g.add(backSign);
    const backBand = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.5), accent);
    backBand.position.set(0, 0.5, -1.21); backBand.rotation.y = PI; g.add(backBand);
    for (const x of [-1.56, 1.56]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), kioskLabel(text, color, '#f6efdd', sub));
      side.position.set(x, 2.36, 0.1); side.rotation.y = x > 0 ? PI / 2 : -PI / 2; g.add(side);
      const band = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.3), accent);
      band.position.set(x, 0.5, 0.1); band.rotation.y = x > 0 ? PI / 2 : -PI / 2; g.add(band);
      /* بوستر على الحيطة الجانبية الفاضية */
      const pf = box(0.06, 1.47, 1.13, dark, x * 0.995, 1.46, 0.1, g);
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.03), new THREE.MeshStandardMaterial({ map: posterTex(), roughness: .85 }));
      poster.position.set(x + (x > 0 ? 0.035 : -0.035), 1.46, 0.1);
      poster.rotation.y = x > 0 ? PI / 2 : -PI / 2;
      g.add(poster);
      void pf;
    }
    const pl = new THREE.PointLight(0xffdca8, 0.5, 7, 2); pl.position.set(0, 1.9, 1.1); g.add(pl);
    return g;
  }

  /* مبنى المحطة في آخر الرصيف: واجهة بقوس واسم المحطة وساعة */
  function endBuilding(s) {
    const g = propAt(s, 5.2, ST.Y, true);
    const wall = new THREE.MeshStandardMaterial({ color: 0xcbbfa6, roughness: .95 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x8d7a5c, roughness: .9 });
    box(7.4, 7.2, 0.6, wall, 0, 3.6, 0, g);
    box(7.8, 0.5, 0.8, trim, 0, 7.35, 0, g);
    box(2.2, 3.0, 0.5, new THREE.MeshStandardMaterial({ color: 0x14120e, roughness: 1 }), 0, 1.5, 0.16, g);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.5, 20, 1, false, 0, PI), new THREE.MeshStandardMaterial({ color: 0x14120e, roughness: 1 }));
    arch.rotation.z = PI / 2; arch.rotation.y = PI / 2; arch.position.set(0, 3.0, 0.16); g.add(arch);
    for (const x of [-2.4, 2.4]) {
      box(1.2, 1.5, 0.2, new THREE.MeshStandardMaterial({ color: 0x2a3a44, roughness: .2, metalness: .5 }), x, 4.4, 0.16, g);
      box(1.4, 0.12, 0.26, trim, x, 3.62, 0.18, g);
    }
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.95), label('محطة قطارات مصر', 900, 190, '#2c6042', '#f6efdd', 92));
    nm.position.set(0, 6.3, 0.32); g.add(nm);
    const ck = new THREE.Mesh(new THREE.CircleGeometry(0.55, 26), new THREE.MeshStandardMaterial({ map: Tex.clock(), roughness: .6 }));
    ck.position.set(0, 5.15, 0.33); g.add(ck);
    return g;
  }

  /* لوحة القيام: نص عربي على خلفية داكنة */
  function boardMat() {
    const c = U.canvas(1024, 300), x = c.getContext('2d');
    x.fillStyle = '#0b0d0a'; x.fillRect(0, 0, 1024, 300);
    x.fillStyle = '#e8b34a'; x.font = 'bold 52px Tajawal, sans-serif'; x.textAlign = 'right';
    x.fillText('القطر', 980, 64); x.fillText('الوقت', 700, 64); x.fillText('الوجهة', 470, 64); x.fillText('الحالة', 170, 64);
    x.strokeStyle = '#2f3a2a'; x.lineWidth = 3; x.beginPath(); x.moveTo(20, 84); x.lineTo(1004, 84); x.stroke();
    const rows = [['٩٦٤', '١٢:٤٠', 'أسوان', 'قيام'], ['١٢٧٥', '١٢:٥٥', 'الإسكندرية', 'تأخير'], ['٢١٤', '٠١:١٠', 'المنيا', 'في الميعاد']];
    x.font = 'bold 46px Tajawal, sans-serif';
    rows.forEach((row, i) => {
      const y = 140 + i * 58; x.fillStyle = i === 1 ? '#e0662a' : '#8ee0a8';
      x.fillText(row[0], 980, y); x.fillStyle = '#d9d2c2'; x.fillText(row[1], 700, y); x.fillText(row[2], 470, y);
      x.fillStyle = i === 1 ? '#e0662a' : '#8ee0a8'; x.fillText(row[3], 170, y);
    });
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  /* ---------- القطرات ---------- */
  function buildTrains(scene) {
    const typeA = TRAIN_TYPES.find((t) => t.id === 'vip') || TRAIN_TYPES[0];
    const typeB = TRAIN_TYPES.find((t) => t.id === 'third') || TRAIN_TYPES[1];
    const A = new Train(scene, G.track, 'medium', typeA); A.setCabView(false); A.place(ST.S0 + 44, 0, 0, 0); A.setDoors(0.9);
    const B = new Train(scene, G.track, 'medium', typeB); B.setCabView(false); B.lat = ST.TB; B.rev = true; B.place(ST.S0 - 44, 0, 0, 0); B.setDoors(0.7);
    G.trainA = A; G.trainB = B; G.typeA = typeA; G.typeB = typeB;
    /* لوحة نمرة القطر فوق باب كل قطر */
    for (const [s, num, lat] of [[ST.S0 - 16, '٩٦٤', ST.LAT0 + 0.35], [ST.S0 + 18, '١٢٧٥', ST.LAT1 - 0.35]]) {
      const g = propAt(s, lat, ST.Y, true);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8),
        new THREE.MeshStandardMaterial({ color: 0x59606a, metalness: .6, roughness: .5 }));
      pole.position.y = 1.25; g.add(pole);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.6), label('قطر ' + num, 512, 192, '#14110d', '#f2e8d5', 92));
      pl.position.set(0, 2.6, 0.03); g.add(pl);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.6), new THREE.MeshStandardMaterial({ color: 0x14110d, roughness: .7 }));
      back.position.set(0, 2.6, -0.03); back.rotation.y = PI; g.add(back);
    }
  }
  /* ---------- الناس ---------- */
  function makeFigure(tint) {
    let g = (typeof People !== 'undefined' && People.make) ? People.make('father') : null;
    if (!g) {
      g = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: .9 });
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.8, 6, 12), m); b.position.y = 0.9; g.add(b);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), m); h.position.y = 1.62; g.add(h);
      g.userData.set = () => {}; g.userData.K = 1; g.userData.dur = 1;
    }
    if (tint) {
      g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color = new THREE.Color(tint); } });
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    return g;
  }
  /* لافتة نصية مرسومة هنا، عشان لو خامة اللافتة الجاهزة فشلت تفضل مقروءة */
  /* بوستر إعلانات على حيطة الكشك الجانبية */
  /* ورق حائط العمارات: نفس نقشة اللعبة بس الشبابيك غامقة والشيش مش أخضر */
  function aptTex() {
    const t = Tex.apt(), cv = t.image, x = cv.getContext('2d'), S = cv.width, step = S / 2, bay = step / 2;
    for (let f = 0; f < 2; f++) for (let b = 0; b < 2; b++) {
      const x0 = b * step, y0 = f * step, ox = x0 + bay * 0.47, oy = y0 + step * 0.17;
      const ww = bay * 1.06, wh = step * 0.62;
      x.fillStyle = '#33322e'; x.fillRect(ox - 4, oy - 4, ww + 8, wh + 8);
      x.fillStyle = '#1b242b'; x.fillRect(ox, oy, ww, wh);
      x.fillStyle = 'rgba(190,210,225,.18)'; x.fillRect(ox + ww * 0.08, oy + wh * 0.06, ww * 0.18, wh * 0.7);
      const sw = ww * 0.34;
      for (const sx of [ox, ox + ww - sw]) {
        x.fillStyle = '#3f464c'; x.fillRect(sx, oy, sw, wh);
        x.strokeStyle = 'rgba(18,22,25,.55)'; x.lineWidth = 2;
        for (let k = 4; k < wh; k += 7) { x.beginPath(); x.moveTo(sx + 2, oy + k); x.lineTo(sx + sw - 2, oy + k); x.stroke(); }
      }
      x.strokeStyle = '#2b3136'; x.lineWidth = 3; x.strokeRect(ox, oy, ww, wh);
    }
    t.needsUpdate = true;
    return t;
  }
  function posterTex() {
    const w = 1024, h = 744, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const x = cv.getContext('2d');
    x.fillStyle = '#efe4cc'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#24512f'; x.fillRect(0, 0, w, 150);
    x.fillStyle = '#fdf8ea'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 84px "Noto Sans Arabic",sans-serif';
    x.fillText('إعلانات', w / 2, 78);
    x.textAlign = 'right';
    /* سطور البوستر: كل سطر له صندوق ١٢٢px، والنص ٦٨px، وبنسطّر فوق الحروف كمان عشان الذيول تفضل باينة */
    const lines = ['مواعيد القطارات', 'التذاكر من الشباك', 'اتأكد من رقم القطر', 'قبل ما تطلع'];
    lines.forEach((t, i) => {
      const y = 250 + i * 122;
      x.fillStyle = '#14100a'; x.font = '700 68px "Noto Sans Arabic",sans-serif';
      x.fillText(t, w - 58, y);
      x.lineWidth = 2.4; x.strokeStyle = '#14100a'; x.strokeText(t, w - 58, y);
      x.strokeStyle = 'rgba(30,24,14,.45)'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(58, y + 44); x.lineTo(w - 58, y + 44); x.stroke();
    });
    x.strokeStyle = 'rgba(120,40,40,.30)'; x.lineWidth = 4;
    x.beginPath(); x.arc(112, h - 112, 66, 0, Math.PI * 2); x.stroke();
    x.fillStyle = 'rgba(120,40,40,.42)'; x.font = '700 34px "Noto Sans Arabic",sans-serif'; x.textAlign = 'center';
    x.fillText('مصر', 112, h - 132); x.fillText('سكك حديد', 112, h - 90);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }
  function signTex(text, bg, fg, w, h, size) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    /* نقيس النص ونصغّر الخط لحد ما يدخل جوه اللوحة، مش مقاس ثابت */
    let fs = size;
    const font = (v) => 'bold ' + v + 'px "Segoe UI",Tahoma,system-ui,sans-serif';
    x.font = font(fs);
    let tw = x.measureText(text).width;
    const max = w * 0.86;
    if (tw > max) { fs = Math.max(18, Math.floor(fs * max / tw)); x.font = font(fs); tw = x.measureText(text).width; }
    x.fillText(text, w / 2, h / 2 + fs * 0.06);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  /* شاشة القيام: بنرسمها هنا (كانت لوح فاضي) */
  function boardTex() {
    const w = 1024, h = 300, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#12241c'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1d3d2c'; x.fillRect(0, 0, w, 62);
    x.fillStyle = '#f3e9cf'; x.textAlign = 'right'; x.textBaseline = 'middle';
    x.font = 'bold 34px "Segoe UI",Tahoma,system-ui,sans-serif';
    x.fillText('القيام', w - 24, 32);
    x.font = 'bold 26px "Segoe UI",Tahoma,system-ui,sans-serif';
    x.fillText('القطر', w - 200, 32);
    x.fillText('الوقت', w - 430, 32);
    x.fillText('الرصيف', w - 640, 32);
    const rows = [['٩٦٤', '١٠:٤٥', '١'], ['١٢٧٥', '١١:١٠', '٢'], ['٤٣١', '١١:٣٥', '١']];
    rows.forEach((r, i) => {
      const y = 105 + i * 62;
      x.fillStyle = i % 2 ? '#16291f' : '#1a3226'; x.fillRect(0, y - 26, w, 56);
      x.fillStyle = '#ffd98a'; x.font = 'bold 30px "Segoe UI",Tahoma,system-ui,sans-serif';
      x.fillText(r[0], w - 200, y);
      x.fillStyle = '#d8e6dd'; x.fillText(r[1], w - 430, y);
      x.fillText(r[2], w - 640, y);
    });
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  /* كاب بيتقعد على قمة الراس الفعلية للشخصية، مش على ارتفاع ثابت */
  /* الكاب: مقاسه كله من صندوق الراس نفسه، مش أرقام ثابتة */
  function seatCap(g, mat) {
    const bb = new THREE.Box3().setFromObject(g);
    let top = bb.max.y - g.position.y;
    if (!isFinite(top) || top < 1.5 || top > 2.0) top = 1.7;
    let hw = 0.24, hh = 0.26, hx = 0, hz = 0, hTop = top;
    const box3 = new THREE.Box3(), sz = new THREE.Vector3();
    g.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      box3.setFromObject(o); box3.getSize(sz);
      const t = box3.max.y - g.position.y;
      if (t < top - 0.40) return;                 /* تحت الرقبة */
      if (sz.x > 0.42 || sz.z > 0.42) return;     /* ده الجسم مش الراس */
      if (sz.x < 0.09 || sz.y < 0.09) return;
      if (t > hTop - 0.02) {
        hw = sz.x; hh = sz.y;
        hx = (box3.min.x + box3.max.x) / 2 - g.position.x;
        hz = (box3.min.z + box3.max.z) / 2 - g.position.z;
        hTop = t;
      }
    });
    const brimR = hw * 0.475, crownR = hw * 0.47, crownH = hh * 0.68;
    /* كاب قماشي بلون اليونيفورم: تاج مخروطي + باند غامق + حرف من قدام، مش أسطوانة فلات */
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0b121c, roughness: .95, metalness: 0 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x05080d, roughness: .92, metalness: 0 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x030508, roughness: .5, metalness: .15 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(crownR * 0.80, crownR * 0.98, crownH * 0.74, 20), capMat);
    cap.position.set(hx, hTop + crownH * 0.34, hz); g.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(crownR * 1.0, crownR * 1.0, crownH * 0.20, 20), bandMat);
    band.position.set(hx, hTop + crownH * 0.08, hz); g.add(band);
    /* الحرف: قدام بس، بارز ومفلطح عشان يبان كاب مش دلو */
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(brimR * 1.22, brimR * 1.22, crownH * 0.12, 20, 1, false, -PI * 0.44, PI * 0.88), visorMat);
    visor.position.set(hx, hTop + crownH * 0.02, hz); g.add(visor);
    void mat;
    g.userData.capInfo = { headW: hw, headH: hh, brimD: brimR * 2, crownH: crownH, top: hTop };
    return cap;
  }
  function faceLat(g, s, lat, dir) {
    const a = at(s, lat, 0), b = at(s, lat + dir, 0);
    g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  }

  function spawnPeople(scene) {
    G.npcs = [];
    const R = U.rng(77), spots = [];
    /* مسافرين مستنيين على حافة الرصيف ناحية القطرين */
    for (let i = 0; i < 9; i++) {
      const s = ST.S0 - 62 + i * 15 + R() * 6, lat = 2.85 + R() * 0.35;
      spots.push({ s, lat, dir: -1, walk: false });
    }
    for (let i = 0; i < 7; i++) {
      const s = ST.S0 - 54 + i * 17 + R() * 5, lat = 7.5 + R() * 0.35;
      spots.push({ s, lat, dir: 1, walk: false });
    }
    /* مسافرين ماشيين على الرصيف */
    for (let i = 0; i < 4; i++) spots.push({ s: ST.S0 - 70 + i * 38 + R() * 8, lat: 4.2 + R() * 1.8, dir: R() > 0.5 ? 1 : -1, walk: true, sp: 0.9 + R() * 0.5 });
    const tints = [0xffffff, 0xe8dcc4, 0x9fb4d0, 0xf0e8d8, 0x8a94a8, 0xd8b090, 0xc07a6a, 0xa8b890, 0xe0c8a0, 0x7a8fa8];
    const near = (a, b, r) => Math.hypot(a.s - b.s, a.lat - b.lat) < r;
    const keep = [{ s: ST.S0 - 62, lat: 5.0 }].concat(Object.keys(SPOTS).map((k) => SPOTS[k]));
    for (const q of spots) {
      if (keep.some((k) => near(q, k, 6))) continue;
      const g = makeFigure(tints[Math.floor(R() * tints.length)]);
      g.position.copy(at(q.s, q.lat, ST.Y));
      if (q.walk) g.rotation.y = yawAt(q.s) + (q.dir > 0 ? 0 : PI); else faceLat(g, q.s, q.lat, q.dir);
      const sc = 0.86 + R() * 0.26; g.scale.setScalar(sc);
      scene.add(g);
      G.npcs.push({ g, s: q.s, lat: q.lat, dir: q.dir, walk: q.walk, sp: q.sp || 0, phase: R() * 10, boarding: false, baseYaw: g.rotation.y, sway: 0.05 + R() * 0.08 });
    }
    /* المشرف: رجل واقف وسط الرصيف، وراه مكتب صغير */
    const boss = makeFigure(0xffffff);
    boss.position.copy(at(SPOTS.boss.s, SPOTS.boss.lat, ST.Y));
    faceLat(boss, SPOTS.boss.s, SPOTS.boss.lat, -1);
    scene.add(boss); G.boss = boss;
    /* كاب المشرف: يقرا كموظف */
    seatCap(boss, new THREE.MeshStandardMaterial({ color: 0x1d3a5c, roughness: .7 }));
    /* مكتب المشرف */
    const desk = propAt(SPOTS.boss.s + 1.6, SPOTS.boss.lat + 0.2, ST.Y, false);
    box(1.5, 0.08, 0.7, new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: .8 }), 0, 0.74, 0, desk);
    for (const x of [-0.6, 0.6]) for (const z of [-0.28, 0.28]) box(0.06, 0.74, 0.06, new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: .6, roughness: .5 }), x, 0.37, z, desk);
    box(0.34, 0.03, 0.24, new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: .9 }), 0.3, 0.79, 0, desk);
    /* ناس قاعدين على الدكات */
    if (typeof People !== 'undefined' && People.makeSeated && People.ready && People.ready.father) {
      for (const s of [ST.S0 - 34, ST.S0 - 12, ST.S0 + 36]) {
        const seat = People.makeSeated('father');
        if (!seat) continue;
        seat.position.copy(at(s, 2.95, ST.Y + 0.5)); seat.rotation.y = yawAt(s) + PI / 2;
        seat.scale.setScalar(0.95 + R() * 0.12);
        scene.add(seat);
      }
    }
    /* الموظفين جوه الشبابيك */
    for (const id of ['ticket', 'cash']) {
      const sp = SPOTS[id], g = makeFigure(0xffffff);
      g.position.copy(at(sp.s + 1.0, sp.lat - 1.25, ST.Y));
      faceLat(g, sp.s + 1.0, sp.lat - 1.25, -1);
      scene.add(g); G['clerk_' + id] = g;
    }
  }

  /* ---------- اللاعب ---------- */
  function makePlayer(scene) {
    const g = makeFigure(0xdfe4ea);
    const navy = new THREE.MeshStandardMaterial({ color: 0x24405e, roughness: .75 });
    seatCap(g, navy);
    /* بادج على الصدر + شريط كتف */
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.015), new THREE.MeshStandardMaterial({ color: 0xe8b34a, metalness: .5, roughness: .4 }));
    badge.position.set(0.1, 1.32, 0.16); g.add(badge);
    /* السترة والشريط العاكس كانوا بيطلعوا زوايا من القميص، فاتشالوا:
       القميص نفسه هو الزي، والباج على الصدر كفاية */
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.1), new THREE.MeshStandardMaterial({ color: 0x24405e, roughness: .8 }));
    shoulder.position.set(-0.128, 1.35, 0.02); g.add(shoulder);
    scene.add(g);
    G.player = { g, s: ST.S0 - 62, lat: 5.0, yaw: 0, speed: 0, anim: 0, moving: false };
    G.player.g.position.copy(at(G.player.s, G.player.lat, ST.Y));
    G.camYaw = yawAt(G.player.s) + PI;
    G.camPitch = (window.innerWidth / window.innerHeight < 1) ? 0.27 : 0.2;
    G.camDist = (window.innerWidth / window.innerHeight < 1) ? 7.4 : 3.9;
  }

  /* ---------- التحكم ---------- */
  const IN = { mx: 0, mz: 0, keys: {}, look: 0 };
  function bindInput() {
    const stick = $('stick'), knob = $('knob');
    let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0;
    const stickR = 46;
    const setStick = (x, y) => { knob.style.transform = 'translate(' + x + 'px,' + y + 'px)'; IN.mx = x / stickR; IN.mz = y / stickR; };
    const placeStick = (x, y) => { stick.style.left = (x - 60) + 'px'; stick.style.top = (y - 60) + 'px'; stick.style.bottom = 'auto'; };
    const el = $('hud');
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || e.target.closest('#phone') || e.target.closest('#order')) return;
      const left = e.clientX < window.innerWidth * 0.45;
      if (left && stickId === null) {
        stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
        placeStick(sx, sy); stick.style.opacity = '.95'; setStick(0, 0);
        stick.setPointerCapture && stick.setPointerCapture(e.pointerId);
      } else if (!left && lookId === null) {
        lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === stickId) {
        let dx = e.clientX - sx, dy = e.clientY - sy;
        const d = Math.hypot(dx, dy); if (d > stickR) { dx = dx / d * stickR; dy = dy / d * stickR; }
        setStick(dx, dy);
      } else if (e.pointerId === lookId) {
        G.camYaw -= (e.clientX - lx) * 0.006; G.camPitch = clamp(G.camPitch + (e.clientY - ly) * 0.004, -0.12, 0.34);
        lx = e.clientX; ly = e.clientY; G.lookT = 0.9;
      }
    });
    const end = (e) => {
      if (e.pointerId === stickId) { stickId = null; setStick(0, 0); stick.style.opacity = '.8'; stick.style.left = ''; stick.style.top = ''; stick.style.bottom = ''; }
      if (e.pointerId === lookId) lookId = null;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    window.addEventListener('keydown', (e) => {
      IN.keys[e.key.toLowerCase()] = true;
      if (e.key.toLowerCase() === 'e') doAction();
      if (e.key.toLowerCase() === 'p') togglePhone();
    });
    window.addEventListener('keyup', (e) => { IN.keys[e.key.toLowerCase()] = false; });
  }
  function inputVec() {
    let x = IN.mx, z = IN.mz;
    const k = IN.keys;
    if (k['w'] || k['arrowup']) z -= 1; if (k['s'] || k['arrowdown']) z += 1;
    if (k['a'] || k['arrowleft']) x -= 1; if (k['d'] || k['arrowright']) x += 1;
    const d = Math.hypot(x, z); if (d > 1) { x /= d; z /= d; }
    return { x, z, d: Math.min(1, d) };
  }

  /* ---------- حركة اللاعب والكاميرا ---------- */
  function updatePlayer(dt) {
    const p = G.player, inp = inputVec(), fr = FR();
    /* اتجاه الكاميرا على الأرض */
    const fx = -Math.sin(G.camYaw), fz = -Math.cos(G.camYaw);
    const rx = Math.cos(G.camYaw), rz = -Math.sin(G.camYaw);
    const wx = fx * (-inp.z) + rx * inp.x, wz = fz * (-inp.z) + rz * inp.x;
    const mag = Math.hypot(wx, wz);
    const target = mag > 0.08 ? 2.45 * Math.min(1, mag) : 0;
    p.speed = damp(p.speed, target, 9, dt);
    if (mag > 0.08) {
      G.track.frame(p.s, fr);
      const ds = (wx * fr.fwd.x + wz * fr.fwd.z) / (mag || 1), dl = (wx * fr.right.x + wz * fr.right.z) / (mag || 1);
      p.s = clamp(p.s + ds * p.speed * dt, ST.S_MIN, ST.S_MAX);
      p.lat = clamp(p.lat + dl * p.speed * dt, ST.LAT0 + 0.55, ST.LAT1 - 0.55);
      p.yaw = dampAng(p.yaw, Math.atan2(wx, wz), 10, dt);
      p.moving = true;
    } else p.moving = false;
    /* المشرف مش من ضمن الركاب، فبندفعه هو كمان */
    {
      const b = SPOTS.boss;
      let ds = p.s - b.s, dl = p.lat - b.lat, d = Math.hypot(ds, dl);
      if (d < 1e-3) { ds = 0.01; dl = 0.02; d = Math.hypot(ds, dl); }
      if (d < 0.95) {
        const k = ((0.95 - d) / d) * 0.9;
        p.s = clamp(p.s + ds * k, ST.S_MIN, ST.S_MAX);
        p.lat = clamp(p.lat + dl * k, ST.LAT0 + 0.55, ST.LAT1 - 0.55);
      }
    }
    /* جهاز البصمة عمود ثابت: اللاعب بيقف قدامه ومش بيقدر يدخل جواه */
    {
      const b = SPOTS.punch;
      let ds = p.s - b.s, dl = p.lat - b.lat, d = Math.hypot(ds, dl);
      if (d < 1e-3) { ds = 0.01; dl = 0.02; d = Math.hypot(ds, dl); }
      if (d < 0.62) {
        const k = ((0.62 - d) / d) * 0.95;
        p.s = clamp(p.s + ds * k, ST.S_MIN, ST.S_MAX);
        p.lat = clamp(p.lat + dl * k, ST.LAT0 + 0.55, ST.LAT1 - 0.55);
      }
    }
    /* مفيش حد يعدّي جوه حد: اللاعب بيتبعد لو حد واقف في مكانه */
    for (const n of G.npcs || []) {
      if (!n.g.visible || n.boarding) continue;
      let ds = p.s - n.s, dl = p.lat - n.lat, d = Math.hypot(ds, dl);
      if (d < 1e-3) { ds = 0.01; dl = 0.02; d = Math.hypot(ds, dl); }
      if (d < 0.78) {
        const k = ((0.78 - d) / d) * 0.85;
        p.s = clamp(p.s + ds * k, ST.S_MIN, ST.S_MAX);
        p.lat = clamp(p.lat + dl * k, ST.LAT0 + 0.55, ST.LAT1 - 0.55);
      }
    }
    /* تمشي: الحركة (frame) تتقدم حسب السرعة */
    p.anim += dt * (p.speed / 1.7);
    const K = p.g.userData.K || 1, dur = p.g.userData.dur || 1;
    p.g.userData.set(p.speed > 0.15 ? Math.floor(p.anim * K / dur) % K : 0);
    p.g.position.copy(at(p.s, p.lat, ST.Y));
    p.g.rotation.y = p.yaw;
    /* الكاميرا: خلف اللاعب، وبتلف لوحدها مع المشي لو اللاعب مبيسحبش */
    G.lookT = Math.max(0, (G.lookT || 0) - dt);
    if (p.moving && G.lookT <= 0) G.camYaw = dampAng(G.camYaw, p.yaw + PI, 1.6, dt);
    const focus = at(p.s, p.lat, ST.Y + 1.45);
    const cd = Math.cos(G.camPitch) * G.camDist;
    const want = new THREE.Vector3(focus.x + Math.sin(G.camYaw) * cd, focus.y + Math.sin(G.camPitch) * G.camDist + 0.35, focus.z + Math.cos(G.camYaw) * cd);
    if (want.y > ST.Y + 4.35) want.y = ST.Y + 4.35;
    /* الكاميرا ما تدخلش جوه أي حاجة كبيرة: تقصّر المسافة لو فيه جسم بين اللاعب والكاميرا */
    if (!G.occ) {
      G.occ = [];
      const _b = new THREE.Box3(), _s = new THREE.Vector3();
      G.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.material) return;
        o.geometry.computeBoundingBox();
        _b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        _b.getSize(_s);
        if (_s.x * _s.y * _s.z > 10 && _b.max.y > 0.7 && _b.min.y < 6.5) G.occ.push(o);
      });
    }
    const dir = want.clone().sub(focus), len = dir.length();
    if (len > 0.01) {
      dir.multiplyScalar(1 / len);
      G.ray = G.ray || new THREE.Raycaster();
      G.ray.set(focus, dir); G.ray.far = len;
      const hit = G.ray.intersectObjects(G.occ, false)[0];
      let d = hit ? Math.max(1.9, hit.distance - 0.4) : len;
      /* لو الكاميرا جوه سقف/مبنى: ننزّلها تحت السقف الأول، وبعدين نقصّر المسافة */
      const _p = new THREE.Vector3(), _w = new THREE.Box3();
      for (let k = 0; k < 8; k++) {
        _p.copy(focus).addScaledVector(dir, d);
        let box = null;
        for (const o of G.occ) { _w.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (_w.containsPoint(_p)) { box = _w; break; } }
        if (!box) break;
        const under = box.min.y - 0.25;
        if (under > focus.y - 0.75 && under < _p.y) { _p.y = under; break; }
        d -= 0.5; if (d < 1.9) { d = 1.9; break; }
      }
      if (d < len) want.copy(focus).addScaledVector(dir, d);
      if (_p.y < want.y) want.y = _p.y;
    }
    if (!G.camPos) G.camPos = want.clone();
    /* لو الكاميرا بعيدة فجأة (نقل/دخول) تروح على مكانها على طول بدل ما تزحف */
    if (G.camPos.distanceTo(want) > 12) G.camPos.copy(want);
    G.camPos.lerp(want, 1 - Math.exp(-11 * dt));
    G.camera.position.copy(G.camPos);
    G.camera.lookAt(focus.x, focus.y + 0.1, focus.z);
    if (G.camOverride) { G.camera.position.copy(G.camOverride.pos); G.camera.lookAt(G.camOverride.look); }
    /* محدش يبقى جوه الكاميرا: الركاب القريبين أوي بيتخفوا الفريم ده */
    for (const n of G.npcs || []) {
      if (n.camHide) { n.g.visible = true; n.camHide = false; }
      if (!n.g.visible || n.boarding) continue;
      const dx2 = n.g.position.x - G.camera.position.x, dz2 = n.g.position.z - G.camera.position.z;
      if (dx2 * dx2 + dz2 * dz2 < 13.0) { n.g.visible = false; n.camHide = true; }
    }
  }

  function updateNpcs(dt) {
    for (const n of G.npcs || []) {
      if (n.walk || n.boarding) continue;
      n.g.rotation.y = n.baseYaw + Math.sin(G.t * 0.55 + n.phase) * n.sway;
      n.g.position.y = ST.Y + Math.sin(G.t * 0.9 + n.phase * 2) * 0.012;
      const k = n.g.userData.K || 1;
      if (k > 1) n.g.userData.set(Math.sin(G.t * 0.5 + n.phase) > 0.93 ? 1 : 0);
    }
    for (const n of G.npcs || []) {
      if (!n.walk || n.boarding) continue;
      if (n.lane === undefined) n.lane = n.lat;
      n.s += n.dir * n.sp * dt;
      if (n.s > ST.S0 + 74) { n.s = ST.S0 + 74; n.dir = -1; }
      if (n.s < ST.S0 - 74) { n.s = ST.S0 - 74; n.dir = 1; }
      /* الركاب بيتجنبوا بعض وبيعدّوا من جنب اللاعب */
      let push = 0;
      const p = G.player, dp = Math.hypot(n.s - p.s, n.lat - p.lat);
      if (dp < 1.45) push += (n.lat >= p.lat ? 1 : -1) * (1.45 - dp) * 1.4;
      for (const o of G.npcs) {
        if (o === n || o.boarding || !o.g.visible) continue;
        const dd = Math.hypot(n.s - o.s, n.lat - o.lat);
        if (dd < 0.9) push += (n.lat >= o.lat ? 1 : -1) * (0.9 - dd) * 0.85;
      }
      const lo = ST.LAT0 + 0.6, hi = ST.LAT1 - 0.6;
      const tgtLat = clamp(n.lane + clamp(push, -1.7, 1.7), lo, hi);
      n.lat = lerp(n.lat, tgtLat, 1 - Math.exp(-2.4 * dt));
      n.g.position.copy(at(n.s, n.lat, ST.Y));
      n.g.rotation.y = yawAt(n.s) + (n.dir > 0 ? 0 : PI);
      n.phase += dt * n.sp * 1.1;
      n.g.userData.set(Math.floor(n.phase * (n.g.userData.K || 1) / (n.g.userData.dur || 1)) % (n.g.userData.K || 1));
    }
    /* الركوب: الناس اللي عند الباب بتقرب وتختفي جوه القطر */
    for (const b of G.boarding || []) {
      const t = clamp((G.t - b.t0) / 2.6, 0, 1), e = t * t * (3 - 2 * t);
      b.n.g.position.copy(at(lerp(b.s0, b.s1, e), lerp(b.lat0, b.lat1, e), ST.Y));
      b.n.g.rotation.y = yawAt(b.s1) + (b.s1 > b.s0 ? 0 : PI);
      b.n.g.userData.set(Math.floor(G.t * 4) % (b.n.g.userData.K || 1));
      if (t >= 1) b.n.g.visible = false;
    }
    if (G.boarding && G.boarding.every((b) => (G.t - b.t0) > 2.6)) G.boarding = [];
  }
  /* ---------- نقاط التفاعل والأوامر ---------- */
  const SPOTS = {
    boss:   { s: ST.S0 - 8,  lat: 4.6, r: 2.9, name: 'المشرف' },
    ticket: { s: ST.S0 - 56, lat: 5.2, r: 3.0, name: 'شباك التذاكر' },
    trainA: { s: ST.S0 - 16, lat: 2.35, r: 3.4, name: 'باب القطر ٩٦٤' },
    trainB: { s: ST.S0 + 18, lat: 8.05, r: 3.4, name: 'باب القطر ١٢٧٥' },
    cash:   { s: ST.S0 + 58, lat: 5.2, r: 3.0, name: 'شباك الخزنة' },
    punch:  { s: ST.S0 - 2, lat: 6.4, r: 2.8, name: 'جهاز البصمة' },
    door:   { s: ST.S0 + 78, lat: 5.2, r: 3.2, name: 'باب اللعبة الأصلية' }
  };
  /* مهمتين بس، وكلهم بيوصلوا على الموبايل: تبدأها، تذكرة توصل، تستلمها، تتحول لفلوس */
  const MISSIONS = [
    { id: 1, title: 'تذكرة القطر ٩٦٤', desc: 'تذكرة الرحلة بدأت من غيرك — محتاجة تتسجل باسمك', num: '٩٦٤', pay: 120 },
    { id: 2, title: 'ختم تذكرة ١٢٧٥', desc: 'قطر تاني محتاج ختم قبل القيام', num: '١٢٧٥', pay: 120 }
  ];
  const IC = {
    talk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-3.4-6.5L20 4l-1.1 3.6A8 8 0 0 1 20 12z"/><path d="M9 11h6M9 14h4"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M9 7v10M14 10h4M14 13h3"/></svg>',
    stamp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1.2 6.5H17a3 3 0 0 1 3 3V16H4v-2.5a3 3 0 0 1 3-3h3.2L9 4z"/><path d="M4 19.5h16"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6.5 9.5 17 4 11.5"/></svg>',
    cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/></svg>',
    orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10a2 2 0 0 1 2 2v14l-7-3-7 3V6a2 2 0 0 1 2-2z"/><path d="M9 8h6M9 11.5h6"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4z"/><path d="M9 4v13M15 6.5v13"/></svg>',
    party: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.5-11 6.5 6.5L4 20z"/><path d="M14 4l1 3M19 6l-2 2M20 12l-3 1"/></svg>'
  };
  const S = { att: false, attAt: '', mis: MISSIONS.map(() => ({ state: 'wait' })), pay: 0, got: [], phone: 'home', orderOpen: false, badge: 0 };

  /* ---------- علامة الهدف ---------- */
  function buildMarker(scene) {
    const g = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: 0xe8b34a, emissive: 0x6a4a10, roughness: .35, metalness: .5 });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), gold);
    gem.position.y = 1.95; g.add(gem);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.0, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd884, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 1.5; g.add(beam);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(1.3, 26),
      new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.42, depthWrite: false }));
    halo.rotation.x = -PI / 2; halo.position.y = 0.06; g.add(halo);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.055, 8, 24), gold);
    ring.position.y = 1.95; ring.rotation.x = PI / 2; g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.75, 28),
      new THREE.MeshBasicMaterial({ color: 0xe8b34a, transparent: true, opacity: .22, depthWrite: false }));
    disc.rotation.x = -PI / 2; disc.position.y = 0.03; g.add(disc);
    g.scale.setScalar(1.5);
    scene.add(g); G.marker = g;
    G.markerGem = gem; G.markerRing = ring; G.markerBeam = beam;
  }
  /* باب اللعبة الأصلية: game.html جوه نفس المشروع ومكانش فيه أي حاجة بتوصله */
  function buildDoor(scene) {
    const sp = SPOTS.door, g = new THREE.Group();
    g.position.copy(at(sp.s, sp.lat, 0)); g.rotation.y = yawAt(sp.s);
    const metal = new THREE.MeshStandardMaterial({ color: 0x2b3037, roughness: .55, metalness: .45 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x7cc8ff, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.0), glow); pane.position.y = 1.55; g.add(pane);
    const postGeo = new THREE.BoxGeometry(0.18, 3.5, 0.18);
    for (const x of [-1.4, 1.4]) { const q = new THREE.Mesh(postGeo, metal); q.position.set(x, 1.75, 0); g.add(q); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.2, 0.2), metal); top.position.y = 3.5; g.add(top);
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05),
      new THREE.MeshBasicMaterial({ map: Tex.sign('للعبة الأصلية', 700, 175, '#f4ead4', '#12324a', 'bold 116px Tajawal, sans-serif'), toneMapped: false, side: THREE.DoubleSide }));
    /* اللافتة كانت وشها للجهة الغلط فمكانتش بتترى وإنت جاي من الرصيف */
    lbl.rotation.y = Math.PI;
    lbl.position.set(0, 4.05, 0); g.add(lbl);
    scene.add(g);
    G.door = g;
    return g;
  }

  /* جهاز البصمة: المشي الوحيد في الوردية — تسجل حضورك وبعدها الشغل كله على الموبايل */
  function buildPunch(scene) {
    const sp = SPOTS.punch, g = new THREE.Group();
    g.position.copy(at(sp.s, sp.lat, 0)); g.rotation.y = yawAt(sp.s) + PI;
    const dark = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: .6, metalness: .35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.35, 0.34), dark);
    body.position.y = 1.0; body.castShadow = false; body.receiveShadow = true; g.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.34),
      new THREE.MeshBasicMaterial({ map: Tex.sign('بصمة', 240, 176, '#0f2a1e', '#6fe0a2'), toneMapped: false }));
    scr.position.set(0, 1.22, 0.18); g.add(scr);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8), dark);
    pole.position.y = 0.35; g.add(pole);
    scene.add(g); G.punch = g;
    return g;
  }

  function moveMarker(id) {
    const sp = SPOTS[id]; if (!sp) return;
    G.marker.position.copy(at(sp.s, sp.lat, ST.Y));
    G.marker.visible = true; G.markerTarget = id;
  }

  /* ---------- الصوت: نغمة قصيرة على الأفعال ---------- */
  let AC = null;
  function beep(freq, dur, type, vol) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.value = 0; o.connect(g); g.connect(AC.destination);
      const t = AC.currentTime; g.gain.linearRampToValueAtTime(vol || .12, t + .012);
      g.gain.exponentialRampToValueAtTime(.0001, t + (dur || .18));
      o.start(t); o.stop(t + (dur || .2) + .02);
    } catch (e) { /* الصوت مش أساسي */ }
  }

  /* ---------- واجهة المهمة ---------- */
  /* مفيش سلسلة مشي: الحضور بس هو اللي بيتمشي له، والباقي كله على الموبايل.
     target = null يعني مفيش علامة ولا زرار فعل — الشغل في الموبايل. */
  function step() {
    if (!S.att) return { m: 0, target: 'punch', ic: 'check', label: 'سجّل حضورك', prompt: 'روح لجهاز البصمة وسجّل حضورك — ده المشي الوحيد في الوردية', done: '' };
    const i = S.mis.findIndex((x) => x.state !== 'done');
    if (i < 0) return { m: 1, target: null, ic: 'party', label: '', prompt: 'المهمتين خلصوا — المرتب في الإيصالات على الموبايل', done: '' };
    const st = S.mis[i].state;
    if (st === 'wait') return { m: i, target: null, ic: 'orders', label: '', prompt: 'افتح الموبايل وابدأ: ' + MISSIONS[i].title, done: '' };
    if (st === 'run') return { m: i, target: null, ic: 'orders', label: '', prompt: 'المهمة جارية — التذكرة هتوصل على الموبايل', done: '' };
    return { m: i, target: null, ic: 'ticket', label: '', prompt: 'التذكرة وصلت — افتح الموبايل واستلمها', done: '' };
  }
  function hudMission() {
    const st = step(), done = S.mis.filter((x) => x.state === 'done').length;
    $('mChip').textContent = S.att ? 'مهمة ' + fmt(Math.min(done + 1, MISSIONS.length)) : 'الحضور';
    $('mStep').textContent = fmt(done) + ' من ' + fmt(MISSIONS.length);
    $('mTitle').textContent = !S.att ? 'سجّل حضورك' : (done < MISSIONS.length ? MISSIONS[Math.min(done, MISSIONS.length - 1)].title : 'خلصت الوردية');
    $('mSub').textContent = st.prompt;
    const bars = $('mSteps'); bars.innerHTML = '';
    S.mis.forEach((x, i) => { const b = document.createElement('i'); b.className = x.state === 'done' ? 'done' : i === done ? 'on' : ''; bars.appendChild(b); });
  }
  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(G.toastT); G.toastT = setTimeout(() => t.classList.remove('on'), ms || 2600);
  }
  function banner(ic, title, sub, ms) {
    const b = $('banner'); $('bIc').textContent = ic; $('bT').textContent = title; $('bS').textContent = sub || '';
    b.style.display = 'flex'; clearTimeout(G.bannerT);
    G.bannerT = setTimeout(() => { b.style.display = 'none'; }, ms || 1900);
  }

  /* ---------- تنفيذ الفعل ---------- */
  function nearSpot() {
    const p = G.player; let best = null, bd = 1e9;
    for (const id in SPOTS) {
      const sp = SPOTS[id], d = Math.hypot(sp.s - p.s, (sp.lat - p.lat) * 1.0);
      const dd = Math.sqrt((sp.s - p.s) * (sp.s - p.s) + (sp.lat - p.lat) * (sp.lat - p.lat));
      if (dd < sp.r && dd < bd) { bd = dd; best = id; }
    }
    return best;
  }
  function doAction() {
    if (S.orderOpen) { closeOrder(); return; }
    const id = nearSpot(); if (!id) return;
    if (id === 'door') { beep(520, .1); setTimeout(() => beep(700, .14), 100); location.href = 'game.html'; return; }
    if (id === 'punch') {
      if (S.att) { toast('حضورك متسجل النهاردة ' + S.attAt); return; }
      S.att = true; S.attAt = nowClock();
      beep(660, .1); setTimeout(() => beep(880, .16), 110);
      S.badge = MISSIONS.length; updateBadge();
      banner('OK', 'اتسجل حضورك ' + S.attAt, 'الأوامر نزلت على الموبايل - افتحه وابدأ', 2800);
      hudMission(); if (G.marker) G.marker.visible = false; renderPhone();
      return;
    }
    if (id === 'boss') { toast('المشرف: الشغل النهاردة كله على الموبايل، متجريش على حد'); return; }
    if (id === 'ticket' || id === 'cash') { toast('الشغل بقى على الموبايل - مش محتاج تقف في صف'); return; }
  }
  /* ---------- مسار المهمة: تبدأ من الموبايل، تذكرة توصل، تستلمها ---------- */
  function startMis(i) {
    const ms = S.mis[i]; if (!ms || ms.state !== 'wait') return;
    ms.state = 'run'; renderPhone(); hudMission();
    beep(520, .09); toast('المهمة بدأت - التذكرة هتوصل على الموبايل');
    setTimeout(() => {
      if (ms.state !== 'run') return;
      ms.state = 'ticket'; S.badge++; updateBadge();
      beep(880, .12); setTimeout(() => beep(1180, .14), 120);
      toast('تذكرة ' + MISSIONS[i].num + ' وصلت - افتح الموبايل واستلمها', 3400);
      renderPhone(); hudMission();
    }, 4200);
  }
  function collectMis(i) {
    const ms = S.mis[i]; if (!ms || ms.state !== 'ticket') return;
    ms.state = 'done'; S.pay += MISSIONS[i].pay;
    S.got.push({ num: MISSIONS[i].num, pay: MISSIONS[i].pay, at: nowClock() });
    beep(700, .1); setTimeout(() => beep(940, .1), 110); setTimeout(() => beep(1250, .22), 230);
    banner('OK', 'استلمت ' + fmt(MISSIONS[i].pay) + ' جنيه', 'التذكرة اتسجلت في الإيصالات', 2300);
    renderPhone(); hudMission();
    if (S.mis.every((x) => x.state === 'done')) setTimeout(showEnd, 1500);
  }
  function openOrder() { S.orderOpen = true; togglePhone(true); }
  function closeOrder() { S.orderOpen = false; }
  function phoneMsg(from, text) { S.lastMsg = { from, text }; S.badge++; updateBadge(); renderPhone(); }

  function updateBadge() { const b = $('phoneBadge'); b.textContent = fmt(S.badge); b.style.display = S.badge > 0 ? 'flex' : 'none'; }
  /* ---------- الموبايل ---------- */
  function togglePhone(force) {
    const on = force === undefined ? !$('phone').classList.contains('on') : force;
    $('phone').classList.toggle('on', on);
    if (on) { S.badge = 0; updateBadge(); S.phone = 'home'; renderPhone(); }
    beep(on ? 520 : 380, .07, 'sine', .06);
  }
  function nowClock() {
    const d = new Date(); let h = d.getHours(), mn = d.getMinutes();
    const ap = h < 12 ? 'ص' : 'م'; h = h % 12 || 12;
    return fmt(h) + ':' + fmt(String(mn).padStart(2, '0')) + ' ' + ap;
  }
  function renderPhone() {
    const scr = $('phoneScr'), v = S.phone;
    const head = (t) => '<div class="p-head"><button class="back" data-p="home">→</button><b>' + t + '</b></div>';
    if (v === 'home') {
      const d = new Date(), days = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
      scr.innerHTML = '<div class="p-home"><div class="stat"><span dir="ltr">' + nowClock() + '</span><span>◼◼◼ ⚡</span></div>' +
        '<div class="ph-time" dir="ltr">' + nowClock() + '</div>' +
        '<div class="ph-date">' + days[d.getDay()] + ' ' + fmt(d.getDate()) + '/' + fmt(d.getMonth() + 1) + '</div>' +
        '<div class="ph-role">موظف محطة — قطارات مصر</div>' +
        '<div class="p-grid">' +
          app('orders', IC.orders, 'الأوامر', 'g', S.badge) +
          app('ticket', IC.ticket, 'التذاكر', '', 0) +
          app('map', IC.map, 'الخريطة', 'b', 0) +
          app('pay', IC.cash, 'الإيصالات', S.pay > 0 ? 'r' : '', 0) +
        '</div></div>';
    } else if (v === 'orders') {
      let h = head('الأوامر');
      if (!S.att) h += '<div class="p-card"><div class="pc-t">سجّل حضورك الأول</div><div class="pc-s">روح لجهاز البصمة على الرصيف. بعد كده الأوامر بتفتح هنا.</div></div>';
      MISSIONS.forEach((m, i) => {
        const st = S.mis[i].state;
        const chip = st === 'done' ? '<span class="p-chip done">خلصت ✓</span>'
          : st === 'ticket' ? '<span class="p-chip now">تذكرة وصلت</span>'
          : st === 'run' ? '<span class="p-chip now">جارية…</span>' : '<span class="p-chip wait">مستنية</span>';
        let act = '';
        if (S.att && st === 'wait') act = '<button class="p-btn" data-m="' + i + '">ابدأ المهمة</button>';
        if (S.att && st === 'ticket') act = '<button class="p-btn go" data-m="' + i + '">استلم التذكرة · ' + fmt(m.pay) + ' جنيه</button>';
        h += '<div class="p-card"><div class="pc-t">' + fmt(m.id) + '. ' + m.title + '</div><div class="pc-s">' + m.desc + '</div>' + chip + act + '</div>';
      });
      scr.innerHTML = h;
    } else if (v === 'ticket') {
      let h = head('التذاكر'), any = false;
      S.mis.forEach((x, i) => { if (x.state === 'ticket') { any = true; h += ticketCard(MISSIONS[i].num, 'وصلت — استلمها من الأوامر', false); } });
      S.got.slice().reverse().forEach((g) => { any = true; h += ticketCard(g.num, 'مستلمة · ' + g.at, true); });
      if (!any) h += '<div class="p-card"><div class="pc-s">مفيش تذاكر لسه. ابدأ مهمة من الأوامر.</div></div>';
      scr.innerHTML = h;
    } else if (v === 'pay') {
      let h = head('الإيصالات');
      h += '<div class="payslip"><div class="ps-r"><span>الوردية</span><b>الصبح</b></div>' +
        '<div class="ps-r"><span>الحضور</span><b>' + (S.att ? S.attAt : 'لسه') + '</b></div>' +
        '<div class="ps-r"><span>التذاكر المستلمة</span><b>' + fmt(S.got.length) + ' من ' + fmt(MISSIONS.length) + '</b></div>' +
        '<div style="margin-top:10px;font-size:12px;color:#9aa1ad">إجمالي المرتب</div><div class="ps-n">' + fmt(S.pay) + ' جنيه</div></div>';
      S.got.slice().reverse().forEach((g) => {
        h += '<div class="p-card"><div class="pc-t">تذكرة ' + g.num + '</div><div class="pc-s">' + g.at + '</div><div class="p-chip done">+' + fmt(g.pay) + ' جنيه</div></div>';
      });
      if (!S.got.length) h += '<div class="p-card"><div class="pc-s">لسه مفيش إيصالات. كل تذكرة بتستلمها بتتحول هنا لفلوس.</div></div>';
      h += '<div class="p-card"><div class="pc-s">المرتب بيتحوّش ليك. هتقدر تصرفه على حاجات في اللعبة بعدين.</div><button class="p-btn" disabled>اصرف · قريب</button></div>';
      scr.innerHTML = h;
    } else if (v === 'map') {
      scr.innerHTML = head('خريطة المحطة') + mapSvg();
    }
    scr.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { S.phone = b.dataset.p; renderPhone(); }; });
    scr.querySelectorAll('[data-m]').forEach((b) => {
      b.onclick = () => { const i = +b.dataset.m; if (S.mis[i] && S.mis[i].state === 'ticket') collectMis(i); else startMis(i); };
    });
  }
  function ticketCard(num, note, done) {
    return '<div class="ticket' + (done ? ' got' : '') + '"><div class="tk-row"><span>قطارات مصر</span><span>درجة ثانية</span></div>' +
      '<div class="tk-num">' + num + '</div>' +
      '<div class="tk-row"><span>القطر</span><b>' + num + '</b></div>' +
      '<div class="tk-row"><span>من</span><b>القاهرة</b></div>' +
      '<div class="tk-row"><span>إلى</span><b>أسوان</b></div>' +
      '<div class="tk-row"><span>الموظف</span><b>عمرو</b></div>' +
      '<div class="tk-stamp' + (done ? ' on' : '') + '">' + (done ? 'مستلمة' : 'وصلت') + '</div></div>' +
      '<div class="p-card"><div class="pc-s">' + note + '</div></div>';
  }
  function app(id, ic, name, cls, badge) {
    return '<button class="p-app" data-p="' + id + '"><span class="ico ' + cls + '">' + ic +
      (badge ? '<span class="dot">' + fmt(badge) + '</span>' : '') + '</span><span>' + name + '</span></button>';
  }
  function mapSvg() {
    const s0 = ST.S0 - ST.HALF, W = 320, H = 168;
    const X = (s) => 14 + (s - s0) / (ST.HALF * 2) * (W - 28);
    const Y = (lat) => H - 16 - lat / 12.5 * (H - 34);
    const line = (lat, col, w) => '<line x1="' + X(s0) + '" y1="' + Y(lat) + '" x2="' + X(s0 + ST.HALF * 2) + '" y2="' + Y(lat) + '" stroke="' + col + '" stroke-width="' + w + '"/>';
    let svg = '<div class="mapwrap"><svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
    svg += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#0e1218"/>';
    svg += line(0, '#5a5044', 4) + line(ST.TB, '#5a5044', 4);
    svg += '<rect x="' + X(s0) + '" y="' + Y(ST.LAT1) + '" width="' + (X(s0 + ST.HALF * 2) - X(s0)) + '" height="' + (Y(ST.LAT0) - Y(ST.LAT1)) + '" fill="#2a2f38" stroke="#4a525e"/>';
    const mark = (id, txt, col) => { const sp = SPOTS[id]; return '<circle cx="' + X(sp.s) + '" cy="' + Y(sp.lat) + '" r="5" fill="' + col + '"/><text x="' + (X(sp.s) + 7) + '" y="' + (Y(sp.lat) + 4) + '" fill="#cfc8ba" font-size="8" font-family="Tajawal,sans-serif">' + txt + '</text>'; };
    svg += mark('punch', 'بصمة', '#3a7a5a') + mark('boss', 'المشرف', '#3a5a7a') + mark('door', 'اللعبة', '#3a5a7a');
    const tgt = step().target, tg = tgt ? SPOTS[tgt] : null;
    if (tg) svg += '<circle cx="' + X(tg.s) + '" cy="' + Y(tg.lat) + '" r="8" fill="none" stroke="#e8b34a" stroke-width="2"/>';
    svg += '<circle cx="' + X(G.player.s) + '" cy="' + Y(G.player.lat) + '" r="4.5" fill="#4ad07a"/>';
    svg += '<text x="' + X(G.player.s) + '" y="' + (Y(G.player.lat) - 8) + '" fill="#4ad07a" font-size="8" text-anchor="middle" font-family="Tajawal,sans-serif">إنت</text>';
    svg += '</svg><div style="font-size:11px;color:#9aa1ad;margin-top:6px;text-align:center">الدائرة الذهبية = المكان اللي محتاجه</div></div>';
    return svg;
  }

  /* ---------- شاشة نهاية الوردية ---------- */
  function showEnd() {
    $('endList').innerHTML = MISSIONS.map((m, i) => '<div><span class="ok">✓</span><span>' + m.title + ' — ' + fmt(m.pay) + ' جنيه</span></div>').join('') +
      '<div><span class="ok">✓</span><span>سجلت حضورك ' + S.attAt + '</span></div>' +
      '<div><span class="ok">+</span><span>المرتب بيتحوش — هتصرفه على حاجات في اللعبة بعدين</span></div>';
    $('endMoney').textContent = fmt(S.pay) + ' جنيه';
    $('endIc').innerHTML = '<span style="display:inline-block;width:46px;height:46px;color:#7fd6a0">' + IC.party + '</span>';
    $('end').classList.add('on');
    $('hud').hidden = true;
    if (G.marker) G.marker.visible = false;
    S.playing = false;
    beep(660, .14); setTimeout(() => beep(880, .14), 150); setTimeout(() => beep(1180, .3), 320);
  }

  /* ---------- تحديث الـHUD كل فريم ---------- */
  function updateHud(dt) {
    const st = step(), sp = st.target ? SPOTS[st.target] : null;
    if (!sp) {   /* الشغل في الموبايل: مفيش علامة ولا بوصلة ولا زرار فعل */
      if (G.marker) G.marker.visible = false;
      $('wp').hidden = true; $('compass').style.display = 'none'; $('act').style.display = 'none';
      $('hint').textContent = 'افتح الموبايل (الزرار فوق يمين) وابدأ المهمة من الأوامر';
      return;
    }
    /* العلامة */
    const dTarget = Math.hypot(sp.s - G.player.s, sp.lat - G.player.lat);
    if (G.marker) {
      /* العلامة بتختفي لما تبقى واقف عند الهدف، عشان متحجبش الرؤية */
      G.marker.visible = dTarget > 5.5;
      if (G.marker.visible) {
        G.markerGem.position.y = 1.95 + Math.sin(G.t * 2.2) * 0.1;
        G.markerGem.rotation.y += dt * 1.6;
        G.markerRing.rotation.z += dt * 0.8;
      }
    }
    const wp = $('wp');
    if (wp) {
      const wpv = at(sp.s, sp.lat, ST.Y + 1.9);
      const pv = wpv.clone().project(G.camera);
      const behind = pv.z > 1 || pv.z < -1;
      const onScreen = !behind && Math.abs(pv.x) < 0.96 && Math.abs(pv.y) < 0.92;
      wp.hidden = dTarget < 4.5;
      const W = window.innerWidth, H = window.innerHeight;
      let px = (pv.x * 0.5 + 0.5) * W, py = (-pv.y * 0.5 + 0.5) * H;
      const rawX = px, rawY = py;
      if (behind) { px = W / 2; py = H - 96; }
      else { px = clamp(px, 40, W - 40); py = clamp(py, 74, H - 110); }
      wp.style.left = px + 'px'; wp.style.top = py + 'px';
      /* لو الهدف بره الشاشة، المعيّن بيلف ويشاور على ناحيته */
      const di = wp.firstElementChild;
      if (di) {
        if (onScreen) di.style.transform = '';
        else {
          const ang = behind ? 90 : Math.atan2(rawY - H / 2, rawX - W / 2) * 180 / PI;
          di.style.transform = 'rotate(' + (ang - 45) + 'deg)';
        }
      }
      wp.classList.toggle('off', !onScreen);
      $('wpDist').textContent = fmt(Math.max(0, Math.round(Math.hypot(sp.s - G.player.s, sp.lat - G.player.lat)))) + ' م';
    }
    /* البوصلة */
    const dx = sp.s - G.player.s, dy = sp.lat - G.player.lat;
    const dist = Math.hypot(dx, dy);
    $('compass').style.display = dist > 6 ? 'flex' : 'none';
    if (dist > 6) {
      const fr = FR(); G.track.frame(G.player.s, fr);
      const wx = fr.fwd.x * dx + fr.right.x * dy, wz = fr.fwd.z * dx + fr.right.z * dy;
      const bearing = Math.atan2(wx, wz);
      const camF = Math.atan2(-Math.sin(G.camYaw), -Math.cos(G.camYaw));
      const rel = bearing - camF;
      $('cArrow').style.transform = 'rotate(' + (rel * 180 / PI) + 'deg)';
      $('cDist').textContent = fmt(Math.round(dist)) + ' م';
    }
    /* زرار الفعل */
    const id = nearSpot(), act = $('act');
    if (id === 'door' && !S.orderOpen) {
      act.style.display = 'flex';
      $('actIc').innerHTML = IC.check;
      $('actTx').textContent = 'ادخل اللعبة';
      $('hint').textContent = 'ده باب اللعبة الأصلية - دوس الزرار الأصفر';
      return;
    }
    if (id && id === st.target && !S.orderOpen) {
      act.style.display = 'flex';
      $('actIc').innerHTML = IC[st.ic] || IC.check;
      $('actTx').textContent = st.label;
      $('hint').textContent = 'إنت عند ' + SPOTS[id].name + ' — دوس الزرار الأصفر';
    } else {
      act.style.display = 'none';
      if (!S.orderOpen) $('hint').textContent = dist > 6 ? 'امشي ناحية العلامة الذهبية (' + fmt(Math.round(dist)) + ' م)' : 'قرّب من ' + SPOTS[st.target].name;
    }
  }

  /* ---------- التشغيل ---------- */
  function setBoot(p, msg) {
    $('bootFill').style.width = p + '%';
    if (msg) $('bootMsg').textContent = msg;
  }
  function wireUi() {
    $('phoneBtn').onclick = () => togglePhone();
    /* مسار واضح للعبة الأصلية: زرار في الشريط العلوي، وزرار في شاشة آخر الوردية */
    if ($('gameBtn')) $('gameBtn').onclick = () => { location.href = 'game.html'; };
    if ($('endGame')) $('endGame').onclick = () => { location.href = 'game.html'; };
    $('phoneClose').onclick = () => togglePhone(false);
    $('phone').addEventListener('click', (e) => { if (e.target.id === 'phone') togglePhone(false); });
    $('act').onclick = doAction;
    $('oGo').onclick = closeOrder;
    $('endGo').onclick = () => location.reload();
    $('order').addEventListener('click', (e) => { if (e.target.id === 'order') closeOrder(); });
  }
  /* ---------- تكلفة الظل ----------
     المشهد فيه ~٩٥٠٠ mesh، منهم ~٨٩٦٠ بيصبّوا ظل، وده معناه إن كل فريم بيعيد رسم
     الظل كله في خريطة ٢٠٤٨: ١٤٤٢٨ draw call في الفريم، ٧٤٦٨ منهم للظل وحده.
     تلات حاجات بتخفّض الرقم ده من غير ما نشيل الظل من حوالين اللاعب:
     ١. خريطة الظل ١٠٢٤ بدل ٢٠٤٨.
     ٢. اللي بعيد (أكتر من ١٢٠ متر) أو الصغير (نصف قطره أقل من ٠.٤ متر) مبيصبّش ظل.
     ٣. الظل بيتحدّث كل ٦ فريمات أو لما اللاعب يتحرك نص متر، مش كل فريم. */
  function tameShadows() {
    const p = G.player.g.position;
    let lights = 0, culled = 0;
    G.scene.traverse((o) => {
      if (o.isDirectionalLight && o.castShadow) {
        lights++;
        const sh = o.shadow;
        if (sh.mapSize.x > 1024) { sh.mapSize.set(1024, 1024); if (sh.map) { sh.map.dispose(); sh.map = null; } }
        sh.bias = -0.0009; sh.normalBias = 0.04; sh.needsUpdate = true;
      }
    });
    const box = new THREE.Box3(), size = new THREE.Vector3(), ctr = new THREE.Vector3();
    G.scene.traverse((o) => {
      if (!o.isMesh || !o.castShadow) return;
      box.setFromObject(o); box.getSize(size); box.getCenter(ctr);
      const rad = Math.max(size.x, size.z, size.y) * 0.5;
      const far = Math.hypot(ctr.x - p.x, ctr.z - p.z) > 120;
      if (far || rad < 0.4) { o.castShadow = false; culled++; }
    });
    G.r.shadowMap.autoUpdate = false;
    G.shOpt = { every: 6, lights, culled };
    return G.shOpt;
  }

  let last = 0, shFrame = 0, shX = 1e9, shZ = 1e9;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (!G.ready) return;
    G.t += dt;
    if (S.playing) { updateNpcs(dt); updatePlayer(dt); }
    updateHud(dt);
    const p = G.player;
    try { G.sky.update(G.camera, p.g.position, G.t); } catch (e) { /* */ }
    if (G.shOpt) {
      shFrame++;
      const dx = p.g.position.x - shX, dz = p.g.position.z - shZ;
      if (shFrame % G.shOpt.every === 0 || dx * dx + dz * dz > 0.25) {
        G.r.shadowMap.needsUpdate = true; shX = p.g.position.x; shZ = p.g.position.z;
      }
    }
    G.r.render(G.scene, G.camera);
  }

  async function boot() {
    try {
      setBoot(12, 'جاري تجهيز المحطة…');
      initScene();
      setBoot(48, 'بنجهّز الرصيف والقطرات…');
      if (typeof People !== 'undefined') { try { await People.load('father'); } catch (e) { /* الشكل البديل */ } }
      setBoot(76, 'بنلمّ الموظفين والركاب…');
      spawnPeople(G.scene);
      makePlayer(G.scene);
      buildMarker(G.scene);
      buildDoor(G.scene);
      buildPunch(G.scene);
      tameShadows();
      bindInput(); wireUi();
      hudMission(); moveMarker('punch'); updateBadge();
      setBoot(100, 'اتفضل، يوم شغل جديد');
      setTimeout(() => {
        $('boot').hidden = true; $('hud').hidden = false;
        G.ready = true; S.playing = true;
        toast('إنت موظف المحطة. أول أمر عند المشرف', 3400);
      }, 420);
      requestAnimationFrame(loop);
    } catch (err) {
      $('bootMsg').textContent = 'حصلت مشكلة: ' + (err && err.message ? err.message : err);
      $('bootFill').style.background = '#c2413a';
      console.error(err);
    }
  }
  window.EMP = {
    G, S, SPOTS, ST, doAction, closeOrder, startMis, collectMis, step,
    go(s, lat) { G.player.s = s; G.player.lat = lat; G.player.g.position.copy(at(s, lat, ST.Y)); },
    look(yaw, pitch) { G.camYaw = yaw; G.camPitch = pitch === undefined ? 0.16 : pitch; G.lookT = 5; },
    act() { doAction(); },
    toGame() { location.href = 'game.html'; },
    face() {
      const t0 = step().target; if (!t0) return null;
      const sp = SPOTS[t0], p = G.player, fr = FR(); G.track.frame(p.s, fr);
      const dx = sp.s - p.s, dy = sp.lat - p.lat;
      const wx = fr.fwd.x * dx + fr.right.x * dy, wz = fr.fwd.z * dx + fr.right.z * dy;
      G.camYaw = Math.atan2(-wx, -wz); G.lookT = 8; return { wx: +wx.toFixed(1), wz: +wz.toFixed(1) };
    },
    faceSign(i, dist) {
      if (typeof i === 'string') { const k = i; i = -1; (G.signs || []).forEach((s, n) => { if (i < 0 && s.kind === k) i = n; }); }
      const sg = (G.signs || [])[i]; if (!sg) return { err: 'no sign' };
      const o = sg.o, b = new THREE.Box3().setFromObject(o);
      const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      const w = Math.max(sz.x, sz.z), h = sz.y;
      const D0 = dist || Math.max(2.4, (w / 0.58) / Math.max(0.25, G.camera.aspect) * 0.5 + 0.8);
      const rc = new THREE.Raycaster();
      const dirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
      let pick = null, tried = [], D = D0;
      for (let k = 0; k < 14 && !pick; k++) {
       D = Math.max(1.5, +(D0 - k * 0.35).toFixed(2));
       for (const d of dirs) {
        const cam = c.clone().addScaledVector(d, D);
        rc.set(cam, d.clone().negate()); rc.near = 0.05; rc.far = D + 1.5;
        const hits = rc.intersectObjects(G.scene.children, true)
          .filter((x) => x.object.isMesh && x.object.visible && !(x.object.material && x.object.material.transparent));
        if (!hits.length) { continue; }
        const f = hits[0];
        let isBoard = false, p = f.object;
        while (p) { if (p === o) { isBoard = true; break; } p = p.parent; }
        if (isBoard) tried.push(D + ':' + d.x + ',' + d.z);
        if (isBoard) { pick = { cam: cam, clear: +f.distance.toFixed(2) }; break; }
       }
      }
      if (!pick) return { kind: sg.kind, err: 'no clear side', tried: tried.slice(-6) };
      G.camOverride = { pos: pick.cam, look: c.clone() };
      return { kind: sg.kind, w: +w.toFixed(2), h: +h.toFixed(2), d: +D.toFixed(2), clear: pick.clear, tried: tried };
    },
    clearOverride() { G.camOverride = null; return 'ok'; },
    view(cs, clat, cy, ps, plat, py) {
      G.camOverride = { pos: at(ps, plat, py), look: at(cs, clat, cy) };
      return { pos: at(ps, plat, py).toArray().map((v) => +v.toFixed(1)), look: at(cs, clat, cy).toArray().map((v) => +v.toFixed(1)) };
    },
    paint(kind) {
      let i = -1; (G.signs || []).forEach((s, n) => { if (i < 0 && s.kind === kind) i = n; });
      const sg = (G.signs || [])[i]; if (!sg) return { err: 'no sign' };
      const b = new THREE.Box3().setFromObject(sg.o), c2 = b.getCenter(new THREE.Vector3());
      sg.o.material = new THREE.MeshBasicMaterial({ color: 0xff00ff, side: THREE.DoubleSide });
      const q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
      sg.o.updateMatrixWorld(true); sg.o.matrixWorld.decompose(pv, q, sv);
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
      G.camOverride = { pos: c2.clone().addScaledVector(n, 2.6), look: c2.clone() };
      return { i: i, kind: sg.kind, c: c2.toArray().map((v) => +v.toFixed(2)), n: n.toArray().map((v) => +v.toFixed(2)), vis: sg.o.visible };
    },
    signList() {
      return (G.signs || []).map((s, n) => {
        const b = new THREE.Box3().setFromObject(s.o), c2 = b.getCenter(new THREE.Vector3());
        return { i: n, kind: s.kind, x: +c2.x.toFixed(1), y: +c2.y.toFixed(1), z: +c2.z.toFixed(1), facing: s.facing, rotated: !!s.rotated };
      });
    },
    aimSign(kind, back) {
      let i = -1; (G.signs || []).forEach((s, n) => { if (i < 0 && s.kind === kind) i = n; });
      const sg = (G.signs || [])[i]; if (!sg) return { err: 'no sign' };
      const b = new THREE.Box3().setFromObject(sg.o), c2 = b.getCenter(new THREE.Vector3());
      const ref = at(ST.S0, 5.2, 0).setY(0);
      const dir = ref.clone().sub(c2).setY(0).normalize();
      const p = c2.clone().addScaledVector(dir, back || 6); p.y = 1.65;
      G.camOverride = { pos: p, look: c2.clone() };
      return { kind: sg.kind, pos: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], look: [+c2.x.toFixed(1), +c2.y.toFixed(1), +c2.z.toFixed(1)], facing: sg.facing };
    },
    signSight() {
      const out = [];
      (G.signs || []).forEach((sg, n) => {
        if (sg.kind.indexOf('overlay') >= 0) return;
        const b = new THREE.Box3().setFromObject(sg.o), c2 = b.getCenter(new THREE.Vector3());
        let front = 0, back = 0, block = 0, tot = 0;
        for (let s = 320; s <= 480; s += 8) for (const lat of [5.2, 7.0]) {
          const eye = at(s, lat, 1.65);
          const rc = new THREE.Raycaster(eye, c2.clone().sub(eye).normalize(), 0.05, eye.distanceTo(c2) + 1);
          const hits = rc.intersectObjects(G.scene.children, true)
            .filter((h) => h.object.isMesh && h.object.visible && !(h.object.material && h.object.material.transparent));
          if (!hits.length) { block++; continue; }
          let p = hits[0].object, own = false;
          while (p) { if (p === sg.o) { own = true; break; } p = p.parent; }
          tot++;
          if (own) front++; else block++;
        }
        out.push({ i: n, kind: sg.kind, y: +c2.y.toFixed(1), seenFromPlatform: front, blocked: block });
      });
      return out;
    },
    dumpSign(i) {
      if (typeof i === 'string') { const k = i; i = -1; (G.signs || []).forEach((s, n) => { if (i < 0 && s.kind === k) i = n; }); }
      const sg = (G.signs || [])[i]; if (!sg) return { err: 'no sign', idx: i, kinds: (G.signs || []).map((s) => s.kind) };
      const m = sg.o.material, t = m && m.map;
      if (!t || !t.image) return { kind: sg.kind, err: 'no map' };
      const img = t.image, aw = img.width || 512, ah = img.height || 160;
      const W2 = Math.min(1100, aw), H2 = Math.max(40, Math.round(W2 * ah / aw));
      const cv = document.createElement('canvas'); cv.width = W2; cv.height = H2;
      const x = cv.getContext('2d');
      x.save();
      if (t.repeat && t.repeat.x < 0) { x.translate(W2, 0); x.scale(-1, 1); }
      x.drawImage(img, 0, 0, W2, H2); x.restore();
      return { kind: sg.kind, idx: i, flip: (t.repeat && t.repeat.x < 0) ? -1 : 1, size: [aw, ah], data: cv.toDataURL('image/png') };
    },
    capMeasure() {
      const pl = G.player.g, bs = [];
      pl.traverse((o) => { if (o.isMesh && o.geometry) { const b = new THREE.Box3().setFromObject(o); bs.push({ y: +b.max.y.toFixed(3), w: +(b.max.x - b.min.x).toFixed(3) }); } });
      bs.sort((a, b) => b.y - a.y);
      return { info: pl.userData.capInfo, top3: bs.slice(0, 4) };
    },
    state() { const st = step(); return { att: S.att, mis: S.mis.map((x) => x.state), pay: S.pay, got: S.got.length, target: st.target, near: nearSpot(), s: Math.round(G.player.s), lat: +G.player.lat.toFixed(2), playing: S.playing }; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
