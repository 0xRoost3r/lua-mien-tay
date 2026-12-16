/* ============================================================
   LÚA MIỀN TÂY — world.js
   Three.js scene, isometric ortho camera, golden-hour lighting,
   textures, terrain, canal & paddy water, instanced rice field,
   floating labels and all ambient animation.
   ============================================================ */
'use strict';

let renderer, scene, camera, sun, hemi, fillLight, shedLamp, traderLamp;
let FX = null, rainSystem = null;
let viewHalfH = 19.2, viewHalfW = 29.4;
/* Camera zoom limits (orthographic zoom factor) */
const CAM_MIN = 0.8, CAM_MAX = 3.2, CAM_FOLLOW_ZOOM = 1.12;
/* World-space labels grow a little on tall / narrow viewports, but shrink (partially) as the camera zooms in
   so they stay compact and never hide the enlarged characters/equipment. */
function labelScaleFactor() {
  const zz = (typeof camera !== 'undefined' && camera) ? clamp(Math.pow(Math.max(1, camera.zoom), -0.65), 0.4, 1) : 1;
  return clamp(viewHalfH / 19.2, 1.0, 1.35) * zz;
}
const TEX = {};

const world = {
  nightMats: [], sway: [], clouds: [], cloudMat: null,
  water: {}, field: {}, labels: {}, models: {},
  pumpHoseGroup: null, fieldGroup: null, decorGroup: null
};

/* ============================================================
   Material & mesh helpers
   ============================================================ */
const _matCache = new Map();
function M(color, opts = {}) {
  const key = [color, opts.roughness ?? 0.85, opts.metalness ?? 0, opts.flat === false ? 0 : 1,
    opts.transparent ? 1 : 0, opts.opacity ?? 1, opts.emissive || '', opts.emissiveIntensity ?? 0,
    opts.side ?? 0, opts.depthWrite === false ? 0 : 1].join('|');
  if (_matCache.has(key)) return _matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color, roughness: opts.roughness ?? 0.85, metalness: opts.metalness ?? 0,
    flatShading: opts.flat !== false, transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide, depthWrite: opts.depthWrite !== false
  });
  if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity ?? 1; }
  _matCache.set(key, m);
  return m;
}
function mapMat(tex, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex, roughness: opts.roughness ?? 0.9, metalness: opts.metalness ?? 0,
    flatShading: false, transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide
  });
  if (opts.color) m.color.set(opts.color);
  return m;
}
function _mat(material) { return (typeof material === 'string' ? M(material) : material); }

function addBox(parent, w, h, d, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), _mat(material));
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast !== false; m.receiveShadow = opts.receive !== false;
  parent.add(m); return m;
}
function addCyl(parent, rTop, rBot, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, opts.seg ?? 10), _mat(material));
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast !== false; m.receiveShadow = opts.receive !== false;
  parent.add(m); return m;
}
function addSphere(parent, r, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, opts.seg ?? 8, opts.seg2 ?? Math.max(4, Math.floor((opts.seg ?? 8) * 0.7))), _mat(material));
  m.position.set(x, y, z);
  if (opts.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast !== false; m.receiveShadow = opts.receive !== false;
  parent.add(m); return m;
}
function addCone(parent, r, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, opts.seg ?? 8), _mat(material));
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast !== false; m.receiveShadow = opts.receive !== false;
  parent.add(m); return m;
}
function addPlane(parent, w, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), _mat(material));
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast === true; m.receiveShadow = opts.receive === true;
  parent.add(m); return m;
}
function addTorus(parent, R, tube, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, opts.seg ?? 8, opts.tubular ?? 18), _mat(material));
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast !== false; m.receiveShadow = opts.receive !== false;
  parent.add(m); return m;
}

/* Merge every mesh under `root` into one mesh per material (relative to root).
   Dramatically cuts draw calls for static decor & buildings. skipFn(mesh) can keep subtrees separate. */
function mergeMeshGroup(root, skipFn = null) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const toRemove = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (skipFn && skipFn(o)) return;
    const mat = o.material;
    if (Array.isArray(mat)) return;
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
    const key = mat.uuid + '|' + (o.castShadow ? 1 : 0) + '|' + (o.receiveShadow ? 1 : 0);
    if (!buckets.has(key)) buckets.set(key, { mat, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(rel);
    buckets.get(key).geos.push(g);
    toRemove.push(o);
  });
  for (const b of buckets.values()) {
    let total = 0;
    for (const g of b.geos) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let off = 0;
    for (const g of b.geos) {
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      pos.set(p.array, off * 3);
      if (n) nor.set(n.array, off * 3);
      if (u) uv.set(u.array, off * 2);
      off += p.count;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.receive;
    root.add(mesh);
  }
  for (const o of toRemove) { if (o.parent) o.parent.remove(o); }
  // remove now-empty helper groups
  const empties = [];
  root.traverse((o) => { if (o !== root && o.isGroup && o.children.length === 0) empties.push(o); });
  for (const e of empties) { if (e.parent) e.parent.remove(e); }
}
function _hasNoBakeAncestor(o, root) {
  let p = o;
  while (p && p !== root) {
    if (p.userData && p.userData.noBake) return true;
    p = p.parent;
  }
  return false;
}

/* ============================================================
   Canvas-generated textures (zero external assets)
   ============================================================ */
function makeCanvasTex(w, h, draw, repX = 1, repY = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.anisotropy = 4;
  return t;
}
function _rnd(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function _roundRect2(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
}

function initTextures() {
  // Thatch roof
  TEX.thatch = makeCanvasTex(128, 128, (g, w, h) => {
    const r = _rnd(11);
    g.fillStyle = '#c6984a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 9) {
      g.fillStyle = y % 18 === 0 ? 'rgba(90,60,20,.16)' : 'rgba(255,225,150,.10)';
      g.fillRect(0, y, w, 4);
    }
    const cols = ['#a87a34', '#e0b86a', '#8e6426', '#d2a856', '#76521e'];
    for (let i = 0; i < 360; i++) {
      g.strokeStyle = cols[Math.floor(r() * cols.length)];
      g.globalAlpha = 0.35 + r() * 0.4;
      g.lineWidth = 1 + r() * 1.6;
      const x = r() * w, y = r() * h, l = 6 + r() * 14;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + l); g.stroke();
    }
    g.globalAlpha = 1;
  }, 2.4, 2.0);

  // Terracotta roof tiles
  TEX.roofTile = makeCanvasTex(128, 128, (g, w, h) => {
    const r = _rnd(23);
    g.fillStyle = '#b24f2e'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      g.fillStyle = 'rgba(70,25,10,.28)'; g.fillRect(0, y + 13, w, 3);
      for (let x = 0; x < w; x += 16) {
        const shade = 0.86 + r() * 0.26;
        g.fillStyle = `rgba(${Math.round(200 * shade)},${Math.round(92 * shade)},${Math.round(54 * shade)},.55)`;
        g.beginPath();
        g.moveTo(x + 1, y + 1); g.lineTo(x + 15, y + 1); g.lineTo(x + 15, y + 10);
        g.quadraticCurveTo(x + 8, y + 17, x + 1, y + 10); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(60,20,8,.35)'; g.lineWidth = 1; g.stroke();
      }
    }
  }, 2.2, 2.2);

  // Wooden planks
  TEX.wood = makeCanvasTex(128, 128, (g, w, h) => {
    const r = _rnd(31);
    g.fillStyle = '#8c5c35'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = 'rgba(50,28,12,.35)'; g.fillRect(x, 0, 2.5, h);
      g.fillStyle = x % 64 === 0 ? 'rgba(255,205,140,.08)' : 'rgba(40,20,8,.08)'; g.fillRect(x + 2.5, 0, 29.5, h);
    }
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = r() > 0.5 ? 'rgba(60,34,15,.25)' : 'rgba(210,155,95,.2)';
      g.lineWidth = 1;
      const x = Math.floor(r() * 4) * 32 + 5 + r() * 24, y = r() * h, l = 8 + r() * 26;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 2, y + l * 0.3, x - 2, y + l * 0.7, x + 1, y + l); g.stroke();
    }
  }, 1.6, 1.6);

  // Striped market awning
  TEX.awning = makeCanvasTex(128, 128, (g, w, h) => {
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = '#bb3a2b'; g.fillRect(x, 0, 16, h);
      g.fillStyle = '#f6e7c8'; g.fillRect(x + 16, 0, 16, h);
      g.fillStyle = 'rgba(40,15,8,.16)'; g.fillRect(x + 13, 0, 3, h); g.fillRect(x + 29, 0, 3, h);
    }
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(40,20,8,.18)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, 2.2, 1.6);

  // Water normal-ish ripple map (pastel bump pattern, used as normalMap)
  TEX.waterNormal = makeCanvasTex(128, 128, (g, w, h) => {
    const r = _rnd(57);
    g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = r() * w, y = r() * h, rad = 4 + r() * 16;
      const up = r() > 0.5;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, up ? 'rgba(220,220,255,.34)' : 'rgba(40,40,210,.30)');
      gr.addColorStop(1, 'rgba(128,128,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(x, y, rad * 1.7, rad * 0.65, (r() - 0.5) * 1.2, 0, Math.PI * 2); g.fill();
    }
  }, 1, 1);

  // D12 engine label
  TEX.d12 = makeCanvasTex(256, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2f6a8c'); gr.addColorStop(1, '#1d4763');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e7d9a8'; g.lineWidth = 6; _roundRect2(g, 8, 8, w - 16, h - 16, 16); g.stroke();
    g.fillStyle = '#fff3d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 68px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('D12', w / 2, 52);
    g.font = '800 19px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillStyle = '#ffd987'; g.fillText('DIESEL · THỦY LỰC', w / 2, 101);
  });

  // Notice board
  TEX.notice = makeCanvasTex(384, 240, (g, w, h) => {
    g.fillStyle = '#e8c98f'; g.fillRect(0, 0, w, h);
    const r = _rnd(71);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,74,32,${0.03 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 30 + r() * 80, 2 + r() * 4); }
    g.strokeStyle = '#7a532d'; g.lineWidth = 9; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = '#5a3418'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 38px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('BẢNG TIN', w / 2, 46);
    g.fillStyle = '#b33a25'; g.fillRect(52, 72, w - 104, 5);
    g.fillStyle = '#3f2915'; g.font = '900 39px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('THUÊ CÔNG', w / 2, 116);
    g.fillStyle = '#1f5c3c'; g.font = '900 35px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('XỊT THUỐC', w / 2, 158);
    g.fillStyle = '#6d4a25'; g.font = '800 22px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('Chú Tư · Anh Ba · Drone', w / 2, 192);
    g.fillStyle = '#b33a25'; g.font = '900 21px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('Nhấn [E] để xem bảng giá', w / 2, 220);
  });

  // Seed sign
  TEX.seedSign = makeCanvasTex(384, 144, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#7b4d27'); gr.addColorStop(1, '#5a3518');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e6bf76'; g.lineWidth = 7; g.strokeRect(7, 7, w - 14, h - 14);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffe2a0'; g.font = '900 48px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('GIỐNG LÚA', w / 2, 55);
    g.fillStyle = '#f0d5a2'; g.font = '800 25px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('OM18 · Đài Thơm 8 · ST25', w / 2, 105);
  });

  // Shed sign
  TEX.shedSign = makeCanvasTex(384, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#356551'); gr.addColorStop(1, '#234538');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#dcb36c'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffe6ac'; g.font = '900 44px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('KHO VẬT TƯ', w / 2, h / 2 + 2);
  });

  // Trader sign
  TEX.traderSign = makeCanvasTex(384, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#8f2f22'); gr.addColorStop(1, '#651c15');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f0c36c'; g.lineWidth = 7; g.strokeRect(7, 7, w - 14, h - 14);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffe8ae'; g.font = '900 43px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('THƯƠNG LÁI LÚA', w / 2, 48);
    g.fillStyle = '#f1cf9b'; g.font = '800 22px "Avenir Next","Segoe UI",Arial,sans-serif';
    g.fillText('THU MUA TẬN RUỘNG · GIÁ CAO', w / 2, 92);
  });
}

/* ============================================================
   Renderer / camera / lights
   ============================================================ */
