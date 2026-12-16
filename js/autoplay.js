/* ============================================================
   LÚA MIỀN TÂY — autoplay.js
   Auto Play controller: drives the real gameplay systems end-to-end
   (tiller → sowing → pump hauling & irrigation → sprayer hiring →
   leak patching → draining → combine → trader sale → next crop).
   Toggle with the 🤖 button or key P at any time.
   ============================================================ */
'use strict';

const auto = state.auto;
const AUTO_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'];
/* Keep this much cash after any discretionary purchase (2nd tiller, plot rent, drone services) so the
   mandatory nhậu/rest downtime can never leave Auto Play unable to afford seeds, fuel or the 250k combine fee. */
const AUTO_CASH_FLOOR = 3000000;

/* ---------------- key & status helpers ---------------- */
function autoReleaseAll() {
  for (let i = 0; i < AUTO_KEYS.length; i++) keyState[AUTO_KEYS[i]] = false;
}
function autoSetStatus(txt) { if (auto.status !== txt) auto.status = txt; }

/* ---------------- toggle Auto Play ---------------- */
function setAutoPlay(on) {
  on = !!on;
  if (on === auto.on) return;
  if (on && !state.started) return;
  auto.on = on;
  autoReleaseAll();
  if (auto.on) {
    auto.prevSpeed = state.speed;
    if (state.speed < 4) setSpeed(4);
    auto.path = null; auto.tillPlan = null; auto.sowPlan = null; auto.tillUsePath = false; auto.tillerGoingHome = false;
    auto.leakTarget = null; auto.modalWait = 0; auto.stuck = 0; auto.lastActorName = ''; auto.lastHadMoveKey = false;
    auto.visitIdx = null;
    auto.cycles = state.harvestsSold;
    autoSetStatus('Khởi động Auto Play...');
    sound.init();
    toast('🤖 Đã bật <b>Auto Play</b>! Máy tự cày xới → sạ lúa → bơm nước → trị sâu bệnh → gặt &amp; bán lúa (tự lặp vụ mới). Nhấn <b>P</b> để tắt.', 'info', 5600, true);
  } else {
    if (player.mode === 'foot') { player.autoPath = null; player.pathIndex = 0; player.pendingInteract = null; hideDestMarker(); }
    auto.path = null; auto.tillPlan = null; auto.sowPlan = null; auto.leakTarget = null; auto.tillUsePath = false; auto.modalWait = 0; auto.stuck = 0; auto.tillerGoingHome = false; auto.visitIdx = null;
    autoSetStatus('Auto Play đang tắt');
    if (auto.prevSpeed && state.speed === 4) setSpeed(auto.prevSpeed);
    toast('Đã tắt Auto Play — bạn có thể tự điều khiển.', 'info', 2600, true);
  }
  const btn = document.getElementById('btn-auto');
  if (btn) {
    btn.classList.toggle('on', auto.on);
    btn.setAttribute('aria-pressed', auto.on ? 'true' : 'false');
    const txt = btn.querySelector('.auto-text');
    if (txt) txt.textContent = auto.on ? 'Auto ON' : 'Auto Play';
  }
  ui.lastContextKey = '';
  updateHUD(0, true);
}
function autoToggle() { setAutoPlay(!auto.on); }

/* ============================================================
   MOVEMENT PRIMITIVES (WASD keys + exact finishing nudge)
   ============================================================ */
function autoActorCfg(kind) {
  if (kind === 'pump') return { speed: pump.speed, tol: 0.13, walkFn: canWalkPump, margin: 0.27, name: 'pump' };
  if (kind === 'tiller') return { speed: tiller.speed, tol: 0.15, walkFn: canWalkTiller, margin: 0.24, name: 'tiller' };
  return { speed: player.hopper ? 2.65 : player.speed, tol: 0.11, walkFn: canWalkFoot, margin: 0.26, name: 'foot' };
}
/* Short final tap using the same collision rules — avoids frame-rate overshoot at 4x */
function autoNudge(actor, dx, dz, kind, cfg) {
  const ox = actor.x, oz = actor.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.0001) return 0;
  actor.rot = Math.atan2(dx, dz);
  tryMoveActor(actor, dx, dz, cfg.walkFn, cfg.margin);
  const moved = Math.hypot(actor.x - ox, actor.z - oz);
  if (moved > 0.0004) {
    if (kind === 'tiller') {
      // Mirror the tiller's own tilling + fuel burn for the nudged distance
      const eq = moved / tiller.speed;
      const fx = tiller.x + Math.sin(tiller.rot) * 0.38, fz = tiller.z + Math.cos(tiller.rot) * 0.38;
      const blocked = !!(state.sale && state.sale.active);   // sequential rule: no ploughing during a sale
      for (const t of field.tiles) {
        if (t.tilled >= 1 || t.lost) continue;
        if (Math.hypot(t.x - fx, t.z - fz) < 1.18) {
          if (blocked || t.seeded > 0.03 || t.waterLevel < TILL_MIN_WATER) continue;   // wet soil only, no crop tiles
          t.tilled = Math.min(1, t.tilled + eq * 2.1);
          world.field.staticDirty = true;
        }
      }
      state.diesel = Math.max(0, state.diesel - 0.24 * eq);
      tiller.walkPhase = (tiller.walkPhase || 0) + moved * 5.2;
    } else if (kind === 'pump') {
      pump.walkPhase = (pump.walkPhase || 0) + moved * 5.6;
    } else {
      player.walkPhase = (player.walkPhase || 0) + moved * 3.5;
    }
  }
  return moved;
}
/* Steer actor toward (tx,tz) with keys; returns true when within tolerance. */
function autoDriveStep(actor, tx, tz, kind, dt) {
  const cfg = autoActorCfg(kind);
  const dx = tx - actor.x, dz = tz - actor.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= cfg.tol) { autoReleaseAll(); return true; }
  // While hauling the pump cart, pause & let the balance gauge settle before it tips
  if (kind === 'pump' && Math.abs(pump.balance) > 0.46) { autoReleaseAll(); return false; }
  const stepCap = cfg.speed * Math.max(dt, 1 / 120);
  if (dist <= stepCap * 1.08) {
    autoNudge(actor, dx, dz, kind, cfg);
    autoReleaseAll();
    return Math.hypot(tx - actor.x, tz - actor.z) <= Math.max(cfg.tol, 0.08);
  }
  autoReleaseAll();
  let anyKey = false;
  if (kind === 'pump') {
    // Single axis at a time so the heavy cart stays centred on the 1-tile bund
    if (Math.abs(dx) >= Math.abs(dz)) {
      if (Math.abs(dx) > 0.02) { keyState[dx > 0 ? 'KeyS' : 'KeyW'] = true; anyKey = true; }
    } else if (Math.abs(dz) > 0.02) {
      keyState[dz > 0 ? 'KeyA' : 'KeyD'] = true; anyKey = true;
    }
  } else {
    // Axis dead-zone: prevents tiny cross-axis errors from steering diagonally into the paddy bund while
    // approaching an edge lane start. IMPORTANT: the dead-zone is capped relative to this frame's step
    // (stepCap × 0.7), so at high refresh rates (small dt) it can never swallow BOTH axes while the
    // remaining distance is still larger than the nudge threshold — otherwise the actor would press no
    // key at all and freeze (this was the real-loop Auto Play stall at 60–144 Hz).
    const dead = Math.max(0.03, Math.min(cfg.tol * 1.3, stepCap * 0.7));
    if (dx > dead) { keyState['KeyS'] = true; anyKey = true; } else if (dx < -dead) { keyState['KeyW'] = true; anyKey = true; }
    if (dz > dead) { keyState['KeyA'] = true; anyKey = true; } else if (dz < -dead) { keyState['KeyD'] = true; anyKey = true; }
  }
  // Safety net: if the remaining offset is too small for any key to fire, finish it with a direct nudge
  // (same collision/tilling/fuel rules) so Auto Play can never stall at any frame rate.
  if (!anyKey) {
    const lim = Math.max(stepCap, 0.08);
    autoNudge(actor, clamp(dx, -lim, lim), clamp(dz, -lim, lim), kind, cfg);
    return Math.hypot(tx - actor.x, tz - actor.z) <= Math.max(cfg.tol, 0.08);
  }
  return false;
}
function autoStartPath(actor, goalTile, walkFn, kind) {
  const pt = worldToTile(clamp(actor.x, NAV.minX + 0.1, NAV.maxX - 0.1), clamp(actor.z, NAV.minZ + 0.1, NAV.maxZ - 0.1));
  const tiles = findPath(pt.gx, pt.gz, goalTile.gx, goalTile.gz, walkFn);
  if (!tiles) return false;
  auto.path = { tiles, idx: 0, kind, goalTile };
  return true;
}
function autoFollowPath(actor, kind, dt) {
  const path = auto.path;
  if (!path) return 'nopath';
  const cfg = autoActorCfg(kind);
  while (path.idx < path.tiles.length) {
    const p = path.tiles[path.idx];
    const tx = tileX(p.gx), tz = tileZ(p.gz);
    if (Math.hypot(tx - actor.x, tz - actor.z) <= cfg.tol) { path.idx++; continue; }
    autoDriveStep(actor, tx, tz, kind, dt);
    return 'moving';
  }
  autoReleaseAll();
  return 'arrived';
}
function autoHandleStuck() {
  // keys were held but the actor didn't move — drop the cached path and let the task replan
  auto.path = null;
  if (player.mode === 'foot' && player.autoPath) { player.autoPath = null; player.pendingInteract = null; hideDestMarker(); }
  if (player.mode === 'pump' && auto.sowPlan) { /* noop */ }
  autoReleaseAll();
}

