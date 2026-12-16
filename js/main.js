/* ============================================================
   LÚA MIỀN TÂY — main.js
   Input, pointer raycasting, grid highlight, smart auto-path,
   click proxies for machines, init, main loop, debug API.
   ============================================================ */
'use strict';

let tSec = 0;
let lastFrame = 0;
let lastRenderNow = 0, lastShadowT = -1, lastFieldVisT = -1;
const perfGov = { ema: 16.7, lowT: 0, highT: 0 };
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
const _rayHit = new THREE.Vector3();

/* ============================================================
   HIGHLIGHTS, DESTINATION MARKER, CLICK PROXIES
   ============================================================ */
function initHighlights() {
  // Hover tile fill + frame
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.17, depthWrite: false });
  const fillGeo = new THREE.PlaneGeometry(TILE - 0.08, TILE - 0.08);
  fillGeo.rotateX(-Math.PI / 2);
  world.hoverFill = new THREE.Mesh(fillGeo, fillMat);
  world.hoverFill.renderOrder = 5; world.hoverFill.visible = false;
  scene.add(world.hoverFill);

  world.hoverFrame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE - 0.06, 0.05, TILE - 0.06)),
    new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95 })
  );
  world.hoverFrame.visible = false; scene.add(world.hoverFrame);

  world.selectFrame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE - 0.04, 0.055, TILE - 0.04)),
    new THREE.LineBasicMaterial({ color: 0x8ee7f7, transparent: true, opacity: 0.9 })
  );
  world.selectFrame.visible = false; scene.add(world.selectFrame);

  // Destination marker (pulsing double ring)
  const dm = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 30), ringMat);
  ring.rotation.x = -Math.PI / 2; dm.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 6, 24), new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.01; dm.add(ring2);
  dm.visible = false; dm.renderOrder = 6;
  scene.add(dm);
  world.destMarker = dm;

  // Invisible click proxies so clicking the tall machine models works reliably
  const proxyMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  world.clickProxies = [];
  function addProxy(id, w, h, d, x, y, z, rotY = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), proxyMat);
    mesh.position.set(x, y, z); mesh.rotation.y = rotY;
    mesh.userData.proxyId = id;
    mesh.renderOrder = -10;
    scene.add(mesh);
    world.clickProxies.push({ id, mesh });
    return mesh;
  }
  addProxy('tiller', 1.35, 1.7, 1.75, tiller.x, tiller.y + 0.85, tiller.z, tiller.rot);
  addProxy('pump', 1.3, 1.8, 1.85, pump.x, pump.y + 0.9, pump.z, pump.rot);
  addProxy('notice', 2.2, 2.1, 1.0, POS.notice.x, HEIGHT.farm + 1.05, POS.notice.z, 0.42);
  addProxy('shelf', 2.1, 1.7, 1.5, POS.shelf.x, HEIGHT.farm + 0.85, POS.shelf.z, 0.22);
  addProxy('jerry', 1.35, 0.95, 1.35, POS.jerry.x, HEIGHT.farm + 0.48, POS.jerry.z, 0);
  addProxy('trader', 2.9, 2.6, 3.3, POS.trader.x, HEIGHT.grass + 1.25, POS.trader.z, 0);
}
function showDestMarker(x, z, y) {
  const dm = world.destMarker;
  if (!dm) return;
  dm.position.set(x, (y ?? groundHeight(x, z)) + 0.12, z);
  dm.visible = true;
}
function hideDestMarker() {
  if (world.destMarker) world.destMarker.visible = false;
}
function hideHoverVisuals() {
  if (world.hoverFill) world.hoverFill.visible = false;
  if (world.hoverFrame) world.hoverFrame.visible = false;
  ui.hoverTile = null; ui.hoverWorld = null;
  if (renderer) renderer.domElement.style.cursor = 'default';
  hideCursorHint();
}
function surfaceYAt(gx, gz) {
  const base = tileHeightAt(gx, gz);
  if (!isPaddy(gx, gz)) return base + 0.07;
  let sum = 0;
  for (const t of field.tiles) sum += t.waterLevel;
  return base + 0.07 + (sum / field.tiles.length) * 0.33;
}
function updateHighlights(dtReal) {
  if (!world.hoverFill) return;
  if (ui.hoverTile && world.hoverFill.visible) {
    const y = surfaceYAt(ui.hoverTile.gx, ui.hoverTile.gz);
    world.hoverFill.position.y = y;
    world.hoverFrame.position.y = y + 0.02;
  }
  if (state.selectedTile !== null && state.selectedTile !== undefined) {
    const t = field.tiles[state.selectedTile];
    if (t) {
      world.selectFrame.position.set(t.x, surfaceYAt(t.gx, t.gz) + 0.025, t.z);
      world.selectFrame.visible = true;
    } else world.selectFrame.visible = false;
  } else world.selectFrame.visible = false;
  if (world.destMarker.visible) {
    const sc = 1 + 0.085 * Math.sin(tSec * 6.0);
    world.destMarker.scale.set(sc, 1, sc);
    world.destMarker.rotation.y += dtReal * 0.8;
  }
  // Keep click proxies glued to moving machines
  if (world.clickProxies) {
    for (const p of world.clickProxies) {
      if (p.id === 'tiller') {
        p.mesh.position.set(tiller.x, tiller.y + 0.85, tiller.z);
        p.mesh.rotation.y = tiller.rot;
      } else if (p.id === 'pump') {
        p.mesh.position.set(pump.x, pump.y + 0.9, pump.z);
        p.mesh.rotation.y = pump.rot;
      }
    }
  }
}