function initRenderer() {
  const canvas = document.getElementById('game-canvas');
  // Performance: no MSAA (the capped pixel-ratio scaling keeps edges clean), default GPU choice (integrated GPU
  // on dual-GPU Macs → much less heat/battery drain), shadow map rendered on demand (~10 Hz) instead of every frame.
  world.perfScale = 1;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'default', stencil: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PERF.pixelRatioCap));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf2d29c);
  scene.fog = new THREE.Fog(0xf2d29c, 44, 92);

  camera = new THREE.OrthographicCamera(-viewHalfW, viewHalfW, viewHalfH, -viewHalfH, 0.1, 220);
  camera.position.set(22, 22, 22);
  camera.lookAt(0, 0, 0);
  camera.zoom = 1;
  camera.updateProjectionMatrix();

  // Lighting — warm golden-hour Mekong Delta sun
  hemi = new THREE.HemisphereLight(0xfff1d6, 0x4b5b3a, 0.82);
  scene.add(hemi);

  sun = new THREE.DirectionalLight(0xffdfae, 2.25);
  sun.position.set(18, 26, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(PERF.shadowSize, PERF.shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 95;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.045;
  scene.add(sun);
  scene.add(sun.target);

  fillLight = new THREE.DirectionalLight(0x9fc2ff, 0.34);
  fillLight.position.set(-14, 10, -9);
  scene.add(fillLight);

  shedLamp = new THREE.PointLight(0xffc46b, 0.0, 10, 1.7);
  shedLamp.position.set(POS.shed.x, 2.4, POS.shed.z + 0.7);
  scene.add(shedLamp);

  traderLamp = new THREE.PointLight(0xffbf66, 0.0, 7, 1.8);
  traderLamp.position.set(13.8, 2.2, -2.1);
  scene.add(traderLamp);
}

function applyCameraFrustum() {
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / h;
  const minH = 19.2, minW = w <= 860 ? 24.0 : 29.6;
  if (aspect >= minW / minH) { viewHalfH = minH; viewHalfW = minH * aspect; }
  else { viewHalfW = minW; viewHalfH = minW / aspect; }
  camera.left = -viewHalfW; camera.right = viewHalfW;
  camera.top = viewHalfH; camera.bottom = -viewHalfH;
  camera.updateProjectionMatrix();
}
function updatePxPerUnit() {
  if (!renderer || !camera) return;
  const dh = renderer.domElement.height || window.innerHeight;
  const v = dh / (2 * viewHalfH / camera.zoom);
  if (FX) FX.setPxPerUnit(v);
}
function _applyPerfPixelRatio() {
  if (!renderer) return;
  const cap = PERF.pixelRatioCap * (world.perfScale || 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  updatePxPerUnit();
}
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  _applyPerfPixelRatio();
  renderer.setSize(w, h, false);
  applyCameraFrustum();
  updatePxPerUnit();
}
function setZoom(z) {
  if (!world.cam) return;
  world.cam.zoomGoal = clamp(z, CAM_MIN, CAM_MAX);
  updateZoomUI();
}

/* ============================================================
   CAMERA SYSTEM — smooth zoom (0.8× → 3.2×), follow actor, pan
   The 45° isometric viewing angle never changes: the camera always sits at
   target + (22, 22, 22) and looks at target. At default (zoom 1, target 0,0,0)
   this is exactly position (22, 22, 22) → lookAt (0, 0, 0).
   ============================================================ */
function updateZoomUI() {
  const c = world.cam;
  if (!c) return;
  const lvl = document.getElementById('zoom-level');
  if (lvl) { const txt = c.zoomGoal.toFixed(1) + '×'; if (lvl.textContent !== txt) lvl.textContent = txt; }
  const fb = document.getElementById('btn-zoom-follow');
  if (fb) { fb.classList.toggle('on', c.follow); fb.setAttribute('aria-pressed', c.follow ? 'true' : 'false'); }
}
/* Pan limits: the main grid plus the rented expansion farmland east / north-east (x 20–65, z −57–10) */
const CAM_PAN = { minX: -16, maxX: 68, minZ: -61, maxZ: 16 };
function _clampCamGoal(c) {
  c.targetGoal.x = clamp(c.targetGoal.x, CAM_PAN.minX, CAM_PAN.maxX);
  c.targetGoal.z = clamp(c.targetGoal.z, CAM_PAN.minZ, CAM_PAN.maxZ);
  c.targetGoal.y = clamp(c.targetGoal.y, 0, 3);
}
function _camGroundAt(clientX, clientY) {
  const c = world.cam;
  if (!c || !renderer || !camera) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  c.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  c.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  c.raycaster.setFromCamera(c.ndc, camera);
  if (c.raycaster.ray.intersectPlane(c.plane, c.hit)) return { x: c.hit.x, z: c.hit.z };
  return null;
}
function zoomBy(factor, clientX, clientY) {
  const c = world.cam;
  if (!c) return;
  const old = c.zoomGoal;
  const ng = clamp(old * factor, CAM_MIN, CAM_MAX);
  if (Math.abs(ng - old) < 0.0005) { updateZoomUI(); return; }
  if (!c.follow && typeof clientX === 'number' && typeof clientY === 'number') {
    // Cursor-anchored zoom when follow is off: keep the world point under the mouse fixed on screen
    const p = _camGroundAt(clientX, clientY);
    if (p) {
      const k = ng / old;
      c.targetGoal.x = p.x - (p.x - c.targetGoal.x) / k;
      c.targetGoal.z = p.z - (p.z - c.targetGoal.z) / k;
      _clampCamGoal(c);
    }
  }
  c.zoomGoal = ng;
  updateZoomUI();
}
function setCameraFollow(on) {
  const c = world.cam;
  if (!c) return;
  c.follow = !!on;
  updateZoomUI();
}
function toggleCameraFollow() { if (world.cam) setCameraFollow(!world.cam.follow); }
function resetCamera() {
  const c = world.cam;
  if (!c) return;
  c.follow = true;
  c.zoomGoal = 1;
  updateZoomUI();
}
/* Quick camera jump to a rented expansion plot (from the option below the zoom bar).
   Turns follow off, glides the 45° isometric camera to the plot centre and zooms to a comfortable 1.25×. */
function focusPlotCamera(p, opts = {}) {
  const c = world.cam;
  if (!c || !p) return false;
  if (!p.rented) {
    if (!opts.silent && typeof toast === 'function') {
      toast(`🔒 <b>${p.name}</b> chưa được thuê — mở mẫu ruộng mới ở nút <b>🏞️ Mở rộng ruộng mới</b> trong bảng ruộng (cần hơn ${fmtMoney(PLOT_CONFIG.baseThreshold)} ₫).`, 'info', 3200);
    }
    return false;
  }
  const C = PLOT_CONFIG, W = C.cols * C.tile, D = C.rows * C.tile;
  c.follow = false;
  c.zoomGoal = clamp(Math.max(c.zoomGoal, 1.25), CAM_MIN, CAM_MAX);
  updateZoomUI();
  c.targetGoal.set(p.x0 + W / 2, 0.35, p.z0 + D / 2);
  _clampCamGoal(c);
  if (opts.instant) {
    c.zoom = c.zoomGoal; camera.zoom = c.zoom; camera.updateProjectionMatrix(); updatePxPerUnit();
    c.target.copy(c.targetGoal);
  }
  ui.lastContextKey = '';
  return true;
}
function panCameraByPixels(dxPx, dyPx) {
  const c = world.cam;
  if (!c) return;
  const ch = renderer.domElement.clientHeight || window.innerHeight;
  const pxu = ch / (2 * viewHalfH / camera.zoom);
  // Screen right = (+x,-z)/√2 ; screen up = (-x,-z)/√2  (drag content with the cursor)
  const dR = -dxPx / pxu, dU = dyPx / pxu;
  const wdx = (dR - dU) / Math.SQRT2;
  const wdz = (-dR - dU) / Math.SQRT2;
  c.targetGoal.x += wdx; c.targetGoal.z += wdz;
  _clampCamGoal(c);
  c.target.x = c.targetGoal.x; c.target.z = c.targetGoal.z;
  if (c.follow) { c.follow = false; updateZoomUI(); }
}
function updateCamera(realDt) {
  const c = world.cam;
  if (!c) return;
  // Smooth zoom
  const z = damp(c.zoom, c.zoomGoal, 12, realDt);
  const nz = Math.abs(z - c.zoomGoal) < 0.002 ? c.zoomGoal : z;
  if (nz !== c.zoom) {
    c.zoom = nz;
    camera.zoom = nz;
    camera.updateProjectionMatrix();
    updatePxPerUnit();
  }
  // Follow the controlled actor when zoomed in; glide back to the overview centre when zoomed out
  if (c.follow) {
    if (c.zoomGoal > CAM_FOLLOW_ZOOM) {
      const actor = player.mode === 'tiller' ? tiller : (player.mode === 'pump' ? pump : player);
      c.targetGoal.set(actor.x, 0.55, actor.z);
    } else {
      c.targetGoal.set(0, 0, 0);
    }
    _clampCamGoal(c);
  }
  const k = 1 - Math.exp(-7 * Math.max(realDt, 0.0001));
  c.target.x += (c.targetGoal.x - c.target.x) * k;
  c.target.y += (c.targetGoal.y - c.target.y) * k;
  c.target.z += (c.targetGoal.z - c.target.z) * k;
  camera.position.set(c.target.x + 22, c.target.y + 22, c.target.z + 22);
  camera.lookAt(c.target.x, c.target.y, c.target.z);
}

/* ============================================================
   TERRAIN
   ============================================================ */
const ZONE_COLORS = {
  paddy: '#645038', bund: '#97764a', farm: '#ad8e5f', grass: '#7ca24f',
  road: '#c2a16d', village: '#86a957', canal: '#3b3024'
};
/* Realistic earth / bund soil texture (clods, cracks, pebbles, damp patches, dry grass bits) */
function _makeEarthTexture() {
  const rnd = _rnd(4242);
  return makeCanvasTex(256, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#8a6742'); grd.addColorStop(0.35, '#7c5a37'); grd.addColorStop(0.65, '#94714a'); grd.addColorStop(1, '#765434');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    // large soft colour patches (damp / dry soil)
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w, y = rnd() * h, r = 14 + rnd() * 44;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rnd() < 0.45 ? 'rgba(58,40,24,0.42)' : 'rgba(178,146,100,0.34)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // soil grain speckles
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * w, y = rnd() * h, s = 0.6 + rnd() * 1.9;
      const v = rnd();
      g.fillStyle = v < 0.45 ? 'rgba(48,32,18,0.42)' : v < 0.8 ? 'rgba(190,158,112,0.32)' : 'rgba(30,20,12,0.5)';
      g.fillRect(x, y, s, s);
    }
    // clods: little shaded earth lumps
    for (let i = 0; i < 95; i++) {
      const x = rnd() * w, y = rnd() * h, r = 3 + rnd() * 8;
      g.fillStyle = 'rgba(40,26,14,0.5)';
      g.beginPath(); g.ellipse(x + r * 0.18, y + r * 0.32, r, r * 0.72, rnd() * 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = rnd() < 0.5 ? '#8f6c45' : '#7a5936';
      g.beginPath(); g.ellipse(x, y, r * 0.92, r * 0.68, rnd() * 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(210,180,134,0.42)';
      g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.26, r * 0.42, r * 0.26, 0.4, 0, Math.PI * 2); g.fill();
    }
    // fine dried cracks
    g.strokeStyle = 'rgba(42,28,15,0.55)'; g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      let x = rnd() * w, y = rnd() * h;
      g.lineWidth = 0.8 + rnd() * 1.1;
      g.beginPath(); g.moveTo(x, y);
      let ang = rnd() * Math.PI * 2;
      for (let k = 0; k < 5; k++) { ang += (rnd() - 0.5) * 1.4; x += Math.cos(ang) * (8 + rnd() * 16); y += Math.sin(ang) * (8 + rnd() * 16); g.lineTo(x, y); }
      g.stroke();
    }
    // small pebbles
    for (let i = 0; i < 46; i++) {
      const x = rnd() * w, y = rnd() * h, r = 1.4 + rnd() * 3.2;
      g.fillStyle = 'rgba(40,28,16,0.45)';
      g.beginPath(); g.ellipse(x + r * 0.3, y + r * 0.45, r * 0.9, r * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = rnd() < 0.5 ? '#b7a88f' : '#9c8c74';
      g.beginPath(); g.ellipse(x, y, r, r * 0.75, rnd() * 3, 0, Math.PI * 2); g.fill();
    }
    // sparse dry grass / straw bits & roots
    for (let i = 0; i < 120; i++) {
      const x = rnd() * w, y = rnd() * h, l = 4 + rnd() * 9, a = -0.9 + rnd() * 1.8;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(186,160,92,0.6)' : 'rgba(96,116,58,0.55)';
      g.lineWidth = 1 + rnd() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y - Math.abs(Math.sin(a)) * l); g.stroke();
    }
  }, 1, 1);
}

