/* ============================================================
   LÚA MIỀN TÂY — models.js
   Rich procedural low-poly 3D models (no external assets):
   farmer, rotary tiller, D12 pump cart, combine harvester,
   agricultural drone, worker, shed, houses, trader stall,
   notice board, seed shelf, palms, banana, lotus, sampan boat.
   ============================================================ */
'use strict';

/* ============================================================
   FARMER (player + NPC base)
   ============================================================ */
function buildFarmerModel(opts = {}) {
  const g = new THREE.Group();
  const shirt = M(opts.shirt || '#3f7fa6', { roughness: 0.92 });
  const shirtTrim = M(opts.accent || '#e8d6a8', { roughness: 0.92 });
  const pants = M(opts.pants || '#3d3830', { roughness: 0.95 });
  const skin = M('#d7a06d', { roughness: 0.85 });
  const straw = M('#e3b95e', { roughness: 0.88 });
  const strawDark = M('#b98a3e', { roughness: 0.9 });
  const dark = M('#251d16', { roughness: 0.9 });

  const body = new THREE.Group();
  g.add(body);

  // Legs (pivot at hip)
  function makeLeg(sx) {
    const leg = new THREE.Group();
    leg.position.set(sx, 0.62, 0);
    addBox(leg, 0.15, 0.5, 0.17, pants, 0, -0.26, 0);
    addBox(leg, 0.16, 0.1, 0.27, dark, 0, -0.54, 0.045);
    body.add(leg);
    return leg;
  }
  const legL = makeLeg(-0.115), legR = makeLeg(0.115);

  // Torso
  addBox(body, 0.44, 0.5, 0.27, shirt, 0, 0.86, 0);
  addBox(body, 0.47, 0.085, 0.29, dark, 0, 0.62, 0);
  addBox(body, 0.11, 0.5, 0.285, shirtTrim, 0, 0.86, 0.002, { cast: false });
  addBox(body, 0.125, 0.06, 0.29, dark, 0, 1.06, 0.0, { cast: false }); // collar shadow
  addCyl(body, 0.07, 0.085, 0.1, skin, 0, 1.13, 0, { seg: 8 });

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.27, 0.01);
  body.add(head);
  addSphere(head, 0.17, skin, 0, 0, 0, { seg: 10, scale: [1, 1.04, 0.96] });
  addSphere(head, 0.176, dark, 0, 0.055, -0.035, { seg: 10, scale: [1, 0.86, 0.95] });
  addSphere(head, 0.022, dark, -0.062, 0.018, 0.152, { seg: 6, cast: false });
  addSphere(head, 0.022, dark, 0.062, 0.018, 0.152, { seg: 6, cast: false });
  addBox(head, 0.07, 0.018, 0.03, M('#96573d'), 0, -0.06, 0.158, { cast: false });

  // Nón lá (conical straw hat)
  const hat = new THREE.Group();
  hat.position.set(0, 0.12, -0.02);
  hat.rotation.x = -0.07;
  head.add(hat);
  addCone(hat, 0.45, 0.31, straw, 0, 0.15, 0, { seg: 16 });
  addCyl(hat, 0.45, 0.47, 0.035, strawDark, 0, 0.004, 0, { seg: 18 });
  addTorus(hat, 0.26, 0.012, strawDark, 0, 0.1, 0, { rot: [Math.PI / 2, 0, 0], seg: 16 });
  addTorus(hat, 0.14, 0.011, strawDark, 0, 0.205, 0, { rot: [Math.PI / 2, 0, 0], seg: 14 });

  // Arms (pivot at shoulders)
  function makeArm(sx) {
    const arm = new THREE.Group();
    arm.position.set(sx, 1.055, 0);
    addBox(arm, 0.125, 0.24, 0.14, shirt, 0, -0.11, 0);
    addBox(arm, 0.1, 0.26, 0.115, skin, 0, -0.33, 0);
    addSphere(arm, 0.06, skin, 0, -0.47, 0, { seg: 6 });
    body.add(arm);
    return arm;
  }
  const armL = makeArm(-0.285), armR = makeArm(0.285);

  // Strap across chest (always there, only meaningful with sack)
  const strap = addBox(body, 0.065, 0.74, 0.295, M('#7d5230'), 0.01, 0.86, 0.0, { rot: [0, 0, 0.62], cast: false });
  strap.visible = false;

  // Seed sack slung at hip
  const sack = new THREE.Group();
  sack.position.set(-0.27, 0.85, -0.17);
  sack.rotation.set(0.1, 0.25, -0.36);
  body.add(sack);
  const sackMat = M('#d9bf8c', { roughness: 1 });
  addCyl(sack, 0.13, 0.155, 0.4, sackMat, 0, 0, 0, { seg: 8 });
  addSphere(sack, 0.14, sackMat, 0, 0.19, 0, { seg: 8, scale: [1, 0.48, 1] });
  addTorus(sack, 0.075, 0.022, M('#8b5f36'), 0, 0.225, 0, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  addCone(sack, 0.1, 0.15, M('#f2c64c'), 0, 0.27, 0, { seg: 7 });
  sack.visible = false;

  // Jerrycan carried at hip
  const jerry = new THREE.Group();
  jerry.position.set(0.33, 0.74, 0.06);
  body.add(jerry);
  addBox(jerry, 0.22, 0.34, 0.16, M('#c9342c', { roughness: 0.55 }), 0, 0, 0);
  addBox(jerry, 0.13, 0.05, 0.07, M('#8f221c'), 0, 0.2, 0);
  addTorus(jerry, 0.07, 0.018, M('#3d2718'), 0, 0.2, 0, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  addBox(jerry, 0.2, 0.055, 0.17, M('#f5d06a'), 0, 0.02, 0.001, { cast: false });
  addBox(jerry, 0.17, 0.2, 0.008, M('#f5d06a'), 0, -0.02, 0.082, { cast: false });
  jerry.visible = false;

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return { group: g, parts: { body, legL, legR, armL, armR, head, hat, sack, jerry, strap } };
}

/* Caretaker ("công canh tác") hired to farm one rented expansion plot on its own, in parallel with the
   player and the other caretakers. A farmer with a nón lá, a hoe over the shoulder and a small seed pouch. */
function buildCaretakerModel(def = {}) {
  const model = buildFarmerModel({
    shirt: def.shirt || '#a34f38', pants: '#3a3830', accent: def.accent || '#ead9b0'
  });
  const p = model.parts;
  // hoe (cuốc) held in the right hand — swings with the arm while walking the bund
  const hoe = new THREE.Group();
  hoe.position.set(0, -0.47, 0.02);
  p.armR.add(hoe);
  const wood = M('#8a5f35', { roughness: 0.9 });
  const steel = M('#9aa3ab', { roughness: 0.45, metalness: 0.35 });
  addCyl(hoe, 0.024, 0.028, 1.25, wood, 0, 0.2, 0.2, { rot: [0.95, 0, 0], seg: 6 });
  addBox(hoe, 0.2, 0.05, 0.24, steel, 0, 0.78, 0.5, { rot: [0.95, 0, 0] });
  addBox(hoe, 0.07, 0.09, 0.08, M('#5f4a33'), 0, 0.76, 0.44, { rot: [0.95, 0, 0], cast: false });
  // small seed pouch on the hip (different colour per caretaker)
  const pouch = new THREE.Group();
  pouch.position.set(-0.27, 0.76, 0.06);
  p.body.add(pouch);
  addCyl(pouch, 0.11, 0.13, 0.32, M(def.pouch || '#d9c08a', { roughness: 1 }), 0, 0, 0, { seg: 8 });
  addTorus(pouch, 0.075, 0.02, M('#6f4a28'), 0, 0.15, 0, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  // blue/white checked scarf around the neck
  addBox(p.body, 0.35, 0.07, 0.3, M(def.scarf || '#c94f3f', { roughness: 0.95 }), 0, 1.09, 0.0, { cast: false });
  p.hoe = hoe;
  return model;
}

function animateFarmer(model, phase, moveAmt, sowAmt = 0) {
  const p = model.parts;
  if (!p) return;
  const swing = Math.sin(phase) * 0.62 * moveAmt;
  p.legL.rotation.x = swing;
  p.legR.rotation.x = -swing;
  p.armL.rotation.x = -swing * 0.72;
  p.armL.rotation.z = -0.06 - 0.04 * moveAmt;
  if (sowAmt > 0) {
    // sowAmt goes 1 -> 0 over the pulse; wind up then throw forward
    const s = 1 - clamp01(sowAmt);
    p.armR.rotation.x = -2.15 + s * 2.85;
    p.armR.rotation.z = 0.12 - s * 0.25;
    p.body.rotation.x = 0.03 + s * 0.07;
  } else {
    p.armR.rotation.x = swing * 0.72;
    p.armR.rotation.z = 0.06;
    p.body.rotation.x = 0.045 * moveAmt;
  }
  p.body.position.y = moveAmt > 0.05 ? Math.abs(Math.sin(phase)) * 0.045 * moveAmt : Math.sin(phase * 0.5) * 0.008;
  p.head.rotation.x = 0.03 * moveAmt;
}

/* ============================================================
   ROTARY TILLER (Máy xới tay)
   ============================================================ */
function buildTillerModel(opts = {}) {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const steel = M('#3c4650', { metalness: 0.35, roughness: 0.55 });
  const red = M(opts.color || '#c2402f', { roughness: 0.55 });
  const redDark = M(opts.colorDark || '#962f23', { roughness: 0.6 });
  const dark = M('#22262a', { roughness: 0.7 });
  const rubber = M('#211f1c', { roughness: 0.95 });
  const silver = M('#b9c0c6', { metalness: 0.5, roughness: 0.4 });
  const tankMat = M('#dfa33a', { roughness: 0.5 });

  // Chassis
  addBox(g, 0.52, 0.14, 1.08, steel, 0, 0.46, 0);
  // Engine block
  addBox(g, 0.44, 0.36, 0.44, red, 0, 0.73, -0.18);
  addBox(g, 0.32, 0.09, 0.34, steel, 0, 0.965, -0.22);
  addCyl(g, 0.08, 0.08, 0.14, silver, 0.02, 1.06, -0.12, { seg: 8 });
  addCyl(g, 0.115, 0.115, 0.3, tankMat, 0, 1.1, -0.35, { seg: 10, rot: [0, 0, Math.PI / 2] });
  addCyl(g, 0.035, 0.035, 0.07, dark, 0.03, 1.23, -0.35, { seg: 8 });
  addBox(g, 0.2, 0.22, 0.2, M('#4a4f55'), -0.27, 0.86, -0.04);
  addTorus(g, 0.08, 0.025, dark, -0.27, 1.0, -0.04, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  // Exhaust
  addCyl(g, 0.042, 0.055, 0.48, dark, -0.18, 1.19, -0.38, { seg: 8 });
  addCyl(g, 0.075, 0.075, 0.1, steel, -0.18, 1.45, -0.38, { seg: 8 });
  const exhaust = new THREE.Object3D();
  exhaust.position.set(-0.18, 1.53, -0.38);
  g.add(exhaust);

  // Wheels
  function makeWheel(sx) {
    const w = new THREE.Group();
    w.position.set(sx, 0.46, -0.12);
    addCyl(w, 0.46, 0.46, 0.2, rubber, 0, 0, 0, { seg: 18, rot: [0, 0, Math.PI / 2] });
    addCyl(w, 0.21, 0.21, 0.22, silver, 0, 0, 0, { seg: 12, rot: [0, 0, Math.PI / 2] });
    addCyl(w, 0.075, 0.075, 0.27, dark, 0, 0, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      addBox(w, 0.21, 0.085, 0.15, M('#2d2a26'), 0, Math.cos(a) * 0.43, Math.sin(a) * 0.43, { rot: [a, 0, 0] });
    }
    g.add(w);
    return w;
  }
  const wheelL = makeWheel(-0.5), wheelR = makeWheel(0.5);

  // Handlebars (extends backward -z and up)
  addBox(g, 0.055, 0.055, 0.86, steel, -0.24, 0.93, -0.615, { rot: [0.52, 0, 0] });
  addBox(g, 0.055, 0.055, 0.86, steel, 0.24, 0.93, -0.615, { rot: [0.52, 0, 0] });
  addCyl(g, 0.043, 0.043, 0.24, rubber, -0.24, 1.155, -1.01, { seg: 8, rot: [Math.PI / 2, 0, 0] });
  addCyl(g, 0.043, 0.043, 0.24, rubber, 0.24, 1.155, -1.01, { seg: 8, rot: [Math.PI / 2, 0, 0] });
  addBox(g, 0.52, 0.045, 0.05, steel, 0, 1.05, -0.86);
  // Clutch lever
  addCyl(g, 0.02, 0.02, 0.34, silver, -0.3, 1.02, -0.68, { seg: 6, rot: [0.5, 0, -0.25] });
  addSphere(g, 0.045, red, -0.36, 1.18, -0.74, { seg: 6 });

  // Rotary tiller hood (front +z)
  addBox(g, 0.8, 0.13, 0.48, red, 0, 0.77, 0.47, { rot: [0.16, 0, 0] });
  addBox(g, 0.07, 0.36, 0.5, redDark, -0.4, 0.62, 0.47, { rot: [0.08, 0, 0] });
  addBox(g, 0.07, 0.36, 0.5, redDark, 0.4, 0.62, 0.47, { rot: [0.08, 0, 0] });
  addBox(g, 0.78, 0.06, 0.2, redDark, 0, 0.93, 0.68, { rot: [0.55, 0, 0] });
  addBox(g, 0.46, 0.06, 0.5, steel, 0, 0.55, 0.12);

  // Tines drum (rotates around X)
  const tines = new THREE.Group();
  tines.position.set(0, 0.36, 0.56);
  g.add(tines);
  addCyl(tines, 0.055, 0.055, 0.72, silver, 0, 0, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
  for (let i = 0; i < 4; i++) {
    const x = -0.27 + i * 0.18;
    for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2 + i * 0.55;
      const blade = addBox(tines, 0.055, 0.27, 0.065, steel, x, Math.cos(a) * 0.2, Math.sin(a) * 0.2);
      blade.rotation.x = a;
    }
  }

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { wheels: [wheelL, wheelR], tines, exhaust } };
}

/* ============================================================
   D12 DIESEL PUMP CART (Xe kéo máy dầu D12)
   ============================================================ */
function buildPumpModel() {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const wood = M('#8a5a34', { roughness: 0.9 });
  const woodDark = M('#6b4325', { roughness: 0.92 });
  const steel = M('#46515c', { metalness: 0.3, roughness: 0.6 });
  const blue = M('#2f6485', { roughness: 0.55 });
  const blueDark = M('#234c66', { roughness: 0.6 });
  const redTank = M('#c63a2d', { roughness: 0.5 });
  const teal = M('#2c7f72', { roughness: 0.55 });
  const dark = M('#24272b', { roughness: 0.7 });
  const rubber = M('#22201d', { roughness: 0.95 });
  const silver = M('#bdc5cc', { metalness: 0.5, roughness: 0.4 });

  // Cart frame
  addBox(g, 0.07, 0.09, 1.52, wood, -0.35, 0.46, -0.1);
  addBox(g, 0.07, 0.09, 1.52, wood, 0.35, 0.46, -0.1);
  for (const z of [-0.72, -0.34, 0.04, 0.42]) addBox(g, 0.78, 0.06, 0.15, woodDark, 0, 0.5, z);

  // Heavy cart wheels
  function makeWheel(sx) {
    const w = new THREE.Group();
    w.position.set(sx, 0.44, -0.04);
    addCyl(w, 0.4, 0.4, 0.14, rubber, 0, 0, 0, { seg: 18, rot: [0, 0, Math.PI / 2] });
    addCyl(w, 0.3, 0.3, 0.15, M('#9c6a3a'), 0, 0, 0, { seg: 12, rot: [0, 0, Math.PI / 2] });
    addCyl(w, 0.09, 0.09, 0.19, steel, 0, 0, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4;
      addBox(w, 0.165, 0.055, 0.56, M('#7b512b'), 0, 0, 0, { rot: [a, 0, 0] });
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      addBox(w, 0.15, 0.07, 0.13, M('#34302c'), 0, Math.cos(a) * 0.375, Math.sin(a) * 0.375, { rot: [a, 0, 0] });
    }
    g.add(w);
    return w;
  }
  const wheelL = makeWheel(-0.5), wheelR = makeWheel(0.5);

  // Pull handles (front +z)
  addBox(g, 0.055, 0.06, 0.72, wood, -0.28, 0.77, 0.795, { rot: [-0.795, 0, 0] });
  addBox(g, 0.055, 0.06, 0.72, wood, 0.28, 0.77, 0.795, { rot: [-0.795, 0, 0] });
  addCyl(g, 0.034, 0.034, 0.64, steel, 0, 1.02, 1.04, { seg: 8, rot: [0, 0, Math.PI / 2] });
  addCyl(g, 0.045, 0.045, 0.16, rubber, -0.21, 1.02, 1.04, { seg: 8, rot: [0, 0, Math.PI / 2] });
  addCyl(g, 0.045, 0.045, 0.16, rubber, 0.21, 1.02, 1.04, { seg: 8, rot: [0, 0, Math.PI / 2] });

  // Steel skid plate
  addBox(g, 0.66, 0.06, 0.98, steel, 0, 0.56, -0.2);

  // Engine block (classic D12 blue)
  addBox(g, 0.46, 0.42, 0.52, blue, 0, 0.86, -0.36);
  addBox(g, 0.48, 0.1, 0.16, blueDark, 0, 0.68, -0.36);
  addBox(g, 0.36, 0.1, 0.4, silver, 0, 1.11, -0.36);
  for (const x of [-0.12, 0, 0.12]) addCyl(g, 0.045, 0.045, 0.11, silver, x, 1.19, -0.36, { seg: 6 });
  // Pushrod / injector lines
  for (const x of [-0.1, 0.1]) addCyl(g, 0.012, 0.012, 0.2, silver, x, 1.23, -0.22, { seg: 5, rot: [0.35, 0, 0] });
  // D12 label on +x side (visible to camera)
  addPlane(g, 0.36, 0.2, mapMat(TEX.d12, { roughness: 0.7 }), 0.236, 0.89, -0.36, { rot: [0, Math.PI / 2, 0], cast: false, receive: false });

  // Flywheel on +x side
  const fly = new THREE.Group();
  fly.position.set(0.335, 0.86, -0.06);
  g.add(fly);
  addCyl(fly, 0.27, 0.27, 0.085, M('#39424b', { metalness: 0.35, roughness: 0.5 }), 0, 0, 0, { seg: 16, rot: [0, 0, Math.PI / 2] });
  addCyl(fly, 0.14, 0.14, 0.1, silver, 0, 0, 0, { seg: 10, rot: [0, 0, Math.PI / 2] });
  addCyl(fly, 0.05, 0.05, 0.13, dark, 0, 0, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    addBox(fly, 0.095, 0.05, 0.22, dark, 0, Math.cos(a) * 0.2, Math.sin(a) * 0.2, { rot: [a, 0, 0] });
  }
  // Belt from flywheel to pump pulley
  addBox(g, 0.035, 0.07, 0.38, M('#2b2926'), 0.36, 0.83, 0.13, { rot: [0.0, 0, 0], cast: false });

  // Pump casing (teal) + pulley
  addCyl(g, 0.255, 0.255, 0.22, teal, 0.3, 0.8, 0.27, { seg: 14, rot: [0, 0, Math.PI / 2] });
  addCyl(g, 0.09, 0.09, 0.26, silver, 0.3, 0.8, 0.27, { seg: 10, rot: [0, 0, Math.PI / 2] });
  addCyl(g, 0.12, 0.12, 0.07, M('#39424b'), 0.3, 0.8, 0.12, { seg: 10, rot: [0, 0, Math.PI / 2] });
  // discharge port (up)
  addCyl(g, 0.072, 0.08, 0.24, teal, 0.3, 1.02, 0.27, { seg: 8 });
  addCyl(g, 0.085, 0.085, 0.06, silver, 0.3, 1.16, 0.27, { seg: 8 });
  // suction port (forward +z)
  addCyl(g, 0.085, 0.095, 0.2, teal, 0.3, 0.72, 0.47, { seg: 8, rot: [Math.PI / 2, 0, 0] });
  addCyl(g, 0.1, 0.1, 0.06, silver, 0.3, 0.72, 0.59, { seg: 8, rot: [Math.PI / 2, 0, 0] });

  // Fuel tank (red) on top rear
  addCyl(g, 0.15, 0.15, 0.38, redTank, 0, 1.29, -0.44, { seg: 12, rot: [0, 0, Math.PI / 2] });
  addCyl(g, 0.04, 0.04, 0.07, dark, 0.05, 1.45, -0.44, { seg: 8 });
  addBox(g, 0.42, 0.05, 0.06, dark, 0, 1.27, -0.6);
  addBox(g, 0.42, 0.05, 0.06, dark, 0, 1.27, -0.28);

  // Exhaust stack
  addCyl(g, 0.052, 0.066, 0.64, dark, -0.2, 1.39, -0.6, { seg: 8 });
  addCyl(g, 0.082, 0.082, 0.1, steel, -0.2, 1.72, -0.6, { seg: 8 });
  addCyl(g, 0.066, 0.066, 0.05, M('#5a4130'), -0.2, 1.79, -0.6, { seg: 8 });
  const exhaust = new THREE.Object3D();
  exhaust.position.set(-0.2, 1.86, -0.6);
  g.add(exhaust);

  // Coiled suction hose on rear of cart
  addTorus(g, 0.2, 0.055, M('#2c2c2e', { roughness: 0.8 }), -0.02, 0.66, -0.86, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  addTorus(g, 0.19, 0.05, M('#363638', { roughness: 0.8 }), -0.02, 0.78, -0.86, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  addTorus(g, 0.15, 0.042, M('#202022', { roughness: 0.8 }), 0.05, 0.9, -0.42, { rot: [0.2, 0, 0.15], seg: 10 });
  // Small toolbox
  addBox(g, 0.24, 0.14, 0.16, M('#b4402f'), 0.05, 0.66, -0.95);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { wheels: [wheelL, wheelR], fly, exhaust } };
}

/* ============================================================
   COMBINE HARVESTER (Máy gặt đập liên hợp)
   ============================================================ */
function buildCombineModel() {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const red = M('#b93d2d', { roughness: 0.55 });
  const redDark = M('#8f2d21', { roughness: 0.6 });
  const dark = M('#24272b', { roughness: 0.7 });
  const cream = M('#efe6d0', { roughness: 0.62 });
  const yellow = M('#e0a92e', { roughness: 0.55 });
  const glass = M('#7fb9d6', { roughness: 0.22, metalness: 0.2, transparent: true, opacity: 0.78 });
  const rubber = M('#211f1c', { roughness: 0.95 });
  const silver = M('#b9c0c6', { metalness: 0.45, roughness: 0.45 });

  // Main chassis
  addBox(g, 1.9, 0.52, 2.9, red, 0, 0.98, -0.1);
  addBox(g, 1.72, 0.26, 1.3, redDark, 0, 0.66, 0.05);
  addBox(g, 0.06, 0.5, 1.6, cream, 0.97, 1.22, -0.25, { cast: false });
  addBox(g, 0.06, 0.5, 1.6, cream, -0.97, 1.22, -0.25, { cast: false });

  // Grain tank
  addBox(g, 1.45, 0.82, 1.28, cream, 0, 1.67, -0.78);
  addBox(g, 1.25, 0.06, 1.06, M('#3a2a18'), 0, 2.09, -0.78);
  addSphere(g, 0.5, M('#e8b93f', { roughness: 0.85 }), 0, 2.04, -0.78, { seg: 10, scale: [1.18, 0.27, 0.96] });
  addBox(g, 1.5, 0.08, 0.08, redDark, 0, 2.1, -1.42);
  addBox(g, 1.5, 0.08, 0.08, redDark, 0, 2.1, -0.14);
  // Railings on tank
  for (const x of [-0.7, 0.7]) addBox(g, 0.04, 0.32, 1.2, redDark, x, 2.25, -0.78);

  // Cab
  addBox(g, 0.98, 0.97, 0.95, cream, 0, 1.92, 0.34);
  addBox(g, 0.84, 0.5, 0.03, glass, 0, 2.09, 0.825, { cast: false });
  addBox(g, 0.03, 0.5, 0.74, glass, 0.5, 2.09, 0.34, { cast: false });
  addBox(g, 0.03, 0.5, 0.74, glass, -0.5, 2.09, 0.34, { cast: false });
  addBox(g, 1.08, 0.09, 1.06, red, 0, 2.45, 0.32);
  addBox(g, 1.12, 0.07, 0.92, dark, 0, 2.51, 0.32);
  addBox(g, 0.06, 0.36, 0.06, dark, 0.52, 1.62, 0.78, { rot: [0, 0, -0.5] });
  // Headlights
  addSphere(g, 0.075, M('#ffe28a', { emissive: '#ffcc55', emissiveIntensity: 1.2 }), -0.58, 1.24, 0.9, { seg: 6, cast: false });
  addSphere(g, 0.075, M('#ffe28a', { emissive: '#ffcc55', emissiveIntensity: 1.2 }), 0.58, 1.24, 0.9, { seg: 6, cast: false });

  // Exhaust
  addCyl(g, 0.045, 0.055, 0.94, dark, -0.8, 2.0, -0.18, { seg: 8 });
  addCyl(g, 0.07, 0.07, 0.09, silver, -0.8, 2.5, -0.18, { seg: 8 });
  const exhaust = new THREE.Object3D();
  exhaust.position.set(-0.8, 2.58, -0.18);
  g.add(exhaust);

  // Wheels
  function makeWheel(sx, z, r, w) {
    const wg = new THREE.Group();
    wg.position.set(sx, r, z);
    addCyl(wg, r, r, w, rubber, 0, 0, 0, { seg: 18, rot: [0, 0, Math.PI / 2] });
    addCyl(wg, r * 0.46, r * 0.46, w + 0.04, silver, 0, 0, 0, { seg: 12, rot: [0, 0, Math.PI / 2] });
    addCyl(wg, r * 0.17, r * 0.17, w + 0.08, dark, 0, 0, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      addBox(wg, w + 0.02, 0.1, 0.15, dark, 0, Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03), { rot: [a, 0, 0] });
    }
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4;
      addBox(wg, w + 0.03, 0.1, r * 0.85, red, 0, 0, 0, { rot: [a, 0, 0] });
    }
    g.add(wg);
    return wg;
  }
  const wheelFL = makeWheel(-1.04, 0.55, 0.64, 0.36);
  const wheelFR = makeWheel(1.04, 0.55, 0.64, 0.36);
  const wheelRL = makeWheel(-0.92, -1.05, 0.46, 0.3);
  const wheelRR = makeWheel(0.92, -1.05, 0.46, 0.3);

  // Cutter header
  addBox(g, 2.55, 0.5, 0.55, yellow, 0, 0.66, 1.78);
  addBox(g, 2.68, 0.12, 0.72, red, 0, 0.44, 1.84);
  addBox(g, 0.14, 0.5, 0.5, redDark, -1.3, 0.75, 1.72);
  addBox(g, 0.14, 0.5, 0.5, redDark, 1.3, 0.75, 1.72);
  addCyl(g, 0.18, 0.18, 2.35, silver, 0, 0.84, 1.86, { seg: 10, rot: [0, 0, Math.PI / 2] });
  // Feeder housing connecting header to thresher
  addBox(g, 1.4, 0.62, 0.7, redDark, 0, 0.86, 1.3, { rot: [-0.25, 0, 0] });
  // Cutter teeth
  for (let i = 0; i < 9; i++) {
    addCone(g, 0.055, 0.25, silver, -1.1 + i * 0.275, 0.34, 2.18, { rot: [Math.PI / 2, 0, 0], seg: 4 });
  }
  // Reel
  const reel = new THREE.Group();
  reel.position.set(0, 1.24, 1.9);
  g.add(reel);
  addCyl(reel, 0.045, 0.045, 2.5, dark, 0, 0, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
  for (let k = 0; k < 5; k++) {
    const a = k * Math.PI * 2 / 5;
    addBox(reel, 2.45, 0.04, 0.07, silver, 0, Math.cos(a) * 0.34, Math.sin(a) * 0.34);
  }
  for (const x of [-1.22, 1.22]) {
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5;
      addBox(reel, 0.04, 0.09, 0.68, redDark, x, Math.cos(a) * 0.17, Math.sin(a) * 0.17, { rot: [a, 0, 0] });
    }
  }
  for (const x of [-1.0, 1.0]) {
    addCyl(reel, 0.2, 0.2, 0.04, red, x, 0, 0, { seg: 10, rot: [0, 0, Math.PI / 2] });
  }

  // Unloading auger (hidden until unloading; swung out to the side)
  const auger = new THREE.Group();
  auger.position.set(0.7, 2.05, -0.55);
  auger.rotation.z = -1.05;
  g.add(auger);
  addCyl(auger, 0.095, 0.11, 1.55, silver, 0, 0.75, 0, { seg: 8 });
  addCyl(auger, 0.13, 0.13, 0.16, red, 0, 0.02, 0, { seg: 8 });
  addCyl(auger, 0.14, 0.11, 0.3, yellow, 0, 1.5, 0, { seg: 8 });
  auger.visible = false;

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { reel, wheels: [wheelFL, wheelFR, wheelRL, wheelRR], exhaust, auger } };
}