/* ============================================================
   AUTO-PATH ARRIVAL
   ============================================================ */
function finishPendingAtDestination(pending) {
  if (!pending) return;
  const near = getInteractionsNear(pending.x, pending.z, 0.95).filter((c) => !c.disabled);
  let item = null;
  if (pending.id === 'patchLeak' && pending.leak) {
    item = near.find((c) => c.id === 'patchLeak' && c.leak === pending.leak) || (state.leaks.includes(pending.leak) ? { id: 'patchLeak', leak: pending.leak, x: pending.x, z: pending.z, r: 1.8 } : null);
  } else if (pending.id === 'manualHarvest' && pending.tile) {
    item = near.find((c) => c.id === 'manualHarvest' && c.tile === pending.tile) || (pending.tile.seeded > 0.03 ? { id: 'manualHarvest', tile: pending.tile, x: pending.x, z: pending.z, r: 1.4 } : null);
  } else if (pending.id === 'visitPlot' && pending.plot) {
    item = near.find((c) => c.id === 'visitPlot' && c.plot === pending.plot) || (pending.plot.rented && pending.plot.worker ? { id: 'visitPlot', plot: pending.plot, x: pending.x, z: pending.z, r: 2.4 } : null);
  } else {
    item = near.find((c) => c.id === pending.id) || null;
    if (!item) {
      const sorted = near.slice().sort((a, b) => Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z));
      if (sorted.length && Math.hypot(player.x - sorted[0].x, player.z - sorted[0].z) <= sorted[0].r + 0.35) item = sorted[0];
    }
  }
  if (item) performInteraction(item);
}
function finishAutoPath() {
  const pending = player.pendingInteract;
  player.autoPath = null;
  player.pathIndex = 0;
  player.pendingInteract = null;
  hideDestMarker();
  if (pending && player.mode === 'foot') finishPendingAtDestination(pending);
}

/* ============================================================
   POINTER RAYCASTING
   ============================================================ */
function setRayFromScreen(cx, cy) {
  const rect = renderer.domElement.getBoundingClientRect();
  const nx = ((cx - rect.left) / rect.width) * 2 - 1;
  const ny = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera({ x: nx, y: ny }, camera);
}
function groundHitFromRay() {
  if (raycaster.ray.intersectPlane(groundPlane, _rayHit)) return { x: _rayHit.x, z: _rayHit.z };
  return null;
}
function pickProxyAtPointer() {
  if (!world.clickProxies) return null;
  const meshes = world.clickProxies.map((p) => p.mesh);
  const hits = raycaster.intersectObjects(meshes, false);
  return hits.length ? hits[0].object.userData.proxyId : null;
}
function proxyPos(id) {
  switch (id) {
    case 'tiller': return { x: tiller.x, z: tiller.z };
    case 'pump': return { x: pump.x, z: pump.z };
    case 'notice': return { x: POS.notice.x, z: POS.notice.z };
    case 'shelf': return { x: POS.shelf.x, z: POS.shelf.z };
    case 'jerry': return { x: POS.jerry.x, z: POS.jerry.z };
    case 'trader': return { x: POS.trader.x, z: POS.trader.z };
    default: return null;
  }
}
const PROXY_ACTIONS = {
  tiller: ['tillerBoard'], pump: ['refuel', 'pumpToggle', 'pumpHaul'],
  notice: ['notice'], shelf: ['shelf'], jerry: ['jerry'], trader: ['trader']
};
function interactionsForProxy(id) {
  const pos = proxyPos(id);
  if (!pos) return [];
  const allowed = PROXY_ACTIONS[id] || [];
  const list = getInteractionsNear(pos.x, pos.z, 1.05).filter((c) => !c.disabled && allowed.includes(c.id));
  list.sort((a, b) => allowed.indexOf(a.id) - allowed.indexOf(b.id));
  return list;
}
function updateHover(cx, cy) {
  if (!state.started || state.modalOpen || (state.rest && state.rest.active) || (state.flood && state.flood.active)) { hideHoverVisuals(); return; }
  setRayFromScreen(cx, cy);
  const proxyId = pickProxyAtPointer();
  let inter = null;
  if (proxyId) {
    const list = interactionsForProxy(proxyId);
    if (list.length) inter = list[0];
  }
  const gh = groundHitFromRay();
  const ghInNav = !!(gh && gh.x >= NAV.minX && gh.x <= NAV.maxX && gh.z >= NAV.minZ && gh.z <= NAV.maxZ);
  let tx = null, tz = null;
  if (inter) { tx = inter.x; tz = inter.z; }
  else if (ghInNav) { tx = gh.x; tz = gh.z; }
  if (tx === null) { hideHoverVisuals(); return; }
  const t = worldToTile(clamp(tx, NAV.minX + 0.01, NAV.maxX - 0.01), clamp(tz, NAV.minZ + 0.01, NAV.maxZ - 0.01));
  ui.hoverTile = t; ui.hoverWorld = { x: tx, z: tz };
  if (!inGrid(t.gx, t.gz)) {
    // Expansion farmland east of the grid: no tile highlight, but hover hints & click-to-walk still work
    if (world.hoverFill) world.hoverFill.visible = false;
    if (world.hoverFrame) world.hoverFrame.visible = false;
    let hint = '', cursor = 'default';
    if (inter) {
      hint = `<kbd>Click</kbd>${inter.ico} ${inter.label}<span class="ch-sub">Tự đi tới &amp; tương tác</span>`;
      cursor = 'pointer';
    } else if (player.mode === 'foot' && canWalkFoot(t.gx, t.gz)) {
      hint = '<kbd>Click</kbd>🚶 Đi tới vùng ruộng mở rộng';
      cursor = 'pointer';
    }
    updateCursorHint(hint, cx, cy);
    if (renderer) renderer.domElement.style.cursor = cursor;
    return;
  }
  const sy = surfaceYAt(t.gx, t.gz);
  world.hoverFill.position.set(tileX(t.gx), sy, tileZ(t.gz));
  world.hoverFrame.position.set(tileX(t.gx), sy + 0.02, tileZ(t.gz));
  world.hoverFill.visible = true; world.hoverFrame.visible = true;
  let hint = '', cursor = 'default';
  if (inter) {
    hint = `<kbd>Click</kbd>${inter.ico} ${inter.label}<span class="ch-sub">Tự đi tới &amp; tương tác</span>`;
    cursor = 'pointer';
  } else if (player.mode === 'foot') {
    if (isPaddy(t.gx, t.gz)) { hint = '<kbd>Click</kbd>🌾 Xem ô lúa &amp; đi tới'; cursor = 'pointer'; }
    else if (canWalkFoot(t.gx, t.gz)) { hint = '<kbd>Click</kbd>🚶 Đi tới ô này'; cursor = 'pointer'; }
    else if (isCanal(t.gx, t.gz)) { hint = '<kbd>—</kbd>💧 Kênh nước'; }
  } else if (player.mode === 'tiller') {
    const ok = canWalkTiller(t.gx, t.gz);
    hint = ok ? '<kbd>Click</kbd>🚜 Lái máy xới tới ô này' : '<kbd>—</kbd>Không thể lái xuống kênh';
    cursor = ok ? 'pointer' : 'default';
  } else if (player.mode === 'pump') {
    if (!pump.deployed) {
      if (isCanal(t.gx, t.gz)) hint = '<kbd>💡</kbd>Dừng ngay gốc ruộng (mép bờ sát ruộng) rồi nhấn E để thả ống phun nước';
      else if (isPaddy(t.gx, t.gz)) hint = '<kbd>—</kbd>Xe máy dầu không đi vào ruộng lúa';
    }
  }
  updateCursorHint(hint, cx, cy);
  renderer.domElement.style.cursor = cursor;
}