function buildTerrain() {
  if (!TEX.earth) TEX.earth = _makeEarthTexture();
  const R = RIVER;
  const rx0 = R.westX0, rx1 = R.westX1, rz0 = R.southZ0, rz1 = R.southZ1;
  // Deep plinth / river bed under the whole (extended) world
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), M('#3b3127', { roughness: 1, flat: false }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(0.75, HEIGHT.canalBed, 0.75);
  bed.receiveShadow = true;
  scene.add(bed);

  // Far surrounding land (outside the 24x24 grid) — carved so the L-shaped river runs on to every screen edge
  const farMat = M('#86a358', { roughness: 1, flat: false });
  function farRect(x0, z0, x1, z1, y = 0.12, mat = farMat) {
    const w = x1 - x0, d = z1 - z0;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  const RE = 110;
  // NOTE: these far-land planes also span the 24×24 grid footprint, so they must sit BELOW the paddy soil tiles
  // (soil top = 0.03, furrows ≈ 0.065, paddy water plane ≥ 0.05). At the old y = 0.12 they covered the whole main
  // paddy, hiding the dry/wet soil and tilled furrows under a flat green sheet. A slightly negative y keeps them
  // under the paddy blocks/soil while still hidden by the taller grass/farm/bund terrain blocks (top ≥ 0.15).
  const FAR_Y = -0.012;   // just under the paddy terrain blocks (top = 0.0) so the soil-tile gaps show earthy paddy bed, not grass
  farRect(-RE, -RE, rx0, rz0, FAR_Y);   // NW land (west of the river, north of the south river)
  farRect(rx1, -RE, RE, rz0, FAR_Y);    // NE land
  farRect(-RE, rz1, rx0, RE, FAR_Y);    // SW land (west of the river's southward reach)
  farRect(rx1, rz1, RE, RE, FAR_Y);     // SE land
  // Distant patchwork of rice fields for depth & a couple of far tree lines (kept away from the river channels)
  farRect(24, -96, 86, -67, 0.128, M('#9ca94f', { roughness: 1, flat: false }));
  farRect(40, 24, 92, 52, 0.126, M('#7f9f50', { roughness: 1, flat: false }));
  farRect(76, -48, 112, -14, 0.127, M('#b0a657', { roughness: 1, flat: false }));
  farRect(-104, -72, -30, -42, 0.126, M('#7c9b4e', { roughness: 1, flat: false }));
  farRect(-104, 28, -30, 62, 0.125, M('#6f9450', { roughness: 1, flat: false }));
  farRect(28, 30, 96, 96, 0.125, M('#86a557', { roughness: 1, flat: false }));

  // Earthy mud shoulders & vertical bank walls along the extended river reaches (outside the 24×24 grid)
  function earthStrip(x0, z0, x1, z1, y = 0.126) {
    const w = x1 - x0, d = z1 - z0;
    const t = TEX.earth.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(1, w / 1.6), Math.max(1, d / 1.6));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mapMat(t, { roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  const SW = 1.5;           // shoulder width
  // west bank of the west river (outside the grid)
  earthStrip(rx0 - SW, -RE, rx0, rz0);
  earthStrip(rx0 - SW, rz1, rx0, RE);
  // east bank of the west river where it leaves the grid to the north / south
  earthStrip(rx1, -RE, rx1 + SW, WORLD_MIN);
  earthStrip(rx1, WORLD_MAX, rx1 + SW, RE);
  // north & south banks of the south river east of the grid
  earthStrip(WORLD_MAX, rz0 - SW, RE, rz0);
  earthStrip(WORLD_MAX, rz1, RE, rz1 + SW);
  // north & south banks of the south river west of the grid (between the west river shoulder and grid)
  earthStrip(-RE, rz0 - SW, rx0 - SW, rz0);
  earthStrip(-RE, rz1, rx0 - SW, rz1 + SW);
  // vertical earth walls so the water sits below a real bank edge
  const wallMat = M('#6a4d31', { roughness: 1, flat: false });
  function bankWall(x0, z0, x1, z1, alongX) {
    const len = alongX ? (x1 - x0) : (z1 - z0);
    const geo = new THREE.BoxGeometry(alongX ? len : 0.3, 1.78, alongX ? 0.3 : len);
    const m = new THREE.Mesh(geo, wallMat);
    m.position.set((x0 + x1) / 2, 0.125 - 0.89, (z0 + z1) / 2);
    m.receiveShadow = true;
    scene.add(m);
  }
  const xW1 = WORLD_MIN, xE1 = WORLD_MAX;
  // south river: west reach (x -110..-17.25) & east reach (x 18.75..110) — both edges
  bankWall(-RE, rz0, rx0, rz0, true); bankWall(-RE, rz1, rx0, rz1, true);
  bankWall(xE1, rz0, RE, rz0, true); bankWall(xE1, rz1, RE, rz1, true);
  // west river: north reach (z -110..-17.25) & south reach (z 18.75..110) — both edges
  bankWall(rx0, -RE, rx0, xW1, false); bankWall(rx1, -RE, rx1, xW1, false);
  bankWall(rx0, xE1, rx0, RE, false); bankWall(rx1, xE1, rx1, RE, false);
  // ---- River-bank stretches INSIDE the 24×24 grid that are not bund tiles (earth texture added so every bank is soil):
  // (a) South bank of the south river below the grid (x −11.25 … 18.75): mud shoulder + vertical bank wall
  earthStrip(rx1, rz1, xE1, rz1 + SW);
  bankWall(rx1, rz1, xE1, rz1, true);
  // (b) North bank of the south river along the village road/house blocks (x 12.75 … 18.75): mud shoulder on top
  earthStrip(12.75, rz0 - 0.95, xE1, rz0, 0.158);
  // (c) East bank of the west river along the farmyard blocks north of the bund row (z −17.25 … −12.75)
  earthStrip(rx1, WORLD_MIN, rx1 + 0.95, -12.75, 0.358);

  // Instanced terrain blocks for every non-canal tile (stepped elevations).
  // Bund tiles ("bờ mẫu") get their own instanced mesh with a realistic earth-soil texture.
  const blocks = [], bundBlocks = [];
  for (let gz = 0; gz < GRID; gz++) {
    for (let gx = 0; gx < GRID; gx++) {
      const type = zoneType(gx, gz);
      if (type === 'canal') continue;
      if (type === 'bund') bundBlocks.push({ gx, gz, type, top: zoneHeight(type) });
      else blocks.push({ gx, gz, type, top: zoneHeight(type) });
    }
  }
  const blockGeo = new THREE.BoxGeometry(TILE, 1, TILE);
  const blockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, metalness: 0, flatShading: true });
  const blockMesh = new THREE.InstancedMesh(blockGeo, blockMat, blocks.length);
  blockMesh.receiveShadow = true; blockMesh.castShadow = false;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color(), baseCol = new THREE.Color();
  blocks.forEach((b, i) => {
    const bottom = -1.58;
    const h = b.top - bottom;
    dummy.position.set(tileX(b.gx), bottom + h / 2, tileZ(b.gz));
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    blockMesh.setMatrixAt(i, dummy.matrix);
    baseCol.set(ZONE_COLORS[b.type] || '#7ca24f');
    // deterministic subtle tile variation + slightly richer road colour
    const n = ((b.gx * 31 + b.gz * 17) % 13) / 13;
    col.copy(baseCol).multiplyScalar(0.92 + n * 0.14);
    if (b.type === 'road' && (b.gx === 20 || b.gx === 21)) col.multiplyScalar(1.02);
    blockMesh.setColorAt(i, col);
  });
  blockMesh.instanceMatrix.needsUpdate = true;
  if (blockMesh.instanceColor) blockMesh.instanceColor.needsUpdate = true;
  scene.add(blockMesh);

  // Realistic bund ("bờ mẫu"): textured soil, each tile rotated in 90° steps & tinted slightly for natural variety
  const bundGeo = new THREE.BoxGeometry(TILE, 1, TILE);
  const bundMat = mapMat(TEX.earth, { roughness: 1 });
  const bundMesh = new THREE.InstancedMesh(bundGeo, bundMat, bundBlocks.length);
  bundMesh.receiveShadow = true; bundMesh.castShadow = false;
  bundBlocks.forEach((b, i) => {
    const bottom = -1.58;
    const h = b.top - bottom;
    dummy.position.set(tileX(b.gx), bottom + h / 2, tileZ(b.gz));
    dummy.rotation.set(0, ((b.gx * 3 + b.gz * 5) % 4) * (Math.PI / 2), 0);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    bundMesh.setMatrixAt(i, dummy.matrix);
    const n = ((b.gx * 37 + b.gz * 19) % 11) / 11;
    col.setRGB(0.94 + n * 0.1, 0.92 + n * 0.09, 0.88 + n * 0.08);
    bundMesh.setColorAt(i, col);
  });
  bundMesh.instanceMatrix.needsUpdate = true;
  if (bundMesh.instanceColor) bundMesh.instanceColor.needsUpdate = true;
  scene.add(bundMesh);
  world.bundMesh = bundMesh;

  // Footpath linking farmyard to village along the top grass strip
  const pathMat = M('#bfa06d', { roughness: 1, flat: false });
  addBox(scene, 16.4, 0.025, 1.0, pathMat, 4.45, 0.162, -13.15, { cast: false, receive: true });
  // road wheel ruts
  const rutMat = M('#a98756', { roughness: 1, flat: false });
  addBox(scene, 0.26, 0.02, 27.4, rutMat, 13.75, 0.164, -3.0, { cast: false, receive: true });
  addBox(scene, 0.26, 0.02, 27.4, rutMat, 14.45, 0.164, -3.0, { cast: false, receive: true });
  // farmyard paving strips / pebbles
  const pebbleMat = M('#8d7a62', { roughness: 1 });
  for (const [px, pz] of [[-8.9, -13.2], [-7.1, -12.95], [-4.0, -14.0], [-3.9, -16.8], [-6.3, -14.6], [-10.3, -12.9]]) {
    addBox(scene, rand(0.12, 0.22), 0.04, rand(0.12, 0.22), pebbleMat, px, HEIGHT.farm + 0.02, pz, { cast: false, rot: [0, rand(0, 3), 0] });
  }
}

/* ============================================================
   DRAIN BREACH HOLES — when the sluice opens, one paddy tile is washed away and water
   streams through a cut in the bund out into the river (one pre-built hole per candidate tile).
   ============================================================ */
function buildDrainHoles() {
  const holes = [];
  const holeWaterMat = new THREE.MeshStandardMaterial({
    color: 0x3aa6c4, transparent: true, opacity: 0.92, roughness: 0.16, metalness: 0.1,
    normalMap: TEX.waterNormal, depthWrite: false
  });
  const flowMat = new THREE.MeshBasicMaterial({ color: 0xdaf4ff, transparent: true, opacity: 0.82, depthWrite: false });
  const flowMat2 = new THREE.MeshBasicMaterial({ color: 0x7fd0ea, transparent: true, opacity: 0.52, depthWrite: false });
  const mudMat = mapMat(TEX.earth, { roughness: 1 });
  for (const c of DRAIN_BREACH_TILES) {
    const idx = c.px * PADDY_N + c.pz;
    const t = field.tiles[idx];
    const grp = new THREE.Group();
    grp.visible = false;
    // water surface inside the lost tile (dark pit water)
    const wgeo = new THREE.PlaneGeometry(TILE - 0.03, TILE - 0.03);
    wgeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(wgeo, holeWaterMat);
    water.position.set(t.x, 0.11, t.z);
    water.renderOrder = 2;
    grp.add(water);
    // collapsed earth chunks around the rim of the hole (kept low & thin so the water pit stays clearly visible)
    const rimPts = [[-0.76, -0.6, 0.98, 0.24], [0.76, -0.55, 0.98, 0.22], [-0.72, 0.64, 0.9, 0.26], [0.74, 0.62, 0.94, 0.24], [0, -0.78, 1.1, 0.2]];
    for (const [ox, oz, len, wd] of rimPts) addBox(grp, wd, 0.12, len, mudMat, t.x + ox, -0.01, t.z + oz, { rot: [0, ((ox * 7 + oz * 3) % 5) * 0.1 - 0.2, 0], cast: false });
    // outlet channel cut through the bund from the lost tile out to the river (south or west canal)
    let chX, chZ, chLen, chRotY, ex, ez;
    if (c.side === 'south') {
      const zStart = t.z + TILE * 0.42, zEnd = BOUNDS.southCanalEdgeZ + 0.32;
      chLen = zEnd - zStart; chX = t.x; chZ = (zStart + zEnd) / 2; chRotY = 0; ex = t.x; ez = zEnd;
    } else {
      const xStart = t.x - TILE * 0.42, xEnd = BOUNDS.westCanalEdgeX - 0.32;
      chLen = xStart - xEnd; chX = (xStart + xEnd) / 2; chZ = t.z; chRotY = Math.PI / 2; ex = xEnd; ez = t.z;
    }
    const flow = new THREE.Group();
    const bedM = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.05, chLen + 0.24), M('#5d4a32', { roughness: 1 }));
    bedM.position.set(chX, 0.045, chZ); bedM.rotation.y = chRotY; bedM.receiveShadow = true;
    flow.add(bedM);
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, chLen + 0.1), flowMat2);
    f1.position.set(chX, 0.085, chZ); f1.rotation.y = chRotY; flow.add(f1);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, chLen), flowMat);
    f2.position.set(chX, 0.115, chZ); f2.rotation.y = chRotY; flow.add(f2);
    // eroded mud lips on both sides of the channel
    for (const sgn of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, chLen + 0.16), mudMat);
      if (c.side === 'south') lip.position.set(t.x + sgn * 0.55, 0.02, chZ);
      else { lip.rotation.y = Math.PI / 2; lip.position.set(chX, 0.02, t.z + sgn * 0.55); }
      lip.castShadow = false; lip.receiveShadow = true;
      flow.add(lip);
    }
    flow.visible = false;
    grp.add(flow);
    scene.add(grp);
    holes.push({ idx, group: grp, water, flow, f1, f2, exitX: ex, exitZ: ez, x: t.x, z: t.z, side: c.side });
  }
  world.drainHoles = holes;
}

/* ============================================================
   EXPANSION PLOTS ("mẫu ruộng mới") — 14×14-tile paddy parcels (21 m × 21 m = 196 tiles), the SAME size
   as the player's main field, on the cleared land east of the village. Built hidden at start; shown when
   rented. Each has an earth bed + bunds, a mud floor, a paddy water plane and an instanced rice set
   (4 clusters per tile = 784) + panicles whose height/colour follow the plot's growth. Every rented plot
   also gets its own caretaker ("công canh tác") who walks its bund and farms it in parallel.
   ============================================================ */
function plotCenterWorld(p) {
  const half = PLOT_CONFIG.cols * PLOT_CONFIG.tile / 2;
  return { x: p.x0 + half, z: p.z0 + half };
}
function buildExpansionPlots() {
  const C = PLOT_CONFIG, T = C.tile;
  const W = C.cols * T, D = C.rows * T;
  world.expansionPlots = [];
  const riceGeo = makeRiceClusterGeometry();
  const soilMat = mapMat(TEX.earth, { roughness: 1 });
  for (const p of state.plots) {
    const g = new THREE.Group();
    const cx = p.x0 + W / 2, cz = p.z0 + D / 2;
    // tiled earth texture for this plot's beds & bunds (repeats instead of stretching on the big 15 m parcel)
    const bedTex = TEX.earth.clone(); bedTex.needsUpdate = true; bedTex.wrapS = bedTex.wrapT = THREE.RepeatWrapping;
    bedTex.repeat.set(Math.max(2, Math.round(W / 1.8)), Math.max(2, Math.round(D / 1.8)));
    const bedMat = mapMat(bedTex, { roughness: 1 });
    // earth bed
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.24, D + 0.6), bedMat);
    bed.position.set(cx, 0.145, cz); bed.receiveShadow = true;
    g.add(bed);
    // dark wet paddy mud floor (textured soil, damp dark tint) + shallow furrow ridges
    const mudTex = TEX.earth.clone(); mudTex.needsUpdate = true; mudTex.wrapS = mudTex.wrapT = THREE.RepeatWrapping;
    mudTex.repeat.set(Math.max(2, Math.round(W / 2.1)), Math.max(2, Math.round(D / 2.1)));
    const mudMat = mapMat(mudTex, { roughness: 0.96 });
    mudMat.color.set('#7f6e5a');
    const mud = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.14, D - 0.14), mudMat);
    mud.rotation.x = -Math.PI / 2; mud.position.set(cx, 0.268, cz); mud.receiveShadow = true;
    g.add(mud);
    // bund frame (4 low earth banks)
    const bw = 0.56, bh = 0.22;
    addBox(g, W + bw * 2, bh, bw, bedMat, cx, 0.31, p.z0 - bw / 2, { cast: false });
    addBox(g, W + bw * 2, bh, bw, bedMat, cx, 0.31, p.z0 + D + bw / 2, { cast: false });
    addBox(g, bw, bh, D, bedMat, p.x0 - bw / 2, 0.31, cz, { cast: false });
    addBox(g, bw, bh, D, bedMat, p.x0 + W + bw / 2, 0.31, cz, { cast: false });
    // paddy water plane (the caretaker keeps the plot irrigated)
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x4a9fb6, transparent: true, opacity: 0.4, roughness: 0.16, metalness: 0.1,
      normalMap: TEX.waterNormal, depthWrite: false
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, D - 0.4), waterMat);
    water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.33, cz); water.renderOrder = 2;
    g.add(water);
    // rice clusters: 4 per tile (14×14 tiles → 784 instances, same as the main field)
    const total = C.cols * 2 * C.rows * 2;
    const riceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, flatShading: false });
    const rice = new THREE.InstancedMesh(riceGeo, riceMat, total);
    rice.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rice.castShadow = false; rice.receiveShadow = false; rice.frustumCulled = false;
    const baseCol = new THREE.Color('#5e9d40');
    for (let i = 0; i < total; i++) rice.setColorAt(i, baseCol);
    rice.instanceColor.setUsage(THREE.DynamicDrawUsage);
    g.add(rice);
    // golden panicles / grain heads from heading stage onward (same shape as the main field)
    const panicleGeo = new THREE.ConeGeometry(0.07, 0.46, 5);
    panicleGeo.translate(0, 0.23, 0);
    const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
    const panicles = new THREE.InstancedMesh(panicleGeo, pMat, total);
    panicles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    panicles.castShadow = false; panicles.receiveShadow = false; panicles.frustumCulled = false;
    const pCol = new THREE.Color('#e9be4a');
    for (let i = 0; i < total; i++) panicles.setColorAt(i, pCol);
    panicles.instanceColor.setUsage(THREE.DynamicDrawUsage);
    g.add(panicles);
    // little signpost at the north-west corner of the parcel
    addCyl(g, 0.04, 0.04, 1.0, M('#6f4a28'), p.x0 + 0.2, 0.82, p.z0 - 0.32, { seg: 6 });
    addBox(g, 0.74, 0.38, 0.05, M('#e8d7ae', { roughness: 0.9 }), p.x0 + 0.2, 1.36, p.z0 - 0.32, { rot: [0, 0.2, 0] });
    g.visible = false;
    scene.add(g);
    world.expansionPlots.push({
      idx: p.idx, group: g, water, mud, rice, panicles, dummy: new THREE.Object3D(),
      col: new THREE.Color(), col2: new THREE.Color(), pcol: new THREE.Color()
    });
  }
}
/* Dedicated caretaker NPCs ("công canh tác") — one per expansion plot. Hidden until that plot is rented
   (renting always hires the plot's caretaker), then each walks the bund of its own plot in parallel. */
function buildCaretakers() {
  world.caretakers = [];
  const per = 2 * ((PLOT_CONFIG.cols * PLOT_CONFIG.tile + 0.6) + (PLOT_CONFIG.rows * PLOT_CONFIG.tile + 0.6));
  for (const p of state.plots) {
    const sp = PLOT_SPOTS[p.idx] || {};
    const model = buildCaretakerModel({ shirt: sp.shirt, scarf: sp.scarf, pouch: sp.pouch });
    model.group.visible = false;
    scene.add(model.group);
    world.caretakers.push({ idx: p.idx, model, rot: Math.PI / 2, phase: p.idx * 1.9, workT: 0, offset: (p.idx * 0.37 + 0.12) * per });
  }
}

/* ============================================================
   WATER — animated canal + paddy water plane
   ============================================================ */
