/* ============================================================
   LÚA MIỀN TÂY — save.js
   Save / load / autosave + intro "continue" button.
   • Storage: localStorage (works on file:// in Chrome/Safari/Edge/Firefox) with an in-memory fallback.
   • Autosave every 8 s while playing, when the tab is hidden and before unload; manual 💾 button too.
   • Transient effects (combine in progress, shuttle cart, workers/drone flight, leaks, passing boat,
     "nhậu" scene) are not stored: on load the game resumes cleanly from the saved field/money/state.
   ============================================================ */
'use strict';

const SAVE_KEY = 'lua-mien-tay-save-v2';
const SAVE_VERSION = 2;
const SAVE_AUTOSAVE_MS = 8000;
let _saveMem = null;

function _saveStorageGet() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* localStorage blocked → fall back to memory */ }
  return _saveMem;
}
function _saveStorageSet(data) {
  _saveMem = data;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch (e) { return false; }
}
function _saveStorageDel() {
  _saveMem = null;
  try { window.localStorage.removeItem(SAVE_KEY); } catch (e) { /* noop */ }
}
function readSave() {
  const d = _saveStorageGet();
  if (!d || d.v !== SAVE_VERSION || !d.state || !d.tiles || !Array.isArray(d.tiles) || d.tiles.length !== field.tiles.length) return null;
  return d;
}
function hasSave() { return !!readSave(); }
function deleteSave() { _saveStorageDel(); refreshContinueButton(); }
function refreshContinueButton() {
  const btn = document.getElementById('btn-continue');
  if (!btn) return;
  const d = readSave();
  if (d && d.state) {
    const ht = HOME_TIERS[d.state.homeTier] || HOME_TIERS[0];
    const when = d.savedAt ? new Date(d.savedAt) : null;
    const tstr = when ? ` · lưu lúc ${pad2(when.getHours())}:${pad2(when.getMinutes())}` : '';
    btn.classList.remove('hidden');
    btn.innerHTML = `📂 Tiếp tục canh tác <small>Ngày ${d.state.day} · ${fmtMoney(d.state.money)} · ${ht.name}${tstr}</small>`;
  } else {
    btn.classList.add('hidden');
    btn.textContent = '';
  }
}