/* ============================================================
   PURCHASES / VARIETY SELECTION
   ============================================================ */
function autoPickVariety() {
  if (state.harvestsSold === 0 && !state.droneUnlocked) return 'OM18';
  if (state.droneUnlocked && state.money >= 1600000) return 'ST25';   // premium export rice once drone is available
  if (state.money >= 1200000) return 'DTM8';
  return 'OM18';
}
function autoEnsureSeed(variety, minUnits) {
  if ((state.seedStock[variety] || 0) >= minUnits) return true;
  const v = VARIETIES[variety];
  if (!v || !canBuyOnCredit(v.price)) return false;
  buySeed(variety);   // adds bag + opens/refreshes shop modal (may go into credit/debt after a disaster)
  if (state.modalOpen) closeModal();
  return (state.seedStock[variety] || 0) >= minUnits;
}
function autoEnsureSelected(variety) {
  if (state.selectedVariety === variety) return true;
  if ((state.seedStock[variety] || 0) < 1) return false;
  selectVariety(variety);
  if (state.modalOpen) closeModal();
  return state.selectedVariety === variety;
}

/* ============================================================
   FIELD PLANS
   ============================================================ */
function autoBuildTillPlan(passes = 0) {
  const lanes = [];
  for (let pz = 0; pz < PADDY_N; pz++) {
    let need = false;
    for (let px = 0; px < PADDY_N; px++) {
      if (field.tiles[px * PADDY_N + pz].tilled < 0.92) { need = true; break; }
    }
    if (need) lanes.push({ pz, dir: lanes.length % 2 === 0 ? 1 : -1 });
  }
  return { lanes, laneIdx: 0, stage: 'travel', passes };
}
function autoBuildSowPlan() {
  // Serpentine two-sweep coverage: even rows forward/back, then odd rows from the nearest end.
  // Ordering keeps walking distance short; every tile lands around 55–88% density.
  const passes = [];
  const even = [0, 2, 4, 6, 8, 10, 12];
  even.forEach((pz, i) => passes.push({ pz, dir: i % 2 === 0 ? 1 : -1, stage: 'toStart' }));
  const odd = [13, 11, 9, 7, 5, 3, 1];
  odd.forEach((pz, i) => passes.push({ pz, dir: i % 2 === 0 ? -1 : 1, stage: 'toStart' }));
  return { passes, idx: 0 };
}

/* Keep the seedbed moist but not flooded while sowing: drain above 0.27, close the sluice below 0.16 */
function autoPrepDry(s) {
  if (state.combine) return;
  if (!state.drainOpen && s.water > 0.27) toggleDrain();
  else if (state.drainOpen && s.water < 0.16) toggleDrain();
}
/* Dry-soil rule: if any crop-free tile still needs ploughing and the paddy has dried out below the resume level,
   the pump must soak the field again before tilling can continue. */
const AUTO_TILL_RESUME_WATER = TILL_MIN_WATER + 0.03;
function autoFieldTooDryToTill(s) {
  let need = false;
  for (const t of field.tiles) if (t.tilled < 0.8 && t.seeded <= 0.03) { need = true; break; }
  if (!need) return false;
  // While the pump is running, let autoDoSoak keep filling up to TILL_SOAK_STOP and switch the engine off first
  if (pump.engineOn) return true;
  // Otherwise resume tilling only once the field is safely above the dry-soil threshold
  return s.water < AUTO_TILL_RESUME_WATER;
}
/* Soak the dry paddy with the D12 pump right at the field edge ("gốc ruộng") until it is wet enough to plough */
function autoDoSoak(s, dt) {
  if (pump.tipped) { autoReleaseAll(); autoSetStatus(`Xe máy dầu đang phục hồi (${Math.max(5, Math.ceil(pump.tipTimer / 5) * 5)}s)...`); return; }
  if (!pump.deployed) { autoDeployPump(dt); return; }
  if (state.drainOpen) toggleDrain();               // keep the water in the paddy
  const low = s.water < TILL_SOAK_MIN;              // needs more water
  const full = s.water >= TILL_SOAK_STOP;           // soaked enough for a full tilling pass
  if (pump.engineOn && full) { autoSetPumpEngine(false); autoSetStatus('Đã tưới ẩm ruộng — chuẩn bị xới đất...'); return; }
  if (low && !pump.engineOn) {
    if (pump.fuel <= 0.6) { autoFetchFuel(); return; }
    autoSetPumpEngine(true);
    if (pump.engineOn) autoSetStatus('Đang bơm nước vào ruộng khô trước khi xới...');
    return;
  }
  autoReleaseAll();
  if (pump.engineOn) autoSetStatus('Đang bơm nước vào ruộng khô trước khi xới...');
  else autoSetStatus('Đang tưới ẩm ruộng trước khi xới...');
}