function buildWater() {
  const normalBase = TEX.waterNormal;
  function makeWaterMat(color, opacity, repX, repY) {
    const nm = normalBase.clone(); nm.needsUpdate = true; nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.repeat.set(repX, repY);
    return new THREE.MeshStandardMaterial({
      color, transparent: true, opacity, roughness: 0.16, metalness: 0.1,
      normalMap: nm, normalScale: new THREE.Vector2(0.9, 0.9), depthWrite: false
    });
  }
  // Extended L-shaped river: both reaches now run far past the 24×24 grid so the water reaches every screen edge.
  // West river (x -17.25..-11.25, z -100..100)
  const westGeo = new THREE.PlaneGeometry(6.0, 200.0, 14, 100);
  westGeo.rotateX(-Math.PI / 2);
  const westMat = makeWaterMat(0x2a8ba6, 0.84, 2.0, 46.0);
  const west = new THREE.Mesh(westGeo, westMat);
  west.position.set(-14.25, HEIGHT.canalWater, 0.0);
  west.renderOrder = 1;
  west.receiveShadow = false;
  scene.add(west);

  // South river (z 11.25..18.75, x -100..100)
  const southGeo = new THREE.PlaneGeometry(200.0, 7.5, 100, 14);
  southGeo.rotateX(-Math.PI / 2);
  const southMat = makeWaterMat(0x2a8ba6, 0.86, 46.0, 2.0);
  const south = new THREE.Mesh(southGeo, southMat);
  south.position.set(0.0, HEIGHT.canalWater + 0.004, 15.0);
  south.renderOrder = 1;
  scene.add(south);

  // Paddy water plane (rises & falls with real-time waterLevel)
  const paddyW = PADDY_N * TILE, paddyD = PADDY_N * TILE;
  const paddyGeo = new THREE.PlaneGeometry(paddyW, paddyD, 28, 28);
  paddyGeo.rotateX(-Math.PI / 2);
  const paddyMat = makeWaterMat(0x4a9fb6, 0.5, 5.0, 5.0);
  const paddy = new THREE.Mesh(paddyGeo, paddyMat);
  paddy.position.set(POS.fieldCenter.x, 0.07, POS.fieldCenter.z);
  paddy.renderOrder = 3;
  paddy.visible = false;
  scene.add(paddy);

  world.water = { west, south, paddy, westGeo, southGeo, paddyGeo, westMat, southMat, paddyMat };
}

/* ============================================================
   FIELD INSTANCED VISUALS (soil, furrows, weeds, rice, panicles)
   ============================================================ */
function makeRiceClusterGeometry() {
  const pos = [], col = [], idx = [];
  let vi = 0;
  const blades = 5;
  const cBase = [0.5, 0.56, 0.38], cMid = [0.78, 0.84, 0.62], cTip = [1.0, 1.0, 0.86];
  for (let b = 0; b < blades; b++) {
    const a = b * 2.399 + 0.4;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const lean = 0.34 + 0.1 * (b % 2);
    const baseR = 0.03, wB = 0.045, wM = 0.036;
    const pts = [
      [dx * baseR - px * wB, 0.0, dz * baseR - pz * wB, cBase],
      [dx * baseR + px * wB, 0.0, dz * baseR + pz * wB, cBase],
      [dx * (baseR + lean * 0.42) + px * wM, 0.55, dz * (baseR + lean * 0.42) + pz * wM, cMid],
      [dx * (baseR + lean * 0.42) - px * wM, 0.55, dz * (baseR + lean * 0.42) - pz * wM, cMid],
      [dx * (baseR + lean), 1.0, dz * (baseR + lean), cTip]
    ];
    for (const p of pts) { pos.push(p[0], p[1], p[2]); col.push(p[3][0], p[3][1], p[3][2]); }
    idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3, vi + 3, vi + 2, vi + 4);
    vi += 5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const _riceGreen = new THREE.Color('#3f8f3a'), _riceLush = new THREE.Color('#66aa40'), _riceYellow = new THREE.Color('#9fb84c');
const _riceGold = new THREE.Color('#dcb63f'), _riceSick = new THREE.Color('#8b6a33'), _riceDry = new THREE.Color('#8c7a4d');
const _pGold = new THREE.Color('#f2c64c'), _pGreenGold = new THREE.Color('#b7b54e'), _pSick = new THREE.Color('#7d5f30');
const _soilDry = new THREE.Color('#b89d68'), _soilWet = new THREE.Color('#4a2e1a');
const _tmpCol = new THREE.Color(), _tmpCol2 = new THREE.Color(), _tmpCol3 = new THREE.Color();

function computeRiceColor(growth, pest, health, out, fert = 0) {
  out.copy(_riceGreen).lerp(_riceLush, smoothstep(5, 40, growth));
  // Fertilized crops look a touch more vivid green before ripening
  const f = clamp01(fert) * 0.16 * (1 - smoothstep(68, 95, growth));
  if (f > 0) out.lerp(_riceLush, f);
  out.lerp(_riceYellow, smoothstep(45, 82, growth));
  out.lerp(_riceGold, smoothstep(74, 100, growth));
  const p = clamp01((pest - 0.18) * 1.35);
  if (p > 0) out.lerp(_riceSick, p * 0.9);
  if (health < 55) out.lerp(_riceDry, clamp01((55 - health) / 55) * 0.6);
  return out;
}
function riceHeightFor(growth, seeded, health) {
  if (seeded < 0.03 || growth < 0.25) return 0;
  const dens = clamp(seeded / 0.75, 0, 1.15);
  let h;
  if (growth < 15) h = lerp(0.12, 0.48, growth / 15);
  else if (growth < 45) h = lerp(0.48, 0.84, (growth - 15) / 30);
  else if (growth < 75) h = lerp(0.84, 1.12, (growth - 45) / 30);
  else if (growth < 100) h = lerp(1.12, 1.24, (growth - 75) / 25);
  else h = 1.2;
  h *= 0.62 + 0.38 * Math.min(1, dens);
  if (seeded > 0.9) h *= 0.92;                 // lodging from over-seeding
  if (health < 50) h *= 0.72 + 0.28 * (health / 50);
  return h;
}

function buildFieldMeshes() {
  const n = field.tiles.length; // 196
  const group = new THREE.Group();
  scene.add(group);
  world.fieldGroup = group;

  // --- Soil tiles (instanced, per-tile colour dry -> dark rich mud)
  const soilGeo = new THREE.BoxGeometry(1.44, 0.06, 1.44);
  const soilMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, metalness: 0 });
  const soil = new THREE.InstancedMesh(soilGeo, soilMat, n);
  soil.receiveShadow = true; soil.castShadow = false; soil.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const t = field.tiles[i];
    dummy.position.set(t.x, 0.0, t.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    soil.setMatrixAt(i, dummy.matrix);
    _tmpCol.copy(_soilDry).multiplyScalar(0.93 + t.noise * 0.12);
    soil.setColorAt(i, _tmpCol);
  }
  soil.instanceMatrix.needsUpdate = true;
  if (soil.instanceColor) soil.instanceColor.needsUpdate = true;
  group.add(soil);

  // --- Furrow ridges (3 per tile) — visible as tilled grows
  const furrowGeo = new THREE.BoxGeometry(0.15, 0.035, 1.3);
  const furrowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  const furrows = new THREE.InstancedMesh(furrowGeo, furrowMat, n * 3);
  furrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  furrows.receiveShadow = true; furrows.castShadow = false; furrows.frustumCulled = false;
  const furrowOx = [-0.42, 0, 0.42];
  _tmpCol.set('#3a2315');
  for (let i = 0; i < n * 3; i++) furrows.setColorAt(i, _tmpCol);
  furrows.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(furrows);

  // --- Weeds on untilled paddy tiles (3 small tufts per tile)
  const weedGeo = new THREE.ConeGeometry(0.12, 0.34, 5);
  weedGeo.translate(0, 0.17, 0);
  const weedMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  const weeds = new THREE.InstancedMesh(weedGeo, weedMat, n * 3);
  weeds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  weeds.receiveShadow = true; weeds.castShadow = false; weeds.frustumCulled = false;
  const weedCols = ['#5f8f3f', '#7aa64a', '#8e9a3f', '#4f7f3c', '#a9a24f'];
  for (let i = 0; i < n * 3; i++) weeds.setColorAt(i, _tmpCol.set(weedCols[i % weedCols.length]));
  weeds.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(weeds);

  // --- Rice clusters (4 multi-blade clusters per tile = 784 clusters, ~3,920 blades)
  const riceGeo = makeRiceClusterGeometry();
  const riceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, flatShading: false
  });
  const rice = new THREE.InstancedMesh(riceGeo, riceMat, n * 4);
  rice.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rice.castShadow = false; rice.receiveShadow = false; rice.frustumCulled = false;
  for (let i = 0; i < n * 4; i++) rice.setColorAt(i, _tmpCol.set('#5e9d40'));
  rice.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(rice);

  // --- Panicles / grain heads (appear from heading stage onward)
  const panicleGeo = new THREE.ConeGeometry(0.07, 0.46, 5);
  panicleGeo.translate(0, 0.23, 0);
  const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  const panicles = new THREE.InstancedMesh(panicleGeo, pMat, n * 4);
  panicles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  panicles.castShadow = false; panicles.receiveShadow = false; panicles.frustumCulled = false;
  for (let i = 0; i < n * 4; i++) panicles.setColorAt(i, _tmpCol.set('#e9be4a'));
  panicles.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(panicles);

  world.field = {
    soil, furrows, weeds, rice, panicles, dummy, furrowOx,
    clusterOffsets: [[-0.33, -0.3], [0.32, -0.34], [-0.3, 0.32], [0.34, 0.33]],
    clusterThresholds: [0.035, 0.1, 0.24, 0.46],
    staticDirty: true, lastStatic: -1
  };
  _updateStaticFieldVisuals();
}