function handleCanvasClick(cx, cy) {
  if (!state.started || state.modalOpen) return;
  if (_farmerLockedTip()) return;
  if (state.sale && state.sale.active) return;     // farmer is busy carrying sacks with the porter crew
  setRayFromScreen(cx, cy);
  const proxyId = pickProxyAtPointer();
  const gh = groundHitFromRay();
  const ghInNav = !!(gh && gh.x >= NAV.minX && gh.x <= NAV.maxX && gh.z >= NAV.minZ && gh.z <= NAV.maxZ);

  if (player.mode === 'foot') {
    let item = null;
    if (proxyId) {
      const list = interactionsForProxy(proxyId);
      if (list.length) item = list[0];
    }
    if (!item && ghInNav) {
      const list = getInteractionsNear(gh.x, gh.z, 0.82).filter((c) => !c.disabled);
      list.sort((a, b) => Math.hypot(a.x - gh.x, a.z - gh.z) - Math.hypot(b.x - gh.x, b.z - gh.z));
      if (list.length && Math.hypot(list[0].x - gh.x, list[0].z - gh.z) <= list[0].r * 0.86) item = list[0];
    }
    if (item) {
      // Expansion plot visit: walk to the clicked point inside the plot (or visit right away if already in its zone)
      if (item.id === 'visitPlot' && item.plot) {
        const pp = item.plot;
        if (playerInPlotVisitZone(pp)) { performInteraction(item); return; }
        const C = PLOT_CONFIG, W = C.cols * C.tile, D = C.rows * C.tile;
        const vx = clamp((gh && ghInNav) ? gh.x : player.x, pp.x0 + 0.5, pp.x0 + W - 0.5);
        const vz = clamp((gh && ghInNav) ? gh.z : player.z, pp.z0 + 0.5, pp.z0 + D - 0.5);
        const vt = worldToTile(vx, vz);
        const pendingV = { id: 'visitPlot', plot: pp, x: tileX(vt.gx), z: tileZ(vt.gz), r: 2.4 };
        walkToTile(vt.gx, vt.gz, pendingV);
        return;
      }
      const distNow = Math.hypot(player.x - item.x, player.z - item.z);
      if (distNow <= item.r + 0.08) { performInteraction(item); return; }
      let goal = null;
      if (item.id === 'patchLeak' && item.leak) goal = { gx: item.leak.gx, gz: item.leak.gz };
      else if (item.id === 'manualHarvest' && item.tile) {
        const gt = worldToTile(clamp(item.x, WORLD_MIN + 0.1, WORLD_MAX - 0.1), clamp(item.z, WORLD_MIN + 0.1, WORLD_MAX - 0.1));
        goal = paddyTileAt(gt.gx, gt.gz) === item.tile ? { gx: gt.gx, gz: gt.gz } : nearestWalkableTile(item.x, item.z, canWalkFoot, 2);
      } else goal = nearestWalkableTile(item.x, item.z, canWalkFoot, 3);
      // For manual harvest, if player clicked an adjacent tile near the ripe tile, walk to the clicked tile itself
      if (item.id === 'manualHarvest' && gh) {
        const gt = worldToTile(gh.x, gh.z);
        if (inGrid(gt.gx, gt.gz) && canWalkFoot(gt.gx, gt.gz) && Math.hypot(tileX(gt.gx) - item.tile.x, tileZ(gt.gz) - item.tile.z) < 2.0) goal = { gx: gt.gx, gz: gt.gz };
      }
      if (!goal) { toast('Không tìm được chỗ đứng gần đó!', 'warning', 2200); return; }
      const pending = { id: item.id, x: item.x, z: item.z, r: item.r, leak: item.leak || null, tile: item.tile || null };
      walkToTile(goal.gx, goal.gz, pending);
      return;
    }
    if (!gh) return;
    if (!ghInNav) return;
    const t = worldToTile(clamp(gh.x, NAV.minX + 0.01, NAV.maxX - 0.01), clamp(gh.z, NAV.minZ + 0.01, NAV.maxZ - 0.01));
    if (!inGrid(t.gx, t.gz)) {
      // Click-to-walk across the expansion farmland east of the village
      state.selectedTile = null;
      ui.lastFieldKey = '';
      if (canWalkFoot(t.gx, t.gz)) walkToTile(t.gx, t.gz, null);
      updateHUD(0, true);
      return;
    }
    const ti = paddyIndex(t.gx, t.gz);
    state.selectedTile = ti >= 0 ? ti : null;
    ui.lastFieldKey = '';
    if (canWalkFoot(t.gx, t.gz)) walkToTile(t.gx, t.gz, null);
    else if (isCanal(t.gx, t.gz)) { cancelAutoPath(); toast('Đó là kênh nước — không thể đi bộ xuống đó!', 'info', 2200); }
    updateHUD(0, true);
    return;
  }

  if (player.mode === 'tiller') {
    if (!gh) return;
    const t = worldToTile(clamp(gh.x, WORLD_MIN + 0.01, WORLD_MAX - 0.01), clamp(gh.z, WORLD_MIN + 0.01, WORLD_MAX - 0.01));
    if (!inGrid(t.gx, t.gz)) return;
    const ti = paddyIndex(t.gx, t.gz);
    state.selectedTile = ti >= 0 ? ti : null;
    if (canWalkTiller(t.gx, t.gz)) {
      tiller.autoTarget = { x: tileX(t.gx), z: tileZ(t.gz) };
      showDestMarker(tileX(t.gx), tileZ(t.gz), groundHeight(tileX(t.gx), tileZ(t.gz)));
      updateHUD(0, true);
    } else {
      toast('Máy xới không thể lái xuống kênh nước!', 'warning', 2200);
    }
    return;
  }

  if (player.mode === 'pump') {
    if (!gh) return;
    if (gh.x < WORLD_MIN || gh.x > WORLD_MAX || gh.z < WORLD_MIN || gh.z > WORLD_MAX) return;
    const t = worldToTile(gh.x, gh.z);
    if (!inGrid(t.gx, t.gz)) return;
    const ti = paddyIndex(t.gx, t.gz);
    if (ti >= 0) { state.selectedTile = ti; updateHUD(0, true); }
    if (isCanal(t.gx, t.gz)) toast('Dừng xe ngay <b>gốc ruộng</b> (mép bờ sát ruộng — bờ Tây/Nam/Bắc/Đông) rồi nhấn <b>E</b> để thả ống bơm phun nước vào ruộng!', 'info', 3000);
    else if (isPaddy(t.gx, t.gz)) toast('Xe máy dầu không đi vào ruộng lúa — hãy chạy trên bờ ruộng!', 'info', 2400);
  }
}