/* ============================================================
   AGRICULTURAL SPRAY DRONE (quadcopter)
   ============================================================ */
function buildDroneModel() {
  const g = new THREE.Group();
  const body = M('#2c3138', { roughness: 0.45, metalness: 0.25 });
  const trim = M('#6b5bd1', { roughness: 0.5 });
  const dark = M('#202328', { roughness: 0.7 });
  const rotorMat = M('#9aa2ad', { roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.58 });
  const white = M('#edf0ee', { roughness: 0.5 });

  addBox(g, 0.52, 0.15, 0.42, body, 0, 0, 0);
  addBox(g, 0.34, 0.08, 0.26, trim, 0, 0.11, 0);
  addCyl(g, 0.09, 0.09, 0.06, dark, 0, 0.18, 0, { seg: 8 });

  const rotors = [];
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (const [sx, sz] of corners) {
    const ax = sx * 0.48, az = sz * 0.48;
    const arm = addBox(g, 0.06, 0.05, 0.7, body, ax * 0.5, 0.02, az * 0.5, { rot: [0, Math.atan2(sx, sz), 0] });
    addCyl(g, 0.075, 0.075, 0.15, dark, ax, 0.1, az, { seg: 8 });
    const r = new THREE.Group();
    r.position.set(ax, 0.19, az);
    g.add(r);
    addCyl(r, 0.27, 0.27, 0.022, rotorMat, 0, 0, 0, { seg: 14, cast: false });
    addBox(r, 0.52, 0.018, 0.035, dark, 0, 0.014, 0, { cast: false });
    addBox(r, 0.035, 0.018, 0.52, dark, 0, 0.014, 0, { cast: false });
    addSphere(r, 0.03, trim, 0, 0.035, 0, { seg: 6, cast: false });
    rotors.push(r);
  }
  // Chemical tank + nozzle
  addCyl(g, 0.19, 0.19, 0.03, trim, 0, -0.08, 0, { seg: 12 });
  addCyl(g, 0.17, 0.17, 0.28, white, 0, -0.23, 0, { seg: 12 });
  addCyl(g, 0.2, 0.2, 0.03, dark, 0, -0.38, 0, { seg: 12 });
  addCone(g, 0.065, 0.14, dark, 0, -0.46, 0, { seg: 8, rot: [Math.PI, 0, 0] });
  // Landing skids
  for (const sx of [-0.22, 0.22]) {
    addBox(g, 0.035, 0.035, 0.72, dark, sx, -0.34, 0);
    addBox(g, 0.035, 0.2, 0.035, dark, sx, -0.24, 0.26);
    addBox(g, 0.035, 0.2, 0.035, dark, sx, -0.24, -0.26);
  }
  // LEDs
  addSphere(g, 0.04, M('#ff4d4d', { emissive: '#ff2020', emissiveIntensity: 2.2 }), 0.27, 0.05, 0.2, { seg: 6, cast: false });
  addSphere(g, 0.04, M('#5cff86', { emissive: '#22e05a', emissiveIntensity: 2.2 }), -0.27, 0.05, 0.2, { seg: 6, cast: false });
  addSphere(g, 0.035, M('#ffe27a', { emissive: '#ffcc33', emissiveIntensity: 2.0 }), 0, -0.02, 0.23, { seg: 6, cast: false });

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return { group: g, parts: { rotors } };
}

/* Snapped rotor arm that drops onto the paddy when the T70P clips a tree */
function buildDroneWingDebris() {
  const g = new THREE.Group();
  const rotorMat = M('#9aa2ad', { roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.7 });
  const dark = M('#202328', { roughness: 0.7 });
  const trim = M('#6b5bd1', { roughness: 0.5 });
  addCyl(g, 0.27, 0.27, 0.028, rotorMat, 0, 0, 0, { seg: 12 });
  addBox(g, 0.55, 0.03, 0.05, dark, 0, 0.02, 0);
  addBox(g, 0.05, 0.03, 0.55, dark, 0, 0.02, 0);
  addSphere(g, 0.04, trim, 0, 0.045, 0, { seg: 6 });
  addBox(g, 0.36, 0.06, 0.09, trim, 0.2, -0.02, 0.1, { rot: [0, 0.6, 0] });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return g;
}

/* ============================================================
   T70P REMOTE PILOT — stands on the south bund holding a remote controller
   ============================================================ */
function buildDronePilotModel() {
  const model = buildFarmerModel({ shirt: '#d9782b', pants: '#3a3b33', accent: '#f3e2b8' });
  const p = model.parts;
  const dark = M('#22262a', { roughness: 0.6 });
  // Remote controller with twin sticks, antenna and status screen
  const rc = new THREE.Group();
  rc.position.set(0, 0.9, 0.36);
  addBox(rc, 0.34, 0.11, 0.2, dark, 0, 0, 0);
  addBox(rc, 0.2, 0.07, 0.02, M('#6fe3ff', { emissive: '#3fc4ff', emissiveIntensity: 1.3 }), 0, 0.005, 0.105, { cast: false });
  addCyl(rc, 0.02, 0.02, 0.09, M('#1a1d21'), -0.09, 0.09, 0.03, { seg: 6 });
  addCyl(rc, 0.02, 0.02, 0.09, M('#1a1d21'), 0.03, 0.09, 0.03, { seg: 6 });
  addCyl(rc, 0.012, 0.012, 0.36, M('#b9c0c6', { metalness: 0.4, roughness: 0.4 }), 0.13, 0.22, -0.06, { seg: 6 });
  addSphere(rc, 0.035, M('#ffcf4d', { emissive: '#ffb020', emissiveIntensity: 1.7 }), 0.13, 0.41, -0.06, { seg: 6, cast: false });
  // neck strap
  addTorus(rc, 0.19, 0.016, M('#7d5230'), 0, 0.2, -0.04, { rot: [0.5, 0, 0], seg: 10 });
  p.body.add(rc);
  p.remote = rc;
  model.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return model;
}

/* ============================================================
   MOTORBOAT (Thuyền máy) — brings the T70P drone to the south-canal dock
   Hull is built along X with the bow at +X.
   ============================================================ */
function buildMotorBoatModel(opts = {}) {
  const g = new THREE.Group();
  const wood = M(opts.wood || '#8a5a34', { roughness: 0.9 });
  const woodDark = M(opts.woodDark || '#5f3d22', { roughness: 0.92 });
  const trim = M(opts.trim || '#2f7fa8', { roughness: 0.6 });
  const metal = M('#aab2ba', { metalness: 0.45, roughness: 0.45 });
  const dark = M('#22262a', { roughness: 0.7 });
  const white = M('#efe8d8', { roughness: 0.75 });
  const gold = M('#e6b53a', { roughness: 0.6 });

  // Hull
  addBox(g, 3.3, 0.42, 1.2, wood, 0, 0.16, 0);
  addBox(g, 2.6, 0.16, 0.96, woodDark, -0.1, 0.02, 0);
  // Rising bow (+X) and stern (-X)
  addBox(g, 1.0, 0.4, 1.04, wood, 1.86, 0.3, 0, { rot: [0, 0, 0.3] });
  addBox(g, 0.68, 0.34, 0.78, wood, 2.22, 0.52, 0, { rot: [0, 0, 0.55] });
  addBox(g, 0.6, 0.3, 0.9, wood, -1.7, 0.26, 0, { rot: [0, 0, -0.22] });
  // Gunwales & stripe
  addBox(g, 3.3, 0.09, 0.09, trim, 0, 0.4, 0.6);
  addBox(g, 3.3, 0.09, 0.09, trim, 0, 0.4, -0.6);
  addBox(g, 0.09, 0.09, 1.28, trim, -1.64, 0.4, 0);
  addBox(g, 2.9, 0.09, 1.22, trim, -0.05, 0.27, 0, { cast: false });
  // Flat drone landing pad on the bow deck
  addBox(g, 1.65, 0.07, 0.98, white, 0.62, 0.4, 0);
  addBox(g, 1.45, 0.03, 0.05, gold, 0.62, 0.445, 0.42, { cast: false });
  addBox(g, 1.45, 0.03, 0.05, gold, 0.62, 0.445, -0.42, { cast: false });
  addBox(g, 0.05, 0.03, 0.82, gold, 0.0, 0.445, 0, { cast: false });
  addBox(g, 0.05, 0.03, 0.82, gold, 1.24, 0.445, 0, { cast: false });
  // Driver bench & console
  addBox(g, 0.34, 0.12, 0.9, woodDark, -1.0, 0.44, 0);
  addBox(g, 0.12, 0.55, 0.7, woodDark, -0.32, 0.66, 0);
  addTorus(g, 0.15, 0.04, M('#e2543a'), 0.1, 0.46, 0.64, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  // Outboard motor at the stern
  const motor = new THREE.Group();
  motor.position.set(-1.82, 0.46, 0);
  g.add(motor);
  addBox(motor, 0.42, 0.5, 0.36, dark, 0, 0.1, 0);
  addBox(motor, 0.3, 0.28, 0.28, trim, 0, 0.46, 0);
  addCyl(motor, 0.03, 0.03, 0.32, metal, 0.2, 0.62, 0, { seg: 6, rot: [0, 0, -0.9] });
  addBox(motor, 0.16, 0.24, 0.1, metal, -0.05, -0.24, 0);
  addCyl(motor, 0.03, 0.03, 0.56, dark, -0.08, -0.5, 0, { seg: 6 });
  // Propeller (spins around local X)
  const prop = new THREE.Group();
  prop.position.set(-0.16, -0.78, 0);
  g.add(prop);
  addBox(prop, 0.045, 0.44, 0.07, metal, 0, 0, 0);
  addBox(prop, 0.045, 0.07, 0.44, metal, 0, 0, 0);
  addSphere(prop, 0.05, metal, 0, 0, 0, { seg: 6 });
  // Boatman seated at the tiller, facing the bow (+X)
  const boatman = buildFarmerModel({ shirt: '#3d7d9e', pants: '#3b332a', accent: '#e8d8b0' });
  boatman.group.position.set(-1.0, -0.08, 0);
  boatman.group.rotation.y = Math.PI / 2;
  boatman.parts.legL.visible = false; boatman.parts.legR.visible = false;
  boatman.parts.armL.rotation.x = -1.05; boatman.parts.armR.rotation.x = -1.05;
  boatman.parts.armL.rotation.z = -0.12; boatman.parts.armR.rotation.z = 0.12;
  g.add(boatman.group);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { motor, prop, boatman } };
}