/* ============================================================
   TASK: TILL (drive the rotary tiller)
   ============================================================ */
function autoDoTill(s, dt) {
  // Tilling needs wet soil: keep the sluice closed during ploughing (never drain the field mid-till)
  if (state.drainOpen) toggleDrain();
  // Keep the tiller's diesel reserve topped up so long Auto Play sessions never stall mid-lane (credit allowed in debt)
  if (state.diesel < 6 && canBuyOnCredit(100000)) {
    buyFuel();
    if (state.modalOpen) closeModal();
  }
  if (player.mode !== 'tiller') {
    if (player.mode === 'pump') { dismountPump(); return; }
    if (player.autoPath) { autoSetStatus('Đang đi tới máy xới tay...'); return; }
    const dTiller = Math.hypot(player.x - tiller.x, player.z - tiller.z);
    if (dTiller <= 1.7) {
      autoReleaseAll();
      boardTiller();
      auto.path = null; auto.tillPlan = null; auto.tillUsePath = false; auto.tillerGoingHome = false;
      return;
    }
    const goal = nearestWalkableTile(tiller.x, tiller.z, canWalkFoot, 3);
    if (goal) walkToTile(goal.gx, goal.gz, null);
    autoSetStatus('Đang đi tới máy xới tay...');
    return;
  }
  // Tilling finished for this pass → ride the tiller back to the shed (kho), then dismount there
  if (auto.tillerGoingHome) {
    const res = autoTillerDriveHome(dt);
    if (res === 'arrived') {
      autoReleaseAll();
      auto.tillerGoingHome = false;
      auto.tillPlan = null; auto.path = null;
      dismountTiller();          // player steps off beside the shed; the tiller is parked at the kho
      autoSetStatus('Đã cày xong — máy xới về kho! Chuẩn bị sạ lúa...');
    }
    return;
  }
  if (!auto.tillPlan) auto.tillPlan = autoBuildTillPlan(0);
  const plan = auto.tillPlan;
  if (plan.lanes.length === 0) {
    autoReleaseAll();
    auto.tillerGoingHome = true; auto.path = null;
    return;
  }
  if (plan.laneIdx >= plan.lanes.length) {
    autoReleaseAll();
    const stillBad = field.tiles.some((t) => t.tilled < 0.88);
    if (stillBad && plan.passes < 2) { auto.tillPlan = autoBuildTillPlan(plan.passes + 1); auto.path = null; return; }
    auto.tillerGoingHome = true; auto.path = null;
    return;
  }
  const lane = plan.lanes[plan.laneIdx];
  // With the 2nd tiller working the mirrored lane in parallel, lanes can already be done → skip ahead
  let laneDone = true;
  for (let px = 0; px < PADDY_N; px++) {
    if (field.tiles[px * PADDY_N + lane.pz].tilled < 0.92) { laneDone = false; break; }
  }
  if (laneDone) {
    plan.laneIdx++; plan.stage = 'travel'; auto.path = null; autoReleaseAll();
    // If every remaining lane is already tilled, the end-of-plan check runs on the next tick
    return;
  }
  const z = tileZ(LAYOUT.paddy.z0 + lane.pz);
  const xStart = lane.dir > 0 ? -9.62 : 10.62;
  const xEnd = lane.dir > 0 ? 10.62 : -9.62;
  autoSetStatus(`Đang cày đất (${plan.laneIdx + 1}/${plan.lanes.length})...`);
  if (plan.stage === 'travel') {
    const pt = worldToTile(tiller.x, tiller.z);
    if (isPaddy(pt.gx, pt.gz)) {
      // Already inside the paddy — steer straight to the lane start
      auto.path = null;
      if (autoDriveStep(tiller, xStart, z, 'tiller', dt)) plan.stage = 'lane';
      return;
    }
    if (!auto.path || auto.path.kind !== 'tiller') {
      const startTile = { gx: lane.dir > 0 ? LAYOUT.paddy.x0 : LAYOUT.paddy.x1, gz: LAYOUT.paddy.z0 + lane.pz };
      if (!autoStartPath(tiller, startTile, canWalkTiller, 'tiller')) return;
    }
    const res = autoFollowPath(tiller, 'tiller', dt);
    if (res === 'arrived') auto.path = null; // next tick: direct steering to exact lane start
    return;
  }
  if (autoDriveStep(tiller, xEnd, z, 'tiller', dt)) {
    plan.laneIdx++; plan.stage = 'travel'; auto.path = null;
  }
}

/* Drive the ridden tiller from the field back to its parking spot beside the shed (kho) with the real controls */
function autoTillerDriveHome(dt) {
  const homeDist = () => Math.hypot(tiller.x - tiller.homeX, tiller.z - tiller.homeZ);
  if (homeDist() < 0.35 && (!auto.path || auto.path.kind !== 'tillerHome')) {
    autoReleaseAll();
    return 'arrived';
  }
  autoSetStatus('Cày xong! Máy xới chạy về kho...');
  if (!auto.path || auto.path.kind !== 'tillerHome') {
    auto.path = null;
    const goalTile = worldToTile(tiller.homeX, tiller.homeZ);
    if (!autoStartPath(tiller, goalTile, canWalkTiller, 'tillerHome')) {
      // No route found (should not happen on the farmyard) — fall back to parking via the tiller's own self-drive
      autoReleaseAll();
      return 'arrived';
    }
  }
  const res = autoFollowPath(tiller, 'tiller', dt);
  if (res === 'arrived') {
    autoReleaseAll();
    // Final collision-checked nudge onto the exact parking spot beside the shed
    const dx = tiller.homeX - tiller.x, dz = tiller.homeZ - tiller.z;
    if (Math.hypot(dx, dz) > 0.1) {
      autoNudge(tiller, dx, dz, 'tiller', autoActorCfg('tiller'));
      if (Math.hypot(tiller.homeX - tiller.x, tiller.homeZ - tiller.z) > 0.14) {
        auto.path = null;       // nudge was blocked → re-plan next tick
        return 'moving';
      }
    }
    auto.path = null;
    return 'arrived';
  }
  return 'moving';
}

/* ============================================================
   TASK: SOW (carry seed sack, hold Space, walk serpentine lanes)
   ============================================================ */