/* ============================================================
   START / UI ACTIONS / INPUT
   ============================================================ */
function startGame() {
  if (state.started) return;
  // starting a NEW game clears the old save (continueGame() reads the save BEFORE calling startGame)
  if (typeof deleteSave === 'function') deleteSave();
  sound.init(); sound.resume();
  state.started = true; state.modalOpen = false;
  dom.intro.classList.add('closing');
  setTimeout(() => { dom.intro.style.display = 'none'; }, 560);
  ui.lastHudUpdate = 0; ui.lastContextKey = '';
  updateHUD(0, true);
  updateContextUI(true);
  toast('🌾 Chào mừng bác nông dân! Bước đầu: lại gần <b>máy xới tay</b> ở sân kho, nhấn <b>E</b> lên máy rồi cày tơi ruộng.', 'info', 5400);
}
function toggleMute() {
  sound.init();
  sound.setMuted(!sound.muted);
  updateHUD(0, true);
  toast(sound.muted ? '🔇 Đã tắt âm thanh.' : '🔊 Đã bật âm thanh.', 'info', 1700);
}
function setSpeed(sp) {
  state.speed = sp;
  updateSpeedUI();
  ui.lastContextKey = '';
  sound.playClick();
}
function _farmerLockedTip() {
  if (state.flood && state.flood.active) {
    tipOnce('floodAction', `🌊 Mùa lũ miền Tây — chủ ruộng đang ngủ trên ghe vỏ lãi, chờ nước rút (còn ${Math.max(0, Math.ceil(state.flood.duration - state.flood.t))}s)!`, 'info', 3200, 2400);
    return true;
  }
  if (state.rest && state.rest.active) {
    tipOnce('restingAction', `😴 Đang nằm nghỉ dưỡng sức ở nhà — còn ${Math.ceil(REST.duration - state.rest.t)}s nữa mới ra ruộng làm được!`, 'info', 3200, 2400);
    return true;
  }
  return false;
}
function handleAction(name) {
  if (!state.started) return;
  if (state.modalOpen) return;
  if (_farmerLockedTip()) return;
  sound.init();
  switch (name) {
    case 'hopper': toggleHopper(); break;
    case 'hire': openHireModal(); break;
    case 'shop': openShopModal(); break;
    case 'sell': openTraderModal(); break;
    case 'combine': openCombineModal(); break;
    case 'drone': openDroneModal(); break;
  }
}