/* ============================================================
   CARGO RICE BOAT (Ghe chở lúa) — arrives next morning to buy the 10–30 packed sacks
   Hull along X, bow at +X.
   ============================================================ */
function buildCargoBoatModel() {
  const g = new THREE.Group();
  const wood = M('#7d5331', { roughness: 0.9 });
  const woodDark = M('#573820', { roughness: 0.92 });
  const red = M('#b23b2c', { roughness: 0.6 });
  const thatch = M('#c9a25e', { roughness: 0.95 });
  const bamboo = M('#b9a46a', { roughness: 0.85 });
  const holdFloor = M('#5a3d22', { roughness: 0.95 });
  const sackMat = M('#d9bf8c', { roughness: 1 }), sackMatB = M('#c8a971', { roughness: 1 });
  // Hull
  addBox(g, 5.0, 0.62, 1.9, wood, 0, 0.26, 0);
  addBox(g, 4.2, 0.2, 1.62, woodDark, -0.1, 0.03, 0);
  addBox(g, 1.3, 0.55, 1.7, wood, 2.85, 0.52, 0, { rot: [0, 0, 0.32] });
  addBox(g, 0.95, 0.5, 1.3, wood, 3.32, 0.92, 0, { rot: [0, 0, 0.55] });
  addBox(g, 1.05, 0.5, 1.55, wood, -2.72, 0.52, 0, { rot: [0, 0, -0.28] });
  // Gunwales
  addBox(g, 5.15, 0.12, 0.12, red, 0, 0.6, 0.97);
  addBox(g, 5.15, 0.12, 0.12, red, 0, 0.6, -0.97);
  addBox(g, 4.2, 0.1, 1.96, red, -0.05, 0.34, 0, { cast: false });
  // Cargo hold (open hold with floor) toward mid-bow
  addBox(g, 2.5, 0.34, 0.12, woodDark, 0.75, 0.72, 0.74);
  addBox(g, 2.5, 0.34, 0.12, woodDark, 0.75, 0.72, -0.74);
  addBox(g, 0.12, 0.34, 1.6, woodDark, 2.0, 0.72, 0);
  addBox(g, 0.12, 0.34, 1.6, woodDark, -0.5, 0.72, 0);
  addBox(g, 2.45, 0.06, 1.4, holdFloor, 0.75, 0.62, 0);
  // Sample rice sacks stowed in the hold
  for (let i = 0; i < 6; i++) {
    addSphere(g, 0.27, i % 2 ? sackMat : sackMatB, 0.0 + (i % 3) * 0.62, 0.86 + (i >= 3 ? 0.2 : 0), -0.3 + (i % 2) * 0.55, { seg: 8, scale: [1.05, 0.85, 0.9] });
  }
  // Arched leaf-roof cabin at the stern
  for (let i = 0; i < 5; i++) {
    const w = 1.78 - Math.abs(i - 2) * 0.14;
    addBox(g, 0.64, 0.92, w, i % 2 ? thatch : bamboo, -1.25 - i * 0.52, 1.1, 0);
  }
  for (const x of [-1.05, -3.4]) for (const z of [-0.78, 0.78]) addBox(g, 0.08, 0.95, 0.08, woodDark, x, 0.95, z);
  // Weighing table + lantern near the bow
  addBox(g, 0.55, 0.5, 0.62, woodDark, 2.35, 0.86, 0.18);
  addBox(g, 0.34, 0.06, 0.36, M('#c9ccd0', { metalness: 0.4, roughness: 0.4 }), 2.35, 1.14, 0.18);
  addSphere(g, 0.13, M('#ffd98a', { emissive: '#ffb347', emissiveIntensity: 1.2 }), 2.35, 1.48, 0.18, { seg: 8, cast: false });
  addCyl(g, 0.02, 0.02, 0.3, woodDark, 2.35, 1.31, 0.18, { seg: 6 });
  // Oar
  addCyl(g, 0.04, 0.04, 2.2, M('#a67845'), -0.3, 0.92, 0.98, { seg: 6, rot: [0.5, 0, 0.25] });
  // Flag pole at the bow
  addCyl(g, 0.025, 0.025, 1.3, woodDark, 3.3, 1.85, 0, { seg: 6 });
  addBox(g, 0.42, 0.26, 0.02, red, 3.52, 2.32, 0, { cast: false });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* ============================================================
   VILLAGE SPRAYER WORKER
   ============================================================ */
function buildSprayWorkerModel(def) {
  const model = buildFarmerModel({ shirt: def.colorShirt || '#3b7fa6', pants: '#39362e', accent: '#e6d4a8' });
  const g = model.group;
  const p = model.parts;
  // Backpack sprayer tank
  const tankMat = M(def.color || '#3b7fa6', { roughness: 0.5 });
  addBox(g, 0.37, 0.46, 0.23, tankMat, 0, 0.9, -0.27);
  addBox(g, 0.39, 0.07, 0.25, M('#f2e8d2'), 0, 0.96, -0.27, { cast: false });
  addCyl(g, 0.09, 0.09, 0.09, M('#e8e8e8'), 0, 1.17, -0.29, { seg: 8 });
  addCyl(g, 0.05, 0.05, 0.04, M('#d33b2e'), 0.06, 1.23, -0.29, { seg: 8 });
  // Straps
  addBox(g, 0.055, 0.62, 0.3, M('#6d4c2d'), -0.16, 0.9, 0.0, { rot: [0, 0, -0.08], cast: false });
  addBox(g, 0.055, 0.62, 0.3, M('#6d4c2d'), 0.16, 0.9, 0.0, { rot: [0, 0, 0.08], cast: false });
  // Wand attached to right hand/arm
  const wand = new THREE.Group();
  wand.position.set(0, -0.46, 0.04);
  p.armR.add(wand);
  addCyl(wand, 0.018, 0.018, 0.86, M('#aab3bb', { metalness: 0.3, roughness: 0.5 }), 0, 0.14, 0.33, { rot: [1.12, 0, 0], seg: 6 });
  addCone(wand, 0.075, 0.16, M('#e8d24a'), 0, 0.5, 0.66, { rot: [1.12, 0, 0], seg: 8, cast: false });
  addCyl(wand, 0.03, 0.03, 0.1, M('#39424b'), 0, -0.04, -0.02, { seg: 6 });
  // Hose from tank to wand
  addTorus(g, 0.21, 0.022, M('#2d3136'), 0.24, 0.78, -0.1, { rot: [0.4, 0.3, 0.5], seg: 10 });
  p.wand = wand;
  p.tank = tankMat;
  return model;
}

/* ============================================================
   SHED — Kho vật tư (farmyard NW)
   ============================================================ */
function buildShedModel() {
  const g = new THREE.Group();
  const wood = mapMat(TEX.wood, { roughness: 0.95 });
  const post = M('#5c3f27', { roughness: 0.95 });
  const postDark = M('#4a3220', { roughness: 0.95 });
  const thatch = mapMat(TEX.thatch, { roughness: 1 });
  const stone = M('#8d7a62', { roughness: 0.95 });
  const sackMat = M('#d9bf8c', { roughness: 1 });
  const sackMat2 = M('#c9ad78', { roughness: 1 });

  // Floor slab
  addBox(g, 4.3, 0.1, 3.05, stone, 0, 0.05, 0);
  // Posts
  const postPos = [[-2.0, -1.35], [-0.65, -1.35], [0.65, -1.35], [2.0, -1.35], [-2.0, 1.35], [2.0, 1.35]];
  for (const [x, z] of postPos) addBox(g, 0.16, 2.2, 0.16, post, x, 1.15, z);
  // Beams
  addBox(g, 4.38, 0.15, 0.17, postDark, 0, 2.27, 1.35);
  addBox(g, 4.38, 0.15, 0.17, postDark, 0, 2.27, -1.35);
  addBox(g, 0.17, 0.15, 2.8, postDark, -2.0, 2.27, 0);
  addBox(g, 0.17, 0.15, 2.8, postDark, 2.0, 2.27, 0);
  // Back wall (wooden planks texture)
  addBox(g, 4.0, 1.72, 0.12, wood, 0, 1.22, -1.4);
  // Side walls
  addBox(g, 0.12, 1.5, 2.55, wood, -2.06, 1.12, -0.12);
  addBox(g, 0.12, 1.5, 2.55, wood, 2.06, 1.12, -0.12);
  // Roof slabs (thatch)
  addBox(g, 4.95, 0.14, 2.18, thatch, 0, 2.86, 0.9, { rot: [0.44, 0, 0] });
  addBox(g, 4.95, 0.14, 2.18, thatch, 0, 2.86, -0.9, { rot: [-0.44, 0, 0] });
  addBox(g, 5.05, 0.17, 0.22, postDark, 0, 3.33, 0);
  // Bamboo edge trim on front roof edge
  addCyl(g, 0.055, 0.055, 5.0, postDark, 0, 2.42, 1.86, { seg: 8, rot: [0, 0, Math.PI / 2] });
  // Sign
  addPlane(g, 2.15, 0.5, mapMat(TEX.shedSign, { roughness: 0.85 }), 0, 2.03, 1.45, { cast: false, receive: false });
  // Interior shelf & sacks
  addBox(g, 2.6, 0.08, 0.55, postDark, 0, 1.02, -1.05);
  addBox(g, 0.08, 1.0, 0.08, postDark, -1.25, 0.53, -1.05);
  addBox(g, 0.08, 1.0, 0.08, postDark, 1.25, 0.53, -1.05);
  function sack(x, y, z, s = 1, alt = false) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = rand(-0.3, 0.3);
    addSphere(grp, 0.28 * s, alt ? sackMat2 : sackMat, 0, 0.27 * s, 0, { seg: 8, scale: [1, 0.95, 0.8] });
    addCyl(grp, 0.1 * s, 0.12 * s, 0.14 * s, alt ? sackMat2 : sackMat, 0, 0.55 * s, 0, { seg: 7 });
    addTorus(grp, 0.075 * s, 0.022 * s, M('#8b5f36'), 0, 0.55 * s, 0, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    g.add(grp);
    return grp;
  }
  sack(-0.85, 1.07, -1.05, 0.8);
  sack(-0.3, 1.07, -1.05, 0.8, true);
  sack(0.3, 1.07, -1.05, 0.8);
  sack(0.85, 1.07, -1.05, 0.8, true);
  sack(-1.55, 0.11, -0.75, 1.1);
  sack(-1.15, 0.11, -0.55, 1.0, true);
  sack(-1.45, 0.66, -0.8, 0.95);
  sack(1.45, 0.11, -0.9, 1.05, true);
  // Tool rack / hoe leaning
  addCyl(g, 0.03, 0.03, 1.9, M('#9a6a3a'), 1.72, 1.05, -0.5, { seg: 6, rot: [0.12, 0, -0.22] });
  addBox(g, 0.36, 0.06, 0.14, M('#4b525a', { metalness: 0.3, roughness: 0.5 }), 1.5, 0.16, -0.42, { rot: [0, 0.2, 0.1] });
  // Clay jars by the wall
  addCyl(g, 0.22, 0.28, 0.62, M('#9c5a37', { roughness: 0.85 }), 1.55, 0.41, 0.72, { seg: 12 });
  addCyl(g, 0.26, 0.22, 0.12, M('#8b4c2c', { roughness: 0.85 }), 1.55, 0.76, 0.72, { seg: 12 });
  // Hanging lamp under ridge
  addCyl(g, 0.014, 0.014, 0.95, M('#2b2620'), 0, 2.85, 0.15, { seg: 5, cast: false });
  addCone(g, 0.26, 0.2, M('#2f5a4c', { roughness: 0.5, metalness: 0.2 }), 0, 2.3, 0.15, { seg: 12 });
  const bulb = addSphere(g, 0.085, M('#ffe6a6', { emissive: '#ffbf55', emissiveIntensity: 1.5 }), 0, 2.21, 0.15, { seg: 8, cast: false });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  bulb.castShadow = false;
  return { group: g, parts: { bulb } };
}

/* ============================================================
   SEED SHELF / Rice seed sacks station
   ============================================================ */
function buildSeedShelfModel() {
  const g = new THREE.Group();
  const wood = M('#8a5a34', { roughness: 0.9 });
  const woodDark = M('#6b4325', { roughness: 0.92 });
  const sackMat = M('#d9bf8c', { roughness: 1 });
  const sackMat2 = M('#caa970', { roughness: 1 });
  // Table
  addBox(g, 1.35, 0.1, 0.72, wood, 0, 0.66, 0);
  for (const [x, z] of [[-0.56, -0.26], [0.56, -0.26], [-0.56, 0.26], [0.56, 0.26]]) addBox(g, 0.1, 0.66, 0.1, woodDark, x, 0.33, z);
  addBox(g, 1.15, 0.06, 0.08, woodDark, 0, 0.26, 0.26);
  // Open seed sack on table
  const open = new THREE.Group();
  open.position.set(-0.28, 0.71, 0.02);
  g.add(open);
  addCyl(open, 0.21, 0.17, 0.36, sackMat, 0, 0.18, 0, { seg: 10 });
  addCyl(open, 0.22, 0.2, 0.05, M('#b89862'), 0, 0.36, 0, { seg: 10 });
  addSphere(open, 0.19, M('#f2c64c', { roughness: 0.85 }), 0, 0.375, 0, { seg: 10, scale: [1, 0.34, 1] });
  addCone(open, 0.08, 0.16, M('#ffe089'), 0.05, 0.46, 0.02, { seg: 7 });
  // More sacks
  function sack(x, y, z, s = 1, alt = false) {
    addSphere(g, 0.25 * s, alt ? sackMat2 : sackMat, x, y + 0.22 * s, z, { seg: 8, scale: [1, 0.92, 0.82] });
    addCyl(g, 0.085 * s, 0.1 * s, 0.13 * s, alt ? sackMat2 : sackMat, x, y + 0.47 * s, z, { seg: 7 });
    addTorus(g, 0.065 * s, 0.02 * s, M('#8b5f36'), x, y + 0.48 * s, z, { rot: [Math.PI / 2, 0, 0], seg: 8 });
  }
  sack(0.3, 0.71, -0.05, 0.72, true);
  sack(0.95, 0, -0.15, 1.05);
  sack(1.15, 0, 0.25, 0.9, true);
  sack(0.92, 0.5, -0.12, 0.85, true);
  // Sign on posts
  addBox(g, 0.07, 1.55, 0.07, woodDark, -0.7, 0.78, -0.36);
  addBox(g, 0.07, 1.55, 0.07, woodDark, 0.7, 0.78, -0.36);
  addPlane(g, 1.45, 0.54, mapMat(TEX.seedSign, { roughness: 0.85 }), 0, 1.42, -0.35, { cast: false, receive: false });
  addBox(g, 1.5, 0.06, 0.08, woodDark, 0, 1.71, -0.36);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g };
}

/* ============================================================
   JERRYCAN station
   ============================================================ */