function autoDoSow(s, dt) {
  autoPrepDry(s);
  // T70P sowing drone in flight: wait for it to finish its 10-second grid pass
  if (state.worker && state.worker.kind === 'drone' && state.worker.mode === 'sow') {
    autoReleaseAll();
    autoSetStatus('Máy bay T70P đang gieo sạ...');
    return;
  }
  if (player.mode !== 'foot') {
    if (player.mode === 'tiller') dismountTiller(); else if (player.mode === 'pump') dismountPump();
    return;
  }
  if (!auto.sowPlan) {
    const vName = autoPickVariety();
    // Once unlocked, hire the T70P drone to sow the whole field in 10 seconds (much faster than walking passes)
    if (state.droneUnlocked && !state.worker && !state.combine && state.money >= DRONE.services.sow.fee + 150000 && state.money - DRONE.services.sow.fee >= AUTO_CASH_FLOOR) {
      if (autoEnsureSeed(vName, DRONE.services.sow.seedUnits) && autoEnsureSelected(vName)) {
        const r = startDroneService('sow', { variety: vName });
        if (r.ok) { autoSetStatus('Đã thuê Máy bay T70P gieo sạ...'); return; }
      }
    }
    // Manual sowing fallback (first crop before the drone is unlocked, or if funds are short)
    if (!autoEnsureSeed(vName, 340)) { autoSetStatus(`Thiếu tiền mua giống ${vName}...`); return; }
    if (!autoEnsureSelected(vName)) { autoSetStatus('Chưa chọn được giống...'); return; }
    auto.sowPlan = autoBuildSowPlan();
    if (!player.hopper) toggleHopper();
    return;
  }
  // Mandatory nhậu + rest puts the seed sack down: pick it back up before resuming the sow plan
  if (!player.hopper) { toggleHopper(); return; }
  const plan = auto.sowPlan;
  if (plan.idx >= plan.passes.length) {
    autoReleaseAll();
    if (player.hopper) toggleHopper();
    auto.sowPlan = null;
    autoSetStatus('Sạ xong! Chuẩn bị kéo máy dầu bơm nước...');
    return;
  }
  const pass = plan.passes[plan.idx];
  // If the farmer was called away mid-lane (nhậu/rest), restart this lane cleanly from its start tile via pathfinding
  if (pass.stage !== 'toStart') {
    const ptNow = worldToTile(player.x, player.z);
    if (!isPaddy(ptNow.gx, ptNow.gz)) { pass.stage = 'toStart'; autoReleaseAll(); return; }
  }
  const z = tileZ(LAYOUT.paddy.z0 + pass.pz);
  const xStart = pass.dir > 0 ? -9.62 : 10.62;
  const xEnd = pass.dir > 0 ? 10.62 : -9.62;
  autoSetStatus(`Đang sạ lúa (${plan.idx + 1}/${plan.passes.length})...`);
  if (pass.stage === 'toStart') {
    if (Math.hypot(player.x - xStart, player.z - z) <= 0.26) { pass.stage = 'sowing'; return; }
    const pt = worldToTile(player.x, player.z);
    if (isPaddy(pt.gx, pt.gz)) {
      // Inside the paddy: direct WASD steering across open field
      auto.path = null;
      if (autoDriveStep(player, xStart, z, 'foot', dt)) pass.stage = 'sowing';
      return;
    }
    if (!player.autoPath) {
      const startTile = { gx: pass.dir > 0 ? LAYOUT.paddy.x0 : LAYOUT.paddy.x1, gz: LAYOUT.paddy.z0 + pass.pz };
      if (!autoStartPath(player, startTile, canWalkFoot, 'foot')) {
        const g = nearestWalkableTile(tileX(startTile.gx), tileZ(startTile.gz), canWalkFoot, 2);
        if (g) walkToTile(g.gx, g.gz, null);
      } else {
        const res = autoFollowPath(player, 'foot', dt);
        if (res === 'arrived') { auto.path = null; }
      }
    }
    return;
  }
  // Sowing lane: steer along x while holding Space
  const arrived = autoDriveStep(player, xEnd, z, 'foot', dt);
  if (arrived) {
    autoReleaseAll();
    plan.idx++;
    return;
  }
  keyState['Space'] = true;
}

/* ============================================================
   TASK: WATER — pump setup, irrigation, refuel, drain management
   ============================================================ */
function autoDeployPump(dt) {
  if (pump.tipped) { autoReleaseAll(); autoSetStatus(`Xe máy dầu đang phục hồi (${Math.max(5, Math.ceil(pump.tipTimer / 5) * 5)}s)...`); return; }
  if (player.mode === 'tiller') { autoReleaseAll(); dismountTiller(); return; }
  if (player.mode !== 'pump') {
    // Walk to the cart, then board it (E)
    const d = Math.hypot(player.x - pump.x, player.z - pump.z);
    if (d <= 1.82 && !player.autoPath) {
      autoReleaseAll();
      performInteraction({ id: 'pumpHaul' });
      auto.path = null;
      return;
    }
    if (!player.autoPath) {
      const goal = nearestWalkableTile(pump.x, pump.z, canWalkFoot, 3);
      if (goal) walkToTile(goal.gx, goal.gz, null);
    }
    autoSetStatus('Đang đi tới xe máy dầu D12...');
    return;
  }
  // In pump mode: drive to the nearest canal-side bund tile, then deploy hoses (E)
  if (canDeployPump()) {
    autoReleaseAll(); auto.path = null;
    handleInteract();
    autoSetStatus('Đã thả ống hút & ống xả...');
    return;
  }
  if (!auto.path || auto.path.kind !== 'pump') {
    const pt = worldToTile(pump.x, pump.z);
    const cands = [];
    for (let gz = LAYOUT.bund.z0; gz <= LAYOUT.bund.z1; gz++) if (isBundRaw(LAYOUT.bund.x0, gz) && isCanalRaw(LAYOUT.bund.x0 - 1, gz)) cands.push({ gx: LAYOUT.bund.x0, gz });
    for (let gx = LAYOUT.bund.x0; gx <= LAYOUT.bund.x1; gx++) if (isBundRaw(gx, LAYOUT.bund.z1) && isCanalRaw(gx, LAYOUT.bund.z1 + 1) && gx !== LAYOUT.bund.x0) cands.push({ gx, gz: LAYOUT.bund.z1 });
    cands.sort((a, b) => (Math.abs(a.gx - pt.gx) + Math.abs(a.gz - pt.gz)) - (Math.abs(b.gx - pt.gx) + Math.abs(b.gz - pt.gz)));
    let best = null;
    for (const c of cands) {
      const p = findPath(pt.gx, pt.gz, c.gx, c.gz, canWalkPump);
      if (p) { best = { tiles: p, idx: 0, kind: 'pump', goalTile: c }; break; }
    }
    if (!best) { autoSetStatus('Không tìm thấy đường ra gốc ruộng...'); return; }
    auto.path = best;
  }
  autoSetStatus('Đang kéo xe máy dầu ra gốc ruộng...');
  const res = autoFollowPath(pump, 'pump', dt);
  if (res === 'arrived') auto.path = null; // next tick canDeployPump() → deploy
}