function _updateStaticFieldVisuals() {
  const F = world.field;
  if (!F) return;
  const dummy = F.dummy;
  const soil = F.soil, furrows = F.furrows, weeds = F.weeds;
  const furrowOx = F.furrowOx;
  const n = field.tiles.length;
  for (let i = 0; i < n; i++) {
    const t = field.tiles[i];
    if (t.lost) {
      // tile eroded by the sluice outlet: soil & furrows & weeds are gone (the drain-hole water plane shows instead)
      dummy.position.set(t.x, -0.9, t.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.001, 0.001, 0.001); dummy.updateMatrix();
      soil.setMatrixAt(i, dummy.matrix);
      for (let k = 0; k < 3; k++) { furrows.setMatrixAt(i * 3 + k, dummy.matrix); weeds.setMatrixAt(i * 3 + k, dummy.matrix); }
      continue;
    }
    const till = clamp01(t.tilled);
    // soil colour
    _tmpCol.copy(_soilDry).lerp(_soilWet, till);
    _tmpCol.multiplyScalar((0.93 + t.noise * 0.12) * (1 - 0.08 * clamp01((t.waterLevel - 0.04) * 1.3)));
    soil.setColorAt(i, _tmpCol);
    // furrows
    for (let k = 0; k < 3; k++) {
      const idx = i * 3 + k;
      if (till > 0.015) {
        dummy.position.set(t.x + furrowOx[k], 0.045 + 0.02 * till, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.86 + 0.14 * Math.min(1, till * 1.5), 0.42 + 0.58 * till, 0.12 + 0.88 * till);
      } else {
        dummy.position.set(t.x, -0.3, t.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      furrows.setMatrixAt(idx, dummy.matrix);
    }
    // weeds & fallow grass: after the harvest grass re-grows on the stubble over 3 game days (t.grass → 1);
    // tilling the tile (till ≥ 0.8) clears it again.
    const grass = clamp01(t.grass || 0);
    const weedBase = clamp01(1 - till * 1.2) * clamp01(1 - t.seeded * 2.4) * clamp01(1 - t.growth / 40) * (0.35 + 0.95 * grass);
    for (let k = 0; k < 3; k++) {
      const idx = i * 3 + k;
      const wx = [(-0.36 + (k % 2) * 0.1), 0.06, 0.38][k], wz = [0.3, -0.05, -0.34][k];
      const nz = ((t.px * 7 + t.pz * 11 + k * 5) % 9) / 9;
      const s = weedBase * (0.62 + nz * 0.55) * (0.78 + 0.5 * grass);
      if (s > 0.035) {
        dummy.position.set(t.x + wx + (nz - 0.5) * 0.15, 0.025, t.z + wz + (t.noise - 0.5) * 0.15);
        dummy.rotation.set(0, nz * 6.28, (nz - 0.5) * 0.25);
        dummy.scale.set((0.8 + nz * 0.4) * (0.85 + 0.3 * grass), s * 1.1, (0.8 + nz * 0.4) * (0.85 + 0.3 * grass));
      } else {
        dummy.position.set(t.x, -0.3, t.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      weeds.setMatrixAt(idx, dummy.matrix);
    }
  }
  soil.instanceColor.needsUpdate = true;
  furrows.instanceMatrix.needsUpdate = true;
  weeds.instanceMatrix.needsUpdate = true;
  F.staticDirty = false;
}

/* Per-frame dynamic rice & panicle instancing (heights, sway, colours) */
function updateFieldVisuals(tSec, forceStatic = false) {
  const F = world.field;
  if (!F) return;
  const now = performance.now();
  if (forceStatic || F.staticDirty || now - F.lastStatic > 120) {
    _updateStaticFieldVisuals();
    F.lastStatic = now;
  }
  const dummy = F.dummy;
  const rice = F.rice, panicles = F.panicles;
  const offsets = F.clusterOffsets, thresholds = F.clusterThresholds;
  const rainWind = weatherSwayMul();
  // Perf: colours change slowly — refresh instance colors only every ~250 ms instead of every frame
  const doColors = forceStatic || F.lastColors === undefined || (now - F.lastColors >= PERF.fieldColorInterval * 1000);
  if (doColors) F.lastColors = now;
  // Perf: only touch the panicle buffers when some tile has panicles (or when they just disappeared)
  let anyPanicle = false;
  for (let i = 0; i < field.tiles.length; i++) {
    const t = field.tiles[i];
    if (!t.lost && t.seeded > 0.035 && t.growth > 68) { anyPanicle = true; break; }
  }
  const writePanicles = anyPanicle || F.hadPanicles;
  let idx = 0;
  for (let i = 0; i < field.tiles.length; i++) {
    const t = field.tiles[i];
    const growth = t.growth, seeded = t.seeded;
    // Freshly sown seeds sit in the mud for 2 game days (t.sprouted === false, growth 0) → no green blades yet
    const emerged = t.sprouted === true || t.sprouted === undefined || growth > 2;
    const hasRice = !t.lost && seeded > 0.035 && growth > 0.3 && t.tilled > 0.15 && emerged;
    const density = clamp(seeded / 0.75, 0, 1.2);
    const width = (0.62 + 0.36 * Math.min(1, density)) * (seeded > 0.9 ? 0.92 : 1);
    const h = hasRice ? riceHeightFor(growth, seeded, t.health) : 0;
    if (hasRice) computeRiceColor(growth, t.pestLevel, t.health, _tmpCol, t.fertLevel || 0);
    const swayAmp = (0.045 + 0.02 * Math.min(1, growth / 60)) * rainWind;
    const panicleVisible = growth > 68;
    const pVis = panicleVisible ? clamp01((growth - 68) / 24) : 0;
    const jx = (t.noise - 0.5) * 0.12, jz = (((t.px * 3 + t.pz * 5) % 7) / 7 - 0.5) * 0.12;
    for (let k = 0; k < 4; k++) {
      const ox = offsets[k][0] + jx, oz = offsets[k][1] + jz;
      if (!hasRice || seeded < thresholds[k]) {
        dummy.position.set(t.x + ox, -0.25, t.z + oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        rice.setMatrixAt(idx, dummy.matrix);
        if (doColors) rice.setColorAt(idx, _tmpCol);
        if (writePanicles) {
          panicles.setMatrixAt(idx, dummy.matrix);
          if (doColors) panicles.setColorAt(idx, _tmpCol3);
        }
      } else {
        const phase = t.seedPhase + k * 1.71;
        const sway = Math.sin(tSec * 1.55 + phase) * swayAmp;
        dummy.position.set(t.x + ox, 0.032, t.z + oz);
        dummy.rotation.set(sway * 0.55, phase * 0.7, sway);
        const wK = width * (0.9 + 0.1 * ((k * 7 + t.px) % 3));
        dummy.scale.set(wK, h, wK);
        dummy.updateMatrix();
        rice.setMatrixAt(idx, dummy.matrix);
        if (doColors) {
          _tmpCol2.copy(_tmpCol).multiplyScalar(0.93 + 0.1 * (((t.noise + k * 0.13) % 1)));
          rice.setColorAt(idx, _tmpCol2);
        }

        if (pVis > 0.01) {
          dummy.position.set(t.x + ox, 0.032 + h * 0.9, t.z + oz);
          dummy.rotation.set(sway * 0.5, phase * 0.7, -0.62 + sway * 0.6);
          const ps = pVis * (0.78 + 0.25 * Math.min(1, density)) * (seeded > 0.9 ? 0.9 : 1);
          dummy.scale.set(ps, ps, ps);
          dummy.updateMatrix();
          panicles.setMatrixAt(idx, dummy.matrix);
          if (doColors) {
            const pg = clamp01((growth - 68) / 32);
            _tmpCol3.copy(_pGreenGold).lerp(_pGold, pg);
            if (t.pestLevel > 0.25) _tmpCol3.lerp(_pSick, clamp01((t.pestLevel - 0.2) * 1.5) * 0.9);
            panicles.setColorAt(idx, _tmpCol3);
          }
        } else if (writePanicles) {
          dummy.position.set(t.x, -0.25, t.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.001, 0.001, 0.001);
          dummy.updateMatrix(); panicles.setMatrixAt(idx, dummy.matrix);
          if (doColors) panicles.setColorAt(idx, _tmpCol3);
        }
      }
      idx++;
    }
  }
  rice.instanceMatrix.needsUpdate = true;
  if (doColors && rice.instanceColor) rice.instanceColor.needsUpdate = true;
  if (writePanicles) {
    panicles.instanceMatrix.needsUpdate = true;
    if (doColors && panicles.instanceColor) panicles.instanceColor.needsUpdate = true;
  }
  F.hadPanicles = anyPanicle;
}

/* ============================================================
   AMBIENT WATER WAVES (canal verts + UV scroll + paddy plane)
   ============================================================ */
function updateWaterAmbient(tSec, realDt, avgWater) {
  const W = world.water;
  if (!W || !W.westGeo) return;
  // Perf: vertex wave displacement (≈3,900 vertices × 3 sine calls) runs at 30 Hz instead of every frame;
  // the cheap UV-scrolling normal maps still animate every frame.
  W._waveAcc = (W._waveAcc === undefined ? 99 : W._waveAcc) + realDt;
  const doWaves = W._waveAcc >= 1 / PERF.waterWaveHz;
  if (doWaves) {
    W._waveAcc = 0;
    // West canal: waves travel mostly along z
    let pos = W.westGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.sin(z * 0.75 + tSec * 1.5) * 0.04 + Math.sin(x * 1.1 + tSec * 1.1 + z * 0.35) * 0.025 + Math.sin((x + z) * 0.55 + tSec * 2.2) * 0.014);
    }
    pos.needsUpdate = true;
    // South canal
    pos = W.southGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.sin(x * 0.7 + tSec * 1.35) * 0.04 + Math.sin(z * 1.0 + tSec * 1.0 + x * 0.4) * 0.025 + Math.sin((x - z) * 0.5 + tSec * 2.0) * 0.014);
    }
    pos.needsUpdate = true;
  }
  W.westMat.normalMap.offset.set(tSec * 0.018, tSec * 0.026);
  W.southMat.normalMap.offset.set(tSec * 0.022, -tSec * 0.018);

  // Paddy water plane height/opacity/ripples
  const water = W.paddy;
  if (water) {
    const vis = avgWater > 0.006;
    water.visible = vis;
    if (vis) {
      water.position.y = 0.05 + avgWater * 0.33;
      W.paddyMat.opacity = clamp(0.26 + avgWater * 0.62, 0.26, 0.82);
      W.paddyMat.normalMap.offset.set(tSec * 0.02, tSec * 0.015);
      if (doWaves) {
        const amp = 0.007 + 0.012 * Math.min(1, avgWater * 2);
        const pp = W.paddyGeo.attributes.position;
        for (let i = 0; i < pp.count; i++) {
          const x = pp.getX(i), z = pp.getZ(i);
          pp.setY(i, Math.sin(x * 0.85 + tSec * 2.0) * amp + Math.sin(z * 1.1 + tSec * 1.6 + x * 0.4) * amp * 0.75);
        }
        pp.needsUpdate = true;
      }
    }
  }
}

/* ============================================================
   SCENE MODELS / DECOR placement
   ============================================================ */
function buildSceneModels() {
  world.nightMats.length = 0;
  world.sway.length = 0;
  world.clouds.length = 0;

  // Player
  const playerModel = buildFarmerModel({ shirt: '#3f7fa6', pants: '#3d3830', accent: '#ead9b0' });
  playerModel.group.position.set(player.x, player.y, player.z);
  // shoulder sack used when the farmer carries rice sacks together with the porter crew during a sale
  const playerSack = _makeRiceSack('yellow', true);
  playerSack.scale.setScalar(0.82);
  playerSack.position.set(0.16, 1.3, -0.14);
  playerSack.rotation.set(0.15, 0.35, 0.95);
  playerSack.visible = false;
  playerModel.parts.body.add(playerSack);
  playerModel.parts.carriedSack = playerSack;
  playerModel.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  scene.add(playerModel.group);
  world.models.player = playerModel;

  // Tiller
  const tillerModel = buildTillerModel();
  tillerModel.group.position.set(tiller.x, tiller.y, tiller.z);
  tillerModel.group.rotation.y = tiller.rot;
  scene.add(tillerModel.group);
  world.models.tiller = tillerModel;

  // Second rotary tiller (blue, spawned after the 10M ₫ upgrade; hidden until then)
  const tiller2Model = buildTillerModel({ color: '#2f6fae', colorDark: '#214f7e' });
  tiller2Model.group.position.set(tiller2.homeX, HEIGHT.farm, tiller2.homeZ);
  tiller2Model.group.rotation.y = 0.25;
  tiller2Model.group.visible = false;
  scene.add(tiller2Model.group);
  world.models.tiller2 = tiller2Model;

  // D12 pump cart
  const pumpModel = buildPumpModel();
  pumpModel.group.position.set(pump.x, pump.y, pump.z);
  pumpModel.group.rotation.y = pump.rot;
  scene.add(pumpModel.group);
  world.models.pump = pumpModel;

  // Hoses group (scene-space polyline built on deployment)
  const hoseGroup = new THREE.Group();
  scene.add(hoseGroup);
  world.pumpHoseGroup = hoseGroup;

  // Combine (hidden until called)
  const combineModel = buildCombineModel();
  combineModel.group.visible = false;
  scene.add(combineModel.group);
  world.models.combine = combineModel;

  // Drone (hidden until hired)
  const droneModel = buildDroneModel();
  droneModel.group.visible = false;
  scene.add(droneModel.group);
  world.models.drone = droneModel;

  // Broken rotor arm that drops onto the paddy when the T70P clips a tree
  const droneDebris = buildDroneWingDebris();
  droneDebris.visible = false;
  scene.add(droneDebris);
  world.models.droneWingDebris = droneDebris;

  // T70P remote pilot (walks to the south bund, operates the drone holding the remote)
  const pilotModel = buildDronePilotModel();
  pilotModel.group.visible = false;
  scene.add(pilotModel.group);
  world.models.dronePilot = pilotModel;

  // Motorboat that delivers / carries away the T70P drone
  const t70pBoat = buildMotorBoatModel();
  t70pBoat.group.visible = false;
  t70pBoat.group.position.set(POS.t70p.boatStartX, HEIGHT.canalWater + 0.02, POS.t70p.dockZ);
  scene.add(t70pBoat.group);
  world.models.t70pBoat = t70pBoat;

  // Cargo rice boat (ghe chở lúa) that arrives next morning to buy the packed sacks
  const riceBoatModel = buildCargoBoatModel();
  riceBoatModel.visible = false;
  riceBoatModel.position.set(POS.riceBoat.boatStartX, HEIGHT.canalWater + 0.02, POS.riceBoat.dockZ);
  scene.add(riceBoatModel);
  world.models.riceBoat = riceBoatModel;

  // Shed
  const shedModel = buildShedModel();
  shedModel.group.position.set(POS.shed.x, HEIGHT.farm, POS.shed.z);
  scene.add(shedModel.group);
  mergeMeshGroup(shedModel.group);
  world.models.shed = shedModel;

  // Seed shelf
  const shelfModel = buildSeedShelfModel();
  shelfModel.group.position.set(POS.shelf.x, HEIGHT.farm, POS.shelf.z);
  shelfModel.group.rotation.y = 0.22;
  scene.add(shelfModel.group);
  mergeMeshGroup(shelfModel.group);
  world.models.shelf = shelfModel;

  // Jerrycan (active can stays separate so it can be hidden when carried)
  const jerryModel = buildJerrycanModel();
  jerryModel.group.position.set(POS.jerry.x, HEIGHT.farm, POS.jerry.z);
  scene.add(jerryModel.group);
  mergeMeshGroup(jerryModel.group, (o) => {
    let p = o;
    while (p && p !== jerryModel.group) { if (p === jerryModel.parts.active) return true; p = p.parent; }
    return false;
  });
  world.models.jerry = jerryModel;
  // Gold hint ring under the active jerrycan (pulses when pump is out of fuel)
  const jRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 8, 24), M('#ffd35c', { emissive: '#ffb524', emissiveIntensity: 1.4 }));
  jRing.rotation.x = -Math.PI / 2;
  jRing.position.set(POS.jerry.x, HEIGHT.farm + 0.05, POS.jerry.z);
  jRing.visible = false;
  scene.add(jRing);
  world.models.jerryRing = jRing;

  // Notice board
  const noticeModel = buildNoticeBoardModel();
  noticeModel.group.position.set(POS.notice.x, HEIGHT.farm, POS.notice.z);
  noticeModel.group.rotation.y = 0.42;
  scene.add(noticeModel.group);
  mergeMeshGroup(noticeModel.group);
  world.models.notice = noticeModel;

  // Trader stall
  const traderModel = buildTraderStallModel();
  traderModel.group.position.set(POS.trader.x, HEIGHT.grass, POS.trader.z);
  traderModel.group.rotation.y = 0.62; // angled toward the road & camera so its sign reads clearly
  scene.add(traderModel.group);
  mergeMeshGroup(traderModel.group);
  world.models.trader = traderModel;

  // Packed rice sacks: plump cylindrical woven bags (yellow / white, printed labels) stacked into a neat
  // BLOCK of up to 30 bags on the east bund (2 columns × 8 rows on the ground + second layer of 14).
  const sackGroup = buildRiceSackBlock(30);
  sackGroup.__shown = 0;
  scene.add(sackGroup);
  world.models.combineSacks = sackGroup;

  // Rice porters (công đoàn bốc vác) — 5 workers who carry the sacks down to the cargo boat during a sale
  world.models.porters = [];
  for (let i = 0; i < SALE_PORTERS.count; i++) {
    const pm = buildPorterModel(SALE_PORTERS.shirts[i % SALE_PORTERS.shirts.length], SALE_PORTERS.accents[i % SALE_PORTERS.accents.length]);
    pm.group.visible = false;
    scene.add(pm.group);
    world.models.porters.push(pm);
  }
  // Wooden gangplank from the south bund onto the moored cargo boat
  const gangplank = buildGangplankModel();
  gangplank.visible = false;
  scene.add(gangplank);
  world.models.gangplank = gangplank;

  // Passing sampan (ghe xuồng) that cruises the river and sometimes pulls over to invite the farmer to drink
  const passBoat = buildPassBoatModel();
  passBoat.group.visible = false;
  scene.add(passBoat.group);
  world.models.passBoat = passBoat;

  // "Nhậu trên bờ" set: two seated farmers sharing rice wine & snacks on a mat
  const nhuaSet = buildNhuaSceneModel();
  nhuaSet.group.visible = false;
  scene.add(nhuaSet.group);
  world.models.nhuaSet = nhuaSet;
  // "Nằm nghỉ dưỡng sức ở nhà" scene (shown after a drinking session for 1 full day)
  const restSet = buildRestSceneModel();
  restSet.group.visible = false;
  scene.add(restSet.group);
  world.models.restSet = restSet;
  // Flood-season composite boat ("ghe vỏ lãi") — the farmer sleeps on it while the delta is flooded
  const floodBoat = buildFloodBoatModel();
  floodBoat.group.visible = false;
  scene.add(floodBoat.group);
  world.models.floodBoat = floodBoat;

  // Grain shuttle cart (xe kéo lúa): tractor + trailer carrying sacks from the combine to the bund block
  const harvestCart = buildHarvestCartModel();
  harvestCart.group.visible = false;
  scene.add(harvestCart.group);
  world.models.harvestCart = harvestCart;

  // Village kids who come out to bathe in the west canal on summer afternoons (14:00–17:30)
  world.models.kids = [];
  const kidCols = ['#e07a3a', '#4f9a4a', '#d94f6a', '#3f7fc0', '#e0b13c'];
  const kidSpots = [
    [-14.9, -2.6, 1.25, 0.9, 0.42], [-13.5, -0.3, 1.0, 0.8, -0.36], [-15.2, 1.6, 1.35, 0.7, 0.5],
    [-13.3, 3.6, 0.95, 1.05, 0.38], [-14.3, 5.4, 1.0, 0.9, -0.44]
  ];
  kidSpots.forEach(([cx, cz, rx, rz, speed], i) => {
    const km = buildKidModel(kidCols[i % kidCols.length]);
    km.group.visible = false;
    scene.add(km.group);
    world.models.kids.push({ model: km, cx, cz, rx, rz, phase: i * 1.73, speed, splashAcc: i * 0.07 });
  });
}