function bindUI() {
  bindModalEvents();
  if (typeof initGhStarUI === 'function') initGhStarUI();
  dom.startBtn.addEventListener('click', () => { sound.playClick(); startGame(); });
  for (const b of dom.speedBtns) {
    b.addEventListener('click', () => { setSpeed(+b.dataset.speed); b.blur(); });
  }
  dom.btnMute.addEventListener('click', () => { toggleMute(); dom.btnMute.blur(); });
  const btnAuto = document.getElementById('btn-auto');
  if (btnAuto) btnAuto.addEventListener('click', () => {
    if (state.started) { sound.playClick(); setAutoPlay(!state.auto.on); }
    btnAuto.blur();
  });
  const btnPanels = document.getElementById('btn-panels');
  if (btnPanels) btnPanels.addEventListener('click', () => {
    const open = document.body.classList.toggle('show-panels');
    btnPanels.classList.toggle('active', open);
    btnPanels.blur();
    sound.playClick();
  });
  // Camera zoom controls
  const zoomInBtn = document.getElementById('btn-zoom-in');
  const zoomOutBtn = document.getElementById('btn-zoom-out');
  const zoomFollowBtn = document.getElementById('btn-zoom-follow');
  const zoomResetBtn = document.getElementById('btn-zoom-reset');
  if (zoomInBtn) zoomInBtn.addEventListener('click', () => { zoomBy(1.25); sound.playClick(); zoomInBtn.blur(); });
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => { zoomBy(1 / 1.25); sound.playClick(); zoomOutBtn.blur(); });
  if (zoomFollowBtn) zoomFollowBtn.addEventListener('click', () => { toggleCameraFollow(); sound.playClick(); zoomFollowBtn.blur(); });
  if (zoomResetBtn) zoomResetBtn.addEventListener('click', () => { resetCamera(); sound.playClick(); zoomResetBtn.blur(); });
  // Camera jump to expansion plots (option below the zoom bar)
  const btnPlotCam = document.getElementById('btn-plot-cam');
  const menuPlotCam = document.getElementById('plot-cam-menu');
  if (btnPlotCam && menuPlotCam) {
    btnPlotCam.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!state.started) return;
      setPlotCamMenu(menuPlotCam.classList.contains('hidden'));
      sound.playClick();
      btnPlotCam.blur();
    });
    menuPlotCam.addEventListener('click', (e) => {
      const item = e.target.closest('[data-plot-cam]');
      if (!item || item.disabled) return;
      e.stopPropagation();
      const v = item.getAttribute('data-plot-cam');
      if (v === 'home') resetCamera();
      else { const p = state.plots[+v]; if (p) focusPlotCamera(p); }
      setPlotCamMenu(false);
      sound.playClick();
    });
    document.addEventListener('pointerdown', (e) => {
      if (!menuPlotCam.classList.contains('hidden') && !(e.target.closest && e.target.closest('#plot-cam'))) setPlotCamMenu(false);
    });
  }
  dom.btnHelp.addEventListener('click', () => { if (state.started && !state.modalOpen) openHelpModal(); dom.btnHelp.blur(); });
  const restingNow = () => !!((state.rest && state.rest.active) || (state.flood && state.flood.active));
  const tipResting = () => _farmerLockedTip();
  dom.btnDrain.addEventListener('click', () => { if (restingNow()) { tipResting(); dom.btnDrain.blur(); return; } toggleDrain(); dom.btnDrain.blur(); });
  dom.btnCombine.addEventListener('click', () => { if (state.started && !state.modalOpen) { if (restingNow()) tipResting(); else openCombineModal(); } dom.btnCombine.blur(); });
  if (dom.btnTiller2) dom.btnTiller2.addEventListener('click', () => {
    if (state.started && !state.modalOpen && !(state.auto && state.auto.on) && !state.tiller2Owned) { if (restingNow()) tipResting(); else openUpgradeModal(); }
    dom.btnTiller2.blur();
  });
  if (dom.btnPlot) dom.btnPlot.addEventListener('click', () => {
    if (state.started && !state.modalOpen && !(state.auto && state.auto.on)) { if (restingNow()) tipResting(); else openPlotModal(); }
    dom.btnPlot.blur();
  });
  document.querySelectorAll('#action-bar .act-btn').forEach((b) => {
    b.addEventListener('click', () => { handleAction(b.dataset.action); b.blur(); });
  });
  // Clickable context prompts — clicking a prompt performs that exact interaction (no ambiguity between nearby items)
  dom.contextList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ctx]');
    if (!btn) return;
    if (!state.started || state.modalOpen || state.auto.on) return;
    if (state.sale && state.sale.active) return;
    if ((state.rest && state.rest.active) || (state.flood && state.flood.active)) return;
    const item = ui.promptContexts && ui.promptContexts[Number(btn.dataset.ctx)];
    if (!item) return;
    sound.playClick();
    performInteraction(item);
    btn.blur();
  });

  // Keyboard
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (state.modalOpen) { closeModal(); e.preventDefault(); }
      return;
    }
    if (e.code === 'F1') {
      e.preventDefault();
      if (state.started && !state.modalOpen && !e.repeat) openHelpModal();
      return;
    }
    if (!state.started) return;
    if (state.modalOpen) return;
    const code = e.code;
    const isMove = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code);
    const isZoomKey = ['Equal', 'NumpadAdd', 'Minus', 'NumpadSubtract'].includes(code);
    // While lying at home resting after a drinking session (or sleeping on the ghe vỏ lãi during the flood)
    // only camera / speed / mute / Auto toggle keys work
    if ((state.rest && state.rest.active) || (state.flood && state.flood.active)) {
      const restAllowed = ['KeyM', 'KeyP', 'Equal', 'NumpadAdd', 'Minus', 'NumpadSubtract', 'Digit0', 'Numpad0'].includes(code);
      if (!restAllowed) {
        if (isMove || code === 'Space' || ['KeyE', 'KeyF', 'KeyQ', 'Digit1', 'KeyR', 'KeyH', 'KeyG', 'KeyB', 'KeyC', 'KeyT'].includes(code)) e.preventDefault();
        keyState[code] = false;
        if (!e.repeat) _farmerLockedTip();
        return;
      }
    }
    if (isMove || code === 'Space' || isZoomKey || code === 'Digit0' || code === 'Numpad0') e.preventDefault();
    if (e.repeat) {
      if (isMove || code === 'Space') keyState[code] = true;
      else if (isZoomKey) zoomBy((code === 'Minus' || code === 'NumpadSubtract') ? 1 / 1.15 : 1.15);
      return;
    }
    keyState[code] = true;
    switch (code) {
      case 'KeyE': handleInteract(); break;
      case 'KeyF': handleJerryKey(); break;
      case 'Space': if (player.mode === 'foot' && player.hopper) { /* hold Space to sow */ } else handleInteract(); break;
      case 'KeyQ': if (player.mode === 'tiller') dismountTiller(); else if (player.mode === 'pump') dismountPump(); break;
      case 'Digit1': toggleHopper(); break;
      case 'KeyR': toggleDrain(); break;
      case 'KeyH': openHireModal(); break;
      case 'KeyG': openShopModal(); break;
      case 'KeyB': openTraderModal(); break;
      case 'KeyC': openCombineModal(); break;
      case 'KeyM': toggleMute(); break;
      case 'KeyP': setAutoPlay(!state.auto.on); break;
      case 'KeyT': openDroneModal(); break;
      case 'Equal': case 'NumpadAdd': zoomBy(1.25); break;
      case 'Minus': case 'NumpadSubtract': zoomBy(1 / 1.25); break;
      case 'Digit0': case 'Numpad0': resetCamera(); break;
    }
  });
  window.addEventListener('keyup', (e) => { keyState[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keyState) keyState[k] = false; });

  // Make sure audio unlocks on any first user gesture
  window.addEventListener('pointerdown', () => { sound.init(); }, { capture: true, once: true });
  window.addEventListener('keydown', () => { sound.init(); }, { capture: true, once: true });

  // Canvas pointer interaction
  const canvas = renderer.domElement;
  canvas.addEventListener('pointermove', (e) => {
    ui.mouseX = e.clientX; ui.mouseY = e.clientY;
    if (world.cam && world.cam.dragging) { hideHoverVisuals(); return; }
    if (!state.started || state.modalOpen || (state.rest && state.rest.active) || (state.flood && state.flood.active)) { hideHoverVisuals(); return; }
    updateHover(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', () => { hideHoverVisuals(); });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (!state.started || state.modalOpen) return;
    e.preventDefault();
    sound.init(); sound.resume();
    handleCanvasClick(e.clientX, e.clientY);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* ============================================================
   INIT GAME
   ============================================================ */
function initGame() {
  try {
    initWorld();
    initHighlights();
    bindUI();
    // Make sure actors start exactly at their spawn transforms
    player.x = POS.playerStart.x; player.z = POS.playerStart.z; player.y = HEIGHT.farm; player.rot = 0.35;
    tiller.x = POS.tillerStart.x; tiller.z = POS.tillerStart.z; tiller.y = HEIGHT.farm; tiller.rot = 0.35;
    pump.x = POS.pumpStart.x; pump.z = POS.pumpStart.z; pump.y = HEIGHT.farm; pump.rot = 0.25;
    world.models.player.group.position.set(player.x, player.y, player.z);
    world.models.player.group.rotation.y = player.rot;
    world.models.tiller.group.position.set(tiller.x, tiller.y, tiller.z);
    world.models.tiller.group.rotation.y = tiller.rot;
    world.models.pump.group.position.set(pump.x, pump.y, pump.z);
    world.models.pump.group.rotation.y = pump.rot;
    syncPlayerModel();
    if (!state.yearHazard) rollYearHazard();   // roll the first crop year's abnormal-disaster hazard
    updateSpeedUI();
    updateLighting();
    updateHUD(0, true);
    updateLabels(0);
    updateContextUI(true);

    // Debug / test API (not shown in the UI)
    window.LuaMienTay = {
      state, field, player, tiller, pump, world, FX, sound,
      getStats, computeOffer, getInteractionsNear, getMarketIndex,
      performInteraction, handleInteract, hireWorker, callCombine, sellAllLots,
      openTraderModal, openHireModal, openShopModal, openCombineModal, openHelpModal, closeModal,
      toggleDrain, toggleHopper, doSowPulse, boardTiller, dismountTiller,
      boardPump, dismountPump, deployPump, togglePumpEngine, canDeployPump, pickJerrycan, refuelPump,
      spawnLeak, patchLeak, spawnPestOutbreak, tipPump, harvestTile, tryManualHarvest,
      buySeed, buyFuel, selectVariety, startGame, setSpeed, showDestMarker, hideDestMarker,
      worldToTile, tileX, tileZ, findPath, walkToTile, updateHUD, updateLabels, updateTutorialUI,
      debugStep, simulateStep, renderNow: () => renderer.render(scene, camera),
      auto, setAutoPlay, autoToggle, autoUpdate, autoDebugRun,
      openDroneModal, droneChecks, startDroneService, confirmDroneService,
      setHomeTier, upgradeHome,
      zoomBy, setZoom, resetCamera, focusPlotCamera, toggleCameraFollow, setCameraFollow, updateCamera,
      setPlotCamMenu, refreshPlotCamMenu, updatePlotCamButton,
      /* new systems: 2nd tiller, T70P logistics + wing break, rice packing + cargo boat, 85-day rice age */
      tiller2, t70pLog, buyTiller2, updateTiller2, updateT70pLog, breakDroneWing, DRONE, TILLER2,
      updateRiceBoat, scheduleRiceBoat, setRiceSacksVisible, currentStoredBags, bagsForKg, riceAgeDays, CROP_DAYS, RICE_BOAT,
      startTillerReturnHome, cancelTillerReturnHome, fieldReadyForTillerReturn, tillerAtHome,
      pumpDeploySide, rebuildPumpHoses, clearPumpHoses, updateGrassSim, updateSalePorters, startRiceSale, saleCrew,
      breachDrainTile, updateDrainBreachFx, spawnPassBoat, updatePassBoat, acceptNhua, endNhua, PASS_BOAT, NHUA, RIVER, KIDS_AFTERNOON, DRAIN_BREACH_TILES,
      startRest, endRest, updateRest, REST, FLOOD, startFlood, endFlood, updateFlood, floodCanStart,
      startAbnormalWeather: _startAbnormalWeather, endAbnormalWeather: _endAbnormalWeather, isAbnormalWeather, ABNORMAL_WEATHER, WEATHER_META,
      DISASTER, rollYearHazard, updateDisaster, strikeDisaster: _strikeDisaster, canBuyOnCredit, showDisasterSummary,
      updateGhRibbon, initGhStarUI, _dismissGhStar, GH_STAR_KEY,
      updateHarvestCart, HARVEST_CART,
      SPROUT_DAYS, SPROUT_TIME, GRASS_DAYS, GRASS_TIME, TILL_MIN_WATER, TILL_SOAK_MIN, TILL_SOAK_STOP, SALE_PORTERS,
      /* save / load / autosave */
      buildSaveData, applySaveData, saveGame, continueGame, readSave, hasSave, deleteSave, refreshContinueButton, exportSaveFile, importSaveData, triggerImportSaveJson,
      /* land expansion plots */
      rentNextPlot, canRentNextPlot, nextPlotThreshold, plotsRentedCount, nextPlotSpot, harvestExpansionPlot,
      updateExpansionPlots, plotCenterWorld, plotTotalCost, PLOT_CONFIG, PLOT_SPOTS,
      /* visiting expansion plots every 2 days */
      visitExpansionPlot, plotVisitRemaining, plotIsOverdue, plotInVisitZone, playerInPlotVisitZone, PLOT_VISIT_SECONDS, NAV
    };

    if (typeof initSaveSystem === 'function') initSaveSystem();
    dom.startBtn.disabled = false;
    dom.startBtnText.textContent = 'Bắt đầu canh tác';
    lastFrame = performance.now();
    requestAnimationFrame(loop);
  } catch (err) {
    console.error('[Lúa Miền Tây] init failed:', err);
    if (dom.startBtnText) dom.startBtnText.textContent = 'Lỗi khởi tạo — xem Console';
    const k = document.querySelector('.intro-kicker');
    if (k) k.textContent = '⚠️ Không thể khởi tạo game: ' + (err && err.message ? err.message : err);
  }
}

/* ============================================================
   SIMULATION STEP (shared by loop & debug fast-forward)
   ============================================================ */
function simulateStep(dt) {
  state.time += dt;
  state.day = Math.floor(state.time / 45) + 1;
  if (player.mode === 'foot') updateFoot(dt);
  updateTiller(dt);          // player-driven while riding, or self-drives back to the shed when unmanned
  updateTiller2(dt);
  updatePumpHaulAndModel(dt);
  updatePumpStation(dt);
  updateWeather(dt);
  updateFlood(dt);
  updateDisaster(dt);
  updateFieldSim(dt);
  updateGrassSim(dt);
  updatePestSim(dt);
  updateLeaksSim(dt);
  updateWorkers(dt);
  updateCombine(dt);
  updateHarvestCart(dt);
  updateRiceBoat(dt);
  updateSalePorters(dt);
  updateExpansionPlots(dt);
  updateDrainBreachFx(dt);
  updatePassBoat(dt);
  updateRest(dt);
  checkTutorial(getStats());
}
/* Debug/test helper: advance the simulation deterministically without waiting for frames */
function debugStep(seconds, dt = 1 / 30) {
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i++) {
    if (!state.started) break;
    simulateStep(dt);
    if (state.modalOpen) break; // a modal popped up (e.g. trader) — pause like the real loop
  }
  world.field.staticDirty = true;
  updateFieldVisuals(tSec, true);
  updateHUD(0, true);
  updateLabels(0.2);
  return { time: state.time, stats: getStats(), modalOpen: state.modalOpen, worker: state.worker ? state.worker.def.id : null, combine: state.combine ? +state.combine.progress.toFixed(2) : null };
}

/* ============================================================
   MAIN LOOP
   ============================================================ */
function loop(now) {
  requestAnimationFrame(loop);
  if (!lastFrame) lastFrame = now;
  const rawDtMs = Math.max(0, now - lastFrame);
  lastFrame = now;
  // Nothing needs to be drawn behind the opaque intro screen → zero GPU/CPU work until the player starts
  if (!state.started) { lastRenderNow = now; return; }
  // Frame-rate cap (60 fps): on 120 Hz ProMotion displays this halves GPU/CPU work → much less heat & battery drain
  if (now - lastRenderNow < (1000 / PERF.maxFps) - 0.6) return;
  lastRenderNow = now;
  const dtReal = Math.min(0.05, rawDtMs / 1000);
  tSec += dtReal;

  // Adaptive quality: if the frame time stays high, lower the internal render resolution (never below 0.7× cap);
  // when frames are fast again, scale back up. Keeps weaker GPUs cool and responsive.
  if (rawDtMs > 0 && rawDtMs < 220) {
    perfGov.ema += (rawDtMs - perfGov.ema) * 0.07;
    if (perfGov.ema > 1000 / 40) { perfGov.lowT += dtReal; perfGov.highT = 0; }
    else if (perfGov.ema < 1000 / 52) { perfGov.highT += dtReal; perfGov.lowT = 0; }
    if (perfGov.lowT > 2.5 && (world.perfScale || 1) > 0.72) {
      perfGov.lowT = 0;
      world.perfScale = Math.max(0.7, (world.perfScale || 1) - 0.15);
      _applyPerfPixelRatio();
    } else if (perfGov.highT > 10 && (world.perfScale || 1) < 1) {
      perfGov.highT = 0;
      world.perfScale = Math.min(1, (world.perfScale || 1) + 0.1);
      _applyPerfPixelRatio();
    }
  }

  let simActive = state.started && !state.modalOpen;
  // Auto Play drives the real controls before the simulation step
  if (state.auto.on) autoUpdate(dtReal, simActive ? dtReal * state.speed : 0, simActive);
  // An auto-handled modal (e.g. trader sale) may have just closed — re-evaluate
  simActive = state.started && !state.modalOpen;
  const dt = simActive ? dtReal * state.speed : 0;

  if (simActive && dt > 0) simulateStep(dt);
  updateCamera(dtReal); // smooth zoom + follow-actor + pan

  // Visuals (always animated; simulation uses sim dt)
  updateLighting();
  updateAmbient(dtReal, tSec);
  // Perf: 784-cluster field rice sway/color update runs at 30 Hz (visually identical, half the work)
  if (lastFieldVisT < 0 || tSec - lastFieldVisT >= 1 / PERF.fieldVisualHz) {
    updateFieldVisuals(tSec, false);
    lastFieldVisT = tSec;
  }
  updateHighlights(dtReal);
  FX.update(simActive ? dtReal * Math.min(1.8, Math.max(1, state.speed * 0.7)) : dtReal);

  // Audio loops sync (keeps engines silent while a modal pauses the game)
  if (simActive) {
    sound.setPump(pump.deployed && pump.engineOn && !pump.tipped);
    sound.setRain(state.weather === 'rain');
    sound.setMist(state.mistActive);
    sound.setRotor(!!(state.worker && state.worker.kind === 'drone'));
  } else {
    sound.setTiller(false); sound.setPump(false); sound.setMist(false); sound.setRain(false); sound.setRotor(false);
    tiller.engineSound = false;
  }
  sound.update(tSec);

  updateHUD(dtReal, false);
  updateLabels(dtReal);
  updateGhRibbon(dtReal);
  // Perf: directional shadow map is rendered on demand at ~10 Hz instead of re-rendering all casters every frame
  if (lastShadowT < 0 || tSec - lastShadowT >= PERF.shadowInterval) {
    renderer.shadowMap.needsUpdate = true;
    lastShadowT = tSec;
  }
  renderer.render(scene, camera);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initGame);
else initGame();