function autoSetPumpEngine(wantOn) {
  if (pump.tipped || !pump.deployed) return false;
  if (pump.engineOn === wantOn) return true;
  if (player.mode === 'pump') { handleInteract(); autoReleaseAll(); return pump.engineOn === wantOn; }
  if (player.mode !== 'foot') { if (player.mode === 'tiller') dismountTiller(); return false; }
  const d = Math.hypot(player.x - pump.x, player.z - pump.z);
  if (d <= 1.78 && !player.autoPath) {
    performInteraction({ id: 'pumpToggle' });
    autoReleaseAll();
    return pump.engineOn === wantOn;
  }
  autoSetStatus(wantOn ? 'Đang tới máy bơm để nổ máy...' : 'Đang tới máy bơm để tắt máy...');
  if (!player.autoPath) {
    const goal = nearestWalkableTile(pump.x, pump.z, canWalkFoot, 3);
    if (goal) walkToTile(goal.gx, goal.gz, null);
  }
  return false;
}

function autoFetchFuel() {
  if (player.carryingJerrycan) {
    const d = Math.hypot(player.x - pump.x, player.z - pump.z);
    if (d <= 1.95 && !player.autoPath) {
      autoReleaseAll();
      refuelPump();
      return;
    }
    if (player.mode !== 'foot') { if (player.mode === 'pump') dismountPump(); else dismountTiller(); return; }
    autoSetStatus('Đang mang can dầu tới máy bơm...');
    if (!player.autoPath) {
      const goal = nearestWalkableTile(pump.x, pump.z, canWalkFoot, 3);
      if (goal) walkToTile(goal.gx, goal.gz, null);
    }
    return;
  }
  if (player.mode !== 'foot') { if (player.mode === 'pump') dismountPump(); else dismountTiller(); return; }
  if (state.diesel < 20) {
    if (canBuyOnCredit(100000)) { buyFuel(); if (state.modalOpen) closeModal(); }
    else { autoSetStatus('Hết tiền & hạn mức tạm ứng mua dầu diesel...'); return; }
  }
  const dJ = Math.hypot(player.x - POS.jerry.x, player.z - POS.jerry.z);
  if (dJ <= 1.35 && !player.autoPath) {
    autoReleaseAll();
    performInteraction({ id: 'jerry' });
    return;
  }
  autoSetStatus('Đang ra kho lấy can dầu đỏ 20L...');
  if (!player.autoPath) {
    const goal = nearestWalkableTile(POS.jerry.x, POS.jerry.z, canWalkFoot, 3);
    if (goal) walkToTile(goal.gx, goal.gz, null);
  }
}

function autoDoWater(s, dt) {
  if (pump.tipped) { autoReleaseAll(); autoSetStatus(`Xe máy dầu đang phục hồi (${Math.max(5, Math.ceil(pump.tipTimer / 5) * 5)}s)...`); return; }
  // Determine target water band by growth stage
  const young = s.growth < 15;
  const lo = young ? 0.14 : 0.46;
  const hi = young ? 0.21 : 0.63;
  const drainOpenAbove = young ? 0.29 : 0.82;
  const drainCloseBelow = young ? 0.20 : 0.68;

  // Drainage sluice (same as pressing R) — prevents drowning after rain or deep flooding
  if (!state.drainOpen && s.water > drainOpenAbove) toggleDrain();
  else if (state.drainOpen && s.water < drainCloseBelow) toggleDrain();

  if (!pump.deployed) { autoDeployPump(dt); return; }

  const needWater = s.water < lo;
  const full = s.water >= hi;
  const fuelLow = pump.fuel <= 0.6;

  // Stop once the upper band is reached (hysteresis: start below LO, keep pumping until HI) or if the sluice is open.
  // (Stopping at the lower edge too caused the pump to toggle on/off every few frames.)
  if (pump.engineOn && (full || state.drainOpen)) { autoSetPumpEngine(false); return; }
  // Never start pumping while the sluice is open (otherwise engine on/off would flicker every tick)
  if (needWater && !pump.engineOn && !state.drainOpen) {
    if (fuelLow) { autoFetchFuel(); return; }
    autoSetPumpEngine(true);
    if (pump.engineOn) autoSetStatus('Đang bơm nước vào ruộng...');
    return;
  }
  autoReleaseAll();
  if (pump.engineOn) autoSetStatus('Đang bơm nước vào ruộng...');
  else if (state.drainOpen) autoSetStatus('Đang xả nước ruộng...');
  else autoSetStatus('Giữ ẩm ruộng...');
}

/* ============================================================
   TASK: RIPEN — stop pump, drain to ≤ 0.20, then call combine
   ============================================================ */
function autoDoRipen(s, dt) {
  // 1. Engine must be off before draining / harvesting
  if (pump.engineOn) { autoSetPumpEngine(false); if (pump.engineOn) return; }
  // 2. Drain hysteresis (open above 0.19, close below 0.12)
  if (!state.drainOpen && s.water > 0.19) toggleDrain();
  else if (state.drainOpen && s.water < 0.12) toggleDrain();
  // 3. Call the combine as soon as all conditions are met
  const ready = s.growth >= 95 && s.water <= 0.20 && s.seededCount > 0 && !state.worker && !state.combine;
  if (ready) {
    if (!canBuyOnCredit(250000)) { autoSetStatus('Chờ đủ tiền thuê máy gặt...'); autoReleaseAll(); return; }
    autoReleaseAll();
    autoSetStatus('Đang gọi máy gặt đập liên hợp...');
    callCombine();
    return;
  }
  if (state.worker) autoSetStatus(`Đang chờ ${state.worker.labelTitle || state.worker.def.name} xong...`);
  else if (state.drainOpen || s.water > 0.13) autoSetStatus('Đang xả nước ruộng...');
  else autoSetStatus('Lúa đang chín...');
}

/* ============================================================
   TASK: SELL — open trader modal, let it sit briefly, click sell
   ============================================================ */
function autoDoSell(dtReal) {
  if (state.modalOpen) return;
  // Rice is only sold once the cargo boat (ghe chở lúa) has docked at the south canal
  if (!state.riceBoat || state.riceBoat.phase !== 'docked' || state.combine) return;
  autoSetStatus('Ghe chở lúa đã tới bến — đang bán lúa...');
  openTraderModal();
  auto.modalWait = 0;
}
function autoHandleModal(dtReal) {
  const sellBtn = document.querySelector('[data-act="sell-all"]');
  if (!sellBtn || sellBtn.disabled) { auto.modalWait = 0; return; } // user-opened modal: wait for user
  auto.modalWait += dtReal;
  if (auto.modalWait >= 0.65) {
    auto.modalWait = 0;
    autoReleaseAll();
    sellBtn.click();
    auto.cycles = state.harvestsSold;
    autoSetStatus('Đã bán lúa! Chuẩn bị vụ mới...');
  }
}