function buildDecor() {
  const decor = new THREE.Group();
  scene.add(decor);
  world.decorGroup = decor;

  // ---- Village stilt houses (east side, facing west toward field)
  // (The first house plot is the player's home — built/swapped dynamically via setHomeTier.)
  const house2 = buildHouseModel(1);
  house2.group.position.set(16.7, HEIGHT.grass, 3.9);
  house2.group.rotation.y = -Math.PI / 2;
  decor.add(house2.group);
  // A smaller third house further north-east for village depth
  const house3 = buildHouseModel(0);
  house3.group.position.set(16.45, HEIGHT.grass, 8.15);
  house3.group.rotation.y = -Math.PI / 2;
  house3.group.scale.setScalar(0.86);
  decor.add(house3.group);

  // ---- Palms & tropical trees around the map
  function palm(x, z, scale, seed, baseY = HEIGHT.grass) {
    const p = buildPalmModel(scale, baseY, seed);
    p.group.position.x = x; p.group.position.z = z;
    decor.add(p.group);
    return p;
  }
  // Top grass strip (north of bund)
  palm(-1.5, -16.2, 1.05, 1);
  palm(2.7, -16.5, 1.2, 2);
  palm(6.6, -15.9, 1.0, 3);
  palm(10.4, -16.3, 1.25, 4);
  palm(9.2, -13.7, 0.85, 5);
  // Village / road edge (kept west of x ≈ 17.4 so palm crowns never overhang the expansion plots east of x 20.2)
  palm(17.3, -15.4, 1.15, 6);
  palm(17.2, -6.9, 1.05, 7);
  palm(17.0, 0.9, 0.95, 8);
  palm(13.45, 8.9, 1.1, 9);
  palm(18.0, 9.9, 1.2, 10);
  palm(12.9, -16.1, 0.95, 11);
  // Far background palms — on the open delta BEYOND the expansion farmland (east of x ≈ 70 and north of z ≈ −60);
  // the whole rented-plot block (x 20.2–65.4, z −57.0–10.8) is kept completely clear of trees.
  palm(70.5, 4.0, 1.4, 12, 0.12);
  palm(72.0, -11.0, 1.5, 13, 0.12);
  palm(72.5, -25.5, 1.3, 14, 0.12);
  palm(71.5, -40.0, 1.45, 15, 0.12);
  palm(72.0, -54.0, 1.35, 16, 0.12);
  palm(25.5, -63.0, 1.35, 17, 0.12);
  palm(45.0, -64.0, 1.3, 18, 0.12);
  palm(60.5, -63.5, 1.4, 19, 0.12);
  palm(3.5, -25.5, 1.4, 20, 0.12);
  palm(-4.5, -23.0, 1.25, 21, 0.12);
  // a couple of river-bank palms south of the south river
  palm(24.5, 22.0, 1.45, 22, 0.12);
  palm(58.0, 22.0, 1.35, 23, 0.12);

  function banana(x, z, scale, seed) {
    const b = buildBananaModel(scale, seed);
    b.group.position.set(x, HEIGHT.grass, z);
    decor.add(b.group);
  }
  banana(4.7, -15.3, 1.0, 1);
  banana(16.2, -14.3, 1.05, 2);
  banana(17.3, 6.5, 0.95, 3);
  banana(12.9, 6.9, 0.85, 4);
  banana(8.2, -14.0, 0.82, 5);

  // Bushes / bamboo clumps
  const bushSpots = [
    [0.2, -14.1, '#4f8f47', 1.0], [5.9, -16.7, '#5c9a4d', 0.9], [8.7, -16.0, '#4a8a44', 1.1],
    [12.2, -15.6, '#5b9a50', 0.95], [17.7, -13.4, '#4d8d48', 1.0], [17.6, -3.8, '#57954c', 0.9],
    [17.5, 2.2, '#4a8b45', 1.0], [13.2, 5.3, '#5a9a4f', 0.9], [18.3, 7.6, '#4f8f47', 1.1],
    [15.1, 9.9, '#4f8f47', 1.0], [3.2, -14.3, '#5d9b50', 0.85], [11.4, -14.2, '#4f8f47', 0.85]
  ];
  bushSpots.forEach(([x, z, c, s], i) => {
    const b = buildBushModel(c, s, i + 1);
    b.position.set(x, HEIGHT.grass, z);
    decor.add(b);
  });
  const bamboos = [[7.6, -16.7, 1.0, 1], [11.8, -14.0, 0.9, 2], [17.3, -8.8, 1.05, 3], [13.0, 9.8, 0.95, 4], [0.7, -15.7, 0.9, 5]];
  bamboos.forEach(([x, z, s, seed]) => {
    const b = buildBambooClump(s, seed);
    b.position.set(x, HEIGHT.grass, z);
    decor.add(b);
  });

  // ---- Lotus clusters floating on the canal
  const lotuses = [[-12.25, -3.2, 1], [-11.95, 1.6, 2], [-12.5, 6.6, 3], [1.2, 11.95, 4], [5.6, 12.25, 5], [-6.4, 12.0, 6], [10.3, 12.15, 7], [-15.3, 12.2, 8]];
  lotuses.forEach(([x, z, seed]) => {
    const l = buildLotusCluster(seed);
    l.position.set(x, HEIGHT.canalWater - 0.005, z);
    decor.add(l);
  });

  // ---- Sampan boat drifting in west canal
  const boat = buildBoatModel();
  boat.position.set(-14.4, HEIGHT.canalWater + 0.01, 2.8);
  boat.rotation.y = 0.16;
  boat.userData.noBake = true;
  decor.add(boat);
  world.models.boat = boat;

  // ---- Clouds (low-poly drifting puffs high above the delta)
  world.cloudMat = new THREE.MeshStandardMaterial({ color: 0xfff4e2, roughness: 1, metalness: 0, transparent: true, opacity: 0.62, depthWrite: false, flatShading: true, fog: false });
  const cloudSpots = [
    [-14, 9.5, -18, 3.6], [6, 10.5, -20, 4.4], [19, 9.0, -12, 3.1], [-2, 11.2, -22, 4.0], [11, 8.6, -9, 2.6]
  ];
  cloudSpots.forEach(([x, y, z, s], ci) => {
    const cg = new THREE.Group();
    const parts = [[0, 0, 0, 1.0, 0.42, 0.6], [-1.0, 0.12, 0.1, 0.72, 0.36, 0.48], [1.05, 0.1, -0.05, 0.78, 0.34, 0.5], [0.3, 0.3, 0.15, 0.62, 0.42, 0.42], [-0.35, 0.24, -0.1, 0.55, 0.36, 0.4]];
    for (const [px, py, pz, sx, sy, sz] of parts) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 5), world.cloudMat);
      m.position.set(px * s, py * s, pz * s); m.scale.set(sx * s, sy * s, sz * s);
      cg.add(m);
    }
    cg.position.set(x, y, z);
    cg.userData = { baseX: x, speed: 0.25 + ci * 0.06, span: 34, s, noBake: true };
    decor.add(cg);
    world.clouds.push(cg);
  });

  // ---- Distant birds (tiny low-poly V shapes gliding in circles)
  const birdMat = M('#3b2a1e', { roughness: 0.9 });
  world.birds = [];
  for (let i = 0; i < 5; i++) {
    const bird = new THREE.Group();
    addBox(bird, 0.38, 0.03, 0.06, birdMat, -0.17, 0, 0, { cast: false, rot: [0, 0, 0.28] });
    addBox(bird, 0.38, 0.03, 0.06, birdMat, 0.17, 0, 0, { cast: false, rot: [0, 0, -0.28] });
    addBox(bird, 0.07, 0.05, 0.18, birdMat, 0, 0, 0, { cast: false });
    bird.userData = { radius: 8 + i * 1.9, speed: 0.14 + i * 0.018, phase: i * 1.7, y: 10.5 + i * 0.55, cx: 8, cz: -6, noBake: true };
    decor.add(bird);
    world.birds.push(bird);
  }

  // Batch all static decor into a handful of meshes (one per material) for 60 FPS
  mergeMeshGroup(decor, (o) => _hasNoBakeAncestor(o, decor));
  mergeMeshGroup(boat);
  for (const cg of world.clouds) mergeMeshGroup(cg);
}

/* ============================================================
   FLOOD SEASON VISUALS — giant muddy flood sheet, drifting water hyacinths & branches
   ============================================================ */
function buildFloodVisuals() {
  const geo = new THREE.PlaneGeometry(260, 260);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x7c6a47, transparent: true, opacity: 0, roughness: 0.24, metalness: 0.08,
    normalMap: TEX.waterNormal, depthWrite: false
  });
  const plane = new THREE.Mesh(geo, mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0.75, 0.1, 0.75);
  plane.renderOrder = 4;
  plane.visible = false;
  scene.add(plane);
  // drifting water hyacinth ("lục bình") patches + branches / planks on the flood surface
  const debris = new THREE.Group();
  debris.visible = false;
  const items = [];
  const hyMat = M('#3f8f4a', { roughness: 0.85 }), hyMat2 = M('#67ad55', { roughness: 0.85 }), hyFlower = M('#b58ad8', { roughness: 0.8 }), stickMat = M('#6f4a28', { roughness: 0.95 });
  for (let i = 0; i < 14; i++) {
    const c = new THREE.Group();
    const n = 4 + (i % 4);
    for (let k = 0; k < n; k++) {
      const a = k * 1.7 + i;
      const r = 0.25 + (k % 3) * 0.16;
      addSphere(c, 0.3, k % 2 ? hyMat : hyMat2, Math.cos(a) * r, 0.03, Math.sin(a) * r, { seg: 7, scale: [1, 0.22, 1], cast: false });
      if (k === 0) addSphere(c, 0.08, hyFlower, Math.cos(a) * r + 0.1, 0.12, Math.sin(a) * r + 0.05, { seg: 6, cast: false });
    }
    const fx = -32 + ((i * 37) % 66), fz = -36 + ((i * 53) % 56);
    c.position.set(fx, 0, fz);
    debris.add(c);
    items.push({ obj: c, x: fx, z: fz, phase: i * 1.37, speed: 0.35 + (i % 5) * 0.07 });
  }
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Group();
    addCyl(b, 0.06, 0.075, 1.8 + (i % 3) * 0.4, stickMat, 0, 0.04, 0, { seg: 6, rot: [Math.PI / 2, 0, 0.4] });
    const fx = -26 + ((i * 43) % 56), fz = -30 + ((i * 29) % 46);
    b.position.set(fx, 0, fz);
    debris.add(b);
    items.push({ obj: b, x: fx, z: fz, phase: 2.1 + i * 1.7, speed: 0.5 + (i % 3) * 0.1 });
  }
  scene.add(debris);
  world.floodPlane = plane;
  world.floodDebris = { group: debris, items };
  world.stormFlash = 0; world.stormNextFlash = 3.0;
}
/* Is a world XZ point inside (or near) the current isometric camera view? Used to throttle offscreen animations. */
function isXZOnScreen(x, z, extra = 4) {
  const c = world.cam;
  if (!c || !camera) return true;
  const zz = camera.zoom || 1;
  const dx = x - c.target.x, dz = z - c.target.z;
  const sx = (dx - dz) * 0.70710678, sy = -(dx + dz) * 0.70710678;
  return Math.abs(sx) <= (viewHalfW / zz) + extra && Math.abs(sy) <= (viewHalfH / zz) + extra;
}
/* wind sway multiplier for rice, palms etc. depending on weather / flood */
function weatherSwayMul() {
  if (state.flood && state.flood.active) return 2.3;
  const w = state.weather;
  return w === 'storm' ? 2.6 : w === 'rain' ? 1.7 : w === 'drought' ? 0.72 : w === 'sunny' ? 1.0 : 1.2;
}

/* ============================================================
   WORLD LABELS
   ============================================================ */
function buildLabels() {
  const L = world.labels;
  // Compact labels: small footprint above actors so they never hide characters or their facing direction
  L.tiller = new WorldLabel(scene, 272, 80, 1.42);
  L.pump = new WorldLabel(scene, 272, 80, 1.48);
  L.combine = new WorldLabel(scene, 272, 80, 1.5);
  L.worker = new WorldLabel(scene, 272, 80, 1.42);
  L.balance = new WorldLabel(scene, 288, 94, 1.62);
  L.pest = new WorldLabel(scene, 272, 82, 1.38);
  L.jerry = new WorldLabel(scene, 272, 80, 1.3);
  L.home = new WorldLabel(scene, 272, 80, 1.28);
  L.passBoat = new WorldLabel(scene, 348, 86, 1.42);
  L.rest = new WorldLabel(scene, 364, 88, 1.42);
  L.flood = new WorldLabel(scene, 404, 88, 1.42);
  L.harvestCart = new WorldLabel(scene, 272, 80, 1.38);
  L.plots = PLOT_SPOTS.map(() => new WorldLabel(scene, 384, 112, 1.42));
}

/* ============================================================
   PLAYER HOME — build / swap upgrade tiers
   ============================================================ */
function setHomeTier(tier, animate = false) {
  tier = clamp(Math.round(tier), 0, HOME_TIERS.length - 1);
  state.homeTier = tier;
  if (world.models.home && world.models.home.group) {
    scene.remove(world.models.home.group);
    world.models.home.group.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
  }
  const g = buildHomeModel(tier);
  g.position.set(POS.home.x, HEIGHT.grass, POS.home.z);
  g.rotation.y = -Math.PI / 2 + 0.06;
  mergeMeshGroup(g);
  scene.add(g);
  world.models.home = { group: g, tier };
  if (animate) { world.homeAnim = { t: 0, dur: 0.85 }; g.scale.setScalar(0.72); }
  else { g.scale.setScalar(1); world.homeAnim = null; }
  ui.lastContextKey = '';
  if (typeof updateHUD === 'function') updateHUD(0, true);
}

/* ============================================================
   PUMP HOSES (dynamic when deployed next to canal)
   ============================================================ */
function _addPipeBetween(parent, p1, p2, radius, material) {
  const dir = new THREE.Vector3(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z);
  const len = dir.length();
  if (len < 0.001) return;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8, 1);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, (p1.z + p2.z) / 2);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true; mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}
function clearPumpHoses() {
  const grp = world.pumpHoseGroup;
  if (grp) {
    while (grp.children.length) {
      const ch = grp.children.pop();
      if (ch.geometry) ch.geometry.dispose();
    }
  }
  // Release the custom water-stream materials (the meshes' geometries go with the group above)
  if (world.pumpStream && world.pumpStream.mats) for (const m of world.pumpStream.mats) { try { m.dispose(); } catch (e) { /* noop */ } }
  world.pumpStream = null;
}
/* Suction hoses + blue discharge pipe + water cascade, built at the FIELD EDGE ("gốc ruộng") on any bund side:
   west / east / north / south bund tile that borders the paddy (corner tiles pick the canal-side side). */
