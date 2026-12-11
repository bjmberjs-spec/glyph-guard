/* Glyphkeep — 3D board under the 2D interface (three.js r128). Own low-poly models built in code.
   Tilted orthographic camera keeps the 11x11 board 1:1 with the 2D layout (taps, panel and text stay 2D). */
(function () {
  'use strict';
  const T = window.THREE; if (!T) { window.Board3D = null; return; }
  const A = 55 * Math.PI / 180, SA = Math.sin(A), CA = Math.cos(A);
  const gx = (sx) => sx, gz = (sy) => sy / SA;
  let R = null, scene, cam, sun, hemi, grp, act, W = 0, H = 0, Q = 2, gfx = 'auto', built = '';
  const store = { get(k, d) { try { const v = localStorage.getItem('glyphkeep3d_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('glyphkeep3d_' + k, JSON.stringify(v)); } catch (e) {} } };
  function guessQ() { const hc = navigator.hardwareConcurrency || 4, dm = navigator.deviceMemory || 4, mob = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); if (hc <= 4 || dm <= 2) return 0; if (mob && (hc <= 6 || dm <= 4)) return 1; return 2; }
  const G = { box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 12), cone: new T.ConeGeometry(1, 1, 10), sph: new T.SphereGeometry(1, 14, 10), ico: new T.IcosahedronGeometry(1, 0), oct: new T.OctahedronGeometry(1, 0), hemi: new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), tor: new T.TorusGeometry(1, 0.14, 8, 20), arc: new T.TorusGeometry(1, 0.08, 6, 14, Math.PI * 0.8), oct6: new T.CylinderGeometry(1, 1, 1, 6) };
  let grad = null; function gradTex() { if (grad) return grad; grad = new T.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1, T.RGBAFormat); grad.minFilter = grad.magFilter = T.NearestFilter; grad.needsUpdate = true; return grad; }
  const tm = {}; const toon = (c) => tm[c] || (tm[c] = new T.MeshToonMaterial({ color: c, gradientMap: gradTex() }));
  const lm = {}; const lam = (c) => lm[c] || (lm[c] = new T.MeshLambertMaterial({ color: c }));
  const bm = {}; const glow = (c) => bm[c] || (bm[c] = new T.MeshBasicMaterial({ color: c }));
  const INK = new T.MeshBasicMaterial({ color: 0x1c1c28, side: T.BackSide });
  const WHITE = glow(0xffffff), BLACK = glow(0x1c1c28);
  const C = (h) => new T.Color(h).getHex();
  function P(g, geo, mat, x, y, z, sx, sy, sz, rx, ry, rz, outline) {
    const mm = typeof mat === 'number' ? toon(mat) : mat; const o = new T.Mesh(geo, mm);
    o.position.set(x, y, z); o.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = Q > 0; o.receiveShadow = true; g.add(o);
    if (outline && Q >= 1) { const h = new T.Mesh(geo, INK); h.scale.setScalar(1.08); o.add(h); }
    return o;
  }
  function m(geo, mat, x, y, z, sx, sy, sz) { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = Q > 0; o.receiveShadow = true; grp.add(o); return o; }
  function init(canvas) {
    gfx = store.get('gfx', 'auto'); Q = gfx === 'auto' ? guessQ() : Math.max(0, ['low', 'med', 'high'].indexOf(gfx));
    try { R = new T.WebGLRenderer({ canvas, antialias: Q >= 1, alpha: true }); } catch (e) { R = null; return false; }
    if (!R.getContext()) { R = null; return false; }
    R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    scene = new T.Scene(); cam = new T.OrthographicCamera(0, 100, 0, -100, 1, 20000);
    hemi = new T.HemisphereLight(0xffffff, 0x4a5a4a, 0.7); scene.add(hemi);
    sun = new T.DirectionalLight(0xfff3dd, 0.55); scene.add(sun, sun.target);
    grp = new T.Group(); act = new T.Group(); scene.add(grp, act);
    return true;
  }
  function setQ(v) { gfx = v; store.set('gfx', v); Q = v === 'auto' ? guessQ() : Math.max(0, ['low', 'med', 'high'].indexOf(v)); built = ''; fpsM.done = false; fpsM.n = 0; fpsM.sum = 0; clearActors(); }
  let gid = 0; const ids = new WeakMap(); const idOf = (o) => { if (!ids.has(o)) ids.set(o, ++gid); return ids.get(o); };
  // ---------- board ----------
  function build(o) {
    const { L, Gm, N, th, w, h, dpr } = o; W = w; H = h;
    R.setPixelRatio([1, Math.min(dpr, 1.5), Math.min(dpr, 2)][Q]); R.setSize(W, H, false);
    cam.left = 0; cam.right = W; cam.top = 0; cam.bottom = -H; const D = 6000; cam.position.set(0, D * SA, D * CA); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    while (grp.children.length) grp.remove(grp.children[0]);
    const { bx, by, B } = L, Tt = L.T, wi = Gm.wi;
    // ground around the board (darker), board slab
    m(G.box, lam(C(th.edge)), gx(bx + B / 2), -Tt * 0.2, gz(by + B / 2), B + 10, Tt * 0.3, gz(B + 10));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const path = Gm.path.tiles.has(x + ',' + y), col = C(path ? ((x + y) % 2 ? th.p1 : th.p2) : ((x + y) % 2 ? th.g1 : th.g2));
      const hgt = path ? Tt * 0.04 : Tt * 0.14;
      const t = m(G.box, lam(col), gx(bx + (x + 0.5) * Tt), hgt / 2 - Tt * 0.06, gz(by + (y + 0.5) * Tt), Tt - (path ? 0 : 1.5), hgt, gz(Tt - (path ? 0 : 1.5)));
      t.castShadow = false;
    }
    // decorations
    for (const d of Gm.deco) {
      const x = gx(bx + d.x * Tt), z = gz(by + d.y * Tt), s = Tt * 0.22 * d.s, base = Tt * 0.08;
      if (d.k === 0) { // tree / bush by world
        const col = wi === 3 ? 0xe9f3f9 : wi === 5 ? 0xffffff : wi === 4 ? 0x3a3256 : wi === 1 ? 0x6a8a3a : 0x2f8a3a;
        if (wi === 5) { for (const [ox, r] of [[0, 1], [0.7, 0.8], [-0.7, 0.75]]) m(G.sph, lam(col), x + ox * s, base + s * 0.6, z, s * r, s * r * 0.7, s * r * 0.7); }
        else { m(G.cyl, lam(0x8a5a33), x, base + s * 0.5, z, s * 0.18, s, s * 0.18); if (wi === 3 || wi === 2) for (let j = 0; j < 3; j++) m(G.cone, lam(col), x, base + s * (1.1 + j * 0.45), z, s * (0.7 - j * 0.16), s * 0.75, s * (0.7 - j * 0.16)); else m(G.ico, lam(col), x, base + s * 1.4, z, s * 0.75, s * 0.68, s * 0.75); }
      } else if (d.k === 1) m(G.ico, lam(wi === 3 ? 0xdde8f0 : 0x9a9ca6), x, base + s * 0.25, z, s * 0.8, s * 0.5, s * 0.65);
      else { const cols = [0xff8fb3, 0xffd25a, 0xffffff]; for (let i = 0; i < 3; i++) m(G.sph, lam(cols[(Math.floor(d.x * 7) + i) % 3]), x + Math.cos(i * 2.1) * s * 0.5, base + s * 0.15, z + Math.sin(i * 2.1) * s * 0.5, s * 0.22, s * 0.16, s * 0.22).castShadow = false; }
    }
    // lights
    hemi.intensity = wi === 4 ? 0.45 : 0.62; sun.intensity = wi === 4 ? 0.32 : 0.52; sun.castShadow = Q > 0;
    const ms = [512, 1024, 2048][Q]; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    const cx = gx(bx + B / 2), cz = gz(by + B / 2), span = Math.max(B, gz(B)) * 0.9;
    sun.position.set(cx - span * 0.5, span * 1.3, cz - span * 0.7); sun.target.position.set(cx, 0, cz);
    const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = span * 5; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0006;
  }
  // ---------- towers ----------
  function tower(type, d) {
    const g = new T.Group(), top = new T.Group(); g.add(top); const a = { g, top, kind: 'tower', type };
    const col = C(d.col), dk = C(d.dark);
    P(g, G.oct6, 0x878c99, 0, 0.1, 0, 0.36, 0.2, 0.36, 0, 0, 0, true); P(g, G.oct6, 0x6b6f7a, 0, 0.02, 0, 0.4, 0.06, 0.4);
    a.pips = []; for (let i = 0; i < 3; i++) a.pips.push(P(g, G.sph, glow(0xffd25a), -0.16 + i * 0.16, 0.14, 0.33, 0.05));
    top.position.y = 0.22; const sh = d.shape || type;
    a.aim = new T.Group(); top.add(a.aim); // rotates toward the target
    switch (sh) {
      case 'bolt': P(a.aim, G.cone, col, 0.06, 0.25, 0, 0.13, 0.42, 0.13, 0, 0, -Math.PI / 2, true); P(top, G.cyl, dk, 0, 0.1, 0, 0.12, 0.2); break;
      case 'cannon': P(top, G.sph, col, 0, 0.18, 0, 0.22, 0.2, 0.22, 0, 0, 0, true); P(a.aim, G.cyl, dk, 0.22, 0.2, 0, 0.08, 0.3, 0.08, 0, 0, Math.PI / 2, true); break;
      case 'frost': { const s = P(top, G.oct, col, 0, 0.3, 0, 0.18, 0.28, 0.18, 0, 0, 0, true); a.spin = s; for (let i = 0; i < 6; i++) P(s, G.box, col, Math.cos(i * 1.047) * 1.3, 0, Math.sin(i * 1.047) * 1.3, 0.25, 0.15, 0.6, 0, -i * 1.047, 0); break; }
      case 'beam': a.spin = P(top, G.oct, col, 0, 0.36, 0, 0.17, 0.34, 0.17, 0, 0, 0, true); break;
      case 'totem': P(top, G.box, col, 0, 0.22, 0, 0.24, 0.44, 0.24, 0, 0, 0, true); for (const s of [-1, 1]) P(top, G.cone, dk, s * 0.2, 0.3, 0, 0.06, 0.2, 0.06, 0, 0, -s * 1.2); break;
      case 'twin': for (const s of [-1, 1]) P(a.aim, G.cone, col, 0.06, 0.22, s * 0.12, 0.09, 0.36, 0.09, 0, 0, -Math.PI / 2, true); break;
      case 'coil': for (let k = 0; k < 4; k++) P(top, G.tor, dk, 0, 0.08 + k * 0.09, 0, 0.16, 0.16, 0.16, Math.PI / 2); a.spin = P(top, G.sph, glow(col), 0, 0.46, 0, 0.1); break;
      case 'well': P(top, G.cyl, 0x8a8f9a, 0, 0.06, 0, 0.26, 0.14, 0.26, 0, 0, 0, true); for (let k = 0; k < 4; k++) P(top, G.cyl, col, Math.cos(k * 1.6) * 0.1, 0.18 + k * 0.03, Math.sin(k * 1.6) * 0.1, 0.08, 0.03, 0.08); a.spin = P(top, G.cyl, glow(0xffe680), 0, 0.36, 0, 0.09, 0.02, 0.09, Math.PI / 2); break;
      case 'orb': case 'bubble': a.spin = P(top, G.sph, sh === 'bubble' ? new T.MeshPhongMaterial({ color: col, transparent: true, opacity: 0.7, shininess: 100 }) : col, 0, 0.3, 0, 0.21, 0.21, 0.21, 0, 0, 0, sh !== 'bubble'); P(top, G.cyl, dk, 0, 0.06, 0, 0.1, 0.12); break;
      case 'mortar': P(top, G.sph, dk, 0, 0.1, 0, 0.18, 0.14, 0.18); P(a.aim, G.cyl, col, 0.12, 0.22, 0, 0.1, 0.3, 0.1, 0, 0, -0.9, true); break;
      case 'fan': P(top, G.cyl, dk, 0, 0.14, 0, 0.04, 0.28); { const f = new T.Group(); f.position.y = 0.34; f.rotation.x = -1.0; top.add(f); a.fan = f; for (let k = 0; k < 3; k++) P(f, G.sph, col, Math.cos(k * 2.09) * 0.13, Math.sin(k * 2.09) * 0.13, 0, 0.13, 0.06, 0.02, 0, 0, k * 2.09); } break;
      case 'eye': P(top, G.sph, 0xffffff, 0, 0.28, 0, 0.2, 0.16, 0.2, 0, 0, 0, true); P(a.aim, G.sph, col, 0.14, 0.3, 0, 0.09, 0.09, 0.09); P(a.aim, G.sph, BLACK, 0.2, 0.3, 0, 0.045); break;
      case 'spire': case 'prism': a.spin = P(top, G.oct, col, 0, 0.36, 0, 0.13, 0.4, 0.13, 0, 0, 0, true); if (sh === 'prism') for (const s of [-1, 1]) P(top, G.oct, dk, s * 0.2, 0.24, 0, 0.06, 0.13, 0.06); break;
      case 'mirror': P(top, G.cyl, dk, 0, 0.14, 0, 0.04, 0.28); { const mm = P(a.aim, G.cyl, col, 0.02, 0.36, 0, 0.2, 0.04, 0.2, 0, 0, Math.PI / 2, true); P(a.aim, G.cyl, glow(0xfff6c0), 0.05, 0.36, 0, 0.13, 0.02, 0.13, 0, 0, Math.PI / 2); } break;
      case 'meteor': case 'dragon': P(top, G.ico, col, 0, 0.28, 0, 0.2, 0.2, 0.2, 0, 0, 0, true); { const orb = new T.Group(); orb.position.y = 0.28; top.add(orb); a.orbit = orb; for (let k = 0; k < 5; k++) P(orb, G.sph, glow(dk), Math.cos(k * 1.26) * 0.27, 0, Math.sin(k * 1.26) * 0.27, 0.045); } if (sh === 'dragon') for (const s of [-1, 1]) P(top, G.cone, 0xffe8a0, s * 0.1, 0.48, 0, 0.04, 0.12, 0.04, 0, 0, -s * 0.4); break;
      case 'brazier': P(top, G.cyl, dk, 0, 0.1, 0, 0.24, 0.12, 0.24, 0, 0, 0, true); a.flame = new T.Group(); a.flame.position.y = 0.18; top.add(a.flame); P(a.flame, G.cone, glow(col), 0, 0.14, 0, 0.16, 0.3, 0.16); P(a.flame, G.cone, glow(0xffe680), 0, 0.1, 0.03, 0.09, 0.18, 0.09); break;
      case 'drum': P(top, G.cyl, col, 0, 0.16, 0, 0.24, 0.26, 0.24, 0, 0, 0, true); a.skin = P(top, G.cyl, 0xf4ecff, 0, 0.3, 0, 0.23, 0.02, 0.23); break;
      case 'star': { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1; i ? s.lineTo(Math.cos(an) * r, -Math.sin(an) * r) : s.moveTo(Math.cos(an) * r, -Math.sin(an) * r); } const geo = new T.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false }); geo.center(); a.spin = P(top, geo, col, 0, 0.36, 0, 0.24, 0.24, 0.24, 0, 0, 0, true); P(top, G.cyl, dk, 0, 0.08, 0, 0.05, 0.16); break; }
      case 'bow': P(top, G.cyl, dk, 0, 0.12, 0, 0.05, 0.24); P(a.aim, G.arc, col, 0, 0.32, 0, 0.24, 0.24, 0.24, Math.PI / 2, 0, -Math.PI * 0.4, true); P(a.aim, G.cyl, 0xffffff, 0.06, 0.32, 0, 0.012, 0.4, 0.012, 0, 0, Math.PI / 2); break;
      default: P(top, G.sph, col, 0, 0.26, 0, 0.18, 0.18, 0.18, 0, 0, 0, true);
    }
    a.over = P(g, G.sph, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }), 0, 0.4, 0, 0.45); a.over.castShadow = false;
    return a;
  }
  // ---------- monsters ----------
  function monster(e) {
    const g = new T.Group(), body = new T.Group(); g.add(body); const a = { g, body, kind: 'mon' };
    const d = e.d, col = C(d.col), ty = e.type;
    a.mat = new T.MeshPhongMaterial({ color: col, shininess: 50, transparent: ty === 'ghost' || !!d.blink, opacity: ty === 'ghost' ? 0.75 : 1 }); a.col = new T.Color(col);
    if (ty === 'brute' || ty === 'boss' || ty === 'tank') { P(body, G.box, a.mat, 0, 0.5, 0, 1.7, 1.5, 1.5, 0, 0, 0, true); }
    else if (ty === 'runner') P(body, G.sph, a.mat, 0, 0.45, 0, 1.15, 0.85, 1.0, 0, 0, 0, true);
    else if (ty === 'ghost' || ty === 'phantom') { P(body, G.sph, a.mat, 0, 0.7, 0, 1, 1, 1); P(body, G.cone, a.mat, 0, 0.1, 0, 1, 0.9, 1, Math.PI); }
    else P(body, G.sph, a.mat, 0, 0.6, 0, 1, 0.95, 1, 0, 0, 0, true);
    for (const s of [-1, 1]) { const ew = P(body, G.sph, WHITE, s * 0.36, 0.85, 0.75, 0.28, 0.3, 0.16); P(ew, G.sph, BLACK, 0, -0.1, 0.8, 0.55, 0.55, 0.4); }
    if (ty === 'tank') for (let k = -1; k <= 1; k++) P(body, G.hemi, 0x6a6a7a, k * 0.55, 1.25, 0, 0.3, 0.2, 0.3);
    if (d.heal) { P(body, G.box, WHITE, 0, 0.45, 0.98, 0.18, 0.5, 0.05); P(body, G.box, WHITE, 0, 0.45, 0.98, 0.5, 0.18, 0.05); }
    if (d.fly) { a.wings = []; for (const s of [-1, 1]) a.wings.push(P(body, G.sph, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }), s * 1.05, 0.8, -0.1, 0.7, 0.12, 0.4)); }
    if (ty === 'boss') { for (let i = 0; i < 5; i++) P(body, G.cone, 0xffd25a, -0.6 + i * 0.3, 1.45, 0, 0.12, 0.4, 0.12, 0, 0, 0, true); P(body, G.box, 0xffd25a, 0, 1.28, 0, 1.4, 0.12, 0.6); }
    if (d.split) P(body, G.box, 0x7a2800, 0, 0.6, 0.98, 0.05, 1.0, 0.02);
    a.shield = P(body, G.sph, new T.MeshPhongMaterial({ color: 0x96d2ff, transparent: true, opacity: 0.3, shininess: 120, depthWrite: false }), 0, 0.6, 0, 1.45); a.shield.castShadow = false;
    return a;
  }
  const AM = new Map();
  function clearActors() { for (const [k, a] of AM) { act.remove(a.g); if (a.mat) a.mat.dispose(); } AM.clear(); }
  let lastQ = -1;
  const fpsM = { n: 0, sum: 0, last: 0, done: false };
  function autoTune() {
    if (gfx !== 'auto' || fpsM.done) return; const now = performance.now();
    if (fpsM.last) { const dt = now - fpsM.last; if (dt < 250) { fpsM.sum += dt; fpsM.n++; } }
    fpsM.last = now;
    if (fpsM.n >= 150) { const avg = fpsM.sum / fpsM.n; if (avg > 22 && Q > 0) { Q--; built = ''; clearActors(); fpsM.n = 0; fpsM.sum = 0; } else fpsM.done = true; }
  }
  function frame(o) {
    if (!R) return false;
    autoTune(); if (lastQ !== Q) { lastQ = Q; clearActors(); }
    const { L, Gm, TT, enemies, t } = o, Tt = L.T;
    const key = [o.w, o.h, L.bx, L.by, Tt, idOf(Gm), Q].join(':');
    if (key !== built) { built = key; build(o); clearActors(); }
    const seen = new Set();
    // crystal base + portal (persist as actors keyed by Gm)
    let base = AM.get(Gm);
    if (!base) { base = { g: new T.Group(), kind: 'base' }; const cr = P(base.g, G.oct, new T.MeshLambertMaterial({ color: 0x7be0ff, emissive: 0x1d6c88, emissiveIntensity: 0.6 }), 0, 0.6, 0, 0.26, 0.45, 0.26, 0, 0, 0, true); base.cr = cr; P(base.g, G.oct6, 0x878c99, 0, 0.06, 0, 0.36, 0.12, 0.36, 0, 0, 0, true); const portal = new T.Group(); P(portal, G.tor, glow(0xc98bff), 0, 0.35, 0, 0.3, 0.3, 0.3); P(portal, G.cyl, new T.MeshBasicMaterial({ color: 0x5b2a8f, transparent: true, opacity: 0.6 }), 0, 0.35, 0, 0.28, 0.02, 0.28, Math.PI / 2); base.portal = portal; act.add(base.g, portal); AM.set(Gm, base); base.g.scale.setScalar(Tt); portal.scale.setScalar(Tt); }
    seen.add(Gm);
    { const pts = Gm.path.pts, end = pts[pts.length - 1], st = pts[0], cl = (v) => Math.max(0.5, Math.min(o.N - 0.5, v)), cl3 = (v) => Math.max(0.3, Math.min(o.N - 0.3, v));
      base.g.position.set(gx(L.bx + cl(end.x) * Tt), 0, gz(L.by + cl(end.y) * Tt)); base.cr.position.y = 0.6 + Math.sin(t * 2) * 0.05; base.cr.rotation.y = t;
      base.portal.position.set(gx(L.bx + cl3(st.x) * Tt), 0, gz(L.by + cl3(st.y) * Tt)); base.portal.rotation.y = 0; base.portal.children[0].scale.setScalar(0.3 + Math.sin(t * 4) * 0.04); }
    for (const tw of Gm.towers) {
      seen.add(tw); let a = AM.get(tw);
      if (!a) { a = tower(tw.type, TT[tw.type]); AM.set(tw, a); act.add(a.g); }
      a.g.scale.setScalar(Tt * 1.15); a.g.position.set(gx(L.bx + (tw.x + 0.5) * Tt), Tt * 0.08, gz(L.by + (tw.y + 0.5) * Tt));
      a.pips.forEach((p, i) => p.visible = i < tw.lv);
      a.aim.rotation.y = -(tw.ang || 0); a.aim.position.x = -(tw.anim || 0) * 0.05;
      if (a.spin) a.spin.rotation.y = t * 1.5;
      if (a.fan) a.fan.rotation.z = t * 8; if (a.orbit) a.orbit.rotation.y = t * 2;
      if (a.flame) a.flame.scale.y = 1 + Math.sin(t * 12) * 0.12;
      if (a.skin) a.skin.scale.y = 0.02 * (1 + (tw.anim || 0) * 3);
      a.over.visible = tw.over > 0; if (tw.over > 0) a.over.material.opacity = 0.2 + Math.sin(t * 16) * 0.1;
      a.top.scale.setScalar(1 + (tw.lv - 1) * 0.08);
    }
    for (const e of enemies) {
      if (e.dist <= -0.1 || e.dead) continue;
      seen.add(e); let a = AM.get(e);
      if (!a) { a = monster(e); AM.set(e, a); act.add(a.g); }
      const r = e.d.r * Tt, b = Math.sin(e.wob) * 0.08;
      a.g.scale.setScalar(r); a.g.position.set(gx(L.bx + e.x * Tt), (e.d.fly ? r * 1.2 : 0) + Tt * 0.02, gz(L.by + e.y * Tt) + r * 0.6);
      a.body.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5);
      a.mat.color.copy(e.flash > 0 ? new T.Color(0xffffff) : e.poisonT > 0 ? new T.Color(0xb8f07a) : e.slow > 0 ? new T.Color(0xa8e6ff) : a.col);
      if (a.mat.transparent) a.mat.opacity = e.type === 'ghost' ? 0.75 : e.d.blink && !e.vis ? 0.18 : 1;
      if (a.wings) a.wings.forEach((w, i) => w.rotation.z = (i ? -1 : 1) * Math.sin(e.wob * 2) * 0.6);
      a.shield.visible = e.sh > 0;
      // face the walking direction a little
      if (a.px != null) { const dx = e.x - a.px, dy = e.y - a.py; if (Math.abs(dx) + Math.abs(dy) > 1e-4) a.body.rotation.y = Math.atan2(dx, dy) * 0.35; }
      a.px = e.x; a.py = e.y;
    }
    for (const [k, a] of AM) if (!seen.has(k)) { act.remove(a.g); if (a.portal) act.remove(a.portal); if (a.mat) a.mat.dispose(); AM.delete(k); }
    R.render(scene, cam);
    return true;
  }
  function blank() { if (R) { R.clear(); } }
  window.Board3D = { init, frame, setQ, blank, get q() { return Q; }, get gfx() { return gfx; }, get ok() { return !!R; } };
})();