/* ============================================================
   TASK: LEAKS — walk to the rat burrow and press E
   ============================================================ */
function autoDoLeak(dt) {
  const leak = state.leaks[0];
  if (!leak) return;
  if (player.mode !== 'foot') {
    if (player.mode === 'pump') dismountPump(); else if (player.mode === 'tiller') dismountTiller();
    return;
  }
  const d = Math.hypot(player.x - leak.x, player.z - leak.z);
  if (d <= 1.75 && !player.autoPath) {
    autoReleaseAll();
    performInteraction({ id: 'patchLeak', leak, x: leak.x, z: leak.z, r: 1.8 });
    auto.leakTarget = null;
    return;
  }
  if (!player.autoPath || auto.leakTarget !== leak) {
    auto.leakTarget = leak;
    const pending = { id: 'patchLeak', leak, x: leak.x, z: leak.z, r: 1.8 };
    const ok = walkToTile(leak.gx, leak.gz, pending);
    if (!ok) {
      const g = nearestWalkableTile(leak.x, leak.z, canWalkFoot, 1);
      if (g) walkToTile(g.gx, g.gz, pending);
    }
  }
  autoSetStatus(`Đang chạy tới bịt hang chuột (${leak.gx}, ${leak.gz})...`);
}

/* ============================================================
   TASK: PESTS — hire the best affordable sprayer
   ============================================================ */
function autoDoHire(s) {
  let id = null;
  // Expensive sprayers (drone 600k, Anh Ba 300k) are only hired if the cash floor stays intact;
  // otherwise fall back to the cheap sprayer (Chú Tư 150k) so weather downtime can't bankrupt the farm.
  // Always keep enough cash for the 250k combine fee: expensive sprayers only when the farm can afford them.
  const keepsFloor = (cost) => state.money - cost >= AUTO_CASH_FLOOR;
  const keepCombine = 320000;
  if (state.droneUnlocked && state.money >= 650000 && keepsFloor(600000)) id = 'drone';
  else if (state.money >= 300000 + keepCombine) id = 'ba';
  else if (canBuyOnCredit(300000 + 250000)) id = 'ba';   // low cash / debt after a disaster: full-coverage sprayer on credit (Chú Tư would skip edge tiles forever)
  else if (state.money >= 150000 + keepCombine) id = 'tu';
  else if (canBuyOnCredit(150000)) id = 'tu';
  if (!id) return;
  hireWorker(id);
  autoSetStatus(`Đã thuê ${WORKERS.find((w) => w.id === id).name} xịt thuốc...`);
}

/* ============================================================
   TASK: VISIT EXPANSION PLOTS — the farmer must personally call on every rented
   plot once every 2 game days (90 s). Auto Play walks there on foot and presses E.
   ============================================================ */
const AUTO_VISIT_LEAD = 16;    // sim seconds before the 2-day deadline when Auto Play heads out
function autoVisitTarget() {
  let best = null, bestUrg = 1e9;
  const C = PLOT_CONFIG, W = C.cols * C.tile, D = C.rows * C.tile;
  for (const p of state.plots) {
    if (!p.rented || !p.worker) continue;
    const overdue = plotIsOverdue(p);
    const rem = plotVisitRemaining(p);
    if (!overdue && rem > AUTO_VISIT_LEAD) continue;
    const d = Math.hypot(player.x - (p.x0 + W / 2), player.z - (p.z0 + D / 2));
    // overdue plots come first; among them / among soon-due plots prefer the nearest one
    const urg = (overdue ? -10000 : rem) + d * 0.25;
    if (urg < bestUrg) { bestUrg = urg; best = p; }
  }
  return best;
}
function autoDoPlotVisits(dt) {
  if (state.sale && state.sale.active) return false;
  const target = autoVisitTarget();
  if (!target) { auto.visitIdx = null; return false; }
  if (player.mode !== 'foot') {
    autoReleaseAll();
    if (player.mode === 'pump') dismountPump(); else if (player.mode === 'tiller') dismountTiller();
    auto.path = null;
    if (player.autoPath) { player.autoPath = null; player.pathIndex = 0; player.pendingInteract = null; hideDestMarker(); }
    autoSetStatus(`Sắp tới giờ ghé thăm ${target.name} — xuống xe đi thăm ruộng...`);
    return true;
  }
  // Already standing on / next to the target plot → visit immediately (real E interaction)
  if (playerInPlotVisitZone(target)) {
    autoReleaseAll();
    if (player.autoPath || player.pendingInteract) { player.autoPath = null; player.pathIndex = 0; player.pendingInteract = null; hideDestMarker(); }
    visitExpansionPlot(target);
    auto.visitIdx = null;
    return true;
  }
  // Keep following the path if it is already heading to this plot
  if (player.autoPath && player.pendingInteract && player.pendingInteract.id === 'visitPlot' && player.pendingInteract.plot === target) {
    autoReleaseAll();
    autoSetStatus(`Đang đi thăm ${target.name} · ${target.workerName}...`);
    return true;
  }
  // Start walking (BFS over the extended nav grid) to the nearest point inside that plot
  const C = PLOT_CONFIG, W = C.cols * C.tile, D = C.rows * C.tile;
  const wx = clamp(player.x, target.x0 + 0.6, target.x0 + W - 0.6);
  const wz = clamp(player.z, target.z0 + 0.6, target.z0 + D - 0.6);
  const t = worldToTile(wx, wz);
  autoReleaseAll();
  auto.visitIdx = target.idx;
  const pending = { id: 'visitPlot', plot: target, x: tileX(t.gx), z: tileZ(t.gz), r: 2.4 };
  autoSetStatus(`Đang đi thăm ${target.name} · ${target.workerName}...`);
  if (!walkToTile(t.gx, t.gz, pending)) {
    // Fallback: direct WASD steering if no grid path was found
    autoDriveStep(player, wx, wz, 'foot', dt);
  }
  return true;
}

/* ============================================================
   TASK: MANDATORY "NƯỚNG CÁ LÓC NHẬU" — when the sampan pulls in to invite, Auto Play cannot decline:
   the farmer drops the current task, walks to the river bank, sits down for the grilled-fish drinking
   session, then lies at home resting for 1 full day before resuming work (handled in autoUpdate).
   ============================================================ */