function buildJerrycanModel() {
  const g = new THREE.Group();
  const red = M('#cb352b', { roughness: 0.5 });
  const redDark = M('#8f2019', { roughness: 0.55 });
  const yellow = M('#f5d06a', { roughness: 0.7 });
  // Active can
  const active = new THREE.Group();
  active.rotation.y = 0.4;
  g.add(active);
  addBox(active, 0.28, 0.42, 0.2, red, 0, 0.21, 0);
  addBox(active, 0.2, 0.06, 0.15, redDark, 0, 0.44, 0);
  addBox(active, 0.15, 0.045, 0.07, redDark, 0.03, 0.49, 0);
  addTorus(active, 0.075, 0.02, M('#3d2718'), 0.04, 0.46, 0.0, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  addCyl(active, 0.045, 0.05, 0.07, redDark, -0.09, 0.49, 0.02, { seg: 8 });
  addBox(active, 0.04, 0.17, 0.04, redDark, -0.09, 0.48, 0.02);
  addBox(active, 0.22, 0.065, 0.205, yellow, 0, 0.21, 0, { cast: false });
  // Spare cans on a small pallet
  const pallet = new THREE.Group();
  pallet.position.set(-0.55, 0, -0.25);
  pallet.rotation.y = -0.2;
  g.add(pallet);
  addBox(pallet, 1.0, 0.07, 0.62, M('#8a6a44'), 0, 0.035, 0);
  for (const [x, z] of [[-0.25, 0], [0.25, 0]]) {
    addBox(pallet, 0.28, 0.42, 0.2, red, x, 0.28, z);
    addBox(pallet, 0.22, 0.07, 0.206, M('#f5d06a'), x, 0.28, z, { cast: false });
    addBox(pallet, 0.14, 0.05, 0.07, redDark, x + 0.03, 0.55, z);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { active } };
}

/* ============================================================
   VILLAGE NOTICE BOARD (Bảng thuê nhân công)
   ============================================================ */
function buildNoticeBoardModel() {
  const g = new THREE.Group();
  const wood = M('#6b4528', { roughness: 0.95 });
  const woodDark = M('#523318', { roughness: 0.95 });
  const thatch = mapMat(TEX.thatch, { roughness: 1 });
  addBox(g, 0.14, 2.0, 0.14, woodDark, -0.8, 1.0, 0);
  addBox(g, 0.14, 2.0, 0.14, woodDark, 0.8, 1.0, 0);
  addBox(g, 1.85, 1.2, 0.12, wood, 0, 1.3, 0.04);
  addPlane(g, 1.68, 1.04, mapMat(TEX.notice, { roughness: 0.9 }), 0, 1.3, 0.108, { cast: false, receive: false });
  // little thatch roof
  addBox(g, 2.2, 0.1, 0.8, thatch, 0, 2.06, 0.1, { rot: [0.25, 0, 0] });
  addBox(g, 2.24, 0.08, 0.08, woodDark, 0, 2.16, -0.26);
  // pushpins
  for (const [x, y] of [[-0.7, 1.72], [0.7, 1.72], [-0.7, 0.9], [0.7, 0.9]]) {
    addSphere(g, 0.035, M(x < 0 ? '#e04a3a' : '#f2c64c'), x, y, 0.13, { seg: 6, cast: false });
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g };
}

/* ============================================================
   RICE TRADER STALL (Thương lái thu mua lúa)
   ============================================================ */
function buildTraderStallModel() {
  const g = new THREE.Group();
  const wood = M('#8a5a34', { roughness: 0.9 });
  const woodDark = M('#5f3e22', { roughness: 0.92 });
  const awning = mapMat(TEX.awning, { roughness: 0.9, side: THREE.DoubleSide });
  const cloth = M('#b23a2c', { roughness: 0.9 });
  const basket = M('#a9743e', { roughness: 0.9 });
  const sackMat = M('#d9bf8c', { roughness: 1 });
  const gold = M('#efc44f', { roughness: 0.8 });

  for (const [x, z] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) addBox(g, 0.11, 2.5, 0.11, woodDark, x, 1.25, z);
  // Counter
  addBox(g, 2.5, 0.85, 0.78, wood, 0, 0.43, 0.36);
  addBox(g, 2.62, 0.1, 0.92, woodDark, 0, 0.9, 0.36);
  addBox(g, 2.3, 0.52, 0.05, cloth, 0, 0.46, 0.77, { cast: false });
  // Awning (sloped)
  addBox(g, 3.0, 0.07, 2.25, awning, 0, 2.42, 0.05, { rot: [0.22, 0, 0] });
  addBox(g, 3.06, 0.1, 0.1, woodDark, 0, 2.16, 1.14);
  addCyl(g, 0.06, 0.06, 3.05, woodDark, 0, 2.66, -0.92, { seg: 8, rot: [0, 0, Math.PI / 2] });
  // Sign
  addPlane(g, 1.85, 0.55, mapMat(TEX.traderSign, { roughness: 0.85 }), 0, 1.78, 1.18, { cast: false, receive: false });
  // Rice baskets on counter
  function basketOfRice(x, z, s = 1) {
    addCyl(g, 0.26 * s, 0.19 * s, 0.24 * s, basket, x, 1.07, z, { seg: 12 });
    addTorus(g, 0.25 * s, 0.028 * s, woodDark, x, 1.19, z, { rot: [Math.PI / 2, 0, 0], seg: 12 });
    addSphere(g, 0.23 * s, gold, x, 1.2, z, { seg: 10, scale: [1, 0.36, 1] });
  }
  basketOfRice(-0.72, 0.42, 1);
  basketOfRice(-0.1, 0.46, 0.92);
  // Mechanical scale
  const scale = new THREE.Group();
  scale.position.set(0.7, 0.95, 0.36);
  g.add(scale);
  addBox(scale, 0.4, 0.06, 0.32, M('#3b434c', { metalness: 0.3, roughness: 0.5 }), 0, 0.03, 0);
  addCyl(scale, 0.035, 0.045, 0.5, M('#b9c0c6', { metalness: 0.45, roughness: 0.4 }), 0, 0.3, -0.05, { seg: 8 });
  addCyl(scale, 0.16, 0.16, 0.035, M('#b9c0c6', { metalness: 0.45, roughness: 0.4 }), 0, 0.6, -0.05, { seg: 12, rot: [0, 0, 0] });
  addBox(scale, 0.08, 0.02, 0.03, M('#d43a2b'), 0.04, 0.61, 0.11, { cast: false });
  // Sacks stacked on the side
  function sack(x, y, z, s = 1) {
    addSphere(g, 0.25 * s, sackMat, x, y + 0.22 * s, z, { seg: 8, scale: [1, 0.92, 0.82] });
    addCyl(g, 0.085 * s, 0.1 * s, 0.13 * s, sackMat, x, y + 0.47 * s, z, { seg: 7 });
  }
  sack(1.62, 0, 0.25, 1.05); sack(1.88, 0, -0.15, 0.95); sack(1.7, 0.5, 0.15, 0.92);
  // A hanging lantern for charm
  addCyl(g, 0.015, 0.015, 0.3, M('#2b2620'), -1.0, 2.2, 0.6, { seg: 5, cast: false });
  addSphere(g, 0.1, M('#ffd98a', { emissive: '#ffb347', emissiveIntensity: 0.8 }), -1.0, 2.0, 0.6, { seg: 8, cast: false });

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g };
}

/* ============================================================
   STILT HOUSE (village)
   ============================================================ */
function buildHouseModel(variant = 0) {
  const g = new THREE.Group();
  const wood = mapMat(TEX.wood, { roughness: 0.95 });
  const woodDark = M('#5d3f26', { roughness: 0.95 });
  const wall = M(variant === 0 ? '#e3cfa8' : '#d9c49c', { roughness: 0.95 });
  const roofMat = mapMat(TEX.roofTile, { roughness: 0.9 });
  const roofMat2 = roofMat.clone(); roofMat2.color = new THREE.Color(variant === 0 ? '#ffffff' : '#bfe0dc');
  const winMat = new THREE.MeshStandardMaterial({ color: '#ffdf9a', emissive: new THREE.Color('#ffb347'), emissiveIntensity: 0.25, roughness: 0.6 });
  if (typeof world !== 'undefined' && world.nightMats) world.nightMats.push(winMat);
  const doorMat = M('#3a2a1b', { roughness: 0.9 });

  // Stilts + floor
  for (const [x, z] of [[-1.45, -1.05], [0, -1.05], [1.45, -1.05], [-1.45, 1.05], [0, 1.05], [1.45, 1.05]]) {
    addBox(g, 0.16, 0.95, 0.16, woodDark, x, 0.475, z);
  }
  addBox(g, 3.5, 0.16, 2.6, wood, 0, 1.0, 0);
  // Walls (front +z)
  addBox(g, 3.25, 1.5, 0.12, wall, 0, 1.83, -1.2);
  addBox(g, 0.12, 1.5, 2.4, wall, -1.62, 1.83, 0);
  addBox(g, 0.12, 1.5, 2.4, wall, 1.62, 1.83, 0);
  addBox(g, 0.95, 1.5, 0.12, wall, -1.14, 1.83, 1.2);
  addBox(g, 1.42, 1.5, 0.12, wall, 0.87, 1.83, 1.2);
  addBox(g, 0.8, 0.28, 0.12, wall, -0.25, 2.44, 1.2);
  addBox(g, 0.72, 1.25, 0.07, doorMat, -0.25, 1.7, 1.15);
  // Window (emissive at night) on front right wall
  addBox(g, 0.78, 0.6, 0.06, woodDark, 0.9, 2.05, 1.25);
  const win = addBox(g, 0.64, 0.46, 0.04, winMat, 0.9, 2.05, 1.29, { cast: false });
  addBox(g, 0.04, 0.46, 0.05, woodDark, 0.9, 2.05, 1.31, { cast: false });
  addBox(g, 0.64, 0.04, 0.05, woodDark, 0.9, 2.05, 1.31, { cast: false });
  // side window on -x? camera sees +x side: add window on +x wall
  addBox(g, 0.06, 0.6, 0.78, woodDark, 1.66, 2.05, 0.05);
  addBox(g, 0.04, 0.46, 0.64, winMat, 1.69, 2.05, 0.05, { cast: false });
  // Roof — gable ridge along x
  addBox(g, 3.9, 0.13, 1.85, roofMat, 0, 3.06, 0.82, { rot: [0.48, 0, 0] });
  addBox(g, 3.9, 0.13, 1.85, roofMat2, 0, 3.06, -0.82, { rot: [-0.48, 0, 0] });
  addBox(g, 4.02, 0.15, 0.2, woodDark, 0, 3.48, 0);
  // Gable triangle illusion: upper wall strip
  addBox(g, 3.1, 0.35, 0.1, wall, 0, 2.74, 1.2);
  addBox(g, 3.1, 0.35, 0.1, wall, 0, 2.74, -1.2);
  // Porch steps and rail
  addBox(g, 1.0, 0.14, 0.55, wood, -0.25, 0.86, 1.66);
  addBox(g, 1.0, 0.14, 0.55, wood, -0.25, 0.56, 2.12);
  addBox(g, 0.08, 0.9, 0.08, woodDark, -1.55, 1.55, 1.55);
  addBox(g, 0.08, 0.9, 0.08, woodDark, 1.05, 1.55, 1.55);
  addBox(g, 2.7, 0.08, 0.08, woodDark, -0.25, 1.98, 1.55);
  // Clay jars / bench outside
  addCyl(g, 0.22, 0.28, 0.58, M('#9c5a37', { roughness: 0.85 }), 1.85, 0.44, 1.65, { seg: 12 });
  addCyl(g, 0.27, 0.22, 0.1, M('#8b4c2c', { roughness: 0.85 }), 1.85, 0.77, 1.65, { seg: 12 });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { winMat } };
}

/* ============================================================
   VEGETATION: palm, banana, bush, lotus, bamboo
   ============================================================ */
function makeFrondGeometry(length = 2.1, width = 0.42, droop = 0.75, segs = 8) {
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = t * length;
    const w = width * Math.sin(Math.PI * Math.pow(t, 0.72)) * 0.5 + (i === 0 ? 0.015 : 0.005);
    const y = -droop * t * t * length * 0.5 + 0.12 * t;
    pos.push(-w, y, z, w, y, z);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildPalmModel(scale = 1, baseY = 0.12, seed = 0) {
  const g = new THREE.Group();
  const rng = (n) => { const x = Math.sin((seed + 1) * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  g.position.y = baseY;
  g.rotation.y = rng(1) * Math.PI * 2;
  const trunkMat = M('#8a6a46', { roughness: 0.95 });
  const trunkMat2 = M('#77593a', { roughness: 0.95 });
  const leanX = (rng(2) - 0.5) * 0.7, leanZ = (rng(3) - 0.5) * 0.7;
  let px = 0, py = 0, pz = 0;
  const segs = 6, segH = 0.62;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const dx = leanX * t * 0.28, dz = leanZ * t * 0.28;
    const rTop = lerp(0.16, 0.1, t), rBot = lerp(0.2, 0.13, t);
    addCyl(g, rTop, rBot, segH, i % 2 ? trunkMat2 : trunkMat, px + dx, py + segH / 2, pz + dz, { seg: 7, rot: [-dz * 0.35, 0, dx * 0.35] });
    px += dx; py += segH; pz += dz;
  }
  const crown = new THREE.Group();
  crown.position.set(px, py, pz);
  g.add(crown);
  const leafMat = M('#3f8b43', { roughness: 0.85, side: THREE.DoubleSide });
  const leafMat2 = M('#57a34a', { roughness: 0.85, side: THREE.DoubleSide });
  const geoA = makeFrondGeometry(2.05, 0.46, 0.95, 8);
  const geoB = makeFrondGeometry(1.65, 0.38, 0.8, 7);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng(10 + i) * 0.35;
    const leaf = new THREE.Mesh(i % 3 === 0 ? geoB : geoA, i % 2 ? leafMat2 : leafMat);
    leaf.rotation.y = a;
    leaf.rotation.x = -0.25 + rng(20 + i) * 0.3;
    leaf.scale.setScalar(0.88 + rng(30 + i) * 0.25);
    leaf.castShadow = true;
    crown.add(leaf);
  }
  // Coconuts
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + rng(40);
    addSphere(crown, 0.13, M('#6f4a28'), Math.cos(a) * 0.17, -0.1, Math.sin(a) * 0.17, { seg: 6 });
  }
  g.scale.setScalar(scale);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return { group: g, crown };
}

function buildBananaModel(scale = 1, seed = 0) {
  const g = new THREE.Group();
  const rng = (n) => { const x = Math.sin((seed + 3) * 91.7 + n * 217.3) * 43758.5453; return x - Math.floor(x); };
  g.rotation.y = rng(1) * 6.28;
  const trunkMat = M('#6f9450', { roughness: 0.9 });
  addCyl(g, 0.13, 0.19, 1.5, trunkMat, 0, 0.75, 0, { seg: 8 });
  const leafMat = M('#60ad4c', { roughness: 0.82, side: THREE.DoubleSide });
  const leafMat2 = M('#7dc35c', { roughness: 0.82, side: THREE.DoubleSide });
  const geo = makeFrondGeometry(1.9, 0.62, 0.7, 7);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + rng(10 + i) * 0.4;
    const leaf = new THREE.Mesh(geo, i % 2 ? leafMat : leafMat2);
    leaf.position.set(0, 1.48, 0);
    leaf.rotation.y = a;
    leaf.rotation.x = -0.55 + rng(20 + i) * 0.3;
    leaf.scale.setScalar(0.82 + rng(30 + i) * 0.22);
    leaf.castShadow = true;
    g.add(leaf);
  }
  g.scale.setScalar(scale);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g };
}