function rebuildPumpHoses() {
  clearPumpHoses();
  pump.dischargeEnd = null;
  if (!pump.deployed) return;
  const side = pumpDeploySide();
  if (!side) return;
  pump.canalSide = side;
  const grp = world.pumpHoseGroup;
  const py = groundHeight(pump.x, pump.z);
  const hoseMat = M('#25272a', { roughness: 0.85 });
  const pipeMat = M('#2f86c9', { roughness: 0.45 });      // vivid blue field pipe like the reference photo
  const jointMat = M('#b9c0c6', { metalness: 0.45, roughness: 0.4 });
  const B = BOUNDS;
  const intake = _rotatedOffset(pump.x, py, pump.z, pump.rot, 0.3, 0.72, 0.59);
  const outlet = _rotatedOffset(pump.x, py, pump.z, pump.rot, 0.3, 1.16, 0.27);

  // ---- Suction hose: from the pump intake down to water (direct canal on W/S bunds, along the bund on N/E bunds)
  const hosePts = [];
  if (side === 'west') {
    const c = { x: Math.min(pump.x - 0.95, B.westCanalEdgeX - 0.36), y: -0.46, z: clamp(pump.z + 0.25, B.paddyMinZ, B.paddyMaxZ + 0.6) };
    hosePts.push({ x: pump.x - 0.3, y: py + 0.15, z: pump.z + 0.32 }, c);
  } else if (side === 'south') {
    const c = { x: pump.x + 0.26, y: -0.46, z: Math.max(pump.z + 0.95, B.southCanalEdgeZ + 0.36) };
    hosePts.push({ x: pump.x + 0.3, y: py + 0.15, z: pump.z + 0.42 }, c);
  } else if (side === 'north') {
    // north bund: hose runs west along the north bund to the west canal, then dips into the water
    const zH = clamp(pump.z - 0.36, -12.55, -11.55);
    const cx = B.westCanalEdgeX - 0.36;
    hosePts.push({ x: pump.x - 0.1, y: py + 0.14, z: zH });
    if (pump.x - 0.1 > cx + 0.8) hosePts.push({ x: (pump.x + cx) / 2, y: py + 0.12, z: zH });
    hosePts.push({ x: cx, y: -0.46, z: zH });
  } else { // east bund: hose runs south along the east bund to the south canal
    const xH = clamp(pump.x + 0.38, 11.6, 12.45);
    const cz = B.southCanalEdgeZ + 0.36;
    hosePts.push({ x: xH, y: py + 0.14, z: pump.z + 0.12 });
    if (cz - (pump.z + 0.12) > 1.2) hosePts.push({ x: xH, y: py + 0.12, z: (pump.z + 0.12 + cz) / 2 });
    hosePts.push({ x: xH, y: -0.46, z: cz });
  }
  let prev = intake;
  for (const p of hosePts) { _addPipeBetween(grp, prev, p, 0.075, hoseMat); prev = p; }
  addCyl(grp, 0.095, 0.095, 0.14, jointMat, prev.x, prev.y + 0.1, prev.z, { seg: 8 });

  // ---- Discharge direction into the paddy & mouth position right over the field edge (gốc ruộng)
  let dx = 1, dz = 0;
  if (side === 'west') { dx = 1; dz = 0; }
  else if (side === 'east') { dx = -1; dz = 0; }
  else if (side === 'south') { dx = 0; dz = -1; }
  else { dx = 0; dz = 1; }
  const edge = 0.55;
  let mouth, land;
  if (dx !== 0) {
    const mx = dx > 0 ? B.paddyMinX + edge : B.paddyMaxX - edge;
    const mz = clamp(pump.z + 0.1, B.paddyMinZ + 0.7, B.paddyMaxZ - 0.7);
    mouth = { x: mx, y: 1.24, z: mz };
    land = { x: mx + dx * 0.42, y: 0.07, z: mz };
  } else {
    const mz = dz > 0 ? B.paddyMinZ + edge : B.paddyMaxZ - edge;
    const mx = clamp(pump.x + 0.05, B.paddyMinX + 0.7, B.paddyMaxX - 0.7);
    mouth = { x: mx, y: 1.24, z: mz };
    land = { x: mx, y: 0.07, z: mz + dz * 0.42 };
  }
  // Blue pipe: rises from the pump outlet, elbow, arches over the bund and ends above the paddy edge
  const p1 = { x: outlet.x, y: Math.max(py + 2.05, 2.12), z: outlet.z };
  const p2 = { x: (p1.x + mouth.x) / 2, y: 2.28, z: (p1.z + mouth.z) / 2 };
  _addPipeBetween(grp, outlet, p1, 0.1, pipeMat);
  addSphere(grp, 0.125, jointMat, p1.x, p1.y, p1.z, { seg: 8 });
  _addPipeBetween(grp, p1, p2, 0.1, pipeMat);
  addSphere(grp, 0.125, jointMat, p2.x, p2.y, p2.z, { seg: 8 });
  _addPipeBetween(grp, p2, mouth, 0.105, pipeMat);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.105, 0.24, 10), pipeMat);
  collar.position.set(mouth.x + dx * 0.04, mouth.y - 0.02, mouth.z + dz * 0.04);
  collar.rotation.set(dz * 0.95, 0, -dx * 0.95);
  collar.castShadow = true;
  grp.add(collar);
  pump.dischargeEnd = { x: mouth.x, y: mouth.y, z: mouth.z, dx, dz, landX: land.x, landZ: land.z };

  // ---- Flowing water cascade from the pipe mouth down onto the paddy edge (visible only while the engine runs)
  const wMat1 = new THREE.MeshBasicMaterial({ color: 0xe9f9ff, transparent: true, opacity: 0.84, depthWrite: false });
  const wMat2 = new THREE.MeshBasicMaterial({ color: 0x9fdcf2, transparent: true, opacity: 0.42, depthWrite: false });
  const stream = new THREE.Group();
  stream.visible = false;
  // The cascade starts just past the blue pipe mouth so the pipe itself stays clearly visible above it
  const P0 = new THREE.Vector3(mouth.x + dx * 0.22, mouth.y - 0.08, mouth.z + dz * 0.22);
  const P1 = new THREE.Vector3(mouth.x + dx * 0.44, mouth.y - 0.2, mouth.z + dz * 0.44);
  const P2 = new THREE.Vector3(land.x - dx * 0.04, land.y + 0.4, land.z - dz * 0.04);
  const P3 = new THREE.Vector3(land.x, land.y + 0.02, land.z);
  const curve = new THREE.CatmullRomCurve3([P0, P1, P2, P3]);
  const tubeOuter = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.125, 7, false), wMat2);
  const tubeInner = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.078, 7, false), wMat1);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), wMat1);
  crown.position.set(land.x, land.y + 0.06, land.z);
  crown.scale.set(0.3, 0.13, 0.3);
  const foam = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), wMat2);
  foam.position.set(land.x, land.y + 0.035, land.z);
  foam.scale.set(0.56, 0.05, 0.56);
  stream.add(tubeOuter, tubeInner, crown, foam);
  grp.add(stream);
  world.pumpStream = { group: stream, crown, foam, mats: [wMat1, wMat2], land, mouth, dx, dz };
}

/* ============================================================
   LIGHTING (day/night + weather)
   ============================================================ */
const _skyNight = new THREE.Color(0x25395c), _skyDay = new THREE.Color(0xf2d29c), _skyDusk = new THREE.Color(0xef9a5f);
const _skyOvercast = new THREE.Color(0xb8b4a8), _skyRain = new THREE.Color(0x8f99a3);
const _skyStorm = new THREE.Color(0x5f6b78), _skyDrought = new THREE.Color(0xf3c98c), _skyFlash = new THREE.Color(0xd8e6ff);
const _sunDay = new THREE.Color(0xffe4b8), _sunDusk = new THREE.Color(0xff9558), _sunNight = new THREE.Color(0x92a9e8);
const _skyCur = new THREE.Color(), _sunCur = new THREE.Color(), _colWhite = new THREE.Color(0xffffff);

function updateLighting() {
  const tod = ((state.time / 45) % 1 + 1) % 1;
  const sunH = Math.sin(tod * Math.PI * 2); // -1 midnight, +1 noon
  const day = smoothstep(-0.14, 0.26, sunH);
  const dawnDusk = clamp01(1 - Math.abs(sunH) / 0.46) * (sunH > -0.22 ? 1 : 0.35);

  _skyCur.copy(_skyNight).lerp(_skyDay, day);
  if (dawnDusk > 0) _skyCur.lerp(_skyDusk, dawnDusk * 0.55);
  const wNow = state.weather;
  const flooding = !!(state.flood && state.flood.active);
  if (flooding) _skyCur.lerp(_skyStorm, 0.62 * Math.max(0.35, day));
  else if (wNow === 'overcast') _skyCur.lerp(_skyOvercast, 0.42 * Math.max(0.35, day));
  else if (wNow === 'rain') _skyCur.lerp(_skyRain, 0.55 * Math.max(0.35, day));
  else if (wNow === 'storm') _skyCur.lerp(_skyStorm, 0.68 * Math.max(0.35, day));
  else if (wNow === 'drought') _skyCur.lerp(_skyDrought, 0.52 * Math.max(0.35, day));
  const sf = Math.min(1, (world.stormFlash || 0) * 5.5);
  if (sf > 0) _skyCur.lerp(_skyFlash, sf * 0.8);
  scene.background.copy(_skyCur);
  scene.fog.color.copy(_skyCur);

  _sunCur.copy(_sunNight).lerp(_sunDay, day);
  if (dawnDusk > 0) _sunCur.lerp(_sunDusk, dawnDusk * 0.8);
  sun.color.copy(_sunCur);
  const wx = flooding ? 0.46
    : wNow === 'sunny' ? 1.0 : wNow === 'drought' ? 1.06 : wNow === 'overcast' ? 0.72
    : wNow === 'rain' ? 0.58 : wNow === 'storm' ? 0.42 : 0.85;
  // Moonlit night floor keeps the farm readable after sunset
  sun.intensity = (0.5 + 1.8 * day) * wx * (1 + sf * 0.85);
  hemi.intensity = (0.64 + 0.3 * day) * (0.88 + 0.12 * wx) * (1 + sf * 0.9);
  fillLight.intensity = 0.18 + 0.2 * day;

  // Sun direction orbits; clamp elevation at night so moonlight still gives shape
  const angle = tod * Math.PI * 2;
  const elev = Math.max(0.26, Math.sin(angle));
  sun.position.set(Math.cos(angle) * 22, 7 + elev * 25, 11 + Math.sin(angle + 0.7) * 9);
  sun.target.position.set(0, 0, -1);
  sun.target.updateMatrixWorld();

  const nightAmt = 1 - day;
  if (shedLamp) shedLamp.intensity = nightAmt * 2.3 + ((wNow === 'rain' || wNow === 'storm' || flooding) ? 0.3 : 0);
  if (traderLamp) traderLamp.intensity = nightAmt * 1.7;
  for (const m of world.nightMats) m.emissiveIntensity = 0.2 + nightAmt * 1.5;
  if (world.cloudMat) world.cloudMat.color.copy(_skyCur).lerp(_colWhite, 0.45 + 0.35 * day);
  if (rainSystem) rainSystem.setVisible(wNow === 'rain' || wNow === 'storm' || flooding, wNow === 'storm' || flooding);
}

/* ============================================================
   AMBIENT ANIMATION (always running, real time)
   ============================================================ */