function autoDoNhau(dt) {
  const pb = state.passBoat;
  if (!pb || !pb.active || pb.phase !== 'inviting') return false;
  if (player.mode !== 'foot') {
    autoReleaseAll();
    if (player.mode === 'pump') dismountPump(); else if (player.mode === 'tiller') dismountTiller();
    auto.path = null;
    if (player.autoPath) { player.autoPath = null; player.pathIndex = 0; player.pendingInteract = null; hideDestMarker(); }
    autoSetStatus('Ghe xuồng mời nướng cá lóc nhậu (bắt buộc) — xuống xe ra bờ sông...');
    return true;
  }
  autoReleaseAll();
  const d = Math.hypot(player.x - pb.bankX, player.z - pb.bankZ);
  if (d <= 3.2) {
    if (player.autoPath || player.pendingInteract) { player.autoPath = null; player.pathIndex = 0; player.pendingInteract = null; hideDestMarker(); }
    acceptNhua();
    return true;
  }
  if (player.autoPath && player.pendingInteract && player.pendingInteract.id === 'nhau') {
    autoSetStatus('Đang ra bờ sông nướng cá lóc nhậu cùng bác Tư (bắt buộc)...');
    return true;
  }
  const goal = nearestWalkableTile(pb.bankX, pb.bankZ, canWalkFoot, 3);
  autoSetStatus('Ghe xuồng mời nhậu (bắt buộc) — đang ra bờ sông...');
  if (goal) {
    const pending = { id: 'nhau', x: pb.bankX, z: pb.bankZ, r: 3.3 };
    if (!walkToTile(goal.gx, goal.gz, pending)) autoDriveStep(player, pb.bankX, pb.bankZ, 'foot', dt);
  } else {
    autoDriveStep(player, pb.bankX, pb.bankZ, 'foot', dt);
  }
  return true;
}

/* ============================================================
   MAIN AUTO UPDATE (called every frame from main loop)
   ============================================================ */
function autoUpdate(dtReal, dtSim, simActive) {
  if (!auto.on) return;

  // --- Stuck detection based on last frame's movement keys (before we clear them)
  const actorName = player.mode === 'tiller' ? 'tiller' : (player.mode === 'pump' ? 'pump' : 'foot');
  const actor = actorName === 'tiller' ? tiller : (actorName === 'pump' ? pump : player);
  if (simActive && auto.lastActorName === actorName) {
    const moved = Math.hypot(actor.x - (auto.lastActorX || actor.x), actor.z - (auto.lastActorZ || actor.z));
    if (auto.lastHadMoveKey && moved < 0.0006) {
      auto.stuck += dtSim;
      if (auto.stuck > 0.9) { auto.stuck = 0; autoHandleStuck(); }
    } else {
      auto.stuck = Math.max(0, auto.stuck - dtSim * 2);
    }
  } else {
    auto.stuck = 0;
  }
  auto.lastActorName = actorName;
  auto.lastActorX = actor.x; auto.lastActorZ = actor.z;

  // Start each frame with a clean key state; tasks set only what they need
  autoReleaseAll();

  if (state.modalOpen) { autoHandleModal(dtReal); auto.lastHadMoveKey = false; return; }
  if (!state.started || !simActive || dtSim <= 0) { auto.lastHadMoveKey = false; return; }

  const s = getStats();
  auto.lastHadMoveKey = false;
  try {
    // 0. STRICTLY SEQUENTIAL WORKFLOW — while a sale is in progress (porters + farmer carrying sacks) Auto Play waits.
    if (state.sale && state.sale.active) {
      autoReleaseAll();
      const sl = state.sale;
      const pct = Math.floor((sl.delivered / Math.max(1, sl.totalBags)) * 10) * 10;
      autoSetStatus(`Đang bán lúa — công đoàn bốc ${pct}% số bao xuống ghe...`);
      return;
    }
    // 0a. MANDATORY "nướng cá lóc nhậu" + 1-day rest at home. The sampan's invitation cannot be declined:
    //     wait out the drinking scene, wait out the full-day rest, or walk to the bank & accept right now.
    if (state.nhua.active) {
      autoReleaseAll();
      autoSetStatus(`Đang nướng cá lóc nhậu cùng bác Tư... còn ${Math.max(0, Math.ceil(NHUA.duration - state.nhua.t))}s (xong nghỉ 1 ngày ở nhà)`);
      return;
    }
    if (state.rest && state.rest.active) {
      autoReleaseAll();
      autoSetStatus(`Đang nằm nghỉ dưỡng sức ở nhà sau trận nhậu... còn ${Math.max(0, Math.ceil(REST.duration - state.rest.t))}s`);
      return;
    }
    // 0a2. Flood season: the farmer sleeps on the ghe vỏ lãi until the flood waters recede
    if (state.flood && state.flood.active) {
      autoReleaseAll();
      autoSetStatus(`Mùa lũ miền Tây — ngủ trên ghe vỏ lãi chờ nước rút... còn ${Math.max(0, Math.ceil(state.flood.duration - state.flood.t))}s`);
      return;
    }
    if (state.passBoat && state.passBoat.active && state.passBoat.phase === 'inviting') {
      autoDoNhau(dtSim); autoAfterTick(); return;
    }
    // Main-field rice waiting for the cargo boat blocks further field work until it is sold (sequential workflow).
    // Rice from rented expansion plots (state.plotLots) never blocks the main field: it joins the sale when the boat docks.
    const lotsWaiting = state.lots.some((l) => l.kg > 0.05);
    const plotLotsWaiting = (state.plotLots || []).some((l) => l.kg > 0.05);
    if (!state.combine && (lotsWaiting || plotLotsWaiting)) {
      const rb0 = state.riceBoat;
      if (rb0 && rb0.phase === 'docked') {
        // When only expansion-plot rice is waiting (plotLots), never chain-sell back-to-back while a plot is
        // due/overdue for its 2-day visit: the farmer can't leave during a sale, so visit first, then sell.
        if (!lotsWaiting && autoDoPlotVisits(dtSim)) { autoAfterTick(); return; }
        autoDoSell(dtReal); autoAfterTick(); return;
      }
      if (lotsWaiting) {
        // idle while the rice waits for the cargo boat → a good moment to visit any expansion plot that is due
        if (autoDoPlotVisits(dtSim)) { autoAfterTick(); return; }
        autoReleaseAll();
        const rdy = state.riceBoatReadyTime > state.time ? state.riceBoatReadyTime : state.time;
        const waitDay = Math.floor(rdy / 45) + 1;
        autoSetStatus(`Đã đóng bao — chờ ghe chở lúa tới thu mua (06:00 Ngày ${waitDay})...`);
        return;
      }
    }

    // 1. Rat burrows take priority (water is leaking!)
    if (state.leaks.length > 0 && !state.combine) { autoDoLeak(dtSim); autoAfterTick(); return; }
    auto.leakTarget = null;

    // 2. Pest outbreaks → hire a sprayer (works while we continue other tasks)
    if (s.infected > 0 && !state.worker && !state.combine) autoDoHire(s);

    // 2b. 2nd rotary tiller upgrade: buy once the farm holds MORE than 10,000,000 ₫ + 0.4M (keep a small reserve)
    //     and still keep AUTO_CASH_FLOOR in the bank afterwards (mandatory nhậu/rest means no work for a day)
    if (!state.tiller2Owned && state.money > TILLER2.minMoney + 400000 && state.money - TILLER2.cost >= AUTO_CASH_FLOOR) {
      buyTiller2(true);
    }

    // 2c. Land expansion: rent the next rice plot ("mẫu ruộng mới") + hire its caretaker ("công canh tác")
    //     once money exceeds 20M ₫ (then +10M per plot), keeping a 0.4M reserve + AUTO_CASH_FLOOR afterwards
    if (canRentNextPlot() && state.money > nextPlotThreshold() + plotTotalCost() + 400000 && state.money - plotTotalCost() >= AUTO_CASH_FLOOR) {
      rentNextPlot(true);
    }

    // 2d. Expansion-plot care: visit every rented plot once every 2 days (go there on foot & press E via the real walk).
    //     Triggered when a plot is overdue or its 2-day deadline is within AUTO_VISIT_LEAD seconds.
    if (autoDoPlotVisits(dtSim)) { autoAfterTick(); return; }

    // 3. Combine in progress
    if (state.combine) { autoSetStatus('Máy gặt đang thu hoạch...'); return; }

    // 4. Resume an in-progress tilling / sowing plan (must not switch to watering after the very first seed!)
    //    Dry-soil rule: if the paddy dried out mid-plough, stop and pump water onto the field again first.
    if (auto.tillPlan) {
      if (!auto.tillerGoingHome && autoFieldTooDryToTill(s)) { autoDoSoak(s, dtSim); autoAfterTick(); return; }
      autoDoTill(s, dtSim); autoAfterTick(); return;
    }
    if (auto.sowPlan) { autoDoSow(s, dtSim); autoAfterTick(); return; }

    // 5. No crop in the field (all harvested rice already sold) — prepare the next crop
    if (s.seededCount === 0) {
      const needTill = s.tilled < 0.86 || field.tiles.some((t) => t.tilled < 0.8);
      if (needTill) {
        // Dry soil cannot be ploughed → haul the D12 pump to the field edge and soak the paddy first
        if (autoFieldTooDryToTill(s)) { autoDoSoak(s, dtSim); autoAfterTick(); return; }
        autoDoTill(s, dtSim); autoAfterTick(); return;
      }
      autoDoSow(s, dtSim); autoAfterTick(); return;
    }

    // 6. Crop present
    if (s.growth >= 85) { autoDoRipen(s, dtSim); autoAfterTick(); return; }
    // T70P fertilizer service: once per crop when tillering starts (growth +22%, yield +15%)
    if (state.droneUnlocked && !state.worker && !state.combine && s.infected === 0 && s.growth >= 12 && s.growth < 85 && s.fert < 0.5 && state.money >= DRONE.services.fert.fee + 250000 && state.money - DRONE.services.fert.fee >= AUTO_CASH_FLOOR) {
      const fr = startDroneService('fert');
      if (fr.ok) autoSetStatus('Đã thuê Máy bay T70P rải phân NPK...');
    }
    autoDoWater(s, dtSim); autoAfterTick();
  } catch (err) {
    console.error('[AutoPlay] error:', err);
    autoSetStatus('Auto gặp lỗi — đang thử lại...');
    autoReleaseAll();
  }
}
function autoAfterTick() {
  auto.lastHadMoveKey = !!(keyState['KeyW'] || keyState['KeyA'] || keyState['KeyS'] || keyState['KeyD']);
}

