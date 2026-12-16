/* ============================================================
   LÚA MIỀN TÂY — particles.js
   GPU point-sprite particle pools, floating 3D WorldLabels,
   and the rain line system.
   ============================================================ */
'use strict';

/* Pixels per world unit — updated by world.js on resize / zoom */
let pxPerUnit = 30;

/* Linear-space color palette for particles (converted via THREE.Color) */
function _lin(hex) { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }
const PCOL = {
  mud: [_lin('#6b4424'), _lin('#8a5a30'), _lin('#4d2f18'), _lin('#9c6a3a')],
  smoke: [_lin('#b8b2a8'), _lin('#8e8a84'), _lin('#d8d2c6'), _lin('#6f6a63')],
  smokeDark: [_lin('#4c4844'), _lin('#66615c'), _lin('#3a3633')],
  mist: [_lin('#ffffff'), _lin('#e8f7ff'), _lin('#f5fbff')],
  fert: [_lin('#7fcf6a'), _lin('#b7e07a'), _lin('#e6d68a'), _lin('#5fae5a')],
  water: [_lin('#d8f4ff'), _lin('#9fdcf2'), _lin('#ffffff'), _lin('#6cc4e0')],
  seed: [_lin('#f5c84c'), _lin('#ffe08a'), _lin('#e0a82e')],
  chaff: [_lin('#ffd66b'), _lin('#f2b63c'), _lin('#fff0b0')],
  sparkle: [_lin('#ffe38a'), _lin('#fff8d8'), _lin('#ffc94a')]
};

const PARTICLE_VS = `
  attribute float aSize;
  attribute vec4 aColor;
  varying vec4 vColor;
  uniform float uPxPerUnit;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPxPerUnit, 1.0, 96.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const PARTICLE_FS = `
  varying vec4 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.12, d);
    gl_FragColor = vec4(vColor.rgb, vColor.a * a);
    #include <colorspace_fragment>
  }