function updateAmbient(realDt, tSec) {
  // average water for paddy plane height
  let ws = 0;
  for (const t of field.tiles) ws += t.waterLevel;
  const avgWater = ws / field.tiles.length;
  updateWaterAmbient(tSec, realDt, avgWater);

  // clouds drift with wrap (racing across the sky during storms / floods)
  const cloudSpd = (state.weather === 'storm' || (state.flood && state.flood.active)) ? 3.0 : state.weather === 'drought' ? 0.6 : 1.0;
  for (const c of world.clouds) {
    c.position.x += c.userData.speed * cloudSpd * realDt;
    if (c.position.x > c.userData.baseX + c.userData.span) c.position.x = c.userData.baseX - c.userData.span;
  }
  // swaying palms / bananas
  for (const s of world.sway) {
    if (s.obj === undefined) continue;
    s.obj.rotation.z = Math.sin(tSec * 1.15 + s.phase) * s.amp;
    s.obj.rotation.x = Math.cos(tSec * 0.85 + s.phase * 1.3) * s.amp * 0.6;
  }
  // Rest scene: gentle breathing of the lying farmer + slow sway of the nón lá + rising "Z z z" above the head
  if (world.models.restSet && state.rest && state.rest.active) {
    const rr = world.models.restSet;
    rr.group.position.set(state.rest.x, groundHeight(state.rest.x, state.rest.z), state.rest.z);
    rr.group.rotation.y = REST.rot || 0;
    if (rr.parts.body) rr.parts.body.position.y = Math.sin(tSec * 1.7) * 0.012;
    if (rr.parts.hat) rr.parts.hat.rotation.z = Math.PI - 0.12 + Math.sin(tSec * 1.7 + 0.4) * 0.02;
    _animateZzz(rr.parts.zzz, tSec, -0.45, 0.66, 0.05, 1.6);
  }
  // Home upgrade pop animation
  if (world.homeAnim && world.models.home) {
    const h = world.homeAnim; h.t += realDt;
    const k = clamp01(h.t / h.dur);
    const c1 = 1.70158, c3 = c1 + 1;
    const e = 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
    world.models.home.group.scale.setScalar(0.72 + 0.28 * e);
    if (k >= 1) { world.models.home.group.scale.setScalar(1); world.homeAnim = null; }
  }
  // sampan boat bobbing on canal
  if (world.models.boat) {
    const b = world.models.boat;
    b.position.y = HEIGHT.canalWater + 0.02 + Math.sin(tSec * 1.25 + 0.6) * 0.045;
    b.rotation.z = Math.sin(tSec * 0.9) * 0.035;
    b.rotation.x = Math.sin(tSec * 1.05 + 1.1) * 0.02;
  }
  // motorboat & cargo rice boat gentle rocking (position/heading are driven by gameplay)
  if (world.models.t70pBoat && world.models.t70pBoat.group.visible) {
    const g = world.models.t70pBoat.group;
    g.rotation.z = Math.sin(tSec * 1.6 + 0.4) * 0.028;
    g.rotation.x = Math.sin(tSec * 1.3) * 0.018;
  }
  if (world.models.riceBoat && world.models.riceBoat.visible) {
    const b = world.models.riceBoat;
    b.rotation.z = Math.sin(tSec * 1.1 + 1.2) * 0.024;
    b.rotation.x = Math.sin(tSec * 0.9 + 0.5) * 0.014;
  }
  // birds circling far over the fields
  if (world.birds) {
    for (const b of world.birds) {
      const u = b.userData;
      const a = tSec * u.speed + u.phase;
      b.position.set(u.cx + Math.cos(a) * u.radius, u.y + Math.sin(a * 2.1) * 0.35, u.cz + Math.sin(a) * u.radius * 0.72);
      b.rotation.y = -a + Math.PI / 2;
      if (b.children.length >= 3) {
        const flap = Math.sin(tSec * 5 + u.phase) * 0.35;
        b.children[0].rotation.z = 0.28 + flap;
        b.children[1].rotation.z = -0.28 - flap;
      }
    }
  }
  // Afternoon kids bathing in the west canal (14:00–17:30 game time)
  if (world.models.kids && world.models.kids.length) {
    const tod = ((state.time / 45) % 1 + 1) % 1;
    const kidsOut = !!state.started && tod >= KIDS_AFTERNOON.startTod && tod <= KIDS_AFTERNOON.endTod;
    state.kidsOut = kidsOut;
    for (const k of world.models.kids) {
      const g = k.model.group;
      if (!kidsOut) { g.visible = false; continue; }
      g.visible = true;
      const a = tSec * k.speed + k.phase;
      const x = k.cx + Math.cos(a) * k.rx, z = k.cz + Math.sin(a) * k.rz;
      const bob = Math.sin(tSec * 3.4 + k.phase) * 0.055;
      g.position.set(x, HEIGHT.canalWater - 0.5 + bob, z);
      g.rotation.y = -a + Math.PI / 2;
      animateFarmer(k.model, tSec * 6.0 + k.phase * 2.1, 1, 0);
      const p = k.model.parts;
      p.armL.rotation.x = -1.45 + Math.sin(tSec * 6.3 + k.phase) * 0.95;
      p.armR.rotation.x = -1.45 - Math.sin(tSec * 6.3 + k.phase) * 0.95;
      p.armL.rotation.z = -0.65; p.armR.rotation.z = 0.65;
      k.splashAcc += realDt;
      if (FX && k.splashAcc > 0.2) {
        k.splashAcc = 0;
        FX.emitSplash(x + rand(-0.22, 0.22), HEIGHT.canalWater + 0.05, z + rand(-0.22, 0.22), 1, 0, 0, 0.6);
        if (Math.random() < 0.3) FX.emitWater(x, HEIGHT.canalWater + 0.04, z, 1, 0.45, 0.95);
      }
    }
  }
  // Expansion plots ("mẫu ruộng mới"): rice clusters grow with each rented plot's progress.
  // PERF: each rented plot owns 784 rice + 784 panicle instances. Updating all of them every frame for all 6 plots
  // was the heaviest JS + GPU-buffer-upload cost in the game. Now: visible plots update at ~15 Hz, offscreen plots
  // at ~2 Hz, instance colours only when growth changed noticeably, and panicle buffers only when ripe.
  if (world.expansionPlots) {
    const C = PLOT_CONFIG, T = C.tile;
    const fill = C.clusterFill != null ? C.clusterFill : 0.75;
    const offsets = [[-0.33, -0.3], [0.32, -0.34], [-0.3, 0.32], [0.34, 0.33]];
    const swayMul = weatherSwayMul();
    for (const vp of world.expansionPlots) {
      const p = state.plots[vp.idx];
      if (!p || !p.rented) { vp.group.visible = false; continue; }
      vp.group.visible = true;
      const growth = p.growth;
      const cpos = plotCenterWorld(p);
      const onScreen = isXZOnScreen(cpos.x, cpos.z, 7);
      const hz = onScreen ? PERF.plotVisualHz : PERF.plotOffscreenHz;
      vp.acc = (vp.acc || 0) + realDt;
      if (vp.acc < 1 / hz) continue;
      vp.acc = 0;
      const emerged = growth > 0.6;
      const h = emerged ? riceHeightFor(growth, 0.8, 100) * 0.92 : 0;
      const col = computeRiceColor(growth, 0, 100, vp.col, 0.7);
      const dummy = vp.dummy;
      const panicles = vp.panicles;
      const swayAmp = (0.05 + 0.02 * Math.min(1, growth / 60)) * swayMul;
      const panicleVis = growth > 68;
      const pVis = panicleVis ? clamp01((growth - 68) / 24) : 0;
      const pg = clamp01((growth - 68) / 32);
      vp.pcol.copy(_pGreenGold).lerp(_pGold, pg);
      const doColors = vp.colG === undefined || Math.abs(growth - vp.colG) > 0.3;
      if (doColors) vp.colG = growth;
      const writePanicles = panicleVis || vp.hadPanicles;
      let idx = 0;
      for (let cz = 0; cz < C.rows; cz++) {
        for (let cxx = 0; cxx < C.cols; cxx++) {
          const tx = p.x0 + (cxx + 0.5) * T, tz = p.z0 + (cz + 0.5) * T;
          for (let k = 0; k < 4; k++) {
            const ox = offsets[k][0], oz = offsets[k][1];
            // each tile shows ~clusterFill of its 4 clusters (leaves tilled mud / water visible between clumps)
            const nz = (((cxx * 31 + cz * 17 + k * 13 + vp.idx * 7) % 100) + 100) % 100 / 100;
            const shown = nz < fill;
            if (!emerged || !shown) {
              dummy.position.set(tx + ox, -0.25, tz + oz); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.001, 0.001, 0.001);
              dummy.updateMatrix();
              vp.rice.setMatrixAt(idx, dummy.matrix);
              if (doColors) vp.rice.setColorAt(idx, col);
              if (writePanicles) {
                panicles.setMatrixAt(idx, dummy.matrix);
                if (doColors) panicles.setColorAt(idx, vp.pcol);
              }
              idx++;
              continue;
            }
            const phase = (cxx * 0.7 + cz * 1.1 + k * 1.71 + vp.idx);
            const sway = Math.sin(tSec * 1.55 + phase) * swayAmp;
            dummy.position.set(tx + ox, 0.29, tz + oz);
            dummy.rotation.set(sway * 0.55, phase * 0.7, sway);
            const wK = 0.98 + 0.1 * nz;
            dummy.scale.set(wK, h, wK);
            dummy.updateMatrix();
            vp.rice.setMatrixAt(idx, dummy.matrix);
            if (doColors) {
              vp.col2.copy(col).multiplyScalar(0.93 + 0.1 * ((nz * 7.3) % 1));
              vp.rice.setColorAt(idx, vp.col2);
            }
            if (pVis > 0.01) {
              dummy.position.set(tx + ox, 0.29 + h * 0.9, tz + oz);
              dummy.rotation.set(sway * 0.5, phase * 0.7, -0.62 + sway * 0.6);
              const ps = pVis * (0.78 + 0.25 * fill) * 1.1;
              dummy.scale.set(ps, ps, ps);
              dummy.updateMatrix();
              panicles.setMatrixAt(idx, dummy.matrix);
              if (doColors) panicles.setColorAt(idx, vp.pcol);
            } else if (writePanicles) {
              dummy.position.set(tx + ox, -0.25, tz + oz); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.001, 0.001, 0.001);
              dummy.updateMatrix();
              panicles.setMatrixAt(idx, dummy.matrix);
              if (doColors) panicles.setColorAt(idx, vp.pcol);
            }
            idx++;
          }
        }
      }
      vp.rice.instanceMatrix.needsUpdate = true;
      if (doColors && vp.rice.instanceColor) vp.rice.instanceColor.needsUpdate = true;
      if (writePanicles) {
        panicles.instanceMatrix.needsUpdate = true;
        if (doColors && panicles.instanceColor) panicles.instanceColor.needsUpdate = true;
      }
      vp.hadPanicles = panicleVis;
      vp.water.position.y = 0.33 + Math.sin(tSec * 1.3 + vp.idx) * 0.01;
    }
  }
  // Caretakers ("công canh tác"): each hired caretaker walks the bund of its own rented plot in parallel,
  // pauses once per loop at the far corner to hoe the bund, then keeps patrolling (staggered per plot).
  // Care rule: if the owner hasn't visited the plot for more than 2 days, the caretaker stops and waits
  // (drooping, no hoeing) until the farmer comes by — after a visit they get a short speed-up (boostT).
  if (world.caretakers) {
    const C = PLOT_CONFIG, T = C.tile;
    const W = C.cols * T, D = C.rows * T, pad = 0.28;
    const w = W + pad * 2, d = D + pad * 2, per = 2 * (w + d);
    const pause = 3.2, speed = 0.95, cycle = per + pause;
    for (const ct of world.caretakers) {
      const p = state.plots[ct.idx];
      if (!p || !p.rented || !p.worker) { ct.model.group.visible = false; continue; }
      ct.model.group.visible = true;
      const overdue = plotIsOverdue(p);
      const boosted = p.boostT > 0;
      // patrol progress is kept in "work time" → the caretaker freezes in place while the plot is overdue
      if (!overdue) ct.workT = (ct.workT || 0) + realDt * (boosted ? 1.25 : 1);
      const u = (((ct.workT || 0) * speed + ct.offset) % cycle + cycle) % cycle;
      const moving = u <= per;
      const dist = moving ? u : 0;
      const bx0 = p.x0 - pad, bz0 = p.z0 - pad, bx1 = bx0 + w, bz1 = bz0 + d;
      let x, z, dirX = 1, dirZ = 0;
      if (dist < w) { x = bx0 + dist; z = bz0; dirX = 1; dirZ = 0; }
      else if (dist < w + d) { x = bx1; z = bz0 + (dist - w); dirX = 0; dirZ = 1; }
      else if (dist < 2 * w + d) { x = bx1 - (dist - w - d); z = bz1; dirX = -1; dirZ = 0; }
      else { x = bx0; z = bz1 - (dist - 2 * w - d); dirX = 0; dirZ = -1; }
      // face the walking direction (smooth turn at the corners)
      const targetRot = Math.atan2(dirX, dirZ);
      let da = targetRot - ct.rot;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      ct.rot += da * Math.min(1, realDt * 9);
      const m = ct.model;
      m.group.position.set(x, 0.42, z);
      m.group.rotation.y = ct.rot;
      if (overdue) {
        // neglected plot: stands still, drooping, waiting for the owner's visit
        ct.phase += realDt * 1.2;
        animateFarmer(m, ct.phase, 0, 0);
        m.parts.body.rotation.x = -0.07 + Math.sin(ct.phase) * 0.015;
        m.parts.head.rotation.x = 0.22;
        m.parts.armR.rotation.x = 0.25; m.parts.armL.rotation.x = -0.2;
        m.parts.body.position.y = 0;
      } else if (moving) {
        ct.phase += realDt * (boosted ? 9.2 : 7.4);
        animateFarmer(m, ct.phase, 1, 0);
        m.parts.head.rotation.x = 0.03;
      } else {
        // pause at the corner & hoe the bund
        ct.phase += realDt * (boosted ? 2.8 : 2.2);
        animateFarmer(m, ct.phase, 0, 0);
        const sw = Math.sin(tSec * (boosted ? 6.8 : 5.2) + ct.idx);
        m.parts.armR.rotation.x = -1.15 + sw * 0.75;
        m.parts.armR.rotation.z = 0.1;
        m.parts.body.rotation.x = 0.12 + sw * 0.1;
        m.parts.body.position.y = 0;
        m.parts.head.rotation.x = 0.03;
      }
    }
  }
  // Animated sluice breach channels: flowing water pulses while the sluice is open
  if (world.drainHoles) {
    for (const h of world.drainHoles) {
      if (!h.flow.visible) continue;
      const pulse = 0.86 + Math.sin(tSec * 9 + h.x) * 0.14;
      h.f2.scale.x = pulse; h.f1.scale.x = 0.92 + Math.sin(tSec * 5.3 + h.z) * 0.08;
      h.f2.material.opacity = 0.68 + Math.sin(tSec * 11 + h.z) * 0.12;
    }
  }
  // ---- Flood season ("mùa lũ miền Tây"): muddy flood water sheet, drifting hyacinths & the ghe vỏ lãi sleeper
  const fl = state.flood;
  const fp = world.floodPlane;
  if (fp) {
    const act = !!(fl && fl.active && fl.level > 0.02);
    fp.visible = act;
    if (act) {
      fp.position.y = fl.level;
      fp.material.opacity = clamp01(fl.level / 0.7) * (fl.abnormal ? 0.95 : 0.9);
      fp.material.color.setHex(fl.abnormal ? 0x584630 : 0x7c6a47);
      if (TEX.waterNormal) { TEX.waterNormal.offset.x = (tSec * (fl.abnormal ? 0.024 : 0.014)) % 1; TEX.waterNormal.offset.y = (tSec * (fl.abnormal ? 0.013 : 0.008)) % 1; }
    }
  }
  if (world.floodDebris) {
    const actD = !!(fl && fl.active && fl.level > 0.3);
    world.floodDebris.group.visible = actD;
    if (actD) {
      for (const it of world.floodDebris.items) {
        it.x += it.speed * realDt;
        if (it.x > 34) it.x = -34;
        const bob = Math.sin(tSec * 1.4 + it.phase) * 0.05;
        it.obj.position.set(it.x, fl.level + 0.02 + bob, it.z + Math.sin(tSec * 0.7 + it.phase) * 0.15);
        it.obj.rotation.y = Math.sin(tSec * 0.5 + it.phase) * 0.4;
      }
    }
  }
  const fb = world.models.floodBoat;
  if (fb) {
    const actB = !!(fl && fl.active && fl.level > 0.35);
    fb.group.visible = actB;
    if (actB) {
      const bob = Math.sin(tSec * 1.25) * 0.05, roll = Math.sin(tSec * 1.05 + 0.6) * 0.035;
      fb.group.position.set(FLOOD.boatX, fl.level + 0.04 + bob, FLOOD.boatZ);
      fb.group.rotation.set(roll * 0.6, 0.18 + Math.sin(tSec * 0.33) * 0.08, roll);
      if (fb.parts.sleeper) fb.parts.sleeper.position.y = 0.44 + Math.sin(tSec * 1.7) * 0.01;
      _animateZzz(fb.parts.zzz, tSec, -0.28, 0.86, 0.05, 1.65);
    }
  }
  // lightning flashes during storms & flood season (brightness applied in updateLighting)
  if (state.weather === 'storm' || (fl && fl.active)) {
    world.stormNextFlash -= realDt;
    if (world.stormNextFlash <= 0) {
      world.stormFlash = fl && fl.abnormal ? 0.3 : 0.24;
      world.stormNextFlash = (fl && fl.abnormal ? 0.8 : 1.6) + Math.random() * (fl && fl.abnormal ? 1.6 : 3.2);
    }
  }
  if (world.stormFlash > 0) world.stormFlash = Math.max(0, world.stormFlash - realDt);
  if (rainSystem) rainSystem.update(realDt);
}

/* ============================================================
   INIT WORLD
   ============================================================ */
function initWorld() {
  initRenderer();
  FX = new ParticleManager(scene);
  rainSystem = new RainSystem(scene, 520);
  initTextures();
  buildTerrain();
  buildWater();
  buildFieldMeshes();
  buildSceneModels();
  buildDrainHoles();
  buildDecor();
  buildExpansionPlots();
  buildCaretakers();
  buildFloodVisuals();
  setHomeTier(state.homeTier || 0, false); // player's starting home: Nhà lá
  buildLabels();
  world._skyTint = new THREE.Color();
  world.cam = {
    zoom: 1, zoomGoal: 1,
    target: new THREE.Vector3(0, 0, 0), targetGoal: new THREE.Vector3(0, 0, 0),
    follow: true, dragging: null,
    raycaster: new THREE.Raycaster(), ndc: new THREE.Vector2(),
    plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4), hit: new THREE.Vector3()
  };
  camera.zoom = 1;
  applyCameraFrustum();
  onResize();
  updateZoomUI();
  window.addEventListener('resize', onResize);
  const canvas = renderer.domElement;
  // Mouse wheel / trackpad pinch: smooth zoom (cursor-anchored when follow is off)
  canvas.addEventListener('wheel', (e) => {
    if (state.modalOpen || !state.started) return;
    e.preventDefault();
    const dy = clamp(e.deltaY, -140, 140);
    zoomBy(Math.exp(-dy * 0.0020), e.clientX, e.clientY);
  }, { passive: false });
  // Right / middle mouse drag: pan camera freely (turns follow off; 🎯 button re-enables follow)
  canvas.addEventListener('pointerdown', (e) => {
    if (!state.started || state.modalOpen) return;
    if (e.button === 1 || e.button === 2) {
      const c = world.cam;
      c.dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      if (c.follow) { c.follow = false; updateZoomUI(); }
      if (typeof hideCursorHint === 'function') hideCursorHint();
      e.preventDefault();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const c = world.cam;
    if (c.dragging && c.dragging.id === e.pointerId) {
      const dx = e.clientX - c.dragging.x, dy = e.clientY - c.dragging.y;
      c.dragging.x = e.clientX; c.dragging.y = e.clientY;
      panCameraByPixels(dx, dy);
    }
  });
  const endCamPan = (e) => {
    const c = world.cam;
    if (c.dragging && c.dragging.id === e.pointerId) {
      c.dragging = null;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    }
  };
  canvas.addEventListener('pointerup', endCamPan);
  canvas.addEventListener('pointercancel', endCamPan);
  updateLighting();
}