/* ============================================================
   DETERMINISTIC TEST RUNNER (debug API / automated testing)
   ============================================================ */
function autoDebugRun(maxSimSeconds = 600, dt = 1 / 30) {
  if (!auto.on) setAutoPlay(true);
  let simT = 0, iters = 0;
  const guard = 600000;
  while (simT < maxSimSeconds && iters++ < guard) {
    const active = state.started && !state.modalOpen;
    autoUpdate(dt, active ? dt * state.speed : 0, active);
    if (!state.modalOpen) {
      simulateStep(dt * state.speed);
      simT += dt * state.speed;
    } else if (!document.querySelector('[data-act="sell-all"]')) {
      break; // a user modal is open — stop fast-forward
    }
    if (iters % 240 === 0) { updateFieldVisuals(tSec, true); updateHUD(0, true); }
  }
  world.field.staticDirty = true;
  updateFieldVisuals(tSec, true);
  updateHUD(0, true);
  updateLabels(0.2);
  const s = getStats();
  return {
    simT: +simT.toFixed(1), iters, status: auto.status, cycle: state.harvestsSold, money: state.money,
    stats: { tilled: +s.tilled.toFixed(2), seeded: +s.seeded.toFixed(2), water: +s.water.toFixed(2), growth: +s.growth.toFixed(1), infected: s.infected, health: +s.health.toFixed(0) },
    playerMode: player.mode, modalOpen: state.modalOpen, fieldVariety: state.fieldVariety,
    lotsKg: +computeOffer().totalKg.toFixed(1), droneUnlocked: state.droneUnlocked,
    tutorialDone: state.tutorialDone, harvestsSold: state.harvestsSold, tut: Object.assign({}, state.tut),
    tiller2Owned: state.tiller2Owned, storedBags: state.storedBags || 0,
    riceBoatPhase: state.riceBoat ? state.riceBoat.phase : 'none',
    homeTier: state.homeTier, droneSowRuns: state.droneSowRuns || 0, fertRuns: state.fertRuns || 0,
    t70pBoatPhase: t70pLog.boat.phase, pilotActive: t70pLog.op.active,
    saleActive: !!(state.sale && state.sale.active), saleDelivered: state.sale ? state.sale.delivered : 0,
    saleTotal: state.sale ? state.sale.totalBags : 0,
    sproutedCount: s.sproutedCount, sproutingCount: s.sproutingCount, grassAvg: +s.grassAvg.toFixed(2),
    plotsRented: plotsRentedCount(), plotLotsKg: +(state.plotLots || []).reduce((a, l) => a + l.kg, 0).toFixed(1),
    year: state.year, lastDisaster: state.lastDisaster ? (state.lastDisaster.kind + ' y' + state.lastDisaster.year + ' cost' + state.lastDisaster.cost) : null, hazard: state.yearHazard ? (state.yearHazard.kind + (state.yearHazard.struck ? ':struck' : state.yearHazard.warned ? ':warn' : ':pending')) : null,
    nhuaCount: state.nhua.count, restActive: !!state.rest.active, restT: +(state.rest.t || 0).toFixed(1), nextInviteIn: +Math.max(0, (state.nhua.nextInviteAt || 0) - state.time).toFixed(1),
    weather: state.weather, floodActive: !!state.flood.active, floodPhase: state.flood.phase, floodLevel: +state.flood.level.toFixed(2),
    weatherPumpCost: (state.weatherStats && state.weatherStats.pumpCost) || 0,
    plotVisitsOverdue: state.plots.filter((p) => p.rented && p.worker && plotIsOverdue(p)).length,
    plotMinVisitRem: (() => { const rp = state.plots.filter((p) => p.rented && p.worker); return rp.length ? +Math.min(...rp.map(plotVisitRemaining)).toFixed(1) : 0; })()
  };
}