/* ---------------- snapshot builder ---------------- */
function buildSaveData() {
  const S = state;
  const keys = ['time', 'day', 'weather', 'weatherTimer', 'forcedOvercast', 'money', 'diesel', 'selectedVariety', 'fieldVariety',
    'drainOpen', 'firstSowTime', 'lastSowTime', 'pestTimer', 'spreadTimer', 'hadOutbreak', 'outbreakCount', 'sprayJobsDone',
    'harvestsSold', 'soldDry', 'lastSaleDry', 'droneUnlocked', 'droneSowRuns', 'fertRuns', 'tutorialDone', 'pumpedSeconds',
    'harvestCalledOnce', 'ripeNotified', 'dryReadyNotified', 'seasonUpgradePending', 'tiller2Owned', 'storedBags',
    'riceBoatReadyTime', 'riceBoatModalOpened', 'bagPlan', 'drainTile', 'moraleT', 'harvestedKgTotal', 'combineUsed',
    'combineCalls', 'leaksPatched', 'homeTier', 'abnormalTimer', 'lastAbnormal', 'year'];
  const sv = {};
  for (const k of keys) sv[k] = S[k];
  sv.yearHazard = S.yearHazard ? Object.assign({}, S.yearHazard) : null;
  sv.lastDisaster = S.lastDisaster ? Object.assign({}, S.lastDisaster) : null;
  sv.disaster = { active: !!(S.disaster && S.disaster.active), kind: (S.disaster && S.disaster.kind) || null, duration: (S.disaster && S.disaster.duration) || 0 };
  sv.weatherStats = { pumpCost: (S.weatherStats && S.weatherStats.pumpCost) || 0, events: Object.assign({ drought: 0, storm: 0 }, (S.weatherStats && S.weatherStats.events) || {}) };
  sv.seedStock = Object.assign({}, S.seedStock);
  sv.tut = Object.assign({}, S.tut);
  sv.lots = S.lots.map((l) => ({ variety: l.variety, kg: l.kg, qKg: l.qKg, mKg: l.mKg }));
  sv.riceBoat = S.riceBoat ? Object.assign({}, S.riceBoat) : null;
  sv.lostTiles = S.lostTiles.slice();
  sv.plotLots = (S.plotLots || []).map((l) => ({ variety: l.variety, kg: l.kg, qKg: l.qKg, mKg: l.mKg, fromPlots: true }));
  sv.plots = S.plots.map((p) => ({ rented: !!p.rented, worker: !!p.worker, growth: p.growth || 0, ripeT: p.ripeT || 0, cycles: p.cycles || 0, totalKg: p.totalKg || 0, lastVisit: p.lastVisit || 0, boostT: p.boostT || 0 }));
  sv.nhua = { count: S.nhua.count || 0, nextInviteAt: S.nhua.nextInviteAt || 0 };
  sv.rest = { active: !!(S.rest && S.rest.active), t: (S.rest && S.rest.t) || 0 };
  sv.sale = S.sale.active ? {
    active: true, totalBags: S.sale.totalBags, totalKg: S.sale.totalKg, totalValue: S.sale.totalValue,
    delivered: S.sale.delivered, picked: S.sale.picked, deliveredValue: S.sale.deliveredValue, queue: S.sale.queue,
    dry: S.sale.dry, moist: S.sale.moist
  } : { active: false };

  return {
    v: SAVE_VERSION, savedAt: Date.now(), state: sv,
    tiles: field.tiles.map((t) => [
      +t.tilled.toFixed(4), +t.seeded.toFixed(4), +t.waterLevel.toFixed(4), +t.growth.toFixed(3), +t.pestLevel.toFixed(4),
      +t.health.toFixed(2), t.variety || null, +(t.fertLevel || 0).toFixed(4), t.sprouted ? 1 : 0, +(t.sproutT || 0).toFixed(2),
      +(t.grass || 0).toFixed(4), +(t.fallowT || 0).toFixed(2), t.lost ? 1 : 0, +(t.lossPct || 0).toFixed(4)
    ]),
    player: {
      x: player.x, z: player.z, rot: player.rot, mode: player.mode,
      hopper: !!player.hopper, carryingJerrycan: !!player.carryingJerrycan
    },
    tiller: { x: tiller.x, z: tiller.z, rot: tiller.rot },
    tiller2: { x: tiller2.x, z: tiller2.z, rot: tiller2.rot },
    pump: {
      x: pump.x, z: pump.z, rot: pump.rot, deployed: !!pump.deployed, engineOn: !!pump.engineOn,
      fuel: pump.fuel, tipped: !!pump.tipped, tipTimer: pump.tipTimer || 0
    }
  };
}