function buildBushModel(color = '#4f8f47', scale = 1, seed = 0) {
  const g = new THREE.Group();
  const rng = (n) => { const x = Math.sin((seed + 7) * 63.3 + n * 131.9) * 43758.5; return x - Math.floor(x); };
  const mat = M(color, { roughness: 0.9 });
  const mat2 = M('#6aa856', { roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    addSphere(g, (0.32 + rng(i) * 0.2) * scale, i % 2 ? mat2 : mat, (rng(i + 5) - 0.5) * 0.6 * scale, (0.25 + rng(i + 9) * 0.18) * scale, (rng(i + 12) - 0.5) * 0.6 * scale, { seg: 7, scale: [1, 0.82, 1] });
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function buildBambooClump(scale = 1, seed = 0) {
  const g = new THREE.Group();
  const rng = (n) => { const x = Math.sin((seed + 11) * 73.1 + n * 173.3) * 43758.5; return x - Math.floor(x); };
  const stalkMat = M('#8ca64c', { roughness: 0.85 });
  const leafMat = M('#5c9c46', { roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const h = (1.9 + rng(i) * 1.0) * scale;
    const x = (rng(i + 10) - 0.5) * 0.8 * scale, z = (rng(i + 20) - 0.5) * 0.8 * scale;
    addCyl(g, 0.035 * scale, 0.05 * scale, h, stalkMat, x, h / 2, z, { seg: 6, rot: [(rng(i + 30) - 0.5) * 0.18, 0, (rng(i + 40) - 0.5) * 0.18] });
    for (let j = 0; j < 3; j++) {
      const leaf = addBox(g, 0.62 * scale, 0.025, 0.13 * scale, leafMat, x + (rng(i * 3 + j) - 0.5) * 0.45, h * (0.62 + j * 0.14), z + (rng(i * 5 + j) - 0.5) * 0.35, { rot: [0, rng(j + i) * 6.28, 0.35] });
      leaf.castShadow = false;
    }
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function buildLotusCluster(seed = 0) {
  const g = new THREE.Group();
  const rng = (n) => { const x = Math.sin((seed + 5) * 37.1 + n * 91.7) * 43758.5; return x - Math.floor(x); };
  const padMat = M('#4e9a5a', { roughness: 0.7, side: THREE.DoubleSide });
  const padMat2 = M('#62b06a', { roughness: 0.7, side: THREE.DoubleSide });
  const n = 5 + Math.floor(rng(0) * 4);
  for (let i = 0; i < n; i++) {
    const r = 0.2 + rng(i) * 0.24;
    const pad = addCyl(g, r, r, 0.025, i % 2 ? padMat : padMat2, (rng(i + 10) - 0.5) * 1.4, 0.02, (rng(i + 20) - 0.5) * 1.2, { seg: 10, cast: false });
    pad.rotation.y = rng(i + 30) * 3;
  }
  for (let f = 0; f < 2; f++) {
    if (rng(f + 40) < 0.3) continue;
    const fx = (rng(f + 50) - 0.5) * 0.9, fz = (rng(f + 60) - 0.5) * 0.8;
    const flower = new THREE.Group();
    flower.position.set(fx, 0.03, fz);
    g.add(flower);
    for (let p = 0; p < 6; p++) {
      const a = p * Math.PI / 3;
      addCone(flower, 0.075, 0.26, M(p % 2 ? '#f28bb0' : '#ffb3cc', { roughness: 0.6 }), Math.cos(a) * 0.07, 0.12, Math.sin(a) * 0.07, { seg: 5, rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], cast: false });
    }
    addSphere(flower, 0.06, M('#ffd45a'), 0, 0.12, 0, { seg: 6, cast: false });
  }
  return g;
}

/* ============================================================
   SAMPAN BOAT (Xuồng) — drifting on the west canal
   ============================================================ */
/* ============================================================
   PLAYER HOME — 4 upgrade tiers
   0: Nhà lá (thatched leaf house, default)
   1: Nhà gỗ mái ngói (wooden stilt house with terracotta tiles)
   2: Nhà ngói khang trang (spacious tiled house with columned veranda)
   3: Biệt thự 2 tầng (two-storey villa with balcony, solar panels & yard)
   Local +z is the front (faces the road); local +x is the camera-visible side.
   ============================================================ */
function buildHomeModel(tier = 0) {
  const g = new THREE.Group();
  const wood = mapMat(TEX.wood, { roughness: 0.92 });
  const woodDark = M('#5d3f26', { roughness: 0.95 });
  const woodLight = M('#a77c4c', { roughness: 0.9 });
  const bamboo = M('#c2a462', { roughness: 0.9 });
  const thatch = mapMat(TEX.thatch, { roughness: 1 });
  const thatchDark = mapMat(TEX.thatch, { roughness: 1, color: '#c6a16c' });
  const leafWall = mapMat(TEX.thatch, { roughness: 1, color: '#ecd9aa' });
  const roofTile = mapMat(TEX.roofTile, { roughness: 0.88 });
  const roofTile2 = mapMat(TEX.roofTile, { roughness: 0.88, color: '#e6c9b5' });
  const cream = M('#efe2c4', { roughness: 0.9 });
  const cream2 = M('#f7eed9', { roughness: 0.9 });
  const ochre = M('#c9874a', { roughness: 0.85 });
  const terracotta = M('#b5532f', { roughness: 0.8 });
  const stone = M('#b8ad9a', { roughness: 0.95 });
  const stoneDark = M('#8d8374', { roughness: 0.95 });
  const goldMat = M('#e6b53f', { metalness: 0.45, roughness: 0.35, emissive: '#7a5310', emissiveIntensity: 0.12 });
  const winMat = new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: new THREE.Color('#ffb347'), emissiveIntensity: 0.3, roughness: 0.5 });
  const glassMat = M('#6f9fb8', { roughness: 0.25, metalness: 0.15 });
  const solarMat = M('#244a78', { roughness: 0.25, metalness: 0.45 });
  const doorMat = M('#4a3020', { roughness: 0.85 });
  const doorRed = M('#7e3b2a', { roughness: 0.75 });
  const leafGreen = M('#4f9a4d', { roughness: 0.9 });
  const leafGreen2 = M('#68ad55', { roughness: 0.9 });
  const flowerRed = M('#e0564a', { roughness: 0.75 });
  const flowerYellow = M('#f2c64c', { roughness: 0.75 });
  const potMat = M('#a45a36', { roughness: 0.88 });
  if (typeof world !== 'undefined' && world.nightMats) world.nightMats.push(winMat);

  // Small decoration helpers (local to this builder)
  const pot = (x, y, z, flower, s = 1) => {
    addCyl(g, 0.15 * s, 0.11 * s, 0.24 * s, potMat, x, y + 0.12 * s, z, { seg: 10 });
    addCyl(g, 0.17 * s, 0.17 * s, 0.05 * s, M('#8a4a2c'), x, y + 0.25 * s, z, { seg: 10 });
    addSphere(g, 0.2 * s, leafGreen, x, y + 0.38 * s, z, { seg: 7, scale: [1, 0.85, 1] });
    addSphere(g, 0.14 * s, leafGreen2, x + 0.08 * s, y + 0.48 * s, z - 0.06 * s, { seg: 7 });
    for (let k = 0; k < 3; k++) addSphere(g, 0.055 * s, flower, x + Math.cos(k * 2.1) * 0.13 * s, y + 0.52 * s, z + Math.sin(k * 2.1) * 0.13 * s, { seg: 6 });
  };
  const jar = (x, z, s = 1) => {
    addCyl(g, 0.19 * s, 0.26 * s, 0.52 * s, M('#9c5a37', { roughness: 0.85 }), x, 0.26 * s, z, { seg: 12 });
    addCyl(g, 0.23 * s, 0.19 * s, 0.1 * s, M('#8b4c2c', { roughness: 0.85 }), x, 0.57 * s, z, { seg: 12 });
  };
  const winZ = (x, y, z, w, h, frame = woodDark, pane = winMat) => {
    addBox(g, w + 0.16, h + 0.16, 0.07, frame, x, y, z);
    addBox(g, w, h, 0.05, pane, x, y, z + 0.035, { cast: false });
    addBox(g, 0.045, h, 0.065, frame, x, y, z + 0.06, { cast: false });
    addBox(g, w, 0.045, 0.065, frame, x, y, z + 0.06, { cast: false });
    addBox(g, w + 0.22, 0.06, 0.13, frame, x, y - h / 2 - 0.09, z + 0.02); // sill
  };
  const winX = (x, y, z, w, h, frame = woodDark, pane = winMat) => {
    addBox(g, 0.07, h + 0.16, w + 0.16, frame, x, y, z);
    addBox(g, 0.05, h, w, pane, x + 0.035, y, z, { cast: false });
    addBox(g, 0.065, h, 0.045, frame, x + 0.06, y, z, { cast: false });
    addBox(g, 0.065, 0.045, w, frame, x + 0.06, y, z, { cast: false });
    addBox(g, 0.13, 0.06, w + 0.22, frame, x + 0.02, y - h / 2 - 0.09, z);
  };
  const fenceRun = (x1, z1, x2, z2, posts, mat, h = 0.62, capMat = null) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(x2 - x1, z2 - z1);
    addBox(g, 0.09, h, len, mat, (x1 + x2) / 2, h / 2 + 0.04, (z1 + z2) / 2, { rot: [0, ang, 0] });
    if (capMat) addBox(g, 0.17, 0.06, len + 0.08, capMat, (x1 + x2) / 2, h + 0.06, (z1 + z2) / 2, { rot: [0, ang, 0] });
    for (let i = 0; i <= posts; i++) {
      const t = posts === 0 ? 0 : i / posts;
      addBox(g, 0.14, h + 0.1, 0.14, mat, lerp(x1, x2, t), (h + 0.1) / 2 + 0.03, lerp(z1, z2, t));
    }
  };

  /* ---------------- TIER 0 — NHÀ LÁ ---------------- */
  if (tier <= 0) {
    for (const [x, z] of [[-1.25, -0.9], [0, -0.9], [1.25, -0.9], [-1.25, 0.85], [0, 0.85], [1.25, 0.85]]) {
      addBox(g, 0.13, 0.5, 0.13, woodDark, x, 0.25, z);
    }
    addBox(g, 3.0, 0.14, 2.05, woodLight, 0, 0.55, -0.02);
    // Woven bamboo / leaf walls
    addBox(g, 2.7, 1.32, 0.1, leafWall, 0, 1.28, -0.96);
    addBox(g, 0.1, 1.32, 1.85, leafWall, -1.36, 1.28, -0.02);
    addBox(g, 0.1, 1.32, 1.85, leafWall, 1.36, 1.28, -0.02);
    addBox(g, 0.78, 1.32, 0.1, leafWall, -0.9, 1.28, 0.92);
    addBox(g, 1.2, 1.32, 0.1, leafWall, 0.72, 1.28, 0.92);
    addBox(g, 0.72, 0.28, 0.1, leafWall, -0.18, 1.8, 0.92);
    addBox(g, 0.68, 1.05, 0.06, doorMat, -0.18, 1.16, 0.87);
    // Bamboo battens
    for (const x of [-1.3, -0.55, 0.55, 1.3]) addBox(g, 0.055, 1.32, 0.115, woodDark, x, 1.28, 0.925);
    addBox(g, 2.74, 0.06, 0.12, woodDark, 0, 1.93, 0.93);
    for (const z of [-0.6, -0.1, 0.4]) addBox(g, 0.115, 1.32, 0.055, woodDark, 1.415, 1.28, z);
    // Side window (camera-visible +x face) with woven shutter
    addBox(g, 0.07, 0.64, 0.8, woodDark, 1.42, 1.42, 0.02);
    addBox(g, 0.055, 0.5, 0.66, woodLight, 1.455, 1.42, 0.02);
    addBox(g, 0.065, 0.05, 0.72, woodDark, 1.475, 1.42, 0.02);
    // Thick steep thatched roof
    addBox(g, 3.65, 0.18, 1.72, thatch, 0, 2.38, 0.62, { rot: [0.68, 0, 0] });
    addBox(g, 3.65, 0.18, 1.72, thatch, 0, 2.38, -0.66, { rot: [-0.68, 0, 0] });
    addBox(g, 3.74, 0.2, 0.28, thatchDark, 0, 2.93, -0.02);
    addBox(g, 3.66, 0.1, 0.18, thatchDark, 0, 1.82, 1.37, { rot: [0.3, 0, 0] });
    addBox(g, 3.66, 0.1, 0.18, thatchDark, 0, 1.82, -1.41, { rot: [-0.3, 0, 0] });
    // Gable thatch ends
    addBox(g, 0.16, 0.72, 0.82, thatchDark, 1.7, 2.38, 0, { rot: [0, 0, -0.18] });
    addBox(g, 0.16, 0.72, 0.82, thatchDark, -1.7, 2.38, 0, { rot: [0, 0, 0.18] });
    // Porch step + bamboo rail
    addBox(g, 1.0, 0.12, 0.5, woodLight, -0.18, 0.44, 1.38);
    addBox(g, 0.07, 0.62, 0.07, woodDark, -0.95, 0.92, 1.2);
    addBox(g, 0.07, 0.62, 0.07, woodDark, 0.6, 0.92, 1.2);
    addBox(g, 1.62, 0.055, 0.06, bamboo, -0.18, 1.22, 1.2);
    // Lean-to kitchen awning on the +x side with firewood
    addBox(g, 0.95, 0.07, 1.5, thatch, 1.95, 1.62, -0.1, { rot: [0, 0, -0.42] });
    addBox(g, 0.08, 1.35, 0.08, woodDark, 2.35, 0.72, 0.55);
    addBox(g, 0.08, 1.35, 0.08, woodDark, 2.35, 0.72, -0.55);
    for (let i = 0; i < 4; i++) addCyl(g, 0.055, 0.055, 0.62, woodLight, 1.95, 0.2 + (i % 2) * 0.11, -0.42 + (i > 1 ? 0.14 : 0), { seg: 6, rot: [Math.PI / 2, 0, 0] });
    // Jars and small banana shrub
    jar(1.82, 0.86, 1.0);
    jar(2.02, 0.55, 0.78);
    addCyl(g, 0.05, 0.07, 0.62, M('#6f9450'), 1.68, 0.45, -1.05, { seg: 6 });
    for (let i = 0; i < 4; i++) addBox(g, 0.55, 0.025, 0.16, leafGreen, 1.68 + Math.cos(i * 1.57) * 0.2, 0.82, -1.05 + Math.sin(i * 1.57) * 0.2, { rot: [0, i * 1.57, 0.35] });
  }

  /* ---------------- TIER 1 — NHÀ GỖ MÁI NGÓI ---------------- */
  else if (tier === 1) {
    for (const [x, z] of [[-1.45, -1.0], [0, -1.0], [1.45, -1.0], [-1.45, 0.95], [0, 0.95], [1.45, 0.95]]) addBox(g, 0.17, 0.8, 0.17, woodDark, x, 0.4, z);
    addBox(g, 3.45, 0.16, 2.45, wood, 0, 0.86, -0.02);
    // Wooden plank walls
    addBox(g, 3.1, 1.62, 0.12, wood, 0, 1.76, -1.06);
    addBox(g, 0.12, 1.62, 2.25, wood, -1.58, 1.76, -0.02);
    addBox(g, 0.12, 1.62, 2.25, wood, 1.58, 1.76, -0.02);
    addBox(g, 1.0, 1.62, 0.12, wood, -1.05, 1.76, 1.06);
    addBox(g, 1.35, 1.62, 0.12, wood, 0.88, 1.76, 1.06);
    addBox(g, 0.7, 0.32, 0.12, wood, -0.18, 2.41, 1.06);
    addBox(g, 0.72, 1.32, 0.07, doorMat, -0.18, 1.67, 1.01);
    for (const x of [-1.58, 1.58]) addBox(g, 0.18, 1.62, 0.18, woodDark, x, 1.76, 1.06);
    addBox(g, 0.1, 1.62, 0.1, woodDark, -0.18, 1.76, 1.09);
    // Windows (front + camera-visible side)
    winZ(0.88, 2.18, 1.12, 0.62, 0.52);
    winZ(-1.06, 2.18, 1.12, 0.5, 0.52);
    winX(1.64, 2.2, 0.05, 0.8, 0.58);
    // Terracotta gable roof
    addBox(g, 4.05, 0.15, 1.95, roofTile, 0, 3.03, 0.8, { rot: [0.5, 0, 0] });
    addBox(g, 4.05, 0.15, 1.95, roofTile, 0, 3.03, -0.84, { rot: [-0.5, 0, 0] });
    addBox(g, 4.16, 0.17, 0.22, woodDark, 0, 3.5, -0.02);
    addCyl(g, 0.09, 0.09, 0.28, terracotta, -2.02, 3.57, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
    addCyl(g, 0.09, 0.09, 0.28, terracotta, 2.02, 3.57, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
    addBox(g, 3.12, 0.36, 0.1, cream, 0, 2.77, 1.06);
    addBox(g, 0.08, 0.5, 0.08, woodDark, -1.5, 2.9, 1.06);
    addBox(g, 0.08, 0.5, 0.08, woodDark, 1.5, 2.9, 1.06);
    // Porch posts, railing & steps
    for (const x of [-1.55, -0.55, 0.55, 1.55]) addBox(g, 0.1, 1.02, 0.1, woodDark, x, 1.43, 1.56);
    addBox(g, 3.28, 0.09, 0.09, woodDark, 0, 1.96, 1.56);
    addBox(g, 1.7, 0.055, 0.06, woodLight, -0.72, 1.52, 1.56);
    addBox(g, 1.7, 0.055, 0.06, woodLight, 0.72, 1.52, 1.56);
    addBox(g, 0.06, 0.4, 0.06, woodLight, -1.55, 1.3, 1.56); addBox(g, 0.06, 0.4, 0.06, woodLight, -0.55, 1.3, 1.56);
    addBox(g, 0.06, 0.4, 0.06, woodLight, 0.55, 1.3, 1.56); addBox(g, 0.06, 0.4, 0.06, woodLight, 1.55, 1.3, 1.56);
    addBox(g, 1.0, 0.14, 0.46, wood, -0.18, 0.74, 1.66);
    addBox(g, 1.0, 0.14, 0.46, wood, -0.18, 0.5, 2.04);
    // Yard: stone path, low bamboo fence on +x side, pots
    addBox(g, 0.95, 0.04, 0.55, stone, -0.18, 0.16, 2.35, { cast: false });
    addBox(g, 0.6, 0.05, 2.6, stone, 2.2, 0.15, -0.15, { cast: false });
    fenceRun(2.48, -1.45, 2.48, 1.7, 4, woodDark, 0.6, woodLight);
    fenceRun(2.48, 1.7, 1.1, 1.7, 2, woodDark, 0.6, woodLight);
    pot(1.98, 0.12, 1.35, flowerRed, 0.95);
    pot(-1.82, 0.12, 1.42, flowerYellow, 0.9);
    jar(2.02, -0.85, 0.85);
    // Hanging porch lantern
    addCyl(g, 0.012, 0.012, 0.25, M('#2b2620'), -1.2, 2.55, 1.5, { seg: 5, cast: false });
    addSphere(g, 0.1, M('#ffd98a', { emissive: '#ffb347', emissiveIntensity: 0.85 }), -1.2, 2.38, 1.5, { seg: 8, cast: false });
  }

  /* ---------------- TIER 2 — NHÀ NGÓI KHANG TRANG ---------------- */
  else if (tier === 2) {
    // Plinth & walls
    addBox(g, 3.7, 0.26, 2.9, stone, 0, 0.13, -0.2);
    addBox(g, 3.32, 1.92, 2.32, cream, 0, 1.22, -0.22);
    addBox(g, 3.48, 0.14, 2.48, cream2, 0, 0.32, -0.2);
    for (const [x, z] of [[-1.66, -1.38], [1.66, -1.38], [-1.66, 0.94], [1.66, 0.94]]) {
      addBox(g, 0.2, 1.92, 0.2, ochre, x, 1.22, z);
      addBox(g, 0.26, 0.12, 0.26, cream2, x, 2.2, z);
    }
    // Veranda floor & columns
    addBox(g, 3.78, 0.18, 1.08, stone, 0, 0.25, 1.42);
    for (const x of [-1.66, -0.58, 0.58, 1.66]) {
      addBox(g, 0.18, 2.32, 0.18, cream2, x, 1.5, 1.84);
      addBox(g, 0.27, 0.1, 0.27, cream, x, 0.38, 1.84);
      addBox(g, 0.28, 0.12, 0.28, terracotta, x, 2.63, 1.84);
    }
    addBox(g, 3.82, 0.14, 0.16, cream2, 0, 2.62, 1.84);
    // Railing left & right of the steps
    for (const [x1, x2] of [[-1.58, -0.64], [0.64, 1.58]]) {
      addBox(g, x2 - x1, 0.08, 0.08, cream2, (x1 + x2) / 2, 0.98, 1.84);
      for (let i = 0; i < 4; i++) addBox(g, 0.065, 0.52, 0.065, cream, lerp(x1, x2, i / 3), 0.68, 1.84);
    }
    // Front door + windows
    addBox(g, 1.08, 1.62, 0.1, ochre, 0, 1.5, 0.96);
    addBox(g, 0.46, 1.42, 0.07, doorRed, -0.25, 1.45, 1.01);
    addBox(g, 0.46, 1.42, 0.07, doorRed, 0.25, 1.45, 1.01);
    addSphere(g, 0.045, goldMat, -0.07, 1.42, 1.06, { seg: 7, cast: false });
    addSphere(g, 0.045, goldMat, 0.07, 1.42, 1.06, { seg: 7, cast: false });
    addBox(g, 0.92, 0.16, 0.07, winMat, 0, 2.24, 1.0, { cast: false }); // transom
    winZ(-1.1, 1.56, 0.98, 0.62, 0.86, cream2);
    winZ(1.1, 1.56, 0.98, 0.62, 0.86, cream2);
    winX(1.68, 1.56, -0.62, 0.72, 0.88, cream2);
    winX(1.68, 1.56, 0.22, 0.6, 0.88, cream2);
    // Terracotta gable roof + veranda awning
    addBox(g, 4.25, 0.16, 2.05, roofTile, 0, 3.16, 0.8, { rot: [0.5, 0, 0] });
    addBox(g, 4.25, 0.16, 2.05, roofTile, 0, 3.16, -0.76, { rot: [-0.5, 0, 0] });
    addBox(g, 4.36, 0.19, 0.24, terracotta, 0, 3.66, -0.01);
    addCyl(g, 0.11, 0.11, 0.3, terracotta, -2.12, 3.73, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
    addCyl(g, 0.11, 0.11, 0.3, terracotta, 2.12, 3.73, 0, { seg: 8, rot: [0, 0, Math.PI / 2] });
    addSphere(g, 0.13, goldMat, -2.29, 3.76, 0, { seg: 8 });
    addSphere(g, 0.13, goldMat, 2.29, 3.76, 0, { seg: 8 });
    addCone(g, 0.12, 0.34, goldMat, 0, 3.93, 0, { seg: 8 });
    // Gable trim (front & back)
    addBox(g, 3.15, 0.42, 0.12, cream, 0, 2.86, 0.92);
    addBox(g, 3.15, 0.42, 0.12, cream, 0, 2.86, -1.36);
    addBox(g, 4.06, 0.12, 1.3, roofTile2, 0, 2.78, 1.42, { rot: [0.3, 0, 0] });
    // Steps & paved walkway
    addBox(g, 1.35, 0.14, 0.42, stone, 0, 0.2, 2.04);
    addBox(g, 1.55, 0.12, 0.42, stoneDark, 0, 0.1, 2.42);
    addBox(g, 1.2, 0.05, 0.65, stone, 0, 0.135, 2.9, { cast: false });
    // Yard wall + gate pillars on the camera-visible +x side
    fenceRun(2.55, -1.5, 2.55, 2.05, 4, stone, 0.62, terracotta);
    addBox(g, 0.28, 1.05, 0.28, stone, 2.55, 0.52, 2.2);
    addBox(g, 0.34, 0.1, 0.34, cream2, 2.55, 1.08, 2.2);
    addSphere(g, 0.13, goldMat, 2.55, 1.24, 2.2, { seg: 8 });
    addBox(g, 0.28, 1.05, 0.28, stone, -1.86, 0.52, 2.2);
    addBox(g, 0.34, 0.1, 0.34, cream2, -1.86, 1.08, 2.2);
    addSphere(g, 0.13, goldMat, -1.86, 1.24, 2.2, { seg: 8 });
    fenceRun(-1.72, 2.2, -0.72, 2.2, 1, stone, 0.62, terracotta);
    fenceRun(0.72, 2.2, 2.41, 2.2, 2, stone, 0.62, terracotta);
    // Potted plants, bench, lanterns
    pot(2.05, 0.2, 1.45, flowerRed, 1.0);
    pot(-2.0, 0.2, 1.45, flowerYellow, 1.0);
    pot(2.1, 0.18, -0.7, flowerYellow, 0.9);
    addBox(g, 0.95, 0.08, 0.32, woodLight, 1.75, 0.52, 0.1);
    addBox(g, 0.08, 0.34, 0.3, woodDark, 1.4, 0.3, 0.1); addBox(g, 0.08, 0.34, 0.3, woodDark, 2.1, 0.3, 0.1);
    for (const x of [-1.15, 1.15]) {
      addCyl(g, 0.012, 0.012, 0.22, M('#2b2620'), x, 2.48, 1.78, { seg: 5, cast: false });
      addSphere(g, 0.1, M('#ffd98a', { emissive: '#ffb347', emissiveIntensity: 0.85 }), x, 2.32, 1.78, { seg: 8, cast: false });
    }
  }

  /* ---------------- TIER 3 — BIỆT THỰ 2 TẦNG ---------------- */
  else {
    // Plinth & ground floor
    addBox(g, 3.82, 0.26, 2.95, stone, 0, 0.13, -0.2);
    addBox(g, 3.5, 2.0, 2.62, cream, 0, 1.26, -0.2);
    addBox(g, 3.74, 0.18, 2.86, terracotta, 0, 2.35, -0.2);
    // Upper floor
    addBox(g, 3.36, 1.74, 2.46, cream2, 0, 3.3, -0.2);
    addBox(g, 3.46, 0.12, 2.56, cream, 0, 4.21, -0.2);
    // Corner columns / pilasters
    for (const [x, z] of [[-1.66, -1.34], [1.66, -1.34], [-1.66, 0.96], [1.66, 0.96]]) {
      addBox(g, 0.22, 2.0, 0.22, cream2, x, 1.26, z);
      addBox(g, 0.24, 1.74, 0.24, cream, x * 0.96, 3.3, z * 0.95);
    }
    // Front veranda with columns
    addBox(g, 3.86, 0.18, 1.08, stone, 0, 0.25, 1.42);
    for (const x of [-1.7, -0.6, 0.6, 1.7]) {
      addBox(g, 0.2, 2.5, 0.2, cream2, x, 1.56, 1.86);
      addBox(g, 0.3, 0.12, 0.3, terracotta, x, 2.82, 1.86);
    }
    addBox(g, 3.86, 0.16, 0.18, cream2, 0, 2.75, 1.86);
    // Ground-floor front door & windows
    addBox(g, 1.16, 1.7, 0.1, cream2, 0, 1.5, 1.12);
    addBox(g, 0.5, 1.52, 0.08, doorMat, -0.27, 1.42, 1.17);
    addBox(g, 0.5, 1.52, 0.08, doorMat, 0.27, 1.42, 1.17);
    addBox(g, 0.06, 0.26, 0.04, goldMat, -0.08, 1.42, 1.23, { cast: false });
    addBox(g, 0.06, 0.26, 0.04, goldMat, 0.08, 1.42, 1.23, { cast: false });
    addBox(g, 0.96, 0.2, 0.07, winMat, 0, 2.15, 1.17, { cast: false });
    winZ(-1.16, 1.55, 1.15, 0.56, 1.0, cream2);
    winZ(1.16, 1.55, 1.15, 0.56, 1.0, cream2);
    // Ground-floor side windows (+x, camera side)
    winX(1.78, 1.55, -0.72, 0.84, 1.05, cream2);
    winX(1.78, 1.55, 0.2, 0.74, 1.05, cream2);
    // Upper-floor front windows + small balcony rail on front centre? add French windows
    winZ(-0.92, 3.36, 1.06, 0.62, 1.0, cream);
    winZ(0.92, 3.36, 1.06, 0.62, 1.0, cream);
    addBox(g, 0.84, 1.03, 0.08, cream, 0, 3.36, 1.04);
    addBox(g, 0.34, 1.18, 0.06, glassMat, -0.2, 3.36, 1.085, { cast: false });
    addBox(g, 0.34, 1.18, 0.06, glassMat, 0.2, 3.36, 1.085, { cast: false });
    // Upper-floor side windows (+x)
    winX(1.71, 3.36, -0.74, 0.82, 1.0, cream);
    winX(1.71, 3.36, 0.24, 0.72, 1.0, cream);
    // Balcony along camera-visible +x side
    addBox(g, 0.78, 0.13, 3.1, cream2, 2.06, 2.44, -0.18);
    for (const z of [-1.68, 1.32]) {
      addBox(g, 0.17, 2.3, 0.17, cream2, 2.38, 1.24, z);
      addBox(g, 0.26, 0.1, 0.26, terracotta, 2.38, 2.38, z);
    }
    addBox(g, 0.075, 0.08, 3.1, cream, 2.43, 3.12, -0.18);
    for (let i = 0; i < 9; i++) addBox(g, 0.055, 0.62, 0.055, cream, 2.43, 2.82, -1.62 + i * 0.36);
    addBox(g, 0.78, 0.08, 0.075, cream, 2.06, 3.12, -1.7);
    addBox(g, 0.78, 0.08, 0.075, cream, 2.06, 3.12, 1.34);
    // Main roof (terracotta gable), porch roof, balcony awning
    addBox(g, 4.28, 0.16, 2.0, roofTile, 0, 4.64, 0.68, { rot: [0.47, 0, 0] });
    addBox(g, 4.28, 0.16, 2.0, roofTile, 0, 4.64, -1.08, { rot: [-0.47, 0, 0] });
    addBox(g, 4.4, 0.2, 0.26, terracotta, 0, 5.12, -0.2);
    for (const x of [-2.15, 2.15]) {
      addCyl(g, 0.1, 0.1, 0.26, terracotta, x, 5.18, -0.2, { seg: 8, rot: [0, 0, Math.PI / 2] });
      addSphere(g, 0.14, goldMat, x + (x > 0 ? 0.16 : -0.16), 5.22, -0.2, { seg: 8 });
    }
    addCone(g, 0.14, 0.4, goldMat, 0, 5.42, -0.2, { seg: 8 });
    // Gable trims
    addBox(g, 3.22, 0.44, 0.12, cream2, 0, 4.38, 1.0);
    addBox(g, 3.22, 0.44, 0.12, cream2, 0, 4.38, -1.4);
    // Porch roof
    addBox(g, 4.12, 0.12, 1.34, roofTile2, 0, 2.98, 1.46, { rot: [0.3, 0, 0] });
    addBox(g, 4.2, 0.1, 0.12, terracotta, 0, 2.78, 2.16);
    // Balcony tile awning
    addBox(g, 0.94, 0.1, 3.24, roofTile, 2.2, 4.02, -0.18, { rot: [0, 0, -0.3] });
    // Solar panels on the front roof slope
    addBox(g, 0.86, 0.045, 0.62, solarMat, -0.78, 4.78, 0.68, { rot: [0.47, 0, 0], cast: false });
    addBox(g, 0.86, 0.045, 0.62, solarMat, 0.78, 4.78, 0.68, { rot: [0.47, 0, 0], cast: false });
    addBox(g, 0.92, 0.03, 0.05, silverMat(), -0.78, 4.99, 0.67, { rot: [0.47, 0, 0], cast: false });
    addBox(g, 0.92, 0.03, 0.05, silverMat(), 0.78, 4.99, 0.67, { rot: [0.47, 0, 0], cast: false });
    // Steps & paved path
    addBox(g, 1.4, 0.14, 0.42, stone, 0, 0.2, 2.06);
    addBox(g, 1.6, 0.12, 0.42, stoneDark, 0, 0.1, 2.44);
    addBox(g, 1.25, 0.05, 0.7, stone, 0, 0.135, 2.95, { cast: false });
    // Boundary wall + gate pillars + iron fence posts on +x yard
    fenceRun(2.6, -1.6, 2.6, 1.86, 4, stone, 0.62, terracotta);
    for (const z of [2.02, 2.05]) {
      addBox(g, 0.3, 1.12, 0.3, stone, 2.6, 0.56, z + 0.02);
      addBox(g, 0.38, 0.1, 0.38, cream2, 2.6, 1.15, z + 0.02);
      addSphere(g, 0.14, goldMat, 2.6, 1.32, z + 0.02, { seg: 8 });
    }
    addBox(g, 0.3, 1.12, 0.3, stone, -1.92, 0.56, 2.2);
    addBox(g, 0.38, 0.1, 0.38, cream2, -1.92, 1.15, 2.2);
    addSphere(g, 0.14, goldMat, -1.92, 1.32, 2.2, { seg: 8 });
    fenceRun(-1.78, 2.2, -0.72, 2.2, 1, stone, 0.62, terracotta);
    fenceRun(0.72, 2.2, 2.45, 2.2, 2, stone, 0.62, terracotta);
    for (let i = 0; i < 6; i++) { // little iron fence uprights along the +x wall top
      addBox(g, 0.035, 0.42, 0.035, M('#2f3338', { metalness: 0.3, roughness: 0.5 }), 2.6, 0.88, -1.45 + i * 0.58);
    }
    // Greenery & pots (ground + balcony)
    pot(2.14, 0.22, 1.46, flowerRed, 1.05);
    pot(-2.02, 0.22, 1.46, flowerYellow, 1.05);
    pot(2.05, 2.5, 1.05, flowerYellow, 0.72);
    pot(2.05, 2.5, -1.38, flowerRed, 0.72);
    pot(2.12, 0.2, -0.45, flowerRed, 0.9);
    jar(-1.86, 1.72, 0.9);
    addCyl(g, 0.05, 0.07, 0.7, M('#6f9450'), -1.95, 0.5, -0.6, { seg: 6 });
    addSphere(g, 0.34, leafGreen, -1.95, 0.98, -0.6, { seg: 8, scale: [1, 1.05, 1] });
    addSphere(g, 0.24, leafGreen2, -1.86, 1.2, -0.55, { seg: 7 });
    // Lanterns along the porch
    for (const x of [-1.2, 1.2]) {
      addCyl(g, 0.012, 0.012, 0.22, M('#2b2620'), x, 2.66, 1.82, { seg: 5, cast: false });
      addSphere(g, 0.1, M('#ffd98a', { emissive: '#ffb347', emissiveIntensity: 0.9 }), x, 2.52, 1.82, { seg: 8, cast: false });
    }
  }

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
/* tiny helper so tier-3 solar panel frames share a cached silver material */
function silverMat() { return M('#b9c0c6', { metalness: 0.5, roughness: 0.4 }); }

/* ============================================================
   PACKED RICE SACKS — plump cylindrical woven PP bags (yellow / white, like the harvest photo)
   Each sack: a bulging lathe cylinder with gathered, tied ears at both ends + a woven-print label.
   ============================================================ */
function _sackTexture(kind) {
  const key = kind === 'white' ? 'sackWhite' : 'sackYellow';
  if (TEX[key]) return TEX[key];
  const yellow = kind !== 'white';
  const tex = makeCanvasTex(256, 256, (g, w, h) => {
    // Woven polypropylene base colour
    g.fillStyle = yellow ? '#e3c23f' : '#f1ede1';
    g.fillRect(0, 0, w, h);
    // fine woven cross-hatch
    for (let i = 0; i < w; i += 4) {
      g.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,.10)' : 'rgba(90,66,12,.08)';
      g.fillRect(i, 0, 2, h);
      g.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,.07)' : 'rgba(90,66,12,.06)';
      g.fillRect(0, i, w, 2);
    }
    // folded seams near both ends (ends of the cylinder)
    g.fillStyle = yellow ? 'rgba(150,112,20,.30)' : 'rgba(120,112,92,.24)';
    g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16);
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(0, 16, w, 4); g.fillRect(0, h - 20, w, 4);
    // printed label bands — repeated on two opposite sides of the cylinder so prints stay visible from any angle
    const bandCol = yellow ? '#c83727' : '#2b5fa8';
    const txtCol = yellow ? '#ffef9c' : '#ffffff';
    for (const cx of [64, 192]) {
      _roundRect2(g, cx - 37, 32, 74, 192, 12);
      g.fillStyle = bandCol; g.globalAlpha = 0.9; g.fill(); g.globalAlpha = 1;
      _roundRect2(g, cx - 31, 39, 62, 178, 9);
      g.lineWidth = 2; g.strokeStyle = txtCol; g.globalAlpha = 0.75; g.stroke(); g.globalAlpha = 1;
      // emblem roundel (rice sheaf drawn procedurally — emoji glyphs are unreliable on canvas)
      g.beginPath(); g.arc(cx, 62, 19, 0, Math.PI * 2);
      g.fillStyle = yellow ? '#2f8f4e' : '#e0a82e'; g.fill();
      g.lineWidth = 3; g.strokeStyle = txtCol; g.stroke();
      g.strokeStyle = txtCol; g.lineWidth = 3.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx, 76); g.quadraticCurveTo(cx - 3, 64, cx + 1, 49); g.stroke();
      for (const sgn of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          g.beginPath(); g.moveTo(cx + sgn * 2, 70 - k * 7); g.quadraticCurveTo(cx + sgn * 11, 66 - k * 7, cx + sgn * 13, 57 - k * 7); g.stroke();
        }
      }
      // two lines of print running along the bag length
      g.save();
      g.translate(cx - 9, 198); g.rotate(-Math.PI / 2);
      g.font = '900 27px "Be Vietnam Pro","Segoe UI",Arial,sans-serif';
      g.fillStyle = txtCol;
      g.fillText('LÚA MIỀN TÂY', 0, 0);
      g.restore();
      g.save();
      g.translate(cx + 18, 198); g.rotate(-Math.PI / 2);
      g.font = '800 21px "Be Vietnam Pro","Segoe UI",Arial,sans-serif';
      g.fillStyle = txtCol;
      g.fillText('GẠO NGON · 25 KG', 0, 0);
      g.restore();
      // little chevrons
      g.fillStyle = txtCol; g.globalAlpha = 0.85;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx - 16 + k * 16, 104); g.lineTo(cx - 9 + k * 16, 112); g.lineTo(cx - 16 + k * 16, 120); g.closePath(); g.fill(); }
      g.globalAlpha = 1;
    }
  }, 1, 1);
  TEX[key] = tex;
  return tex;
}