`;

class ParticlePool {
  constructor(scene, max) {
    this.max = max;
    this.particles = [];
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 4);
    this.sizes = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.uniforms = { uPxPerUnit: { value: pxPerUnit } };
    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VS, fragmentShader: PARTICLE_FS, uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    this.geometry = geo;
    scene.add(this.points);
  }
  emit(p) {
    if (this.particles.length >= this.max) {
      // recycle the oldest (index 0) by overwriting it
      this.particles.shift();
    }
    p.age = 0;
    p.life = p.life || 0.6;
    p.size = p.size || 0.1;
    p.sizeEnd = p.sizeEnd === undefined ? p.size : p.sizeEnd;
    p.alpha = p.alpha === undefined ? 1 : p.alpha;
    p.alphaEnd = p.alphaEnd === undefined ? 0 : p.alphaEnd;
    p.gravity = p.gravity === undefined ? 0 : p.gravity;
    p.drag = p.drag === undefined ? 0 : p.drag;
    this.particles.push(p);
  }
  update(dt) {
    const arr = this.particles;
    let write = 0;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy += p.gravity * dt;
      if (p.drag > 0) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vz *= f; p.vy *= p.dragY ? f : 1; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.age / p.life;
      if (p.ground !== undefined && p.y < p.ground) { p.y = p.ground; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; }
      const size = p.size + (p.sizeEnd - p.size) * k;
      const alpha = p.alpha + (p.alphaEnd - p.alpha) * k;
      arr[write] = p;
      this.positions[write * 3] = p.x; this.positions[write * 3 + 1] = p.y; this.positions[write * 3 + 2] = p.z;
      this.colors[write * 4] = p.c[0]; this.colors[write * 4 + 1] = p.c[1]; this.colors[write * 4 + 2] = p.c[2]; this.colors[write * 4 + 3] = alpha;
      this.sizes[write] = size;
      write++;
    }
    arr.length = write;
    this.geometry.setDrawRange(0, write);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
  }
  clear() { this.particles.length = 0; this.geometry.setDrawRange(0, 0); }
}

class ParticleManager {
  constructor(scene) {
    this.scene = scene;
    this.pools = {
      mud: new ParticlePool(scene, 340),
      smoke: new ParticlePool(scene, 300),
      mist: new ParticlePool(scene, 620),
      water: new ParticlePool(scene, 480),
      seed: new ParticlePool(scene, 340),
      chaff: new ParticlePool(scene, 420),
      sparkle: new ParticlePool(scene, 240)
    };
  }
  setPxPerUnit(v) { pxPerUnit = v; for (const k in this.pools) this.pools[k].uniforms.uPxPerUnit.value = v; }
  update(dt) { for (const k in this.pools) this.pools[k].update(dt); }

  emitMud(x, y, z, n = 3) {
    const c = PCOL.mud;
    for (let i = 0; i < n; i++) {
      this.pools.mud.emit({
        x: x + rand(-0.28, 0.28), y: y + rand(0.05, 0.18), z: z + rand(-0.28, 0.28),
        vx: rand(-1.0, 1.0), vy: rand(1.1, 2.5), vz: rand(-1.0, 1.0),
        gravity: -9.5, life: rand(0.45, 0.85), size: rand(0.07, 0.15), sizeEnd: rand(0.04, 0.08),
        alpha: 1, alphaEnd: 0.7, c: pick(c), ground: y + 0.03, drag: 0.4
      });
    }
  }
  emitSmoke(x, y, z, scale = 1, dark = false) {
    const pal = dark ? PCOL.smokeDark : PCOL.smoke;
    this.pools.smoke.emit({
      x: x + rand(-0.05, 0.05), y, z: z + rand(-0.05, 0.05),
      vx: rand(-0.22, 0.28), vy: rand(0.85, 1.5) * scale, vz: rand(-0.2, 0.24),
      gravity: 0.35, drag: 0.7, life: rand(0.95, 1.6), size: rand(0.18, 0.28) * scale, sizeEnd: rand(0.5, 0.76) * scale,
      alpha: dark ? 0.42 : 0.34, alphaEnd: 0, c: pick(pal)
    });
  }
  emitMist(x, y, z, n = 2, radius = 0.55, up = 0.35) {
    const c = PCOL.mist;
    for (let i = 0; i < n; i++) {
      this.pools.mist.emit({
        x: x + rand(-radius, radius), y: y + rand(-0.1, 0.25), z: z + rand(-radius, radius),
        vx: rand(-0.45, 0.45), vy: rand(0.05, up), vz: rand(-0.45, 0.45),
        gravity: 0.08, drag: 1.6, life: rand(0.65, 1.15), size: rand(0.07, 0.15), sizeEnd: rand(0.28, 0.46),
        alpha: 0.55, alphaEnd: 0, c: pick(c)
      });
    }
  }
  emitWater(x, y, z, n = 2, spread = 0.5, up = 1.6) {
    const c = PCOL.water;
    for (let i = 0; i < n; i++) {
      this.pools.water.emit({
        x: x + rand(-0.08, 0.08), y, z: z + rand(-0.08, 0.08),
        vx: rand(-spread, spread), vy: rand(up * 0.4, up), vz: rand(-spread, spread),
        gravity: -8.2, drag: 0.2, life: rand(0.4, 0.72), size: rand(0.055, 0.12), sizeEnd: rand(0.035, 0.07),
        alpha: 0.92, alphaEnd: 0.25, c: pick(c), ground: y - 0.5, rain: true
      });
    }
  }
  emitSplash(x, y, z, n = 7, dirX = 0, dirZ = 0, power = 1) {
    const c = PCOL.water;
    for (let i = 0; i < n; i++) {
      this.pools.water.emit({
        x: x + rand(-0.12, 0.12), y, z: z + rand(-0.12, 0.12),
        vx: dirX * rand(0.6, 1.8) * power + rand(-1.1, 1.1) * power,
        vy: rand(1.3, 2.9) * power,
        vz: dirZ * rand(0.6, 1.8) * power + rand(-1.1, 1.1) * power,
        gravity: -8.5, drag: 0.2, life: rand(0.42, 0.8), size: rand(0.06, 0.14), sizeEnd: rand(0.03, 0.06),
        alpha: 0.95, alphaEnd: 0.2, c: pick(c), ground: y - 0.35
      });
    }
  }
  /* Pump jet: thick ballistic water stream from the blue pipe mouth arcing down onto the paddy edge */
  emitPumpJet(x, y, z, landX, landZ, power = 1) {
    const c = PCOL.water;
    for (let i = 0; i < 2; i++) {
      const T = rand(0.36, 0.5);
      const tx = landX + rand(-0.28, 0.28), tz = landZ + rand(-0.28, 0.28), ty = 0.09;
      const g = -8.6;
      this.pools.water.emit({
        x: x + rand(-0.05, 0.05), y: y - 0.03, z: z + rand(-0.05, 0.05),
        vx: (tx - x) / T, vy: (ty - y - 0.5 * g * T * T) / T, vz: (tz - z) / T,
        gravity: g, drag: 0, life: T, size: rand(0.11, 0.21) * power, sizeEnd: rand(0.07, 0.13),
        alpha: 0.95, alphaEnd: 0.5, c: pick(c), ground: 0.05
      });
    }
  }
  emitSeedArc(sx, sy, sz, tx, ty, tz) {
    const c = PCOL.seed;
    const n = randi(4, 7);
    for (let i = 0; i < n; i++) {
      const T = rand(0.38, 0.58);
      const dx = tx + rand(-0.55, 0.55) - sx;
      const dz = tz + rand(-0.55, 0.55) - sz;
      const dy = ty + rand(-0.08, 0.05) - sy;
      const g = -8.5;
      this.pools.seed.emit({
        x: sx + rand(-0.08, 0.08), y: sy, z: sz + rand(-0.08, 0.08),
        vx: dx / T, vy: (dy - 0.5 * g * T * T) / T, vz: dz / T,
        gravity: g, drag: 0, life: T, size: rand(0.055, 0.1), sizeEnd: rand(0.04, 0.07),
        alpha: 1, alphaEnd: 0.8, c: pick(c), ground: ty + 0.04
      });
    }
  }
  emitChaff(x, y, z, n = 2, spread = 0.9) {
    const c = PCOL.chaff;
    for (let i = 0; i < n; i++) {
      this.pools.chaff.emit({
        x: x + rand(-0.45, 0.45), y: y + rand(0.1, 0.9), z: z + rand(-0.45, 0.45),
        vx: rand(-spread, spread), vy: rand(0.5, 2.1), vz: rand(-spread, spread),
        gravity: -1.9, drag: 1.1, life: rand(0.75, 1.4), size: rand(0.055, 0.12), sizeEnd: rand(0.035, 0.07),
        alpha: 0.95, alphaEnd: 0.15, c: pick(c)
      });
    }
  }
  emitSparkle(x, y, z, n = 10, radius = 0.6) {
    const c = PCOL.sparkle;
    for (let i = 0; i < n; i++) {
      this.pools.sparkle.emit({
        x: x + rand(-radius, radius), y: y + rand(0, radius), z: z + rand(-radius, radius),
        vx: rand(-0.5, 0.5), vy: rand(0.7, 1.8), vz: rand(-0.5, 0.5),
        gravity: -0.6, drag: 1.4, life: rand(0.6, 1.15), size: rand(0.07, 0.15), sizeEnd: rand(0.03, 0.06),
        alpha: 1, alphaEnd: 0, c: pick(c)
      });
    }
  }
  emitMistBurst(x, y, z, n = 12, radius = 0.8) {
    const c = PCOL.mist;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(0.3, 1.4);
      this.pools.mist.emit({
        x: x + rand(-0.2, 0.2), y: y + rand(0.1, 0.5), z: z + rand(-0.2, 0.2),
        vx: Math.cos(a) * sp, vy: rand(0.1, 0.7), vz: Math.sin(a) * sp,
        gravity: 0.05, drag: 2.4, life: rand(0.7, 1.3), size: rand(0.08, 0.17), sizeEnd: rand(0.34, 0.55),
        alpha: 0.6, alphaEnd: 0, c: pick(c)
      });
    }
  }
  /* T70P sowing drone: golden rice grains falling in an arc from the aircraft to the paddy */
  emitDroneSeed(x, y, z, tx, tz, n = 1) {
    const c = PCOL.seed;
    for (let i = 0; i < n; i++) {
      const px = x + rand(-0.8, 0.8), pz = z + rand(-1.2, 1.2), py = y;
      const T = rand(0.62, 0.82);
      const g = -8.5, ty = 0.1;
      this.pools.seed.emit({
        x: px, y: py, z: pz,
        vx: (tx + rand(-0.35, 0.35) - px) / T,
        vy: (ty - py - 0.5 * g * T * T) / T,
        vz: (tz + rand(-0.35, 0.35) - pz) / T,
        gravity: g, drag: 0, life: T, size: rand(0.06, 0.11), sizeEnd: rand(0.035, 0.07),
        alpha: 1, alphaEnd: 0.75, c: pick(c), ground: ty + 0.03
      });
    }
  }
  /* T70P fertilizer drone: green-gold NPK granules cascading onto the crop */
  emitFert(x, y, z, tx, tz, n = 1) {
    const c = PCOL.fert;
    for (let i = 0; i < n; i++) {
      const px = x + rand(-0.9, 0.9), pz = z + rand(-1.3, 1.3), py = y;
      const T = rand(0.55, 0.78);
      const g = -8.0, ty = 0.55 + rand(0, 0.3);
      this.pools.chaff.emit({
        x: px, y: py, z: pz,
        vx: (tx + rand(-0.5, 0.5) - px) / T,
        vy: (ty - py - 0.5 * g * T * T) / T,
        vz: (tz + rand(-0.5, 0.5) - pz) / T,
        gravity: g, drag: 0, life: T, size: rand(0.055, 0.1), sizeEnd: rand(0.035, 0.06),
        alpha: 0.95, alphaEnd: 0.45, c: pick(c)
      });
    }
  }
}

/* ============================================================
   WorldLabel — sprite with a 2D canvas that always faces camera
   ============================================================ */
class WorldLabel {
  constructor(scene, w = 384, h = 112, scale = 1) {
    this.w = w; this.h = h; this.scale = scale;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w; this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.material = new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, fog: false });
    this.sprite = new THREE.Sprite(this.material);
    this.baseW = 3.5 * scale;
    this.baseH = this.baseW * (h / w);
    const zf = (typeof viewHalfH === 'number') ? clamp(viewHalfH / 19.2, 1.0, 1.35) : 1;
    this.sprite.scale.set(this.baseW * zf, this.baseH * zf, 1);
    this.sprite.renderOrder = 60;
    this.sprite.visible = false;
    scene.add(this.sprite);
    this.visible = false;
    this.lastKey = '';
  }
  setZoomScale(f) { this.sprite.scale.set(this.baseW * f, this.baseH * f, 1); }
  setVisible(v) { this.visible = !!v; this.sprite.visible = this.visible; }
  setPos(x, y, z) { this.sprite.position.set(x, y, z); }
  redraw() { this.texture.needsUpdate = true; }
}

function _rr(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
function _labelBg(ctx, w, h, border = 'rgba(255,220,150,.55)', bgTop = 'rgba(36,25,14,.92)', bgBot = 'rgba(20,14,8,.92)') {
  ctx.clearRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, bgTop); g.addColorStop(1, bgBot);
  _rr(ctx, 3, 3, w - 6, h - 6, Math.min(17, h * 0.25));
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = border; ctx.stroke();
}

const LABEL_FONT = '"Be Vietnam Pro","Avenir Next","Segoe UI",Arial,sans-serif';

/* Compact machine / worker label (canvas 272x80) with optional progress bar */
function drawBarLabel(label, opts) {
  const { w, h, ctx } = label;
  const { icon = '', title = '', sub = '', sub2 = '', value = null, color = '#f5b942', warn = false } = opts;
  _labelBg(ctx, w, h, warn ? 'rgba(255,120,95,.8)' : 'rgba(255,220,150,.55)');
  ctx.textBaseline = 'middle';
  const titleTxt = icon ? icon + ' ' + title : title;
  // Auto-fit title + right-aligned sub inside the compact canvas
  let ts = 26, ss = 17;
  ctx.font = `900 ${ts}px ${LABEL_FONT}`;
  const tw = ctx.measureText(titleTxt).width;
  let sw = 0;
  if (sub) { ctx.font = `800 ${ss}px ${LABEL_FONT}`; sw = ctx.measureText(sub).width; }
  const avail = w - 32 - 8;
  if (sub && tw + sw > avail) {
    const k = avail / (tw + sw);
    ts = Math.max(16, ts * k); ss = Math.max(12, ss * k);
  } else if (tw > avail) {
    ts = Math.max(16, ts * avail / tw);
  }
  ctx.font = `900 ${ts.toFixed(1)}px ${LABEL_FONT}`;
  ctx.fillStyle = '#fff4dd';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
  const hasBar = value !== null && value !== undefined;
  const hasSub2 = !!sub2;
  const ty = hasBar ? (hasSub2 ? h * 0.30 : h * 0.37) : (hasSub2 ? h * 0.36 : h / 2);
  ctx.fillText(titleTxt, 16, ty);
  if (sub) {
    ctx.font = `800 ${ss.toFixed(1)}px ${LABEL_FONT}`;
    ctx.fillStyle = warn ? '#ffd0c4' : '#f3d59c';
    ctx.textAlign = 'right';
    ctx.fillText(sub, w - 16, ty + 0.5);
  }
  if (hasSub2) {
    // Optional second line (right-aligned, amber) above the bar — used by the expansion-plot labels
    let s2s = 16.5;
    ctx.font = `800 ${s2s}px ${LABEL_FONT}`;
    const w2 = ctx.measureText(sub2).width;
    if (w2 > avail - 4) s2s = Math.max(12, s2s * (avail - 4) / w2);
    ctx.font = `800 ${s2s.toFixed(1)}px ${LABEL_FONT}`;
    ctx.fillStyle = warn ? '#ffe1d6' : '#ffd98f';
    ctx.textAlign = 'right';
    ctx.fillText(sub2, w - 16, hasBar ? h * 0.62 : ty + 24);
  }
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  if (hasBar) {
    const bx = 16, bw = w - 32, by = h - 21, bh = 9;
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    _rr(ctx, bx, by, bw, bh, 5); ctx.fill();
    const v = clamp01(value);
    if (v > 0.005) {
      const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, color); grad.addColorStop(1, '#ffe8a8');
      ctx.fillStyle = warn ? '#ff7c66' : grad;
      _rr(ctx, bx, by, Math.max(6, bw * v), bh, 5); ctx.fill();
    }
  }
  label.redraw();
}

/* Compact red / amber warning label (canvas 272x82) */
function drawWarnLabel(label, { title = '', sub = '', color = '#f26a5a', icon = '⚠️', fill = 'rgba(48,17,13,.95)' }) {
  const { w, h, ctx } = label;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, fill); g.addColorStop(1, 'rgba(22,10,8,.95)');
  ctx.clearRect(0, 0, w, h);
  _rr(ctx, 3, 3, w - 6, h - 6, 17);
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = color; ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
  const titleTxt = `${icon} ${title}`;
  let ts = 27, ss = 17.5;
  ctx.font = `900 ${ts}px ${LABEL_FONT}`;
  const tw = ctx.measureText(titleTxt).width, avail = w - 34;
  if (tw > avail) ts = Math.max(16, ts * avail / tw);
  ctx.font = `900 ${ts.toFixed(1)}px ${LABEL_FONT}`;
  ctx.fillStyle = '#fff2de';
  ctx.fillText(titleTxt, 16, sub ? 28 : h / 2);
  if (sub) {
    ctx.font = `800 ${ss}px ${LABEL_FONT}`;
    const sw = ctx.measureText(sub).width;
    if (sw > avail) ss = Math.max(12, ss * avail / sw);
    ctx.font = `800 ${ss.toFixed(1)}px ${LABEL_FONT}`;
    ctx.fillStyle = '#ffd3b8';
    ctx.fillText(sub, 17, 57);
  }
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  label.redraw();
}

/* Compact balance gauge while hauling the D12 pump cart (canvas 288x94) */
function drawBalanceLabel(label, bal) {
  const { w, h, ctx } = label;
  const a = Math.abs(clamp(bal, -1, 1));
  const tone = a < 0.45 ? '#69d66f' : a < 0.75 ? '#ffb347' : '#ff5d4a';
  _labelBg(ctx, w, h, tone, 'rgba(34,25,14,.93)', 'rgba(18,13,8,.93)');
  ctx.textBaseline = 'middle';
  const bTitle = '⚖️ CÂN BẰNG';
  const tipText = a < 0.2 ? 'THẲNG' : bal < 0 ? 'NGHIÊNG ◀' : 'NGHIÊNG ▶';
  const bSub = a >= 0.75 ? 'SẮP LẬT! ' + tipText : tipText;
  let bts = 23, bss = 19;
  ctx.font = `900 ${bts}px ${LABEL_FONT}`;
  const btw = ctx.measureText(bTitle).width;
  ctx.font = `900 ${bss}px ${LABEL_FONT}`;
  const bsw = ctx.measureText(bSub).width;
  const bAvail = w - 32;
  if (btw + bsw + 8 > bAvail) { const k = (bAvail - 8) / (btw + bsw); bts = Math.max(15, bts * k); bss = Math.max(13, bss * k); }
  ctx.font = `900 ${bts.toFixed(1)}px ${LABEL_FONT}`;
  ctx.fillStyle = '#ffe6ac';
  ctx.textAlign = 'left';
  ctx.fillText(bTitle, 16, 25);
  ctx.textAlign = 'right';
  ctx.font = `900 ${bss.toFixed(1)}px ${LABEL_FONT}`;
  ctx.fillStyle = tone;
  ctx.fillText(bSub, w - 16, 25);

  const bx = 28, bw = w - 56, by = 44, bh = 16, cy = by + bh / 2;
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  _rr(ctx, bx, by, bw, bh, 8); ctx.fill();
  const safeW = bw * 0.42;
  ctx.fillStyle = 'rgba(105,214,111,.35)';
  _rr(ctx, bx + bw / 2 - safeW / 2, by + 2.5, safeW, bh - 5, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(bx + bw / 2, by - 4); ctx.lineTo(bx + bw / 2, by + bh + 4); ctx.stroke();
  const px = bx + bw / 2 + clamp(bal, -1, 1) * (bw / 2 - 10);
  ctx.beginPath(); ctx.arc(px, cy, 11, 0, Math.PI * 2);
  ctx.fillStyle = tone; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#fff7e2'; ctx.stroke();
  ctx.font = `900 16px ${LABEL_FONT}`;
  ctx.fillStyle = 'rgba(255,230,170,.85)';
  ctx.textAlign = 'center';
  ctx.fillText('◀', 14, cy + 1);
  ctx.fillText('▶', w - 14, cy + 1);
  label.redraw();
}

/* ============================================================
   RainSystem — lightweight line-segment rainfall
   ============================================================ */
class RainSystem {
  constructor(scene, count = 520) {
    this.count = count;
    this.pos = new Float32Array(count * 6);
    this.drops = [];
    for (let i = 0; i < count; i++) {
      this.drops.push({ x: rand(-24, 24), y: rand(0, 20), z: rand(-24, 24), len: rand(0.45, 0.95), sp: rand(22, 32) });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.LineBasicMaterial({ color: 0xcfe7fa, transparent: true, opacity: 0.38, depthWrite: false, fog: false });
    this.lines = new THREE.LineSegments(geo, this.material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.renderOrder = 7;
    this.storm = false;
    scene.add(this.lines);
    this._fill();
  }
  _fill() {
    for (let i = 0; i < this.count; i++) {
      const d = this.drops[i];
      this.pos[i * 6] = d.x; this.pos[i * 6 + 1] = d.y; this.pos[i * 6 + 2] = d.z;
      this.pos[i * 6 + 3] = d.x + 0.12; this.pos[i * 6 + 4] = d.y - d.len; this.pos[i * 6 + 5] = d.z + 0.06;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
  /* storm=true → heavier, faster, strongly slanted rain & denser line opacity */
  setVisible(v, storm = false) {
    this.lines.visible = !!v;
    if (this.storm !== !!storm) {
      this.storm = !!storm;
      this.material.opacity = this.storm ? 0.52 : 0.38;
      this.material.color.set(this.storm ? 0xb9d2e8 : 0xcfe7fa);
    }
  }
  update(dt) {
    if (!this.lines.visible) return;
    const windX = this.storm ? 9.0 : 3.0, windZ = this.storm ? 4.2 : 1.4, fall = this.storm ? 1.35 : 1.0;
    const slantX = this.storm ? 0.4 : 0.12, slantZ = this.storm ? 0.18 : 0.06;
    for (let i = 0; i < this.count; i++) {
      const d = this.drops[i];
      d.y -= d.sp * fall * dt; d.x += windX * dt; d.z += windZ * dt;
      if (d.y < -1.2) {
        d.y = rand(13, 22); d.x = rand(-24, 24); d.z = rand(-24, 24);
      }
      this.pos[i * 6] = d.x; this.pos[i * 6 + 1] = d.y; this.pos[i * 6 + 2] = d.z;
      this.pos[i * 6 + 3] = d.x - slantX * 2.2; this.pos[i * 6 + 4] = d.y - d.len * (this.storm ? 1.25 : 1); this.pos[i * 6 + 5] = d.z - slantZ * 2.2;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