/* ---------------- restore a snapshot into the live game ---------------- */
function applySaveData(data) {
  if (!data || data.v !== SAVE_VERSION) return false;
  const sv = data.state;
  const S = state;

  // ---- 1) clear transient runtime systems (combine, cart, workers, leaks, passing boat, nhua scene, sale crew)
  if (S.combine) {
    world.models.combine.group.visible = false;
    world.models.combine.parts.auger.visible = false;
    world.labels.combine.setVisible(false);
    S.combine = null;
  }
  S.harvestCart.active = false; S.harvestCart.phase = 'idle'; S.harvestCart.finishing = false; S.harvestCart.carrying = 0;
  if (world.models.harvestCart) world.models.harvestCart.group.visible = false;
  if (world.labels.harvestCart) world.labels.harvestCart.setVisible(false);
  if (S.worker) {
    const w = S.worker;
    if (w.kind === 'walker' && w.model && w.model.group && w.model.group.parent) scene.remove(w.model.group);
    if (w.label) w.label.setVisible(false);
    S.worker = null;
  }
  S.mistActive = false;
  if (sound.ready) sound.setMist(false);
  resetDroneWings();
  world.models.drone.group.visible = false;
  world.models.drone.group.scale.setScalar(1);
  t70pLog.boat.phase = 'idle'; t70pLog.boat.moving = false; t70pLog.op.active = false; t70pLog.op.returning = false; t70pLog.op.arrived = false;
  if (world.models.t70pBoat) world.models.t70pBoat.group.visible = false;
  if (world.models.dronePilot) world.models.dronePilot.group.visible = false;
  for (const leak of S.leaks.slice()) removeLeakVisual(leak);
  S.leaks.length = 0; S.leakTimer = 16;
  const pb = S.passBoat;
  pb.active = false; pb.phase = 'idle'; pb.willInvite = false; pb.nextIn = PASS_BOAT.firstDelay;
  if (world.models.passBoat) world.models.passBoat.group.visible = false;
  if (world.labels.passBoat) world.labels.passBoat.setVisible(false);
  S.nhua.active = false; S.nhua.t = 0;
  if (world.models.nhuaSet) world.models.nhuaSet.group.visible = false;
  if (world.models.restSet) world.models.restSet.group.visible = false;
  S.rest.active = false; S.rest.t = 0;
  // flood season is transient: the flood recedes while loading; plan the next one later
  if (world.models.floodBoat) world.models.floodBoat.group.visible = false;
  if (world.floodPlane) world.floodPlane.visible = false;
  if (world.floodDebris) world.floodDebris.group.visible = false;
  S.flood.active = false; S.flood.t = 0; S.flood.level = 0; S.flood.phase = 'idle';
  S.flood.nextT = FLOOD.firstDelay + 10 + Math.random() * 20;
  S.pumpFeeAcc = 0;
  if (world.models.passBoat) world.models.passBoat.parts.boatman.group.visible = true;

  // Auto Play is always switched off when loading (player resumes in manual control)
  auto.on = false; autoReleaseAll();
  auto.status = 'Auto Play đang tắt'; auto.path = null; auto.tillPlan = null; auto.sowPlan = null;
  auto.tillerGoingHome = false; auto.leakTarget = null; auto.modalWait = 0; auto.stuck = 0;
  const btnAuto = document.getElementById('btn-auto');
  if (btnAuto) {
    btnAuto.classList.remove('on'); btnAuto.setAttribute('aria-pressed', 'false');
    const txt = btnAuto.querySelector('.auto-text'); if (txt) txt.textContent = 'Auto Play';
  }
  // reset sale crew (may be re-created below if a sale was in progress)
  saleCrew.length = 0;
  Object.assign(S.sale, { active: false, finishing: false, done: false, queue: 0, delivered: 0, picked: 0, deliveredValue: 0 });
  for (const p of (world.models.porters || [])) { p.group.visible = false; p.parts.carriedSack.visible = false; }
  if (world.models.player.parts.carriedSack) world.models.player.parts.carriedSack.visible = false;

  // ---- 2) scalar / plain state fields
  const copyKeys = ['time', 'day', 'weatherTimer', 'forcedOvercast', 'money', 'diesel', 'selectedVariety', 'fieldVariety',
    'drainOpen', 'firstSowTime', 'lastSowTime', 'pestTimer', 'spreadTimer', 'hadOutbreak', 'outbreakCount', 'sprayJobsDone',
    'harvestsSold', 'soldDry', 'lastSaleDry', 'droneUnlocked', 'droneSowRuns', 'fertRuns', 'tutorialDone', 'pumpedSeconds',
    'harvestCalledOnce', 'ripeNotified', 'dryReadyNotified', 'seasonUpgradePending', 'tiller2Owned', 'storedBags',
    'riceBoatReadyTime', 'riceBoatModalOpened', 'bagPlan', 'drainTile', 'moraleT', 'harvestedKgTotal', 'combineUsed',
    'combineCalls', 'leaksPatched', 'abnormalTimer', 'lastAbnormal', 'year'];
  for (const k of copyKeys) if (sv[k] !== undefined) S[k] = sv[k];
  S.weatherStats = { pumpCost: (sv.weatherStats && sv.weatherStats.pumpCost) || 0, events: Object.assign({ drought: 0, storm: 0 }, (sv.weatherStats && sv.weatherStats.events) || {}) };
  if (S.abnormalTimer === undefined) S.abnormalTimer = ABNORMAL_WEATHER.firstDelay;
  // crop years & abnormal-disaster state
  const hadYear = sv.year !== undefined;
  if (!hadYear) S.year = 1;
  S.yearHazard = sv.yearHazard ? Object.assign({ kind: sv.yearHazard.kind, warned: !!sv.yearHazard.warned, warnT: sv.yearHazard.warnT || 0, struck: !!sv.yearHazard.struck }) : null;
  S.lastDisaster = sv.lastDisaster ? Object.assign({}, sv.lastDisaster) : null;
  S.disaster = { active: false, kind: null, t: 0, duration: 0 };
  if (sv.disaster && sv.disaster.active && sv.disaster.kind && sv.disaster.kind !== 'flood' && sv.disaster.kind === sv.weather) {
    S.disaster = { active: true, kind: sv.disaster.kind, t: 0, duration: sv.disaster.duration || 36 };
  }
  if (!hadYear) rollYearHazard();
  S.seedStock = Object.assign({ OM18: 0, DTM8: 0, ST25: 0 }, sv.seedStock || {});
  S.tut = Object.assign({ s1: false, s2: false, s3: false, s4: false, s5: false }, sv.tut || {});
  S.lots = (sv.lots || []).map((l) => ({ variety: l.variety, kg: l.kg, qKg: l.qKg, mKg: l.mKg }));
  S.plotLots = (sv.plotLots || []).map((l) => ({ variety: l.variety, kg: l.kg, qKg: l.qKg, mKg: l.mKg, fromPlots: true }));
  S.lostTiles = (sv.lostTiles || []).slice();
  // expansion plots ("mẫu ruộng mới"): rented flags, progress & totals
  if (sv.plots) {
    for (let i = 0; i < S.plots.length; i++) {
      const s = sv.plots[i];
      if (!s) continue;
      S.plots[i].rented = !!s.rented; S.plots[i].worker = s.worker !== undefined ? !!s.worker : !!s.rented;
      S.plots[i].growth = s.growth || 0; S.plots[i].ripeT = s.ripeT || 0;
      S.plots[i].cycles = s.cycles || 0; S.plots[i].totalKg = s.totalKg || 0;
      // visit rule state: last visit time (never in the future) & remaining morale boost
      S.plots[i].lastVisit = s.lastVisit !== undefined ? Math.min(s.lastVisit, S.time) : S.time;
      S.plots[i].boostT = s.boostT || 0;
    }
  }
  if (world.expansionPlots) for (const vp of world.expansionPlots) { const p = S.plots[vp.idx]; vp.group.visible = !!(p && p.rented); }
  if (world.caretakers) for (const ct of world.caretakers) { const p = S.plots[ct.idx]; ct.model.group.visible = !!(p && p.rented && p.worker); }
  S.nhua.count = sv.nhua ? (sv.nhua.count || 0) : 0;
  S.nhua.nextInviteAt = sv.nhua && sv.nhua.nextInviteAt ? sv.nhua.nextInviteAt : 0;
  S.weather = sv.weather || 'sunny';
  S.weatherTimer = sv.weatherTimer || 9;
  setWeather(S.weather, S.weatherTimer, true);
  S.selectedTile = null;
  S.homeTier = Math.max(0, Math.min(HOME_TIERS.length - 1, sv.homeTier || 0));
  setHomeTier(S.homeTier, false);

  // ---- 3) field tiles
  for (let i = 0; i < field.tiles.length; i++) {
    const t = field.tiles[i], a = data.tiles[i];
    if (!a) continue;
    t.tilled = a[0]; t.seeded = a[1]; t.waterLevel = a[2]; t.growth = a[3]; t.pestLevel = a[4]; t.health = a[5];
    t.variety = a[6] || null; t.fertLevel = a[7] || 0; t.sprouted = !!a[8]; t.sproutT = a[9] || 0;
    t.grass = a[10] || 0; t.fallowT = a[11] || 0; t.lost = !!a[12];
    t.lossPct = a[13] || 0;
  }
  world.field.staticDirty = true;
  // if the save was made during a drought / storm, re-arm the event summary snapshot from the restored field
  S._weatherEvent = isAbnormalWeather(S.weather) ? { kind: S.weather, pump0: (S.weatherStats && S.weatherStats.pumpCost) || 0, loss0: _avgCropLossPct(), disaster: !!(S.disaster && S.disaster.active) } : null;

  // ---- 4) machines (tiller, 2nd tiller, D12 pump)
  const st = data.tiller;
  if (st) { tiller.x = st.x; tiller.z = st.z; tiller.y = groundHeight(tiller.x, tiller.z); tiller.rot = st.rot; }
  cancelTillerReturnHome();
  tiller.mounted = false; tiller.moving = false; tiller.tilling = false; tiller.autoTarget = null; tiller.engineSound = false;
  sound.setTiller(false);
  world.models.tiller.group.position.set(tiller.x, tiller.y + ((player.mode === 'tiller') ? 0 : 0), tiller.z);
  world.models.tiller.group.rotation.set(0, tiller.rot, 0);

  tiller2.owned = !!S.tiller2Owned; tiller2.moving = false; tiller2.tilling = false;
  if (data.tiller2) { tiller2.x = data.tiller2.x; tiller2.z = data.tiller2.z; tiller2.rot = data.tiller2.rot; }
  else { tiller2.x = tiller2.homeX; tiller2.z = tiller2.homeZ; tiller2.rot = 0.25; }
  tiller2.y = groundHeight(tiller2.x, tiller2.z);
  if (world.models.tiller2) {
    const g2 = world.models.tiller2.group;
    g2.visible = tiller2.owned; g2.scale.setScalar(1);
    g2.position.set(tiller2.x, tiller2.y, tiller2.z); g2.rotation.set(0, tiller2.rot, 0);
  }
  world.tiller2Anim = null;

  const sp = data.pump;
  if (sp) {
    pump.x = sp.x; pump.z = sp.z; pump.y = groundHeight(pump.x, pump.z); pump.rot = sp.rot;
    pump.deployed = !!sp.deployed; pump.engineOn = !!sp.engineOn; pump.fuel = sp.fuel;
    pump.tipped = !!sp.tipped; pump.tipTimer = sp.tipTimer || 0; pump.balance = 0;
    if (pump.tipped) pump.engineOn = false;
    if (pump.deployed) rebuildPumpHoses(); else clearPumpHoses();
    syncPumpSound();
  }
  world.models.pump.group.position.set(pump.x, pump.y, pump.z);
  world.models.pump.group.rotation.set(0, pump.rot, 0);

  // ---- 5) farmer back on foot
  const sp2 = data.player || {};
  cancelAutoPath(); hideDestMarker();
  player.mode = 'foot'; player.moving = false; player.autoPath = null; player.pendingInteract = null;
  player.hopper = !!sp2.hopper; player.carryingJerrycan = !!sp2.carryingJerrycan;
  // if the save was made while riding a machine, step off beside it instead
  if (sp2.mode === 'tiller') {
    const spot = _pickDismountSpot(tiller.x, tiller.z, tiller.rot, canWalkFoot, 0.95);
    player.x = spot.x; player.z = spot.z; player.rot = tiller.rot;
  } else if (sp2.mode === 'pump') {
    const spot = _pickDismountSpot(pump.x, pump.z, pump.rot, canWalkFoot, 1.05);
    player.x = spot.x; player.z = spot.z; player.rot = pump.rot;
  } else {
    player.x = sp2.x; player.z = sp2.z; player.rot = sp2.rot;
  }
  player.x = clamp(player.x, NAV.minX + 0.3, NAV.maxX - 0.3);
  player.z = clamp(player.z, NAV.minZ + 0.3, NAV.maxZ - 0.3);
  player.y = groundHeight(player.x, player.z);
  const pm = world.models.player;
  pm.group.visible = true;
  syncPlayerModel();
  pm.group.position.set(player.x, player.y, player.z);
  pm.group.rotation.y = player.rot;
  animateFarmer(pm, 0, 0, 0);
  world.labels.balance.setVisible(false);
  world.labels.tiller.setVisible(false);
  world.labels.pump.setVisible(false);
  world.labels.worker.setVisible(false);
  world.labels.jerry.setVisible(false);
  world.labels.pest.setVisible(false);
  world.models.jerryRing.visible = false;

  // restore "nằm nghỉ dưỡng sức ở nhà" if the save was made during the post-nhậu rest day
  S.rest.active = false; S.rest.t = 0; S.rest.x = REST.spotX; S.rest.z = REST.spotZ;
  if (sv.rest && sv.rest.active && (sv.rest.t || 0) < REST.duration) {
    S.rest.active = true; S.rest.t = sv.rest.t || 0; S.rest.x = REST.spotX; S.rest.z = REST.spotZ;
    player.x = S.rest.x; player.z = S.rest.z; player.y = groundHeight(player.x, player.z); player.moving = false;
    _showRestScene();
  }

  // ---- 6) rice boat, eroded drain holes, sack block & an interrupted sale
  S.riceBoat = sv.riceBoat ? Object.assign({}, sv.riceBoat) : null;
  if (world.drainHoles) {
    for (const h of world.drainHoles) {
      const lt = field.tiles[h.idx];
      h.group.visible = !!(lt && lt.lost);
      h.flow.visible = !!(lt && lt.lost && S.drainOpen);
      h.acc = 0; h.acc2 = 0;
    }
  }
  // the combine (if any) was cancelled → the harvest already in lots is packed as-is
  if (!state.combine) { S.storedBags = currentStoredBags(); if (S.bagPlan <= 0 || S.bagPlan < S.storedBags) S.bagPlan = S.storedBags; }
  if (sv.sale && sv.sale.active && S.lots.length && S.riceBoat && S.riceBoat.phase === 'docked') {
    // resume a sale that was in progress: restore counters and respawn the porter crew + farmer carrier at the block
    Object.assign(S.sale, {
      active: true, finishing: false, done: false, totalBags: sv.sale.totalBags, totalKg: sv.sale.totalKg,
      totalValue: sv.sale.totalValue, delivered: sv.sale.delivered, picked: sv.sale.picked,
      deliveredValue: sv.sale.deliveredValue, queue: sv.sale.queue, dry: sv.sale.dry, moist: sv.sale.moist
    });
    player.hopper = false; syncPlayerModel();
    _initSaleCrew();
    setRiceSacksVisible(Math.max(0, S.sale.totalBags - S.sale.picked));
  } else {
    Object.assign(S.sale, { active: false, finishing: false, done: false });
    syncRiceSacks();
  }
  if (S.riceBoat && S.riceBoat.phase === 'docked') S.riceBoatModalOpened = true;
  updateRiceBoat(0.016);
  if (S.lots.length && !S.sale.active && (!S.riceBoat || S.riceBoat.phase === 'idle')) scheduleRiceBoat();

  // ---- 7) refresh HUD / labels / visuals
  ui.lastMoney = -1; ui.lastDiesel = -1; ui.lastContextKey = ''; ui.lastFieldKey = ''; ui.lastSeedKey = ''; ui.lastTileKey = ''; ui.lastTutKey = '';
  updateHUD(0, true);
  updateContextUI(true);
  updateFieldVisuals(tSec, true);
  updateLabels(0.2);
  updateLighting();
  return true;
}