function _makeRiceSack(kind, withEars = true) {
  const g = new THREE.Group();
  const fabric = mapMat(_sackTexture(kind), { roughness: 0.9 });
  const tie = M(kind === 'white' ? '#e2dcc8' : '#d6b23a', { roughness: 0.95 });
  // Plump, slightly bulging cylinder profile (radius 0.233 → Ø 0.47 m, length 0.8 m)
  const prof = [[0.04, -0.40], [0.095, -0.37], [0.165, -0.315], [0.205, -0.23], [0.226, -0.11], [0.233, 0], [0.226, 0.11], [0.205, 0.23], [0.165, 0.315], [0.095, 0.37], [0.04, 0.40]];
  const pts = prof.map((p) => new THREE.Vector2(p[0], p[1]));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), fabric);
  body.rotation.z = -Math.PI / 2;   // lie the cylinder along X
  g.add(body);
  if (withEars) {
    // Gathered, tied bag "ears" at both ends
    addCone(g, 0.085, 0.18, tie, 0.45, 0, 0, { rot: [0, 0, -Math.PI / 2], seg: 8 });
    addCone(g, 0.085, 0.18, tie, -0.45, 0, 0, { rot: [0, 0, Math.PI / 2], seg: 8 });
    addTorus(g, 0.088, 0.024, tie, 0.365, 0, 0, { rot: [0, Math.PI / 2, 0], seg: 8 });
    addTorus(g, 0.088, 0.024, tie, -0.365, 0, 0, { rot: [0, Math.PI / 2, 0], seg: 8 });
    addSphere(g, 0.06, tie, 0.545, 0.0, 0, { seg: 6, scale: [1.1, 0.85, 0.85] });
    addSphere(g, 0.06, tie, -0.545, 0.0, 0, { seg: 6, scale: [1.1, 0.85, 0.85] });
  }
  return g;
}

/* Stack up to 30 sacks into a compact block on the east bund (2 columns × 8 rows + a 14-sack second layer).
   Sacks lie with their long axis along the bund (Z). Mix: ~2/3 yellow, ~1/3 white bags, like the photo. */
function buildRiceSackBlock(maxSacks = 30) {
  const block = new THREE.Group();
  const baseY = HEIGHT.bund + 0.02 + 0.235;
  const layerLift = 0.40;
  const zMid = -0.75;
  const colsBase = [11.68, 12.21];
  const colsTop = [11.74, 12.15];
  for (let i = 0; i < maxSacks; i++) {
    const layer = i < 16 ? 0 : 1;
    const idx = layer === 0 ? i : i - 16;
    const col = idx % 2, row = Math.floor(idx / 2);
    const nRows = layer === 0 ? 8 : 7;
    const z = zMid + (row - (nRows - 1) / 2) * 0.70 + (layer ? 0.03 : 0) + (col ? 0.045 : -0.045);
    const x = (layer ? colsTop : colsBase)[col] + (layer ? (col ? -0.03 : 0.03) : 0);
    const kind = (i * 7 + col * 3 + layer) % 3 === 0 ? 'white' : 'yellow';
    const sack = _makeRiceSack(kind);
    const holder = new THREE.Group();
    holder.add(sack);
    // long axis along X inside `sack` → rotate 90° so it lies along the bund (Z), with natural pile jitter
    const jit = (((i * 37 + layer * 11) % 9) - 4) * 0.022;
    sack.rotation.y = Math.PI / 2 + jit;
    sack.rotation.x = (((i * 23) % 7) - 3) * 0.016;
    holder.position.set(x, baseY + layer * layerLift + (layer ? (col ? 0.012 : 0) : 0), z);
    holder.rotation.y = (((i * 13) % 5) - 2) * 0.018;
    holder.userData.sackIndex = i;
    mergeMeshGroup(holder);
    holder.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
    holder.visible = false;
    block.add(holder);
  }
  return block;
}

/* ============================================================
   RICE PORTER (công đoàn bốc vác) — farmer carrying a rice sack on the shoulder
   ============================================================ */
function buildPorterModel(shirtCol, accentCol) {
  const model = buildFarmerModel({ shirt: shirtCol || '#3f7fa6', pants: '#3a3830', accent: accentCol || '#ead9b0' });
  const p = model.parts;
  const sack = _makeRiceSack('yellow', true);
  sack.scale.setScalar(0.82);
  sack.position.set(0.16, 1.3, -0.14);
  sack.rotation.set(0.15, 0.35, 0.95);
  sack.visible = false;
  p.body.add(sack);
  p.carriedSack = sack;
  return model;
}

/* Wooden gangplank (cầu ván) from the south bund down onto the moored cargo boat's deck */
function buildGangplankModel() {
  const g = new THREE.Group();
  const wood = M('#9a6a3d', { roughness: 0.92 });
  const woodDark = M('#6f4a28', { roughness: 0.94 });
  const len = 2.5, wid = 0.82, x0 = SALE_PORTERS.gangX, z0 = 12.42;
  // sloping plank deck (from the bund at z≈11.17 down to the boat deck at z≈13.67)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(wid, 0.06, len), wood);
  deck.position.set(x0, 0.17, z0);
  deck.rotation.x = 0.115;
  deck.castShadow = true; deck.receiveShadow = true;
  g.add(deck);
  // cross cleats
  for (let i = 0; i < 7; i++) {
    const k = i / 6;
    const z = lerp(11.28, 13.56, k);
    const y = lerp(0.305, 0.035, k);
    addBox(g, wid + 0.04, 0.035, 0.09, woodDark, x0, y + 0.045, z, { rot: [0.115, 0, 0] });
  }
  // side rails on short posts
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const k = i / 3;
      const z = lerp(11.3, 13.5, k);
      const y = lerp(0.3, 0.04, k);
      addBox(g, 0.06, 0.42, 0.06, woodDark, x0 + sx * (wid / 2 + 0.02), y + 0.2, z);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, len + 0.1), woodDark);
    rail.position.set(x0 + sx * (wid / 2 + 0.02), 0.62, z0); rail.rotation.x = 0.115;
    rail.castShadow = true; g.add(rail);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* ============================================================
   SAMPAN BOAT (Xuồng) — drifting on the west canal
   ============================================================ */