/* ---------------- save / continue ---------------- */
function saveGame(silent = false) {
  if (!state.started) {
    if (!silent) toast('Chưa bắt đầu canh tác — chưa có gì để lưu!', 'info', 2200);
    return false;
  }
  const data = buildSaveData();
  const ok = _saveStorageSet(data);
  refreshContinueButton();
  if (!silent) {
    const ht = HOME_TIERS[data.state.homeTier] || HOME_TIERS[0];
    toast(ok
      ? `💾 Đã lưu tiến trình: <b>Ngày ${data.state.day}</b> · ${fmtMoney(data.state.money)} · ${ht.name}. (Tự động lưu mỗi ${SAVE_AUTOSAVE_MS / 1000} giây)`
      : '⚠️ Trình duyệt không cho phép lưu cục bộ (localStorage bị chặn) — tiến trình chỉ được giữ tạm trong phiên này.',
      ok ? 'success' : 'warning', 3200);
  }
  return ok;
}
function continueGame() {
  const data = readSave();
  if (!data) {
    if (state.started) toast('Không tìm thấy bản lưu!', 'warning', 2200);
    refreshContinueButton();
    return false;
  }
  // read the data BEFORE startGame() (starting a new game clears the old save)
  if (!state.started) startGame();
  else if (state.modalOpen) closeModal();
  const ok = applySaveData(data);
  if (ok) {
    toast(`📂 Đã tải bản lưu: <b>Ngày ${state.day}</b> · ${fmtMoney(state.money)} · ${(HOME_TIERS[state.homeTier] || HOME_TIERS[0]).name}. Chúc bác vụ mùa bội thu!`, 'success', 3600);
    _saveStorageSet(buildSaveData());     // write back right away (startGame had cleared it)
    refreshContinueButton();
  }
  return ok;
}
/* ---------------- export / import a save file (.json) — works even if localStorage is blocked/cleared ---------------- */
function exportSaveFile() {
  if (!state.started) { toast('Chưa bắt đầu canh tác — chưa có gì để xuất!', 'info', 2200); return false; }
  const data = buildSaveData();
  try {
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lua-mien-tay_ngay${data.state.day}_${Math.round(data.state.money)}d.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (e) { /* noop */ } a.remove(); }, 500);
  } catch (e) { /* download unavailable → ignore */ }
  refreshContinueButton();
  toast('⬇️ Đã xuất file lưu (.json). Cất file để chơi tiếp trên máy khác, hoặc dùng “Mở file lưu” ở màn hình đầu để nạp lại.', 'success', 4200);
  return true;
}
function importSaveData(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch (e) { toast('File lưu không hợp lệ (không đọc được JSON).', 'warning', 3000); return false; }
  }
  if (!data || data.v !== SAVE_VERSION || !data.state || !Array.isArray(data.tiles) || data.tiles.length !== field.tiles.length) {
    toast('File lưu không hợp lệ hoặc sai phiên bản game.', 'warning', 3000);
    return false;
  }
  if (!state.started) startGame();
  else if (state.modalOpen) closeModal();
  const ok = applySaveData(data);
  if (ok) {
    _saveStorageSet(data);
    refreshContinueButton();
    toast(`📂 Đã nhập bản lưu: <b>Ngày ${state.day}</b> · ${fmtMoney(state.money)} · ${(HOME_TIERS[state.homeTier] || HOME_TIERS[0]).name}.`, 'success', 3400);
  }
  return ok;
}

/* Open the hidden .json file picker from anywhere (intro button, help modal, or the in-game 📂 button).
   The picked file is read and applied immediately by importSaveData() — even mid-game. */
function triggerImportSaveJson() {
  const input = document.getElementById('save-file-input');
  if (!input) { toast('Không tìm thấy hộp chọn file lưu!', 'warning', 2400); return false; }
  input.value = '';
  input.click();
  return true;
}
function initSaveSystem() {
  refreshContinueButton();
  const btnSave = document.getElementById('btn-save');
  if (btnSave) btnSave.addEventListener('click', () => { sound.playClick(); saveGame(false); btnSave.blur(); });
  const btnLoadJson = document.getElementById('btn-load-json');
  if (btnLoadJson) btnLoadJson.addEventListener('click', () => { sound.playClick(); triggerImportSaveJson(); btnLoadJson.blur(); });
  const btnCont = document.getElementById('btn-continue');
  if (btnCont) btnCont.addEventListener('click', () => { sound.playClick(); sound.resume(); continueGame(); btnCont.blur(); });
  const btnImport = document.getElementById('btn-import');
  const fileInput = document.getElementById('save-file-input');
  if (fileInput) {
    // any button that opens the JSON picker (intro "Mở file lưu" + in-game 📂 + help modal)
    const openAny = () => { sound.playClick(); triggerImportSaveJson(); };
    if (btnImport) btnImport.addEventListener('click', openAny);
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => { importSaveData(String(reader.result || '')); fileInput.value = ''; };
      reader.onerror = () => { toast('Không đọc được file lưu.', 'warning', 2600); fileInput.value = ''; };
      reader.readAsText(f);
    });
  }
  window.addEventListener('beforeunload', () => { if (state.started) saveGame(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.started) saveGame(true); });
  // autosave while playing (skipped while a modal pauses the game)
  setInterval(() => { if (state.started && !state.modalOpen) saveGame(true); }, SAVE_AUTOSAVE_MS);
}