function buildBoatModel() {
  const g = new THREE.Group();
  const wood = M('#7a5030', { roughness: 0.9 });
  const woodDark = M('#5c3b21', { roughness: 0.92 });
  const thatch = mapMat(TEX.thatch, { roughness: 1 });
  const canopy = M('#b8915a', { roughness: 0.95 });
  // Hull (elongated along z)
  addBox(g, 0.9, 0.34, 3.0, wood, 0, 0.15, 0);
  addBox(g, 0.7, 0.2, 2.0, woodDark, 0, 0.02, 0);
  // Bow & stern rising tips
  addBox(g, 0.7, 0.3, 0.8, wood, 0, 0.32, 1.72, { rot: [-0.45, 0, 0] });
  addBox(g, 0.7, 0.3, 0.8, wood, 0, 0.32, -1.72, { rot: [0.45, 0, 0] });
  // Gunwales
  addBox(g, 0.08, 0.08, 3.2, woodDark, 0.46, 0.33, 0);
  addBox(g, 0.08, 0.08, 3.2, woodDark, -0.46, 0.33, 0);
  // Small arched leaf-roof cabin
  for (let i = 0; i < 4; i++) {
    addBox(g, 1.02, 0.7, 0.55, i % 2 ? canopy : thatch, 0, 0.74, -0.65 + i * 0.52, { rot: [0, 0, i < 2 ? 0.25 * (i === 0 ? -1 : 1) : 0], cast: true });
  }
  addBox(g, 0.9, 0.08, 2.2, woodDark, 0, 1.12, 0.13);
  // Oar & basket
  addCyl(g, 0.035, 0.035, 1.6, M('#a67845'), 0.55, 0.55, 0.95, { seg: 6, rot: [0.9, 0, 0.3] });
  addCyl(g, 0.22, 0.16, 0.24, M('#b08046'), -0.1, 0.48, 1.1, { seg: 10 });
  addSphere(g, 0.2, M('#efc44f'), -0.1, 0.6, 1.1, { seg: 8, scale: [1, 0.35, 1] });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* ============================================================
   PASSING SAMPAN (Ghe xuồng chạy qua sông) — wooden boat with a boatman rowing; bow along +X
   ============================================================ */
function buildPassBoatModel() {
  const g = new THREE.Group();
  const wood = M('#8a5a32', { roughness: 0.9 });
  const woodDark = M('#5f3d20', { roughness: 0.92 });
  const trim = M('#b23b2c', { roughness: 0.6 });
  const bamboo = M('#c7b077', { roughness: 0.9 });
  const thatch = mapMat(TEX.thatch, { roughness: 1 });
  // Hull (bow +x)
  addBox(g, 3.4, 0.36, 1.05, wood, 0, 0.14, 0);
  addBox(g, 2.7, 0.14, 0.84, woodDark, -0.05, 0.0, 0);
  addBox(g, 0.95, 0.34, 0.92, wood, 1.78, 0.3, 0, { rot: [0, 0, 0.34] });
  addBox(g, 0.62, 0.3, 0.7, wood, 2.2, 0.56, 0, { rot: [0, 0, 0.62] });
  addBox(g, 0.75, 0.28, 0.82, wood, -1.78, 0.3, 0, { rot: [0, 0, -0.3] });
  addBox(g, 3.42, 0.08, 0.08, trim, 0, 0.35, 0.53);
  addBox(g, 3.42, 0.08, 0.08, trim, 0, 0.35, -0.53);
  addBox(g, 2.6, 0.08, 1.07, trim, -0.05, 0.23, 0, { cast: false });
  // Little arched leaf canopy toward the bow
  for (let i = 0; i < 4; i++) {
    const w = 1.06 - Math.abs(i - 1.5) * 0.1;
    addBox(g, 0.56, 0.62, w, i % 2 ? thatch : bamboo, 0.95 - i * 0.5, 0.66, 0);
  }
  // Bow lantern & fish basket
  addCyl(g, 0.02, 0.02, 0.5, woodDark, 2.25, 0.95, 0, { seg: 6 });
  addSphere(g, 0.09, M('#ffd98a', { emissive: '#ffb347', emissiveIntensity: 1.3 }), 2.25, 1.22, 0, { seg: 8, cast: false });
  addCyl(g, 0.16, 0.12, 0.2, M('#a67845'), 1.35, 0.42, 0.2, { seg: 8 });
  addSphere(g, 0.12, M('#d9d2c4', { roughness: 0.8 }), 1.35, 0.5, 0.2, { seg: 6, scale: [1, 0.4, 1] });
  // Boatman seated at the stern, facing the bow (+X)
  const boatman = buildFarmerModel({ shirt: '#3d7d9e', pants: '#3a332a', accent: '#ead8b0' });
  boatman.group.position.set(-0.95, -0.06, 0);
  boatman.group.rotation.y = Math.PI / 2;
  boatman.parts.legL.visible = false; boatman.parts.legR.visible = false;
  boatman.parts.armL.rotation.x = -1.15; boatman.parts.armR.rotation.x = -1.15;
  boatman.parts.armL.rotation.z = -0.15; boatman.parts.armR.rotation.z = 0.15;
  g.add(boatman.group);
  // Rowing oar (pivot group for gentle paddling animation)
  const oar = new THREE.Group();
  oar.position.set(-0.65, 0.62, 0.25);
  g.add(oar);
  addCyl(oar, 0.03, 0.03, 1.9, M('#a67845'), 0, 0, 0, { seg: 6, rot: [Math.PI / 2 - 0.35, 0, 0.25] });
  addBox(oar, 0.05, 0.02, 0.4, M('#8d6238'), 0.12, -0.3, 0.92, { rot: [Math.PI / 2 - 0.35, 0, 0.25] });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { oar, boatman } };
}

/* ============================================================
   "NHẬU TRÊN BỜ" SET — two seated farmers (host + boatman) sharing rice wine & snacks on a woven mat
   ============================================================ */
function _buildSeatedFarmer(shirt, pants, accent) {
  const m = buildFarmerModel({ shirt, pants, accent });
  m.parts.legL.visible = false; m.parts.legR.visible = false;
  m.parts.body.position.y = -0.36;          // sit on the ground
  m.parts.armR.rotation.x = -1.25; m.parts.armR.rotation.z = 0.35;
  m.parts.armL.rotation.x = -0.55; m.parts.armL.rotation.z = -0.25;
  m.group.scale.setScalar(0.9);
  return m;
}
function buildNhuaSceneModel() {
  const g = new THREE.Group();
  // Woven mat (shifted slightly toward +z so the fire pit sits in front of it)
  addBox(g, 1.5, 0.035, 1.05, M('#c39a5c', { roughness: 0.95 }), 0, 0.03, 0.08);
  addBox(g, 1.3, 0.02, 0.85, M('#d7b77c', { roughness: 0.95 }), 0, 0.055, 0.08, { cast: false });
  // Host (player's farmer look) & boatman sit on the mat, angled toward the fire pit at -z
  const host = _buildSeatedFarmer('#3f7fa6', '#3d3830', '#ead9b0');
  host.group.position.set(-0.56, 0.03, 0.16);
  host.group.rotation.y = Math.PI * 0.72;
  g.add(host.group);
  const boatman = _buildSeatedFarmer('#3d7d9e', '#3a332a', '#ead8b0');
  boatman.group.position.set(0.56, 0.03, 0.16);
  boatman.group.rotation.y = -Math.PI * 0.72;
  g.add(boatman.group);
  // Rice-wine bottle, spare bottle, glasses & a snack plate on the mat
  const bottle = new THREE.Group();
  bottle.position.set(0.02, 0.06, 0.42);
  g.add(bottle);
  addCyl(bottle, 0.075, 0.085, 0.3, M('#3f8f58', { roughness: 0.35 }), 0, 0.15, 0, { seg: 10 });
  addCyl(bottle, 0.03, 0.06, 0.13, M('#3f8f58', { roughness: 0.35 }), 0, 0.36, 0, { seg: 8 });
  addCyl(bottle, 0.032, 0.032, 0.04, M('#c83727'), 0, 0.445, 0, { seg: 8 });
  addBox(bottle, 0.15, 0.12, 0.01, M('#f3e2a8', { roughness: 0.8 }), 0, 0.16, 0.082, { cast: false });
  const bottle2 = new THREE.Group();
  bottle2.position.set(-0.42, 0.06, 0.32);
  g.add(bottle2);
  addCyl(bottle2, 0.07, 0.08, 0.28, M('#e9e4d6', { roughness: 0.5 }), 0, 0.14, 0, { seg: 10 });
  addCyl(bottle2, 0.028, 0.055, 0.12, M('#e9e4d6', { roughness: 0.5 }), 0, 0.34, 0, { seg: 8 });
  addCyl(bottle2, 0.03, 0.03, 0.04, M('#c83727'), 0, 0.42, 0, { seg: 8 });
  const glassMat = M('#e8f4f8', { roughness: 0.15, transparent: true, opacity: 0.7 });
  for (const [gx, gz] of [[-0.2, 0.44], [0.22, 0.42], [-0.3, 0.1], [0.3, 0.1]]) {
    addCyl(g, 0.045, 0.035, 0.09, glassMat, gx, 0.105, gz, { seg: 8, cast: false });
  }
  // Small dipping bowl (muối ớt) & plate of herbs near the fire
  addCyl(g, 0.085, 0.06, 0.05, M('#e8e2d2', { roughness: 0.6 }), 0.33, 0.085, -0.28, { seg: 10 });
  addCyl(g, 0.065, 0.065, 0.02, M('#d24a2a', { roughness: 0.7 }), 0.33, 0.115, -0.28, { seg: 10, cast: false });
  addCyl(g, 0.15, 0.12, 0.025, M('#d9cfb8', { roughness: 0.7 }), -0.32, 0.075, -0.26, { seg: 10 });
  for (let i = 0; i < 6; i++) addSphere(g, 0.035, M(i % 2 ? '#5a9a48' : '#8fc45a', { roughness: 0.9 }), -0.32 + Math.cos(i * 1.7) * 0.07, 0.1, -0.26 + Math.sin(i * 1.7) * 0.07, { seg: 5, scale: [1.2, 0.5, 1] });

  /* ---------------- Fire pit ("đống củi lửa") with flames, grill rack & grilled cá lóc ---------------- */
  const FX0 = 0, FZ0 = -1.05;
  // ash bed + ring of stones
  addCyl(g, 0.4, 0.45, 0.035, M('#2b2622', { roughness: 1 }), FX0, 0.018, FZ0, { seg: 14, cast: false });
  const stoneMat = M('#8f877b', { roughness: 0.95 }), stoneMat2 = M('#6f685e', { roughness: 0.95 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    addSphere(g, 0.11 + (i % 3) * 0.02, i % 2 ? stoneMat : stoneMat2, FX0 + Math.cos(a) * 0.5, 0.07, FZ0 + Math.sin(a) * 0.5, { seg: 7, scale: [1.15, 0.72, 1.0] });
  }
  // stacked firewood: charred logs leaning into a teepee + glowing embers
  const woodMat = M('#6e4a2a', { roughness: 0.95 }), woodDark = M('#3a2a1c', { roughness: 0.95 });
  const emberMat = new THREE.MeshStandardMaterial({ color: '#ff7a22', emissive: new THREE.Color('#ff4f10'), emissiveIntensity: 1.6, roughness: 0.7 });
  for (let i = 0; i < 5; i++) {
    const a = i * (Math.PI * 2 / 5) + 0.35;
    addCyl(g, 0.05, 0.062, 0.6, i % 2 ? woodMat : woodDark, FX0 + Math.cos(a) * 0.15, 0.2, FZ0 + Math.sin(a) * 0.15, { seg: 7, rot: [Math.sin(a) * 0.62, 0, -Math.cos(a) * 0.62] });
  }
  for (let i = 0; i < 5; i++) addSphere(g, 0.06, emberMat, FX0 + Math.cos(i * 1.7) * 0.17, 0.07, FZ0 + Math.sin(i * 1.7) * 0.17, { seg: 5, cast: false, scale: [1.3, 0.55, 1.3] });
  // spare firewood bundle stacked beside the pit ("đống củi" dự phòng)
  for (let i = 0; i < 4; i++) {
    addCyl(g, 0.045, 0.05, 0.62, i % 2 ? woodMat : woodDark, -0.74 + (i % 2) * 0.1, 0.07 + Math.floor(i / 2) * 0.085, FZ0 + 0.14 + (i - 1.5) * 0.015, { seg: 6, rot: [Math.PI / 2, 0, 0] });
  }
  // flames: layered translucent cones (animated in updatePassBoat)
  const flameMats = [
    new THREE.MeshBasicMaterial({ color: '#ff8a1e', transparent: true, opacity: 0.9, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: '#ffc233', transparent: true, opacity: 0.94, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: '#fff0a0', transparent: true, opacity: 0.9, depthWrite: false })
  ];
  const flames = [];
  const flameDefs = [[0, 0.07, 0.17, 0.46, 0], [-0.15, 0.07, 0.125, 0.34, 1], [0.16, 0.07, 0.13, 0.32, 1], [0.03, 0.1, 0.09, 0.52, 2], [-0.06, 0.06, 0.1, 0.3, 2], [0.1, 0.06, 0.08, 0.26, 0]];
  for (const [fx, baseY, r, h, mi] of flameDefs) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), flameMats[mi]);
    f.position.set(FX0 + fx, baseY + h / 2, FZ0 + 0.02); f.renderOrder = 3;
    g.add(f); flames.push(f);
  }
  // warm flickering fire light
  const fireLight = new THREE.PointLight(0xff8a3c, 1.7, 5.5, 2);
  fireLight.position.set(FX0, 0.5, FZ0 + 0.1);
  g.add(fireLight);
  // grill rack: two forked bamboo posts, crossbar & two skewered snakehead fish (cá lóc nướng)
  const bambooMat = M('#c9a55c', { roughness: 0.85 }), bambooDark = M('#9c7a3c', { roughness: 0.9 });
  for (const sx of [-0.5, 0.5]) {
    addCyl(g, 0.032, 0.042, 0.64, bambooMat, FX0 + sx, 0.32, FZ0 - 0.18, { seg: 6 });
    addCyl(g, 0.02, 0.022, 0.22, bambooMat, FX0 + sx - 0.07, 0.7, FZ0 - 0.18, { seg: 6, rot: [0, 0, 0.55] });
    addCyl(g, 0.02, 0.022, 0.22, bambooMat, FX0 + sx + 0.07, 0.7, FZ0 - 0.18, { seg: 6, rot: [0, 0, -0.55] });
  }
  addCyl(g, 0.026, 0.026, 1.14, bambooDark, FX0, 0.64, FZ0 - 0.18, { seg: 6, rot: [0, 0, Math.PI / 2] });
  const skewers = new THREE.Group();
  skewers.position.set(FX0, 0.6, FZ0 + 0.1);
  skewers.rotation.x = -0.22;
  g.add(skewers);
  const fishMat = M('#b4773a', { roughness: 0.8 }), fishDark = M('#7a4a22', { roughness: 0.85 }), fishChar = M('#432815', { roughness: 0.9 }), fishBelly = M('#d8b178', { roughness: 0.85 });
  function addGrilledFish(g2, x, z, y) {
    addSphere(g2, 1, fishMat, x, y, z, { seg: 9, scale: [0.07, 0.046, 0.2] });            // body
    addSphere(g2, 1, fishBelly, x, y - 0.012, z + 0.015, { seg: 8, scale: [0.056, 0.034, 0.15] });
    addSphere(g2, 1, fishDark, x, y + 0.008, z - 0.21, { seg: 8, scale: [0.082, 0.055, 0.08] }); // snakehead
    addSphere(g2, 1, fishDark, x, y, z + 0.225, { seg: 6, scale: [0.05, 0.02, 0.07] });  // tail fin
    for (let k = -1; k <= 1; k++) addBox(g2, 0.135, 0.014, 0.026, fishChar, x, y + 0.047, z + k * 0.075, { cast: false }); // char marks
    addCyl(g2, 0.011, 0.011, 0.8, bambooDark, x, y - 0.006, z, { seg: 5, rot: [Math.PI / 2, 0, 0] }); // bamboo skewer
  }
  addGrilledFish(skewers, -0.17, 0.02, 0);
  addGrilledFish(skewers, 0.17, 0.02, 0);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // flames & fire light should not cast shadows
  for (const f of flames) f.castShadow = false;
  return { group: g, parts: { host, boatman, bottle, flames, fireLight, skewers, fireLocal: { x: FX0, z: FZ0 } } };
}

/* "Z" glyph sprite texture for the floating Zzz sleep effect */
let _zTexCache = null;
function _getZTexture() {
  if (_zTexCache) return _zTexCache;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.font = '900 52px "Be Vietnam Pro", "Arial Black", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = 'rgba(18,34,66,.92)';
  g.strokeText('Z', 32, 36);
  g.fillStyle = '#eef7ff';
  g.fillText('Z', 32, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  _zTexCache = tex;
  return tex;
}
function _makeZzzSprites(parent, x, y, z, scale = 1) {
  const out = [];
  const tex = _getZTexture();
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.26 * scale, 0.26 * scale, 1);
    sp.position.set(x, y, z);
    sp.renderOrder = 6;
    parent.add(sp);
    out.push(sp);
  }
  return out;
}
/* Animated rising "Z z z" above a sleeping head (driven from world.updateAmbient with tSec) */
function _animateZzz(zzz, tSec, x, y, z, scale = 1) {
  if (!zzz) return;
  for (let i = 0; i < zzz.length; i++) {
    const sp = zzz[i];
    const k = (((tSec * 0.55 + i * 0.34 + 0.05) % 1) + 1) % 1;
    sp.position.set(x - k * 0.24 * scale + Math.sin(k * 6.2 + i) * 0.06 * scale, y + k * 0.9 * scale, z + 0.05);
    const sc = (0.16 + k * 0.25) * scale;
    sp.scale.set(sc, sc, 1);
    sp.material.opacity = Math.sin(k * Math.PI) * 0.96;
    sp.material.rotation = -0.14 + Math.sin(k * 5 + i * 1.3) * 0.18;
  }
}

/* ============================================================
   REST SCENE ("nằm nghỉ dưỡng sức ở nhà") — after a drinking session the farmer lies on a woven mat
   in front of the home with a nón lá over the face, pillow, blanket, teapot stool, empty bottle & clogs.
   ============================================================ */
function buildRestSceneModel() {
  const g = new THREE.Group();
  // woven bamboo mat (chiếu)
  addBox(g, 1.95, 0.035, 0.95, M('#c9a25e', { roughness: 0.95 }), 0, 0.035, 0);
  addBox(g, 1.8, 0.02, 0.8, M('#e0c283', { roughness: 0.95 }), 0, 0.058, 0, { cast: false });
  for (let i = -3; i <= 3; i++) addBox(g, 0.024, 0.012, 0.8, M('#b78a4c', { roughness: 0.95 }), i * 0.24, 0.07, 0, { cast: false });
  // pillow (gối)
  addBox(g, 0.36, 0.12, 0.42, M('#efe2c4', { roughness: 0.95 }), -0.72, 0.13, 0, { rot: [0, 0, 0.05] });
  addBox(g, 0.38, 0.03, 0.44, M('#c95a44', { roughness: 0.9 }), -0.72, 0.1, 0, { cast: false });
  // lying farmer (head toward -x on the pillow, feet to +x)
  const bodyG = new THREE.Group();
  g.add(bodyG);
  const shirt = M('#3f7fa6', { roughness: 0.92 }), shirtTrim = M('#ead9b0', { roughness: 0.92 }), pants = M('#3d3830', { roughness: 0.95 });
  const skin = M('#d7a06d', { roughness: 0.85 }), straw = M('#e3b95e', { roughness: 0.88 }), strawDark = M('#b98a3e', { roughness: 0.9 }), dark = M('#251d16', { roughness: 0.9 });
  // torso lying on the back + placket + neck
  addBox(bodyG, 0.52, 0.22, 0.44, shirt, -0.1, 0.19, 0, {});
  addBox(bodyG, 0.05, 0.225, 0.445, shirtTrim, -0.1, 0.19, 0, { cast: false });
  addBox(bodyG, 0.1, 0.13, 0.14, skin, -0.39, 0.18, 0, {});
  // hips / shorts + legs + rolled cuffs + bare feet
  addBox(bodyG, 0.2, 0.18, 0.44, pants, 0.1, 0.17, 0, {});
  for (const sz of [-0.115, 0.115]) {
    addBox(bodyG, 0.62, 0.15, 0.17, pants, 0.53, 0.135, sz, {});
    addBox(bodyG, 0.14, 0.13, 0.18, dark, 0.9, 0.135, sz, {});
    addBox(bodyG, 0.17, 0.075, 0.135, skin, 1.02, 0.12, sz, {});
  }
  // arms resting beside the body
  for (const sz of [-0.26, 0.26]) {
    const arm = new THREE.Group();
    arm.position.set(-0.25, 0.27, sz);
    addBox(arm, 0.26, 0.12, 0.13, shirt, 0.12, 0, 0, {});
    addBox(arm, 0.26, 0.1, 0.115, skin, 0.36, -0.005, 0, {});
    arm.rotation.x = sz < 0 ? -0.16 : 0.16;
    arm.rotation.z = -0.05;
    bodyG.add(arm);
  }
  // head on the pillow (face up) with a nón lá placed over the face
  addSphere(bodyG, 0.17, skin, -0.5, 0.24, 0, { seg: 10, scale: [1, 0.96, 1] });
  addSphere(bodyG, 0.176, dark, -0.535, 0.265, 0, { seg: 10, scale: [0.86, 0.8, 0.98] });
  const hat = new THREE.Group();
  hat.position.set(-0.5, 0.385, 0.02);
  hat.rotation.set(0.14, 0.2, Math.PI - 0.12);
  bodyG.add(hat);
  addCone(hat, 0.34, 0.24, straw, 0, 0.12, 0, { seg: 16 });
  addCyl(hat, 0.34, 0.355, 0.03, strawDark, 0, 0.002, 0, { seg: 18 });
  // light blanket over the belly
  addBox(bodyG, 0.44, 0.035, 0.52, M('#7fa9b8', { roughness: 0.95 }), 0.08, 0.31, 0, { rot: [0, 0, -0.02] });
  addBox(bodyG, 0.42, 0.028, 0.54, M('#d9c08a', { roughness: 0.95 }), 0.3, 0.275, 0, { rot: [0, 0, -0.04] });
  // bedside stool with clay teapot & a cup
  addCyl(g, 0.2, 0.22, 0.3, M('#8a6a46', { roughness: 0.95 }), 0.25, 0.17, -0.78, { seg: 8 });
  addCyl(g, 0.2, 0.2, 0.35, M('#a3452f', { roughness: 0.7 }), 0.25, 0.48, -0.78, { seg: 10 });
  addCyl(g, 0.045, 0.06, 0.1, M('#a3452f', { roughness: 0.7 }), 0.25, 0.69, -0.78, { seg: 8 });
  addCyl(g, 0.035, 0.035, 0.08, M('#e8e2d2', { roughness: 0.6 }), 0.42, 0.42, -0.62, { seg: 8 });
  // wooden clogs by the mat, empty rice-wine bottle & glass beside it
  addBox(g, 0.11, 0.045, 0.26, M('#6f4a28', { roughness: 0.9 }), 1.15, 0.04, -0.32, { rot: [0, 0.2, 0] });
  addBox(g, 0.11, 0.045, 0.26, M('#6f4a28', { roughness: 0.9 }), 1.15, 0.04, 0.0, { rot: [0, 0.25, 0] });
  addCyl(g, 0.065, 0.075, 0.28, M('#3f8f58', { roughness: 0.35 }), -0.55, 0.16, -0.72, { seg: 9 });
  addCyl(g, 0.026, 0.05, 0.11, M('#3f8f58', { roughness: 0.35 }), -0.55, 0.35, -0.72, { seg: 8 });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // floating "Z z z" above the sleeper's head (animated in world.updateAmbient)
  const zzz = _makeZzzSprites(g, -0.45, 0.66, 0.05, 1.6);
  return { group: g, parts: { body: bodyG, hat, zzz } };
}

/* ============================================================
   FLOOD SEASON — "ghe vỏ lãi": small Mekong composite boat the farmer must sleep on when
   the delta floods above the house roofs. Includes a compact sleeping farmer (nón lá over
   the face), woven mat & pillow, stern thatch canopy, small engine, oar, fish basket, lantern
   and floating Z z z sprites.
   ============================================================ */
function buildFloodBoatModel() {
  const g = new THREE.Group();
  const hull = M('#2c6470', { roughness: 0.55 }), hullDark = M('#234c56', { roughness: 0.7 });
  const trim = M('#c55a32', { roughness: 0.7 }), wood = M('#8a5f35', { roughness: 0.9 }), woodDark = M('#5d3f26', { roughness: 0.92 });
  const thatch = M('#c9a25e', { roughness: 0.95 }), thatchDark = M('#a98448', { roughness: 0.95 });
  const well = M('#3b2a1a', { roughness: 0.95 });
  // rounded composite hull ("vỏ lãi") — pointed pod shape
  addSphere(g, 1, hull, 0, 0.08, 0, { seg: 16, scale: [1.86, 0.4, 0.62] });
  addSphere(g, 1, hullDark, 0, -0.06, 0, { seg: 12, scale: [1.7, 0.32, 0.54] });
  // painted trim along both gunwales + bow cap
  addBox(g, 2.5, 0.065, 0.08, trim, 0, 0.385, 0.45, {});
  addBox(g, 2.5, 0.065, 0.08, trim, 0, 0.385, -0.45, {});
  addBox(g, 0.22, 0.08, 0.3, trim, 1.78, 0.34, 0, { rot: [0, 0, -0.25] });
  // open cockpit + woven mat + pillow
  addBox(g, 2.5, 0.05, 0.68, well, 0, 0.34, 0, { cast: false });
  addBox(g, 2.2, 0.03, 0.55, thatch, 0, 0.375, 0, { cast: false });
  for (let i = -3; i <= 3; i++) addBox(g, 0.022, 0.012, 0.55, M('#ac8548', { roughness: 0.95 }), i * 0.31, 0.392, 0, { cast: false });
  addBox(g, 0.34, 0.11, 0.4, M('#efe2c4', { roughness: 0.95 }), -0.86, 0.46, 0, { rot: [0, 0, 0.06] });
  addBox(g, 0.36, 0.03, 0.42, M('#c95a44', { roughness: 0.9 }), -0.86, 0.43, 0, { cast: false });
  // stern thatch canopy on 4 posts
  for (const px of [-1.62, -0.78]) for (const pz of [-0.36, 0.36]) addCyl(g, 0.03, 0.035, 0.98, woodDark, px, 0.86, pz, { seg: 6 });
  addBox(g, 1.12, 0.07, 1.06, thatch, -1.2, 1.36, 0, { rot: [0, 0, 0.05] });
  addBox(g, 1.16, 0.06, 0.22, thatchDark, -1.2, 1.42, 0, {});
  addBox(g, 0.9, 0.05, 0.86, thatchDark, -1.2, 1.3, 0, { rot: [0, 0, 0.05], cast: false });
  // small outboard engine + tiller at the stern
  addBox(g, 0.32, 0.34, 0.28, M('#39424b', { roughness: 0.5 }), -1.92, 0.42, 0, {});
  addBox(g, 0.26, 0.08, 0.3, M('#c9a227', { roughness: 0.55 }), -1.92, 0.62, 0, {});
  addCyl(g, 0.022, 0.022, 0.75, M('#2b3138', { roughness: 0.6 }), -1.58, 0.78, 0.22, { seg: 6, rot: [0.35, 0, 1.05] });
  addCyl(g, 0.03, 0.03, 0.55, M('#2b3138', { roughness: 0.6 }), -2.02, 0.1, 0, { seg: 6, rot: [0, 0, 0.15] });
  // wooden oar lying across the bow
  addCyl(g, 0.026, 0.026, 1.5, wood, 1.05, 0.47, 0.34, { seg: 6, rot: [0.16, 0.12, -1.02] });
  addBox(g, 0.42, 0.03, 0.16, wood, 1.62, 0.72, 0.5, { rot: [0.1, 0.15, -0.72] });
  // fish basket & clay pot near the bow
  addCyl(g, 0.16, 0.13, 0.24, M('#b98a4c', { roughness: 0.95 }), 1.08, 0.5, -0.26, { seg: 9 });
  addCyl(g, 0.15, 0.15, 0.03, M('#8a5f35', { roughness: 0.9 }), 1.08, 0.62, -0.26, { seg: 9 });
  addCyl(g, 0.11, 0.13, 0.18, M('#a3452f', { roughness: 0.75 }), 0.72, 0.47, 0.26, { seg: 9 });
  // hanging lantern under the canopy edge (warm glow)
  addCyl(g, 0.015, 0.015, 0.22, M('#2b3138'), -0.8, 1.15, 0.3, { seg: 5 });
  addCyl(g, 0.07, 0.09, 0.16, new THREE.MeshStandardMaterial({ color: '#ffdf9a', emissive: new THREE.Color('#ffb347'), emissiveIntensity: 0.9, roughness: 0.5 }), -0.8, 1.0, 0.3, { seg: 8, cast: false });
  const lantern = new THREE.PointLight(0xffb45a, 0.9, 4.5, 2);
  lantern.position.set(-0.8, 1.0, 0.3);
  g.add(lantern);
  // sleeping farmer curled on the mat inside the boat (compact, nón lá over the face)
  const sleeper = new THREE.Group();
  sleeper.position.set(0.18, 0.44, 0);
  sleeper.scale.setScalar(0.86);
  g.add(sleeper);
  const shirt = M('#3f7fa6', { roughness: 0.92 }), shirtTrim = M('#ead9b0', { roughness: 0.92 }), pants = M('#3d3830', { roughness: 0.95 });
  const skin = M('#d7a06d', { roughness: 0.85 }), straw = M('#e3b95e', { roughness: 0.88 }), strawDark = M('#b98a3e', { roughness: 0.9 }), dark = M('#251d16', { roughness: 0.9 });
  addBox(sleeper, 0.5, 0.2, 0.42, shirt, -0.1, 0.18, 0, {});
  addBox(sleeper, 0.05, 0.205, 0.425, shirtTrim, -0.1, 0.18, 0, { cast: false });
  addBox(sleeper, 0.1, 0.12, 0.13, skin, -0.38, 0.17, 0, {});
  addBox(sleeper, 0.2, 0.17, 0.42, pants, 0.1, 0.16, 0, {});
  for (const sz of [-0.11, 0.11]) {
    addBox(sleeper, 0.6, 0.14, 0.16, pants, 0.52, 0.125, sz, {});
    addBox(sleeper, 0.17, 0.075, 0.13, skin, 0.99, 0.115, sz, {});
  }
  for (const sz of [-0.25, 0.25]) {
    addBox(sleeper, 0.26, 0.115, 0.125, shirt, -0.13, 0.25, sz, {});
    addBox(sleeper, 0.25, 0.095, 0.11, skin, 0.11, 0.24, sz, {});
  }
  addSphere(sleeper, 0.165, skin, -0.49, 0.24, 0, { seg: 10, scale: [1, 0.96, 1] });
  addSphere(sleeper, 0.17, dark, -0.525, 0.265, 0, { seg: 10, scale: [0.86, 0.8, 0.98] });
  const hat = new THREE.Group();
  hat.position.set(-0.49, 0.38, 0.02);
  hat.rotation.set(0.14, 0.2, Math.PI - 0.12);
  sleeper.add(hat);
  addCone(hat, 0.33, 0.23, straw, 0, 0.115, 0, { seg: 16 });
  addCyl(hat, 0.33, 0.345, 0.03, strawDark, 0, 0.002, 0, { seg: 18 });
  addBox(sleeper, 0.42, 0.035, 0.5, M('#7fa9b8', { roughness: 0.95 }), 0.08, 0.3, 0, { rot: [0, 0, -0.02] });
  addBox(sleeper, 0.4, 0.028, 0.52, M('#d9c08a', { roughness: 0.95 }), 0.3, 0.265, 0, { rot: [0, 0, -0.04] });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const zzz = _makeZzzSprites(g, -0.28, 0.86, 0.05, 1.65);
  return { group: g, parts: { zzz, sleeper, hat } };
}

/* ============================================================
   RIVER KIDS — village children coming down to bathe in the canal on summer afternoons
   ============================================================ */
function buildKidModel(shirtCol) {
  const m = buildFarmerModel({ shirt: shirtCol || '#e07a3a', pants: '#355d86', accent: '#f3e2b8' });
  m.parts.hat.visible = false;          // kids go bare-headed
  m.group.scale.setScalar(0.62);
  return m;
}

/* ============================================================
   GRAIN SHUTTLE CART (Xe kéo lúa) — small tractor + two-wheel trailer that carries rice sacks
   from the combine harvester to the east-bund block. Built along +X (tractor at +X, trailer behind).
   ============================================================ */
function buildHarvestCartModel() {
  const g = new THREE.Group();
  const red = M('#c2402f', { roughness: 0.55 });
  const redDark = M('#8f2d21', { roughness: 0.6 });
  const steel = M('#46515c', { metalness: 0.3, roughness: 0.6 });
  const dark = M('#22262a', { roughness: 0.7 });
  const rubber = M('#211f1c', { roughness: 0.95 });
  const silver = M('#b9c0c6', { metalness: 0.45, roughness: 0.4 });
  const wood = M('#9a6a3d', { roughness: 0.9 });
  const woodDark = M('#6f4a28', { roughness: 0.92 });
  const yellow = M('#e3c23f', { roughness: 0.8 });
  const wheels = [];

  // ---- Tractor (front at +X, centred around x = +1.15)
  const tx = 1.15;
  addBox(g, 1.5, 0.22, 0.62, steel, tx, 0.52, 0);
  // engine hood
  addBox(g, 0.78, 0.46, 0.56, red, tx + 0.42, 0.86, 0);
  addBox(g, 0.2, 0.3, 0.5, dark, tx + 0.86, 0.82, 0);
  for (let i = 0; i < 3; i++) addBox(g, 0.04, 0.06, 0.58, dark, tx + 0.3 + i * 0.16, 0.9, 0, { cast: false });
  addCyl(g, 0.045, 0.055, 0.62, dark, tx + 0.35, 1.36, -0.24, { seg: 8 });
  addCyl(g, 0.07, 0.07, 0.09, steel, tx + 0.35, 1.7, -0.24, { seg: 8 });
  // headlights
  addSphere(g, 0.06, M('#ffe28a', { emissive: '#ffcc55', emissiveIntensity: 1.2 }), tx + 0.96, 0.96, 0.2, { seg: 6, cast: false });
  addSphere(g, 0.06, M('#ffe28a', { emissive: '#ffcc55', emissiveIntensity: 1.2 }), tx + 0.96, 0.96, -0.2, { seg: 6, cast: false });
  // rear fenders & seat
  addBox(g, 0.5, 0.08, 0.9, redDark, tx - 0.25, 0.98, 0);
  addBox(g, 0.34, 0.14, 0.42, dark, tx - 0.22, 0.94, 0);
  addBox(g, 0.1, 0.34, 0.42, dark, tx - 0.42, 1.16, 0);
  // steering column & wheel
  addCyl(g, 0.03, 0.03, 0.5, steel, tx + 0.28, 1.14, 0, { seg: 6, rot: [0, 0, 0.35] });
  addTorus(g, 0.16, 0.03, dark, tx + 0.2, 1.4, 0, { rot: [0.35, 0, 0.2], seg: 10 });
  // wheels (big rear, small front)
  function makeWheel(x, z, r, w) {
    const wg = new THREE.Group();
    wg.position.set(x, r, z);
    addCyl(wg, r, r, w, rubber, 0, 0, 0, { seg: 16, rot: [0, 0, Math.PI / 2] });
    addCyl(wg, r * 0.45, r * 0.45, w + 0.04, silver, 0, 0, 0, { seg: 12, rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; addBox(wg, w + 0.02, 0.07, r * 0.7, redDark, 0, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, { rot: [a, 0, 0] }); }
    g.add(wg);
    wheels.push(wg);
    return wg;
  }
  makeWheel(tx - 0.28, 0.46, 0.46, 0.3); makeWheel(tx - 0.28, -0.46, 0.46, 0.3);
  makeWheel(tx + 0.72, 0.4, 0.3, 0.22); makeWheel(tx + 0.72, -0.4, 0.3, 0.22);
  // driver seated at the wheel
  const driver = buildFarmerModel({ shirt: '#c0563a', pants: '#3a3830', accent: '#efe0b8' });
  driver.group.position.set(tx - 0.2, -0.06, 0);
  driver.group.rotation.y = Math.PI / 2;
  driver.group.scale.setScalar(0.86);
  driver.parts.legL.visible = false; driver.parts.legR.visible = false;
  driver.parts.armL.rotation.x = -1.05; driver.parts.armR.rotation.x = -1.05;
  driver.parts.armL.rotation.z = -0.15; driver.parts.armR.rotation.z = 0.15;
  g.add(driver.group);

  // ---- Hitch & two-wheel trailer (centred around x = -1.3)
  addBox(g, 0.8, 0.07, 0.1, steel, tx - 1.02, 0.5, 0);
  const trX = -1.3;
  addBox(g, 2.3, 0.14, 1.22, wood, trX, 0.62, 0);
  addBox(g, 2.3, 0.05, 1.24, steel, trX, 0.5, 0);
  // low wooden side boards
  for (const sz of [-0.6, 0.6]) {
    addBox(g, 2.3, 0.36, 0.07, woodDark, trX, 0.86, sz);
    addBox(g, 2.34, 0.05, 0.09, red, trX, 1.05, sz, { cast: false });
  }
  for (const sx of [-1.15, 1.15]) addBox(g, 0.07, 0.36, 1.2, woodDark, trX + sx, 0.86, 0);
  // rear drawbar / tail light
  addBox(g, 0.3, 0.08, 0.14, steel, trX - 1.28, 0.52, 0);
  addSphere(g, 0.055, M('#ff4d3d', { emissive: '#e03020', emissiveIntensity: 1.2 }), trX - 1.18, 0.9, 0.42, { seg: 6, cast: false });
  makeWheel(trX, 0.68, 0.36, 0.24); makeWheel(trX, -0.68, 0.36, 0.24);
  // load: up to 5 plump rice sacks lying on the trailer bed (shown while carrying)
  const loadSacks = [];
  const sackSpots = [[-0.72, 0.3, 0.3], [-0.72, -0.3, 0.3], [0.05, 0.3, 0.3], [0.05, -0.3, 0.3], [0.75, 0.0, 0.36]];
  for (let i = 0; i < sackSpots.length; i++) {
    const [sx, sz, sy] = sackSpots[i];
    const s = _makeRiceSack(i % 4 === 3 ? 'white' : 'yellow', false);
    s.scale.setScalar(0.66);
    s.position.set(trX + sx, 0.72 + sy, sz);
    s.rotation.y = Math.PI / 2 + ((i % 3) - 1) * 0.12;
    s.visible = false;
    g.add(s);
    loadSacks.push(s);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, parts: { wheels, driver, loadSacks } };
}
