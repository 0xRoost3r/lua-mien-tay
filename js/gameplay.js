/* ============================================================
   LÚA MIỀN TÂY — gameplay.js
   All simulation & interaction logic: foot/tiller/pump control,
   sowing, field growth & water rules, weather, pests, leaks,
   workers, combine harvest, market, tutorial latches.
   ============================================================ */
'use strict';

/* ---------------- Toast helper (throttled tips) ---------------- */
function tipOnce(key, msg, type = 'warning', cooldown = 4500, duration = 3200) {
  const now = performance.now();
  if (tipToastTimes[key] && now - tipToastTimes[key] < cooldown) return;
  tipToastTimes[key] = now;
  toast(msg, type, duration);
}

/* ---------------- Money ---------------- */
function addMoney(delta) {
  state.money = Math.round(state.money + delta);
  ui.lastMoney = -1;
  if (typeof popMoneyChip === 'function') popMoneyChip();
}
function spend(cost) {
  if (state.money < cost) {
    toast(`Không đủ tiền! Cần <b>${fmtMoney(cost)}</b> — hiện có ${fmtMoney(state.money)}.`, 'warning');
    return false;
  }
  addMoney(-cost);
  return true;
}
/* Essential farm inputs (seeds, diesel, combine fee, cheap sprayer) can be bought on credit when the fund
   is negative after a disaster, down to -DISASTER.creditLimit (debt). Big optional investments stay cash-only. */
function canBuyOnCredit(cost) { return state.money - cost >= -DISASTER.creditLimit; }

/* ============================================================
   MOVEMENT HELPERS
   ============================================================ */
function getMoveInput() {
  let ix = 0, iz = 0;
  // Strict isometric screen axes: W = NW/up-left (-x), S = SE/down-right (+x), A = SW/down-left (+z), D = NE/up-right (-z)
  if (keyState['KeyW'] || keyState['ArrowUp']) ix -= 1;
  if (keyState['KeyS'] || keyState['ArrowDown']) ix += 1;
  if (keyState['KeyA'] || keyState['ArrowLeft']) iz += 1;
  if (keyState['KeyD'] || keyState['ArrowRight']) iz -= 1;
  const len = Math.hypot(ix, iz);
  if (len > 0) { ix /= len; iz /= len; }
  return { x: ix, z: iz, active: len > 0 };
}
function canOccupy(x, z, walkFn, margin = 0.24) {
  // NAV bounds cover the 24×24 grid AND the walkable expansion farmland east of it (walkFn decides what is allowed)
  if (x < NAV.minX + 0.05 || x > NAV.maxX - 0.05 || z < NAV.minZ + 0.05 || z > NAV.maxZ - 0.05) return false;
  const pts = [[x + margin, z], [x - margin, z], [x, z + margin], [x, z - margin], [x, z]];
  for (let i = 0; i < pts.length; i++) {
    const t = worldToTile(pts[i][0], pts[i][1]);
    if (!walkFn(t.gx, t.gz)) return false;
  }
  return true;
}
function tryMoveActor(actor, dx, dz, walkFn, margin = 0.24) {
  const marginX = margin, marginZ = margin;
  const nx = actor.x + dx;
  if (canOccupy(nx, actor.z, walkFn, marginX)) actor.x = clamp(nx, NAV.minX + 0.1, NAV.maxX - 0.1);
  const nz = actor.z + dz;
  if (canOccupy(actor.x, nz, walkFn, marginZ)) actor.z = clamp(nz, NAV.minZ + 0.1, NAV.maxZ - 0.1);
}
function nearestWalkableTile(x, z, walkFn, maxR = 3) {
  const t = worldToTile(clamp(x, NAV.minX + 0.1, NAV.maxX - 0.1), clamp(z, NAV.minZ + 0.1, NAV.maxZ - 0.1));
  if (inNavTile(t.gx, t.gz) && walkFn(t.gx, t.gz)) return { gx: t.gx, gz: t.gz };
  for (let r = 1; r <= maxR; r++) {
    let best = null, bestD = 1e9;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const gx = t.gx + dx, gz = t.gz + dz;
        if (!inNavTile(gx, gz) || !walkFn(gx, gz)) continue;
        const d = Math.hypot(tileX(gx) - x, tileZ(gz) - z);
        if (d < bestD) { bestD = d; best = { gx, gz }; }
      }
    }
    if (best) return best;
  }
  return null;
}
/* BFS pathfinding on the extended navigation grid (gx 0..NAV.maxGx, gz NAV.minGz..NAV.maxGz).
   walkFn decides which tiles are passable: the tiller & pump walk functions reject out-of-grid tiles,
   while the farmer on foot may walk across the village into the expansion farmland. */
function findPath(sx, sz, gx, gz, walkFn) {
  const X0 = NAV.minGx, X1 = NAV.maxGx, Z0 = NAV.minGz, Z1 = NAV.maxGz;
  const W = X1 - X0 + 1, H = Z1 - Z0 + 1, total = W * H;
  if (gx < X0 || gx > X1 || gz < Z0 || gz > Z1 || !walkFn(gx, gz)) return null;
  sx = clamp(sx, X0, X1); sz = clamp(sz, Z0, Z1);
  const idx = (x, z) => (z - Z0) * W + (x - X0);
  const startKey = idx(sx, sz), goalKey = idx(gx, gz);
  if (startKey === goalKey) return [];
  const prev = new Int32Array(total).fill(-1);
  prev[startKey] = startKey;
  const queue = new Int32Array(total);
  let qh = 0, qt = 0;
  queue[qt++] = startKey;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (qh < qt) {
    const cur = queue[qh++];
    const cx = (cur % W) + X0, cz = Math.floor(cur / W) + Z0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + dirs[d][0], nz = cz + dirs[d][1];
      if (nx < X0 || nx > X1 || nz < Z0 || nz > Z1) continue;
      const nk = idx(nx, nz);
      if (prev[nk] !== -1) continue;
      if (!walkFn(nx, nz)) continue;
      prev[nk] = cur;
      if (nk === goalKey) { qh = qt; break; }
      queue[qt++] = nk;
    }
  }
  if (prev[goalKey] === -1) return null;
  const path = [];
  let cur = goalKey, guard = 0;
  while (cur !== startKey && guard++ < total + 5) {
    const cx = (cur % W) + X0, cz = Math.floor(cur / W) + Z0;
    path.push({ gx: cx, gz: cz });
    cur = prev[cur];
    if (cur === -1) return null;
  }
  path.reverse();
  return path;
}
function walkToTile(gx, gz, pending) {
  if (player.mode !== 'foot') return false;
  const cur = worldToTile(player.x, player.z);
  const path = findPath(cur.gx, cur.gz, gx, gz, canWalkFoot);
  if (!path) {
    toast('Không tìm được đường đi tới đó!', 'warning', 2400);
    return false;
  }
  if (path.length === 0) {
    // already there
    if (pending) finishPendingAtDestination(pending);
    return true;
  }
  player.autoPath = path.map((p) => ({ x: tileX(p.gx), z: tileZ(p.gz), gx: p.gx, gz: p.gz }));
  player.pathIndex = 0;
  player.pendingInteract = pending || null;
  const last = player.autoPath[player.autoPath.length - 1];
  if (typeof showDestMarker === 'function') showDestMarker(last.x, last.z, groundHeight(last.x, last.z));
  return true;
}
function cancelAutoPath() {
  player.autoPath = null;
  player.pathIndex = 0;
  player.pendingInteract = null;
  if (typeof hideDestMarker === 'function') hideDestMarker();
}

/* ============================================================
   PLAYER ON FOOT + SOWING
   ============================================================ */
function syncPlayerModel() {
  const m = world.models.player;
  if (!m) return;
  const p = m.parts;
  p.sack.visible = player.hopper && player.mode === 'foot';
  p.strap.visible = player.hopper && player.mode === 'foot';
  p.jerry.visible = player.carryingJerrycan;
  if (world.models.jerry) world.models.jerry.parts.active.visible = !player.carryingJerrycan && !pump.tipped;
}
function setHopper(on) {
  if (on && state.sale && state.sale.active) {
    tipOnce('busyCarryHopper', '🧑‍🌾 Đang vác lúa cùng công đoàn — bán xong mới vác bao giống vụ mới nhé!', 'info', 3200, 2400);
    return;
  }
  if (player.mode !== 'foot') {
    if (on) toast('Hãy xuống xe trước khi vác bao giống!', 'warning', 2400);
    return;
  }
  on = !!on;
  if (on === player.hopper) return;
  player.hopper = on;
  syncPlayerModel();
  sound.playClick();
  ui.lastContextKey = ''; ui.lastSeedKey = '';
  if (on) tipOnce('hopperOn', 'Đã vác bao giống. Đứng trên ruộng đã cày và <b>giữ Space</b> để sạ lúa.', 'info', 8000, 4200);
}
function toggleHopper() { setHopper(!player.hopper); }

function doSowPulse() {
  const vari = state.selectedVariety;
  const v = VARIETIES[vari];
  if (state.sale && state.sale.active) {
    tipOnce('sowDuringSale', '🧑‍🌾 Đang bốc lúa xuống ghe bán — đợi bán xong mới sạ vụ mới nhé!', 'info', 2500, 2200);
    return false;
  }
  if ((state.seedStock[vari] || 0) < 1) {
    tipOnce('noSeed', `Hết giống <b>${v.name}</b>! Mở Cửa hàng vật tư (<b>G</b>) để mua thêm bao giống.`, 'warning', 3500, 3400);
    return false;
  }
  if (state.fieldVariety && state.fieldVariety !== vari && getStats().seededCount > 0) {
    tipOnce('mixedVariety', `Ruộng đang trồng <b>${VARIETIES[state.fieldVariety].name}</b> — không thể sạ lẫn <b>${v.name}</b>! Chọn lại giống cũ hoặc đợi vụ sau.`, 'warning', 3500, 3600);
    return false;
  }
  const px = player.x, pz = player.z;
  const fx = Math.sin(player.rot), fz = Math.cos(player.rot);
  const valid = [];
  let onPaddy = false, untilled = false, tooDense = false;
  for (const t of field.tiles) {
    if (t.lost) continue;
    const dx = t.x - px, dz = t.z - pz;
    const d = Math.hypot(dx, dz);
    if (d > 2.75) continue;
    if (d < 1.05) {
      onPaddy = true;
      if (t.tilled < 0.3) untilled = true;
      if (t.seeded >= 0.999) tooDense = true;
    }
    if (d > 1.05) {
      const dot = (dx * fx + dz * fz) / d;
      if (dot < 0.05) continue; // forward cone (~170°)
    } else {
      onPaddy = true;
    }
    if (t.tilled < 0.3) continue;
    if (t.seeded >= 0.999) continue;
    if (t.growth >= 99.5) continue;
    valid.push(t);
  }
  if (valid.length === 0) {
    if (!onPaddy) tipOnce('sowNotPaddy', 'Hãy đứng trên <b>ruộng lúa</b> đã cày để sạ!', 'info', 2500, 2400);
    else if (untilled && valid.length === 0) tipOnce('sowUntilled', 'Đất chưa cày tơi! Lên máy xới cày trước (cần cày &gt;30% mỗi ô).', 'warning', 2500, 2800);
    else if (tooDense) tipOnce('sowTooDense', 'Ô này đã sạ quá dày rồi!', 'info', 2500, 2200);
    else tipOnce('sowNoTarget', 'Không có ô đất nào phía trước để sạ! Xoay người bằng WASD rồi thử lại.', 'info', 2500, 2400);
    return false;
  }
  // Apply seeds in forward cone
  for (const t of valid) {
    if (t.lost || t.growth >= 99.5) continue;
    const wasEmpty = t.seeded <= 0.03;
    t.seeded = Math.min(1, t.seeded + 0.09);
    t.variety = vari;
    if (wasEmpty) {
      // Freshly sown: seeds sit in the mud for 2 game days (SPROUT_TIME) before green sprouts appear
      t.sprouted = false; t.sproutT = 0; t.growth = 0; t.grass = 0; t.fallowT = 0; t.lossPct = 0;
    }
  }
  state.seedStock[vari] = Math.max(0, state.seedStock[vari] - 1);
  state.lastSowTime = state.time;
  if (state.firstSowTime === null) state.firstSowTime = state.time;
  if (!state.fieldVariety) state.fieldVariety = vari;
  if (state.ripeNotified && valid.some((t) => t.growth < 50)) { state.ripeNotified = false; state.dryReadyNotified = false; }
  world.field.staticDirty = true;
  ui.lastFieldKey = ''; ui.lastSeedKey = '';

  // Golden seed arcs from hand to tiles
  const handX = px + Math.sin(player.rot) * 0.32, handY = player.y + 1.05, handZ = pz + Math.cos(player.rot) * 0.32;
  const n = Math.min(valid.length, 5);
  for (let i = 0; i < n; i++) {
    const t = valid[(i * 3 + Math.floor(Math.random() * 2)) % valid.length];
    FX.emitSeedArc(handX, handY, handZ, t.x + rand(-0.45, 0.45), 0.1, t.z + rand(-0.45, 0.45));
  }
  FX.emitSeedArc(handX, handY, handZ, handX + fx * 1.0 + rand(-0.3, 0.3), 0.1, handZ + fz * 1.0 + rand(-0.3, 0.3));
  sound.playSeed();
  return true;
}

function updateFoot(dt) {
  // During a rice sale the farmer is carrying sacks together with the porter crew — driven by updateSalePorters()
  if (state.sale && state.sale.active) return;
  // Flood season: the farmer sleeps on the ghe vỏ lãi floating on the flood waters — locked until the water recedes
  if (state.flood && state.flood.active) {
    player.moving = false;
    world.models.player.group.visible = false;
    return;
  }
  // After a drinking session the farmer lies at home resting for 1 full day — completely locked while recovering
  if (state.rest && state.rest.active) {
    player.moving = false;
    player.y = damp(player.y, groundHeight(player.x, player.z), 14, dt);
    world.models.player.group.visible = false;
    return;
  }
  // While sitting down to drink with the boatman on the bank the farmer is locked in the "nhậu" scene
  const inp = state.nhua.active ? { x: 0, z: 0, active: false } : getMoveInput();
  const speed = player.hopper ? 2.65 : player.speed;
  let movedDist = 0;
  if (inp.active) {
    if (player.autoPath) cancelAutoPath();
    const ox = player.x, oz = player.z;
    tryMoveActor(player, inp.x * speed * dt, inp.z * speed * dt, canWalkFoot, 0.26);
    movedDist = Math.hypot(player.x - ox, player.z - oz);
    if (movedDist > 0.0005) player.rot = angleDamp(player.rot, Math.atan2(player.x - ox, player.z - oz), 15, dt);
  } else if (player.autoPath && !state.nhua.active) {
    const startX = player.x, startZ = player.z;
    let remaining = speed * dt;
    let arrived = false, guard = 0;
    while (remaining > 0.00001 && player.autoPath && guard++ < 8) {
      const target = player.autoPath[player.pathIndex];
      if (!target) { arrived = true; break; }
      const dx = target.x - player.x, dz = target.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= remaining) {
        player.x = target.x; player.z = target.z; remaining -= dist;
        if (dist > 0.0005) player.rot = angleDamp(player.rot, Math.atan2(dx, dz), 15, dt);
        player.pathIndex++;
        if (player.pathIndex >= player.autoPath.length) { arrived = true; break; }
      } else {
        player.x += dx / dist * remaining; player.z += dz / dist * remaining;
        player.rot = angleDamp(player.rot, Math.atan2(dx, dz), 15, dt);
        remaining = 0;
      }
    }
    movedDist = Math.hypot(player.x - startX, player.z - startZ);
    if (arrived) finishAutoPath();
  }
  player.moving = movedDist > 0.0006;
  if (player.moving) player.walkPhase += movedDist * 3.5;
  else player.walkPhase += dt * 1.4;

  // smooth ground height + model transform
  player.y = damp(player.y, groundHeight(player.x, player.z), 14, dt);
  const model = world.models.player;
  model.group.visible = !state.nhua.active && !(state.rest && state.rest.active);   // seated host / lying sleeper stand in during those scenes
  model.group.position.set(player.x, player.y, player.z);
  model.group.rotation.y = player.rot;

  // Sowing (hold Space while carrying seed sack)
  player.sowCooldown -= dt;
  if (player.sowCooldown < -1) player.sowCooldown = -1;
  if (player.hopper && keyState['Space'] && player.sowCooldown <= 0 && !state.nhua.active) {
    const ok = doSowPulse();
    player.sowAnim = ok ? 0.34 : 0;
    player.sowCooldown = ok ? 0.34 : 0.42;
  }
  if (player.sowAnim > 0) player.sowAnim = Math.max(0, player.sowAnim - dt);
  animateFarmer(model, player.walkPhase, player.moving ? 1 : 0, player.sowAnim);

  // While standing still, quietly update local seed density feedback
  updateLooseTips(dt);
}

let _looseTipAcc = 0;
function updateLooseTips(dt) {
  _looseTipAcc += dt;
  if (_looseTipAcc < 0.6) return;
  _looseTipAcc = 0;
  // If the crop is flooded at seedling / very wet at ripening, gently nudge the player once in a while
  const s = getStats();
  if (s.seededCount > 0) {
    if (s.maxGrowth < 15 && s.growth < 14 && s.water > 0.42) tipOnce('floodSeedlings', '🌊 Nước quá sâu khiến mầm bị úng! Mở cống <b>xả nước (R)</b> cho cạn bớt.', 'warning', 16000, 3800);
    if (s.growth >= 85 && s.water > 0.36) tipOnce('drainRipe', '🌾 Lúa đang chín — hãy <b>xả nước ruộng (R)</b> và tắt máy bơm để ruộng khô trước khi gặt!', 'warning', 16000, 3800);
    if (state.leaks.length > 0 && s.water > 0.15) tipOnce('leakTip', '🕳️ Có hang chuột làm rỉ nước! Chạy tới chỗ bờ bị rò và nhấn <b>E</b> để bịt.', 'warning', 14000, 3400);
  }
}

/* ============================================================
   ROTARY TILLER
   ============================================================ */
function boardTiller() {
  if (player.mode !== 'foot') return;
  if (player.hopper) { player.hopper = false; syncPlayerModel(); }
  cancelAutoPath();
  player.mode = 'tiller';
  tiller.mounted = true; tiller.moving = false; tiller.active = false;
  tiller.autoTarget = null;
  // Player takes over: cancel any self-drive back to the shed
  tiller.returning = false; tiller.returnPath = null; tiller.returnIdx = 0; tiller._retStuck = 0;
  world.models.player.group.visible = false;
  world.labels.balance.setVisible(false);
  sound.playClick();
  ui.lastContextKey = ''; ui.lastSeedKey = '';
  toast('🚜 Đã lên máy xới tay. Lái xe qua ruộng để cày tơi đất — nhớ chừa đủ dầu diesel!', 'info', 3600);
}
function _pickDismountSpot(x, z, rot, walkFn, primaryOffset = 0.95) {
  const fX = Math.sin(rot), fZ = Math.cos(rot);
  const rX = Math.cos(rot), rZ = -Math.sin(rot);
  const cands = [
    [x + rX * primaryOffset, z + rZ * primaryOffset],
    [x - rX * primaryOffset, z - rZ * primaryOffset],
    [x - fX * primaryOffset, z - fZ * primaryOffset],
    [x + fX * primaryOffset, z + fZ * primaryOffset]
  ];
  for (const [cx, cz] of cands) {
    if (cx < WORLD_MIN + 0.3 || cx > WORLD_MAX - 0.3 || cz < WORLD_MIN + 0.3 || cz > WORLD_MAX - 0.3) continue;
    const t = worldToTile(cx, cz);
    if (walkFn(t.gx, t.gz) && canOccupy(cx, cz, walkFn, 0.2)) return { x: cx, z: cz };
  }
  const nt = nearestWalkableTile(x, z, walkFn, 3);
  if (nt) return { x: tileX(nt.gx), z: tileZ(nt.gz) };
  return { x: POS.playerStart.x, z: POS.playerStart.z };
}
function dismountTiller() {
  if (player.mode !== 'tiller') return;
  const spot = _pickDismountSpot(tiller.x, tiller.z, tiller.rot, canWalkFoot, 0.95);
  player.x = spot.x; player.z = spot.z; player.y = groundHeight(player.x, player.z);
  player.rot = tiller.rot; player.mode = 'foot'; player.moving = false;
  tiller.mounted = false; tiller.moving = false; tiller.active = false; tiller.autoTarget = null;
  hideDestMarker();
  world.models.player.group.visible = true;
  syncPlayerModel();
  sound.setTiller(false); tiller.engineSound = false;
  world.labels.tiller.setVisible(false);
  ui.lastContextKey = ''; ui.lastControlsKey = '';
  sound.playClick();
  toast('Đã xuống máy xới.', 'info', 1600);
  // Once tilling is finished (field ready for sowing / crop already growing), the empty tiller
  // drives itself back to its parking spot beside the shed (kho).
  if (startTillerReturnHome()) {
    toast('🚜 Đã xới xong — máy xới tự chạy về kho.', 'info', 3000);
  }
}

/* ---------------- Tiller self-drive back to the shed (kho) ---------------- */
/* Tilling is "done" when no crop-free tile still needs ploughing (ready to sow, or a crop is already growing) */
function fieldReadyForTillerReturn() {
  for (const t of field.tiles) {
    if (t.seeded <= 0.03 && t.tilled < 0.8) return false;
  }
  return true;
}
function tillerAtHome() {
  return Math.hypot(tiller.x - tiller.homeX, tiller.z - tiller.homeZ) < 0.4;
}
function _setTillerReturnPath() {
  const pt = worldToTile(clamp(tiller.x, WORLD_MIN + 0.1, WORLD_MAX - 0.1), clamp(tiller.z, WORLD_MIN + 0.1, WORLD_MAX - 0.1));
  const ht = worldToTile(tiller.homeX, tiller.homeZ);
  const path = findPath(pt.gx, pt.gz, ht.gx, ht.gz, canWalkTiller);
  if (!path) { tiller.returning = false; tiller.returnPath = null; return false; }
  tiller.returnPath = path.map((p) => ({ x: tileX(p.gx), z: tileZ(p.gz) }));
  tiller.returnIdx = 0;
  tiller._retStuck = 0;
  return true;
}
/* Start the unmanned tiller's drive home (only when nobody is riding it, unless force = true) */
function startTillerReturnHome(force = false) {
  if (player.mode === 'tiller') return false;
  if (tiller.returning) return true;
  if (tillerAtHome()) return false;
  if (!force && !fieldReadyForTillerReturn()) return false;
  if (!_setTillerReturnPath()) return false;
  tiller.returning = true;
  tiller.autoTarget = null;
  hideDestMarker();
  ui.lastContextKey = '';
  return true;
}
function cancelTillerReturnHome() {
  tiller.returning = false; tiller.returnPath = null; tiller.returnIdx = 0; tiller._retStuck = 0;
}
/* Steering for the self-driving tiller: waypoints from the BFS path, then the exact parking spot */
function _tillerReturnSteer(dt) {
  const wp = tiller.returnPath;
  if (!tiller.returning || !wp) { cancelTillerReturnHome(); return null; }
  const stepCap = tiller.speed * Math.max(dt, 1 / 120);
  const reach = Math.max(0.14, stepCap * 1.02);
  while (tiller.returnIdx < wp.length) {
    const p = wp[tiller.returnIdx];
    const dx = p.x - tiller.x, dz = p.z - tiller.z;
    if (Math.hypot(dx, dz) <= reach) { tiller.returnIdx++; continue; }
    return { x: Math.abs(dx) > 0.03 ? Math.sign(dx) : 0, z: Math.abs(dz) > 0.03 ? Math.sign(dz) : 0 };
  }
  // Final approach to the exact home spot next to the shed
  const dx = tiller.homeX - tiller.x, dz = tiller.homeZ - tiller.z;
  const d = Math.hypot(dx, dz);
  if (d <= reach) {
    if (d > 0.02) tryMoveActor(tiller, dx, dz, canWalkTiller, 0.24);
    const rem = Math.hypot(tiller.homeX - tiller.x, tiller.homeZ - tiller.z);
    if (rem <= 0.12) {
      tiller.rot = angleDamp(tiller.rot, tiller.homeRot, 8, dt);
      if (Math.abs(wrapAngle(tiller.rot - tiller.homeRot)) < 0.2) {
        tiller.rot = tiller.homeRot;        // park square at the shed
        cancelTillerReturnHome();
        tiller.moving = false; tiller.tilling = false;
        ui.lastContextKey = '';
      }
      return null;   // arrived (or just parking rotation) — hold position
    }
    // nudge was blocked — fall through and keep steering so the stuck-replan logic can kick in
  }
  return { x: Math.abs(dx) > 0.03 ? Math.sign(dx) : 0, z: Math.abs(dz) > 0.03 ? Math.sign(dz) : 0 };
}

function updateTiller(dt) {
  // Player input only steers the tiller while actually riding it; otherwise the tiller is unmanned
  // and may only drive itself back to the shed (WASD while walking / hauling the pump must not move it).
  const inp = player.mode === 'tiller' ? getMoveInput() : { x: 0, z: 0, active: false };
  let ix = inp.x, iz = inp.z;
  if (tiller.returning) {
    if (player.mode === 'tiller' || inp.active) {
      cancelTillerReturnHome();     // player grabbed the controls / mounted
      ix = inp.x; iz = inp.z;
    } else {
      const st = _tillerReturnSteer(dt);
      ix = st ? st.x : 0; iz = st ? st.z : 0;
      const len = Math.hypot(ix, iz);
      if (len > 1) { ix /= len; iz /= len; }
    }
  } else if (!tiller.mounted) {
    // parked / unmanned: ignore input, no click-drive target
    ix = 0; iz = 0;
  } else if (inp.active) {
    if (tiller.autoTarget) { tiller.autoTarget = null; hideDestMarker(); }
  } else if (tiller.autoTarget) {
    const dxT = tiller.autoTarget.x - tiller.x, dzT = tiller.autoTarget.z - tiller.z;
    const dT = Math.hypot(dxT, dzT);
    if (dT < 0.24) { tiller.autoTarget = null; hideDestMarker(); }
    else { ix = dxT / dT; iz = dzT / dT; }
  }
  const wantsMove = ix !== 0 || iz !== 0;
  let moved = false, movedDist = 0, tillingNow = false;
  if (wantsMove) {
    if (state.diesel <= 0.01) {
      if (!tiller._noFuelAt || state.time - tiller._noFuelAt > 5) {
        tiller._noFuelAt = state.time;
        toast('⛽ Máy xới hết dầu diesel! Mở Cửa hàng vật tư (<b>G</b>) mua thêm dầu.', 'warning', 3600);
        sound.playSputter();
      }
      tiller.autoTarget = null; hideDestMarker();
      if (tiller.returning) { cancelTillerReturnHome(); if (player.mode !== 'tiller') toast('🚜 Máy xới hết dầu giữa đường về kho — cần tiếp dầu để chạy tiếp.', 'warning', 3200); }
    } else {
      tiller.rot = angleDamp(tiller.rot, Math.atan2(ix, iz), 9.5, dt);
      const ox = tiller.x, oz = tiller.z;
      tryMoveActor(tiller, ix * tiller.speed * dt, iz * tiller.speed * dt, canWalkTiller, 0.24);
      movedDist = Math.hypot(tiller.x - ox, tiller.z - oz);
      moved = movedDist > 0.0006;
      if (moved) {
        state.diesel = Math.max(0, state.diesel - 0.24 * dt);
        tiller.walkPhase = (tiller.walkPhase || 0) + movedDist * 5.2;
        tiller._retStuck = 0;
      } else if (tiller.returning) {
        // Blocked while driving home (e.g. clipped a corner): re-plan the route from the current tile
        tiller._retStuck = (tiller._retStuck || 0) + dt;
        if (tiller._retStuck > 0.7) {
          tiller._retStuck = 0;
          if (!_setTillerReturnPath()) cancelTillerReturnHome();
        }
      } else if (tiller.autoTarget) {
        tiller._stuck = (tiller._stuck || 0) + dt;
        if (tiller._stuck > 0.6) { tiller.autoTarget = null; hideDestMarker(); tiller._stuck = 0; }
      }
    }
  }
  if (moved) tiller._stuck = 0;
  tiller.moving = moved;

  // Tilling: churn tiles under & just in front of the tiller — ONLY when the soil is wet (dry fields must be
  // irrigated first) and no rice sale is in progress (sell first, then start the new crop — strictly sequential).
  const fx = tiller.x + Math.sin(tiller.rot) * 0.38, fz = tiller.z + Math.cos(tiller.rot) * 0.38;
  if (moved) {
    const saleActive = !!(state.sale && state.sale.active);
    let dryBlocked = false;
    if (saleActive) {
      tipOnce('tillDuringSale', '🧑‍🌾 Công đoàn đang bốc lúa xuống ghe — đợi bán xong mới xới đất cho vụ mới nhé!', 'info', 4500, 2800);
    } else {
      for (const t of field.tiles) {
        if (t.tilled >= 1 || t.lost) continue;
        if (Math.hypot(t.x - fx, t.z - fz) < 1.18) {
          if (t.seeded > 0.03) continue;                      // don't plough over a growing crop
          if (t.waterLevel < TILL_MIN_WATER) { dryBlocked = true; continue; }   // dry soil can't be tilled
          t.tilled = Math.min(1, t.tilled + dt * 2.1);
          tillingNow = true;
          world.field.staticDirty = true;
        }
      }
    }
    if (dryBlocked) tipOnce('tillDry', '💧 Ruộng đang <b>khô</b> — đất khô không xới được! Kéo xe máy dầu ra <b>gốc ruộng</b>, bơm nước vào ruộng trước khi xới.', 'warning', 5000, 3600);
  }
  tiller.tilling = tillingNow;
  tiller.y = damp(tiller.y, groundHeight(tiller.x, tiller.z), 13, dt);

  // Particles: mud clods when tilling, exhaust smoke when engine runs
  if (tillingNow) {
    tiller.mudAcc = (tiller.mudAcc || 0) + dt;
    while (tiller.mudAcc > 0.055) {
      tiller.mudAcc -= 0.055;
      const bx = tiller.x - Math.sin(tiller.rot) * 0.42 + rand(-0.35, 0.35);
      const bz = tiller.z - Math.cos(tiller.rot) * 0.42 + rand(-0.35, 0.35);
      FX.emitMud(bx, tiller.y + 0.16, bz, 2);
    }
    if (Math.random() < dt * 14) FX.emitMud(fx + rand(-0.3, 0.3), tiller.y + 0.18, fz + rand(-0.3, 0.3), 1);
  }
  if (moved || tiller.tilling) {
    tiller.exhaustAcc = (tiller.exhaustAcc || 0) + dt;
    while (tiller.exhaustAcc > 0.12) {
      tiller.exhaustAcc -= 0.12;
      const ex = _rotatedOffset(tiller.x, tiller.y, tiller.z, tiller.rot, -0.18, 1.53, -0.38);
      FX.emitSmoke(ex.x, ex.y, ex.z, 0.78, false);
    }
  }
  // Diesel sound runs while engine is active (moving)
  const wantSound = moved;
  if (wantSound !== tiller.engineSound) { tiller.engineSound = wantSound; sound.setTiller(wantSound); }

  // Sync logical player pos (only while riding) + tiller model
  if (player.mode === 'tiller') { player.x = tiller.x; player.z = tiller.z; player.y = tiller.y; }
  const tm = world.models.tiller.group;
  tm.position.set(tiller.x, tiller.y + (moved ? Math.abs(Math.sin((tiller.walkPhase || 0) * 0.9)) * 0.02 : 0), tiller.z);
  tm.rotation.y = tiller.rot;
  tm.rotation.z = moved ? Math.sin((tiller.walkPhase || 0) * 0.5) * 0.022 : 0;
  const parts = world.models.tiller.parts;
  if (moved) for (const w of parts.wheels) w.rotation.x += (movedDist / 0.46);
  parts.tines.rotation.x += (tillingNow ? 12 : (moved ? 4 : 0)) * dt;
  world.labels.balance.setVisible(false);
}

/* ============================================================
   SECOND ROTARY TILLER — "2 máy xới song song" (unlocks when money > 10.000.000 ₫)
   ============================================================ */
function buyTiller2(silent = false) {
  if (state.tiller2Owned) return false;
  if (state.money <= TILLER2.minMoney) {
    if (!silent) toast(`Cần có <b>hơn ${fmtMoney(TILLER2.minMoney)}</b> mới đủ điều kiện nâng cấp 2 máy xới song song (hiện có ${fmtMoney(state.money)}).`, 'warning', 3800);
    return false;
  }
  if (!spend(TILLER2.cost)) return false;
  state.tiller2Owned = true;
  tiller2.owned = true;
  tiller2.x = tiller2.homeX; tiller2.z = tiller2.homeZ; tiller2.y = HEIGHT.farm; tiller2.rot = 0.25;
  tiller2.moving = false; tiller2.tilling = false;
  const model = world.models.tiller2;
  if (model) {
    model.group.visible = true;
    model.group.position.set(tiller2.x, tiller2.y, tiller2.z);
    model.group.rotation.set(0, tiller2.rot, 0);
    model.group.scale.setScalar(0.01);
  }
  world.tiller2Anim = { t: 0, dur: 0.6 };
  sound.playSuccess();
  FX.emitSparkle(tiller2.x, tiller2.y + 1.0, tiller2.z, 26, 1.8);
  FX.emitChaff(tiller2.x, tiller2.y + 1.4, tiller2.z, 14, 1.2);
  if (!silent) {
    if (state.modalOpen) closeModal();
    toast(`🚜 Đã nâng cấp <b>2 máy xới song song</b>! Máy xới xanh tự động cày ở làn đối diện mỗi khi bạn lái máy xới trên ruộng.`, 'reward', 5600);
  }
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  if (typeof updateHUD === 'function') updateHUD(0, true);
  return true;
}

function updateTiller2(dt) {
  const model = world.models.tiller2;
  if (!model) return;
  const g = model.group;
  if (!state.tiller2Owned || !tiller2.owned) { g.visible = false; return; }
  if (world.tiller2Anim) {
    const a = world.tiller2Anim; a.t += dt;
    const k = clamp01(a.t / a.dur);
    const c1 = 1.70158, c3 = c1 + 1;
    const e = 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
    g.scale.setScalar(Math.max(0.01, 0.2 + 0.8 * e));
    if (k >= 1) { g.scale.setScalar(1); world.tiller2Anim = null; }
  }
  g.visible = true;

  // Is the player's tiller currently on the paddy? Then mirror across the paddy centre-line.
  const pt = worldToTile(clamp(tiller.x, WORLD_MIN + 0.1, WORLD_MAX - 0.1), clamp(tiller.z, WORLD_MIN + 0.1, WORLD_MAX - 0.1));
  const playerOnPaddy = player.mode === 'tiller' && inGrid(pt.gx, pt.gz) && isPaddy(pt.gx, pt.gz);
  let tx, tz;
  if (playerOnPaddy) {
    // Point-symmetric across the paddy centre: opposite lane AND opposite end, so both tillers sweep
    // their full lanes simultaneously toward each other (no shared or overlapping lanes).
    const mirrorGz = LAYOUT.paddy.z1 - (pt.gz - LAYOUT.paddy.z0);   // pz 0 ↔ 13, 1 ↔ 12, …
    tx = clamp((BOUNDS.paddyMinX + BOUNDS.paddyMaxX) - tiller.x, BOUNDS.paddyMinX + 0.55, BOUNDS.paddyMaxX - 0.55);
    tz = tileZ(mirrorGz);
  } else {
    tx = tiller2.homeX; tz = tiller2.homeZ;   // parked at the farmyard
  }
  const dx = tx - tiller2.x, dz = tz - tiller2.z;
  const dist = Math.hypot(dx, dz);
  const prevX = tiller2.x, prevZ = tiller2.z;
  let movedDist = 0, tillingNow = false;
  if (dist > 0.05) {
    const step = Math.min(dist, (dist > 1.2 ? 10.0 : 5.2) * dt);
    tiller2.x += dx / dist * step;
    tiller2.z += dz / dist * step;
    movedDist = Math.hypot(tiller2.x - prevX, tiller2.z - prevZ);
    if (movedDist > 0.0005) tiller2.rot = angleDamp(tiller2.rot, Math.atan2(dx, dz), 10, dt);
  }
  tiller2.moving = movedDist > 0.0006;

  // Tilling while the player is tilling the paddy and this machine is on the paddy too
  const p2 = worldToTile(clamp(tiller2.x, WORLD_MIN + 0.1, WORLD_MAX - 0.1), clamp(tiller2.z, WORLD_MIN + 0.1, WORLD_MAX - 0.1));
  const onPaddy2 = inGrid(p2.gx, p2.gz) && isPaddy(p2.gx, p2.gz);
  if (playerOnPaddy && onPaddy2 && tiller2.moving && state.diesel > 0.01 && !(state.sale && state.sale.active)) {
    const fx = tiller2.x + Math.sin(tiller2.rot) * 0.38, fz = tiller2.z + Math.cos(tiller2.rot) * 0.38;
    for (const t of field.tiles) {
      if (t.tilled >= 1 || t.lost) continue;
      if (Math.hypot(t.x - fx, t.z - fz) < 1.18) {
        if (t.seeded > 0.03 || t.waterLevel < TILL_MIN_WATER) continue;   // same wet-soil & crop rules as the main tiller
        t.tilled = Math.min(1, t.tilled + dt * 2.1 + movedDist * 0.38);
        tillingNow = true;
        world.field.staticDirty = true;
      }
    }
    if (movedDist > 0.0005) {
      state.diesel = Math.max(0, state.diesel - 0.2 * dt);
      tiller2.walkPhase = (tiller2.walkPhase || 0) + movedDist * 5.2;
    }
  }
  tiller2.tilling = tillingNow;
  tiller2.y = damp(tiller2.y, groundHeight(tiller2.x, tiller2.z), 13, dt);

  if (tillingNow) {
    tiller2.mudAcc = (tiller2.mudAcc || 0) + dt;
    while (tiller2.mudAcc > 0.07) {
      tiller2.mudAcc -= 0.07;
      const bx = tiller2.x - Math.sin(tiller2.rot) * 0.42 + rand(-0.35, 0.35);
      const bz = tiller2.z - Math.cos(tiller2.rot) * 0.42 + rand(-0.35, 0.35);
      FX.emitMud(bx, tiller2.y + 0.16, bz, 2);
    }
  }
  if (tiller2.moving || tillingNow) {
    tiller2.smokeAcc = (tiller2.smokeAcc || 0) + dt;
    while (tiller2.smokeAcc > 0.16) {
      tiller2.smokeAcc -= 0.16;
      const ex = _rotatedOffset(tiller2.x, tiller2.y, tiller2.z, tiller2.rot, -0.18, 1.53, -0.38);
      FX.emitSmoke(ex.x, ex.y, ex.z, 0.7, false);
    }
  }

  // Model transform
  g.position.set(tiller2.x, tiller2.y + (tiller2.moving ? Math.abs(Math.sin((tiller2.walkPhase || 0) * 0.9)) * 0.02 : 0), tiller2.z);
  g.rotation.y = tiller2.rot;
  g.rotation.z = tiller2.moving ? Math.sin((tiller2.walkPhase || 0) * 0.5) * 0.022 : 0;
  const parts = model.parts;
  if (tiller2.moving) for (const w of parts.wheels) w.rotation.x += movedDist / 0.46;
  parts.tines.rotation.x += (tillingNow ? 12 : (tiller2.moving ? 4 : 0)) * dt;
}

/* Rotate local offset (lx, ly, lz) by yaw around Y then translate */
function _rotatedOffset(x, y, z, rot, lx, ly, lz) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return { x: x + lx * c + lz * s, y: y + ly, z: z - lx * s + lz * c };
}

/* ============================================================
   D12 DIESEL PUMP CART
   ============================================================ */
function boardPump() {
  if (player.mode !== 'foot') return;
  if (pump.tipped) { toast(`Xe máy dầu đang được phục hồi (${Math.ceil(pump.tipTimer)} giây nữa)!`, 'warning', 2400); return; }
  if (player.hopper) { player.hopper = false; syncPlayerModel(); }
  cancelAutoPath();
  player.mode = 'pump';
  pump.balance = 0;
  sound.playClick();
  ui.lastContextKey = ''; ui.lastSeedKey = '';
  toast('🛻 Đang kéo xe máy dầu D12. Giữ thăng bằng trên bờ ruộng — đừng để nghiêng quá!', 'info', 3800);
}
function dismountPump() {
  if (player.mode !== 'pump') return;
  const spot = _pickDismountSpot(pump.x, pump.z, pump.rot, canWalkFoot, 1.05);
  player.x = spot.x; player.z = spot.z; player.y = groundHeight(player.x, player.z);
  player.rot = pump.rot; player.mode = 'foot'; player.moving = false;
  pump.balance = 0; pump.moving = false;
  world.labels.balance.setVisible(false);
  syncPlayerModel();
  ui.lastContextKey = ''; ui.lastControlsKey = '';
  sound.playClick();
  toast('Đã rời xe máy dầu.', 'info', 1600);
}
/* Which bund side is the pump parked on, right at the field edge ("gốc ruộng")?
   Returns 'west' | 'east' | 'north' | 'south' (the side of the paddy it borders / discharges into) or null.
   West/South bunds border the canal; North/East bunds border the paddy itself — ALL FOUR are valid now. */
function pumpDeploySide() {
  const t = worldToTile(pump.x, pump.z);
  if (!inGrid(t.gx, t.gz) || !isBund(t.gx, t.gz)) return null;
  const west = t.gx === LAYOUT.bund.x0, east = t.gx === LAYOUT.bund.x1;
  const north = t.gz === LAYOUT.bund.z0, south = t.gz === LAYOUT.bund.z1;
  if (!west && !east && !north && !south) return null;
  // corner tiles: prefer the canal-side side (west / south) so the suction hose stays short
  if (west && (isCanal(t.gx - 1, t.gz) || (t.gz >= LAYOUT.paddy.z0 && t.gz <= LAYOUT.paddy.z1))) return 'west';
  if (south && (isCanal(t.gx, t.gz + 1) || (t.gx >= LAYOUT.paddy.x0 && t.gx <= LAYOUT.paddy.x1))) return 'south';
  if (north) return 'north';
  if (east) return 'east';
  return null;
}
function canDeployPump() {
  return !pump.tipped && pumpDeploySide() !== null;
}
function syncPumpSound() {
  sound.setPump(pump.deployed && pump.engineOn && !pump.tipped);
}
function deployPump() {
  if (!canDeployPump()) {
    toast('Hãy kéo xe ra <b>ngay gốc ruộng</b> — mép bờ sát ruộng (bờ Tây/Nam/Bắc/Đông đều được) rồi nhấn E để thả ống!', 'info', 2800);
    return;
  }
  pump.deployed = true; pump.engineOn = false; pump.balance = 0;
  rebuildPumpHoses();
  world.labels.balance.setVisible(false);
  sound.playClick();
  sound.playSplashBurst();
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  toast('💧 Đã dựng ống xả xanh ngay <b>gốc ruộng</b>! Nhấn <b>E</b> lần nữa để nổ máy — nước sẽ phun ào ạt xuống ruộng.', 'success', 4200);
}
function togglePumpEngine() {
  if (!pump.deployed) {
    toast('Hãy kéo xe ra ngay gốc ruộng (mép bờ sát ruộng) và nhấn E để thả ống trước!', 'info', 2400);
    return;
  }
  if (pump.engineOn) {
    pump.engineOn = false; syncPumpSound();
    ui.lastContextKey = '';
    toast('Đã tắt máy bơm D12.', 'info', 1800);
    return;
  }
  if (pump.fuel <= 0.06) {
    sound.playSputter();
    ui.lastContextKey = '';
    toast('⛽ Máy bơm hết dầu! Lại gần <b>can dầu đỏ</b> ở kho nhấn <b>F</b> để lấy, mang ra máy bơm nhấn <b>F</b> để đổ vào bình.', 'warning', 4800);
    return;
  }
  pump.engineOn = true; syncPumpSound(); sound.playSplashBurst();
  ui.lastContextKey = '';
  toast('💦 Máy bơm D12 nổ máy — nước đang bơm vào ruộng!', 'success', 2600);
}
function pumpInteractE() {
  if (player.mode !== 'pump') return;
  if (!pump.deployed) {
    if (canDeployPump()) deployPump();
    else dismountPump();
    return;
  }
  togglePumpEngine();
}
function tipPump() {
  if (pump.tipped) return;
  const wasInPump = player.mode === 'pump';
  pump.engineOn = false; pump.deployed = false; pump.balance = 0;
  clearPumpHoses();
  sound.setPump(false); sound.playDanger(); sound.playSputter();
  const fee = Math.min(200000, Math.max(0, state.money));
  if (fee > 0) addMoney(-fee);
  pump.tipped = true; pump.tipTimer = 30; pump.fuel = Math.max(pump.fuel, 6);
  pump.x = POS.pumpStart.x; pump.z = POS.pumpStart.z; pump.y = HEIGHT.farm; pump.rot = 0.2; pump.moving = false;
  if (wasInPump) {
    player.mode = 'foot'; player.x = POS.playerStart.x; player.z = POS.playerStart.z; player.y = HEIGHT.farm; player.rot = 0; player.moving = false;
    world.models.player.group.visible = true;
  }
  syncPlayerModel();
  world.labels.balance.setVisible(false);
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  toast(`🚨 Xe máy dầu lao xuống kênh! Mất <b>${fmtMoney(fee)}</b> phí vớt xe — chờ <b>30 giây</b> để phục hồi.`, 'danger', 5200);
}
function pickJerrycan() {
  if (player.carryingJerrycan) return;
  if (state.diesel < 20) {
    toast(`Kho chỉ còn <b>${state.diesel.toFixed(1)}L</b> dầu. Mở Cửa hàng vật tư (<b>G</b>) mua thêm 20L.`, 'warning', 3400);
    return;
  }
  if (pump.fuel >= pump.maxFuel - 0.05) {
    toast('Bình dầu máy bơm đã đầy rồi, chưa cần lấy can!', 'info', 2200);
    return;
  }
  state.diesel = Math.max(0, state.diesel - 20);
  player.carryingJerrycan = true;
  syncPlayerModel();
  sound.playClick();
  ui.lastContextKey = '';
  toast('🛢️ Đã lấy <b>can dầu 20L</b>. Mang tới máy bơm và nhấn <b>F</b> để đổ vào bình.', 'info', 3800);
}
function refuelPump() {
  if (!player.carryingJerrycan) return;
  const add = Math.min(20, pump.maxFuel - pump.fuel);
  pump.fuel = Math.min(pump.maxFuel, pump.fuel + 20);
  player.carryingJerrycan = false;
  syncPlayerModel();
  sound.playClick(); sound.playSplashBurst();
  ui.lastContextKey = '';
  if (pump.dischargeEnd) FX.emitSplash(pump.x, pump.y + 1.3, pump.z, 8, 0, 0, 0.7);
  toast(`⛽ Đã đổ <b>${add.toFixed(1)}L</b> dầu vào máy bơm (bình còn ${pump.fuel.toFixed(1)}/${pump.maxFuel}L).`, 'success', 3200);
}

/* Hauling + model transform for pump (called every sim frame) */
function updatePumpHaulAndModel(dt) {
  const hauling = player.mode === 'pump' && !pump.deployed && !pump.tipped;
  if (hauling) {
    const inp = getMoveInput();
    if (inp.active) {
      const targetRot = Math.atan2(inp.x, inp.z);
      const turn = wrapAngle(targetRot - pump.rot);
      pump.rot = angleDamp(pump.rot, targetRot, 7.5, dt);
      // Sharp turning tilts the heavy cart
      if (Math.abs(turn) > 0.3) pump.balance += -clamp(turn, -1.3, 1.3) * 0.36 * dt;
      const ox = pump.x, oz = pump.z;
      const step = pump.speed * dt;
      tryMoveActor(pump, inp.x * step, inp.z * step, canWalkPump, 0.27);
      const movedD = Math.hypot(pump.x - ox, pump.z - oz);
      const frac = step > 1e-6 ? movedD / step : 0;
      pump.moving = movedD > 0.0006;
      if (pump.moving) pump.walkPhase = (pump.walkPhase || 0) + movedD * 5.6;
      // Edge drift on narrow bunds
      const pt = worldToTile(pump.x, pump.z);
      if (inGrid(pt.gx, pt.gz) && isBund(pt.gx, pt.gz)) {
        const cx = tileX(pt.gx), cz = tileZ(pt.gz);
        const rightX = Math.cos(pump.rot), rightZ = -Math.sin(pump.rot);
        const lat = (pump.x - cx) * rightX + (pump.z - cz) * rightZ; // -0.75 .. 0.75
        const a = Math.abs(lat);
        if (a > 0.42) {
          const edge = clamp01((a - 0.42) / 0.33);
          pump.balance += Math.sign(lat) * edge * (0.82 + 0.55 * edge) * dt;
        } else {
          pump.balance -= pump.balance * 0.55 * dt;
        }
      } else {
        pump.balance -= pump.balance * 0.95 * dt;
      }
      // Pushing hard against an obstacle (canal edge, paddy edge) twists the heavy cart over
      if (frac < 0.35) {
        const rX = Math.cos(pump.rot), rZ = -Math.sin(pump.rot);
        const latIn = inp.x * rX + inp.z * rZ;
        const pushSign = Math.abs(latIn) > 0.25 ? Math.sign(latIn) : (Math.abs(turn) > 0.2 ? -Math.sign(turn) : 1);
        pump.balance += pushSign * 1.05 * dt;
      }
      pump.balance = clamp(pump.balance, -1.25, 1.25);
      if (Math.abs(pump.balance) >= 1) tipPump();
    } else {
      pump.balance -= pump.balance * 1.7 * dt;
      pump.moving = false;
    }
  } else if (!pump.tipped) {
    pump.balance -= pump.balance * 2.2 * dt;
    pump.moving = false;
  }
  pump.y = damp(pump.y, pump.tipped ? HEIGHT.farm : groundHeight(pump.x, pump.z), 13, dt);

  // Model transform
  const pm = world.models.pump.group;
  pm.visible = true;
  pm.rotation.order = 'YXZ';
  if (pump.tipped) {
    pm.position.set(pump.x, pump.y, pump.z);
    pm.rotation.y = pump.rot;
    pm.rotation.z = 0.92;
    pm.rotation.x = 0.25;
  } else {
    const bob = pump.moving ? Math.abs(Math.sin((pump.walkPhase || 0) * 0.9)) * 0.018 : 0;
    pm.position.set(pump.x, pump.y + bob, pump.z);
    pm.rotation.y = pump.rot;
    pm.rotation.x = 0;
    pm.rotation.z = -pump.balance * 0.24;
  }
  const parts = world.models.pump.parts;
  if (pump.moving) for (const w of parts.wheels) w.rotation.x += (pump.speed * dt) / 0.4;
  parts.fly.rotation.x += (pump.engineOn ? 15 : 0) * dt;

  // Farmer pulls the cart from the front while in pump mode
  if (player.mode === 'pump' && !pump.tipped) {
    const fX = Math.sin(pump.rot), fZ = Math.cos(pump.rot);
    player.x = pump.x + fX * 0.98;
    player.z = pump.z + fZ * 0.98;
    player.y = damp(player.y, groundHeight(player.x, player.z), 13, dt);
    player.rot = pump.rot; player.moving = pump.moving; player.walkPhase = pump.walkPhase || 0;
    const model = world.models.player;
    model.group.visible = true;
    model.group.position.set(player.x, player.y, player.z);
    model.group.rotation.y = player.rot;
    animateFarmer(model, player.walkPhase, pump.moving ? 1 : 0, 0);
  } else if (player.mode === 'foot') {
    // make sure player model is visible when on foot (updatePump runs before updateFoot in the loop)
  }
}

/* Stationary pump engine: fuel burn, pumping, smoke, splash, recovery timer */
const _pumpWasEmptyNotified = { v: false };
function updatePumpStation(dt) {
  // Water cascade mesh from the blue pipe mouth into the paddy (visible only while actually pumping)
  const st = world.pumpStream;
  if (st) {
    const on = pump.deployed && pump.engineOn && !pump.tipped;
    st.group.visible = on;
    if (on) {
      st.crown.scale.set(0.30 + Math.sin(tSec * 21) * 0.035, 0.13 + Math.sin(tSec * 26) * 0.02, 0.30 + Math.cos(tSec * 19) * 0.035);
      st.foam.scale.set(0.56 + Math.sin(tSec * 12) * 0.06, 0.05, 0.56 + Math.sin(tSec * 13) * 0.06);
    }
  }
  if (pump.tipped) {
    pump.tipTimer -= dt;
    if (pump.tipTimer <= 0) {
      pump.tipped = false; pump.tipTimer = 0; pump.balance = 0;
      pump.fuel = Math.max(pump.fuel, 8);
      sound.playSuccess();
      ui.lastContextKey = '';
      toast('🛠️ Xe máy dầu D12 đã được vớt lên bờ và sẵn sàng hoạt động trở lại!', 'success', 3600);
    }
    return;
  }
  if (!pump.deployed) { _pumpWasEmptyNotified.v = false; return; }
  if (pump.engineOn) {
    if (pump.fuel <= 0) {
      pump.fuel = 0; pump.engineOn = false; syncPumpSound();
      sound.playSputter();
      _pumpWasEmptyNotified.v = true;
      ui.lastContextKey = '';
      toast('⛽ Máy bơm hết dầu và tắt máy! Lấy <b>can dầu đỏ</b> ở kho (<b>F</b>) mang ra đổ tiếp (<b>F</b>) rồi bật lại (<b>E</b>).', 'warning', 4800);
      return;
    }
    const abW = isAbnormalWeather(state.weather) ? ABNORMAL_WEATHER[state.weather] : null;
    const burnMult = abW ? (abW.pumpFuelMult || 1) : 1;
    pump.fuel = Math.max(0, pump.fuel - 0.4 * burnMult * dt);
    state.pumpedSeconds += dt;
    // Abnormal weather (drought / storm): running the pump costs extra fuel/generator money on top of diesel
    if (abW && abW.pumpFeePerSec) {
      state.pumpFeeAcc = (state.pumpFeeAcc || 0) + abW.pumpFeePerSec * dt;
      while (state.pumpFeeAcc >= 1000) {
        state.pumpFeeAcc -= 1000;
        const take = Math.min(1000, Math.max(0, state.money));
        if (take > 0) {
          addMoney(-take);
          if (!state.weatherStats) state.weatherStats = { pumpCost: 0, events: { drought: 0, storm: 0 } };
          state.weatherStats.pumpCost = (state.weatherStats.pumpCost || 0) + take;
        }
      }
    }
    // exhaust smoke
    pump.smokeAcc += dt;
    while (pump.smokeAcc > 0.15) {
      pump.smokeAcc -= 0.15;
      const ex = _rotatedOffset(pump.x, pump.y, pump.z, pump.rot, -0.2, 1.86, -0.6);
      FX.emitSmoke(ex.x, ex.y, ex.z, 0.95, false);
    }
    // Water jet: thick arcing stream from the blue pipe mouth pouring onto the paddy edge + constant crown splash & mist
    if (pump.dischargeEnd) {
      const d = pump.dischargeEnd;
      const lx = (typeof d.landX === 'number') ? d.landX : d.x + d.dx * 0.42;
      const lz = (typeof d.landZ === 'number') ? d.landZ : d.z + d.dz * 0.42;
      pump.waterAcc += dt;
      while (pump.waterAcc > 0.024) {
        pump.waterAcc -= 0.024;
        FX.emitPumpJet(d.x + d.dx * 0.1, d.y, d.z + d.dz * 0.1, lx, lz, 1);
      }
      pump.landAcc = (pump.landAcc || 0) + dt;
      while (pump.landAcc > 0.06) {
        pump.landAcc -= 0.06;
        FX.emitSplash(lx + rand(-0.16, 0.16), 0.08, lz + rand(-0.16, 0.16), 2, -d.dx * 0.45, -d.dz * 0.45, 1.05);
        if (Math.random() < 0.5) FX.emitMist(lx + rand(-0.25, 0.25), 0.14, lz + rand(-0.25, 0.25), 1, 0.3, 0.85);
      }
    }
  }
}

/* ============================================================
   WATER DRAIN TOGGLE
   ============================================================ */
/* ============================================================
   SLUICE / DRAIN BREACH — opening the sluice washes away ONE paddy tile next to the canal
   and a stream of water rushes through the cut in the bund out into the river.
   ============================================================ */
function _nextBreachHole() {
  const holes = world.drainHoles || [];
  for (const h of holes) if (!field.tiles[h.idx].lost) return h;
  return null;
}
function breachDrainTile() {
  const hole = _nextBreachHole();
  if (!hole) return null;                 // all outlet tiles already eroded: reuse the existing breach
  const t = field.tiles[hole.idx];
  t.lost = true; t.tilled = 1; t.seeded = 0; t.sprouted = false; t.sproutT = 0; t.growth = 0;
  t.pestLevel = 0; t.health = 100; t.variety = null; t.fertLevel = 0; t.grass = 0; t.fallowT = 0; t.lossPct = 0;
  state.lostTiles.push(hole.idx);
  state.drainTile = hole.idx;
  hole.group.visible = true;
  hole.flow.visible = state.drainOpen;
  // collapsing soil splash + rushing water sound
  sound.playDanger(); sound.playSplashBurst();
  FX.emitMud(t.x, 0.25, t.z, 14);
  FX.emitSplash(hole.exitX, HEIGHT.canalWater + 0.1, hole.exitZ, 6, 0, 0, 0.8);
  world.field.staticDirty = true;
  ui.lastFieldKey = ''; ui.lastContextKey = '';
  toast(`🌊 Nước xả xoáy mạnh làm <b>sạt mất 1 ô ruộng</b> (ô ${t.px + 1}, ${t.pz + 1}) — dòng nước chảy qua bờ ra sông!`, 'warning', 4400);
  if (typeof updateHUD === 'function') updateHUD(0, true);
  return hole;
}
/* Water flowing out of every lost outlet tile while the sluice is open (particles + splash into the river) */
function updateDrainBreachFx(dt) {
  const holes = world.drainHoles;
  if (!holes) return;
  const sDrain = getStats();
  const flowing = state.drainOpen && sDrain.water > 0.008;
  for (const h of holes) {
    const t = field.tiles[h.idx];
    if (!t.lost) continue;
    h.group.visible = true;
    h.flow.visible = flowing;
    if (!flowing) continue;
    h.acc = (h.acc || 0) + dt;
    h.acc2 = (h.acc2 || 0) + dt;
    // stream particles sliding from the lost tile along the cut to the river mouth
    while (h.acc > 0.07) {
      h.acc -= 0.07;
      const k = Math.random();
      const px = lerp(h.x, h.exitX, k) + rand(-0.16, 0.16);
      const pz = lerp(h.z, h.exitZ, k) + rand(-0.16, 0.16);
      FX.emitWater(px, lerp(0.12, -0.35, k), pz, 1, 0.3, 0.55);
    }
    // splash / ripples where the stream pours into the canal
    while (h.acc2 > 0.13) {
      h.acc2 -= 0.13;
      FX.emitSplash(h.exitX + rand(-0.18, 0.18), HEIGHT.canalWater + 0.06, h.exitZ + rand(-0.18, 0.18), 1, 0, 0, 0.7);
      if (Math.random() < 0.4) FX.emitMist(h.exitX, HEIGHT.canalWater + 0.14, h.exitZ, 1, 0.25, 0.5);
    }
  }
}
function toggleDrain() {
  if (!state.started || state.modalOpen) return;
  state.drainOpen = !state.drainOpen;
  sound.playClick();
  ui.lastFieldKey = '';
  if (state.drainOpen) {
    const hole = breachDrainTile();       // opening the sluice always bites off one tile (until the outlets are used up)
    if (!hole) {
      // outlets already eroded: just let the water run out through the existing breach
      if (world.drainHoles) for (const h of world.drainHoles) if (field.tiles[h.idx].lost) h.flow.visible = true;
      toast('🌊 Đã mở cống xả nước — nước chảy qua cửa cống ra sông.', 'info', 2600);
    }
    if (pump.engineOn && pump.deployed) setTimeout(() => { if (state.drainOpen && pump.engineOn) toast('⚠️ Cống đang mở mà máy bơm vẫn chạy — nước bơm vào lại bị xả ra ngay!', 'warning', 3000); }, 600);
  } else {
    if (world.drainHoles) for (const h of world.drainHoles) h.flow.visible = false;
    toast('Đã đóng cống xả nước.', 'info', 1900);
  }
}

/* ============================================================
   WEATHER & TIME
   ============================================================ */
const WEATHER_META = {
  sunny: { name: 'Nắng đẹp', icon: '🌤️', evap: 0.0042, rain: 0, pestMult: 0.75 },
  overcast: { name: 'Âm u', icon: '☁️', evap: 0.0012, rain: 0, pestMult: 1.3 },
  rain: { name: 'Mưa rào', icon: '🌧️', evap: 0, rain: 0.022, pestMult: 0.85 },
  /* Abnormal weather — hạn hán & bão lớn: tốn chi phí bơm nước + thất thoát lúa → thu hoạch ít tiền hơn */
  drought: { name: 'Hạn hán', icon: '🏜️', evap: 0.017, rain: 0, pestMult: 0.85 },
  storm: { name: 'Bão lớn', icon: '🌪️', evap: 0, rain: 0.046, pestMult: 0.5 }
};
/* Tuning for abnormal weather. lossRate = % grain lost per second while the crop is stressed by the event. */
const ABNORMAL_WEATHER = {
  firstDelay: 52, gapMin: 90, gapMax: 60,
  drought: { duration: 30, label: 'Hạn hán', icon: '🏜️', evap: 0.017, rain: 0, pestMult: 0.85, pumpFuelMult: 1.5, pumpFeePerSec: 6000, lossRate: 0.0032, healthDrain: 0.45 },
  storm: { duration: 30, label: 'Bão lớn', icon: '🌪️', evap: 0, rain: 0.046, pestMult: 0.5, pumpFuelMult: 1.25, pumpFeePerSec: 3500, lossRateRipe: 0.0042, lossRateGreen: 0.002, healthDrain: 0.35 }
};
function isAbnormalWeather(w) { return w === 'drought' || w === 'storm'; }
function _avgCropLossPct() {
  let sum = 0, n = 0;
  for (const t of field.tiles) { if (t.lost || t.seeded <= 0.03) continue; sum += (t.lossPct || 0); n++; }
  return n > 0 ? (sum / n) * 100 : 0;
}
function setWeather(w, timer, silent = false) {
  const prev = state.weather;
  state.weather = w;
  state.weatherTimer = timer;
  state.weatherKey = '';
  ui.lastFieldKey = '';
  if (rainSystem) rainSystem.setVisible(w === 'rain' || w === 'storm', w === 'storm');
  if (sound.ready) sound.setRain(w === 'rain' || w === 'storm');
  if (!silent && w !== prev) {
    if (w === 'rain') toast('🌧️ Mưa rào bất chợt! Nước ruộng dâng nhanh — nhớ xả bớt nếu mầm còn non.', 'info', 3800);
    else if (w === 'overcast') toast('☁️ Trời chuyển âm u, oi bức — nguy cơ rầy nâu bùng phát tăng cao!', 'warning', 3800);
    else if (w === 'sunny') toast('🌤️ Trời hửng nắng đẹp — nước ruộng bốc hơi nhanh hơn.', 'info', 3200);
  }
}
function weatherCanStart() {
  // Calm weather until the field is evenly sown AND the player has stopped sowing for a moment
  return state.tut.s2 && (state.time - (state.lastSowTime || 0) > 4);
}
function _startAbnormalWeather(kind, opts = {}) {
  const def = ABNORMAL_WEATHER[kind];
  const disaster = !!opts.disaster;
  if (!state.weatherStats) state.weatherStats = { pumpCost: 0, events: { drought: 0, storm: 0 } };
  state.lastAbnormal = kind;
  state._weatherEvent = { kind, pump0: state.weatherStats.pumpCost || 0, loss0: _avgCropLossPct(), disaster };
  const dur = disaster ? DISASTER.kinds[kind].duration : def.duration;
  setWeather(kind, dur, true);
  ui.lastContextKey = '';
  if (sound.ready) sound.playDanger();
  if (disaster) {
    toast(`${DISASTER.kinds[kind].icon} <b>${DISASTER.kinds[kind].name}</b> đang hoành hành! Năm ${state.year} bắt đầu lại từ ruộng hoang — xem bảng tổng kết thiệt hại.`, 'danger', 4600);
  } else if (kind === 'drought') {
    toast('🏜️ <b>Hạn hán bất thường!</b> Nắng nóng khô hạn làm nước ruộng bốc hơi rất nhanh — phải bơm nước nhiều hơn (<b>tốn thêm dầu & phí bơm nước</b>), lúa thiếu nước bị thất thoát nên thu hoạch sẽ ít tiền hơn!', 'danger', 6000);
  } else {
    toast('🌪️ <b>Bão lớn ập tới!</b> Gió giật, mưa tầm tã — ruộng dễ ngập úng, lúa bị đổ & rụng hạt (<b>thất thoát lúa</b>), bơm nước lúc này cũng tốn thêm phí! Mở cống xả bớt nước (<b>R</b>) ngay.', 'danger', 6000);
  }
}
function _endAbnormalWeather(kind) {
  const def = ABNORMAL_WEATHER[kind];
  const ev = state._weatherEvent || { pump0: 0, loss0: 0 };
  const wasDisaster = !!ev.disaster;
  const pumpSpent = Math.max(0, ((state.weatherStats && state.weatherStats.pumpCost) || 0) - (ev.pump0 || 0));
  const lossAdded = Math.max(0, _avgCropLossPct() - (ev.loss0 || 0));
  if (state.weatherStats) state.weatherStats.events[kind] = ((state.weatherStats.events[kind] || 0) + 1);
  state.abnormalTimer = ABNORMAL_WEATHER.gapMin + Math.random() * ABNORMAL_WEATHER.gapMax;
  state._weatherEvent = null;
  setWeather(kind === 'drought' ? 'overcast' : 'sunny', 12 + Math.random() * 8, true);
  ui.lastContextKey = '';
  if (wasDisaster) {
    if (state.disaster && state.disaster.active) { state.disaster.active = false; state.disaster.kind = null; }
    toast(`⛅ <b>${DISASTER.kinds[kind].name}</b> đã qua. Bắt đầu <b>Năm ${state.year}</b> — ruộng hoang, phải cày xới & gieo sạ lại từ đầu.`, 'warning', 4600);
    if (typeof updateHUD === 'function') updateHUD(0, true);
    return;
  }
  const bits = [];
  if (pumpSpent > 0) bits.push(`phí bơm nước thêm ${fmtMoney(pumpSpent)}`);
  if (lossAdded > 0.05) bits.push(`thất thoát lúa ~${lossAdded.toFixed(1)}%`);
  toast(`${kind === 'drought' ? '🌤️ Hạn hán' : '⛅ Bão lớn'} đã qua.${bits.length ? ` Thiệt hại: ${bits.join(', ')}.` : ' Ruộng vẫn an toàn.'}`, bits.length ? 'warning' : 'success', 5200);
}
function updateWeather(dt) {
  const s = getStats();
  if (!weatherCanStart()) {
    // Calm weather during field prep & sowing — the living weather system starts once the field is sown
    state.weatherTimer = 9;
    state.abnormalTimer = ABNORMAL_WEATHER.firstDelay;
    if (state.weather !== 'sunny') setWeather('sunny', 9, true);
    return;
  }
  // The flood season freezes the normal weather cycle (flood handles its own visuals & timing)
  if (state.flood && state.flood.active) return;
  // First pest outbreak is guaranteed shortly after sowing: weather turns overcast
  if (!isAbnormalWeather(state.weather) && !state.forcedOvercast && state.firstSowTime !== null && !state.hadOutbreak && state.worker === null &&
      s.seededCount > 4 && s.maxGrowth > 4.5 && state.time - state.firstSowTime > 7 && state.weather !== 'overcast') {
    state.forcedOvercast = true;
    setWeather('overcast', 26, true);
    state.pestTimer = Math.min(state.pestTimer, 3.0);
    toast('☁️ Trời bỗng chuyển âm u, oi bức — cẩn thận rầy nâu bùng phát!', 'warning', 4200);
  }
  // Abnormal weather event in progress: it runs on its own timer, then a summary of costs & losses is shown
  if (isAbnormalWeather(state.weather)) {
    state.weatherTimer -= dt;
    if (state.weatherTimer <= 0) _endAbnormalWeather(state.weather);
    return;
  }
  // Schedule the next abnormal weather (drought / storm) once the crop is growing
  // (paused while an abnormal-disaster event is running or its forecast warning is counting down)
  const warningActive = !!(state.yearHazard && state.yearHazard.warned && !state.yearHazard.struck);
  if (s.seededCount === 0) state.abnormalTimer = Math.max(state.abnormalTimer || 0, 16);
  if (!(state.disaster && state.disaster.active) && !warningActive) state.abnormalTimer -= dt;
  if (state.abnormalTimer <= 0 && s.seededCount > 4 && !state.combine && !(state.sale && state.sale.active) && !(state.disaster && state.disaster.active) && !warningActive) {
    const last = state.lastAbnormal || '';
    let kind = Math.random() < 0.5 ? 'drought' : 'storm';
    if (kind === last && Math.random() < 0.55) kind = kind === 'drought' ? 'storm' : 'drought';
    _startAbnormalWeather(kind);
    return;
  }
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    const cur = state.weather;
    const r = Math.random();
    let next;
    if (cur === 'sunny') next = r < 0.36 ? 'overcast' : r < 0.58 ? 'rain' : 'sunny';
    else if (cur === 'overcast') next = r < 0.5 ? 'sunny' : r < 0.72 ? 'rain' : 'overcast';
    else next = r < 0.55 ? 'sunny' : r < 0.85 ? 'overcast' : 'rain';
    setWeather(next, 15 + Math.random() * 10, false);
  }
}

/* ============================================================
   FIELD SIMULATION (water, growth, health)
   ============================================================ */
function updateFieldSim(dt) {
  const s = getStats();
  const wm = WEATHER_META[state.weather] || WEATHER_META.sunny;
  const pumping = pump.deployed && pump.engineOn && !pump.tipped;
  const flood = state.flood;
  const floodOn = !!(flood && flood.active);
  const floodSurge = floodOn ? (0.028 + 0.032 * clamp01(flood.level / Math.max(1, flood.peak))) : 0;
  const netWater = wm.rain + (pumping ? 0.038 : 0) + floodSurge - wm.evap - (state.drainOpen ? 0.060 : 0) - state.leaks.length * 0.012;
  const defVariety = state.fieldVariety || state.selectedVariety;
  const wAb = state.weather;

  const moraleMult = state.moraleT > 0 ? NHUA.buffMult : 1;     // "Tinh thần phấn chấn" after drinking with the boatman
  for (let i = 0; i < field.tiles.length; i++) {
    const t = field.tiles[i];
    if (t.lost) { t.waterLevel = clamp(t.waterLevel + netWater * dt, 0, 1); continue; }   // eroded outlet tile: no crop logic
    t.waterLevel = clamp(t.waterLevel + netWater * dt, 0, 1);
    if (t.seeded > 0.03 && t.tilled >= 0.2) {
      const tv = VARIETIES[t.variety || defVariety] || VARIETIES.OM18;
      const g = t.growth, w = t.waterLevel, p = t.pestLevel;
      let gm = 1, waterStress = 0, pestStress = 0;
      let waterOk = false;
      if (g < 15) {
        // Sowing / seedling: needs moist mud 0.10-0.25, flooding drowns seeds
        if (w > 0.42) { gm *= 0.08; waterStress += 1.3 + (w - 0.42) * 2.0; }
        else if (w > 0.32) { gm *= 0.7; }
        else if (w < 0.07) { gm *= 0.02; waterStress += 0.10; }
        else waterOk = true;
      } else if (g < 85) {
        // Tillering -> booting: needs 0.40-0.70
        if (w < 0.30) { gm *= 0.08; waterStress += 0.36 + (0.30 - w) * 1.5; }
        else if (w < 0.40) { gm *= 0.84; waterOk = true; }
        else if (w <= 0.72) waterOk = true;
        else if (w <= 0.88) gm *= 0.86;
        else { gm *= 0.5; waterStress += 0.05; }
      } else {
        // Ripening: wants draining (<= 0.2)
        if (w > 0.32) { gm *= 0.10; waterStress += 0.18 + (w - 0.32) * 0.55; }
        else if (w > 0.20) { gm *= 0.74; }
        else if (w < 0.05) { gm *= 0.45; waterOk = true; }
        else waterOk = true;
      }
      if (t.fertLevel > 0.01) gm *= (1 + 0.22 * clamp01(t.fertLevel));
      if (p > 0.03) {
        gm *= (1 - 0.88 * p);
        pestStress = (0.34 * p + 0.16 * (p > 0.35 ? 1 : 0)) * tv.pestSens;
      }
      // ---- Abnormal weather impacts: droughts & storms slow growth, batter the plants and cause grain loss (thất thoát lúa)
      let weatherHealth = 0;
      if (wAb === 'drought') {
        gm *= 0.88;
        const dry = (g < 15 ? w < 0.07 : g < 85 ? w < 0.30 : w < 0.05);
        if (dry) {
          t.lossPct = Math.min(0.6, (t.lossPct || 0) + ABNORMAL_WEATHER.drought.lossRate * dt);
          weatherHealth += ABNORMAL_WEATHER.drought.healthDrain;
        }
      } else if (wAb === 'storm') {
        gm *= 0.7;
        if (g > 10) {
          const ripeF = g >= 75 ? 1 : g >= 45 ? 0.62 : 0.36;
          t.lossPct = Math.min(0.6, (t.lossPct || 0) + ABNORMAL_WEATHER.storm.lossRateRipe * ripeF * dt);
          weatherHealth += ABNORMAL_WEATHER.storm.healthDrain * (0.45 + 0.55 * Math.min(1, g / 85));
        }
      }
      if (floodOn && flood.level > 0.8) {
        // flood season: the paddy lies deep under the flood — growth nearly halts, plants weaken & grain is lost
        gm *= 0.35;
        if (g > 5) {
          t.lossPct = Math.min(0.6, (t.lossPct || 0) + 0.0014 * dt);
          weatherHealth += 0.22;
        }
      }
      if (t.seeded > 0.9) { gm *= 0.86; waterStress += 0.06; }
      if (t.health < 10) gm *= 0.2;
      t.health = clamp(t.health - (waterStress * tv.waterStress + pestStress + weatherHealth) * dt, 1, 100);
      if (p < 0.04 && waterOk && waterStress < 0.02) t.health = clamp(t.health + 0.75 * dt, 1, 100);
      if (!t.sprouted) {
        // Germination: freshly sown seeds sit in the mud for 2 game days (SPROUT_DAYS) before green
        // sprouts appear. Growth stays at 0 and the field renders bare mud during this period.
        t.sproutT = (t.sproutT || 0) + dt;
        t.growth = 0;
        if (t.sproutT >= SPROUT_TIME) { t.sprouted = true; t.growth = 0.55; }
      } else {
        t.growth = Math.min(100, t.growth + BASE_GROWTH_RATE * tv.growthMult * gm * moraleMult * dt);
      }
    }
  }

  // One-time readiness notifications
  const s2 = getStats();
  if (s2.seededCount > 0 && s2.growth >= 95 && s2.maxGrowth >= 99 && !state.ripeNotified) {
    state.ripeNotified = true;
    toast('🌾 Lúa đã chín vàng! Hãy <b>xả cạn nước (R)</b>, tắt máy bơm rồi gọi máy gặt (<b>C</b>) hoặc gặt tay (E).', 'success', 4800);
    sound.playSuccess();
  }
  if (s2.seededCount > 0 && s2.growth >= 95 && s2.water <= 0.2 && !state.dryReadyNotified) {
    state.dryReadyNotified = true;
    toast('✅ Ruộng đã khô ráo và lúa chín đều — sẵn sàng gọi <b>máy gặt (C)</b> hoặc <b>gặt tay (E)</b>!', 'success', 4200);
  }
  const sowDroneFlying = !!(state.worker && state.worker.kind === 'drone' && state.worker.mode === 'sow');
  if (s2.seededCount === 0 && state.fieldVariety !== null && !sowDroneFlying) {
    state.fieldVariety = null;
    state.firstSowTime = null; state.ripeNotified = false; state.dryReadyNotified = false;
  }
}

/* Fallow grass: after harvesting, grass re-grows over the empty stubble in 3 game days (GRASS_DAYS → 135 s).
   Freshly tilled soil (tilled ≥ 0.8) or a sown crop clears it again. */
function updateGrassSim(dt) {
  for (let i = 0; i < field.tiles.length; i++) {
    const t = field.tiles[i];
    if (t.lost) continue;
    if (t.seeded > 0.03 || t.tilled >= 0.8) { t.grass = 0; t.fallowT = 0; continue; }
    if (t.tilled <= 0.55) {
      t.fallowT = (t.fallowT || 0) + dt;
      const target = 0.12 + 0.88 * clamp01(t.fallowT / GRASS_TIME);
      t.grass = clamp01(Math.max(t.grass || 0, target));
    }
  }
}

/* ============================================================
   PESTS: brown planthopper / blast outbreaks + spread
   ============================================================ */
function spawnPestOutbreak() {
  const eligible = [];
  let totalW = 0;
  for (const t of field.tiles) {
    if (t.seeded > 0.08 && t.growth >= 6 && t.growth <= 92 && t.health > 15) {
      const w = 1 + (t.seeded > 0.9 ? 1.6 : 0) + (t.waterLevel > 0.84 ? 0.6 : 0);
      eligible.push({ t, w });
      totalW += w;
    }
  }
  if (eligible.length === 0) return false;
  let r = Math.random() * totalW, center = eligible[eligible.length - 1].t;
  for (const e of eligible) { r -= e.w; if (r <= 0) { center = e.t; break; } }
  const cluster = [center];
  const tryAdd = (px, pz, chance) => {
    if (px < 0 || px >= PADDY_N || pz < 0 || pz >= PADDY_N) return;
    const t = field.tiles[px * PADDY_N + pz];
    if (t.seeded > 0.06 && t.growth >= 3 && t.health > 12 && !cluster.includes(t) && Math.random() < chance) cluster.push(t);
  };
  tryAdd(center.px + 1, center.pz, 0.8); tryAdd(center.px - 1, center.pz, 0.8);
  tryAdd(center.px, center.pz + 1, 0.8); tryAdd(center.px, center.pz - 1, 0.8);
  tryAdd(center.px + 1, center.pz + 1, 0.45);
  for (let i = 0; i < cluster.length; i++) {
    const t = cluster[i];
    t.pestLevel = Math.max(t.pestLevel, i === 0 ? 0.52 + Math.random() * 0.14 : 0.34 + Math.random() * 0.14);
    t.health = Math.max(5, t.health - 5);
  }
  state.hadOutbreak = true;
  state.outbreakCount++;
  state.pestTimer = 78 + Math.random() * 32;
  world.field.staticDirty = false;
  sound.playWarning();
  ui.lastFieldKey = '';
  toast(`🐛 Sâu bệnh (rầy nâu / đạo ôn) bùng phát tại ô (${center.px + 1}, ${center.pz + 1})! Mở <b>Thuê công (H)</b> xử lý ngay.`, 'danger', 5000);
  return true;
}
function updatePestSim(dt) {
  const s = getStats();
  // Pests only become active once the field has been evenly sown and sowing has paused
  if (!weatherCanStart() && !state.hadOutbreak) {
    state.pestTimer = Math.max(state.pestTimer, 10);
    state.spreadTimer = 5.4;
    return;
  }
  // While a hired sprayer/drone is working, pests don't worsen or spread (lets the job finish cleanly)
  if (state.worker) { state.spreadTimer = 5.4; return; }
  const wm = WEATHER_META[state.weather] || WEATHER_META.sunny;
  const infected = [];
  for (const t of field.tiles) if (t.pestLevel > 0.03 && t.seeded > 0.03) infected.push(t);

  if (infected.length > 0) {
    state.spreadTimer -= dt * (state.weather === 'overcast' ? 1.2 : 1.0);
    // Untreated pests slowly worsen
    for (const t of infected) t.pestLevel = Math.min(0.95, t.pestLevel + 0.004 * dt);
    if (state.spreadTimer <= 0) {
      state.spreadTimer = 5.4;
      const snapshot = infected.slice();
      let newly = 0;
      const chance = state.weather === 'overcast' ? 0.22 : 0.13;
      for (const t of snapshot) {
        if (t.pestLevel < 0.2) continue;
        if (newly >= 4) break;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dz] of dirs) {
          const nx = t.px + dx, nz = t.pz + dz;
          if (nx < 0 || nx >= PADDY_N || nz < 0 || nz >= PADDY_N) continue;
          const nb = field.tiles[nx * PADDY_N + nz];
          if (nb.pestLevel > 0.04 || nb.seeded <= 0.04 || nb.growth > 99) continue;
          if (Math.random() < chance) {
            nb.pestLevel = Math.max(nb.pestLevel, 0.2 + Math.random() * 0.12);
            nb.health = Math.max(5, nb.health - 2);
            newly++;
            if (newly >= 4) break;
          }
        }
      }
      if (newly > 0 && state.time - (state._lastSpreadToast ?? -99) > 6) {
        state._lastSpreadToast = state.time;
        toast('🦗 Sâu bệnh đang lan sang các ô bên cạnh! Thuê công xịt thuốc (<b>H</b>) càng sớm càng tốt.', 'warning', 3600);
        sound.playWarning();
      }
    }
  } else {
    state.spreadTimer = 5.4;
  }

  const canSpawn = s.seededCount >= 6 && s.maxGrowth >= 5 && s.maxGrowth < 95 && state.worker === null;
  if (!canSpawn) return;
  state.pestTimer -= dt * wm.pestMult;
  if (state.pestTimer <= 0) {
    const ok = spawnPestOutbreak();
    if (!ok) state.pestTimer = 5;
  }
}

/* ============================================================
   RAT BURROWS / BUND LEAKS
   ============================================================ */
const BUND_TILES = [];
for (let gz = LAYOUT.bund.z0; gz <= LAYOUT.bund.z1; gz++) {
  for (let gx = LAYOUT.bund.x0; gx <= LAYOUT.bund.x1; gx++) {
    if (isBundRaw(gx, gz)) BUND_TILES.push({ gx, gz });
  }
}
function spawnLeak() {
  // pick a bund tile not already leaking & not too close to the shed/farm
  let cands = BUND_TILES.filter((b) => !state.leaks.some((l) => l.gx === b.gx && l.gz === b.gz));
  if (cands.length === 0) return;
  // Prefer tiles near the paddy sides where the player can see & reach easily
  const b = pick(cands);
  const x = tileX(b.gx), z = tileZ(b.gz), y = HEIGHT.bund;
  const group = new THREE.Group();
  const holeMat = M('#1f140c', { roughness: 1 });
  const rimMat = M('#6e4f2e', { roughness: 1 });
  addCyl(group, 0.27, 0.31, 0.055, rimMat, x, y + 0.025, z, { seg: 12, receive: true });
  addCyl(group, 0.2, 0.22, 0.065, holeMat, x, y + 0.035, z, { seg: 10 });
  addSphere(group, 0.16, holeMat, x, y + 0.03, z, { seg: 8, scale: [1, 0.25, 1] });
  // little mud pile
  addSphere(group, 0.14, rimMat, x + 0.24, y + 0.07, z - 0.16, { seg: 6, scale: [1, 0.5, 1] });
  // pulsing warning ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.055, 8, 26), new THREE.MeshBasicMaterial({ color: 0xff5a47, transparent: true, opacity: 0.95 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.08, z);
  group.add(ring);
  scene.add(group);

  const label = new WorldLabel(scene, 272, 82, 1.4);
  drawWarnLabel(label, { icon: '⚠️', title: 'Hang chuột', sub: 'Nhấn E để bịt bờ', color: '#ff6a55' });
  label.setPos(x, y + 1.45, z);
  label.setVisible(true);

  const leak = { gx: b.gx, gz: b.gz, x, z, y, group, ring, label, t: 0, emitAcc: 0 };
  state.leaks.push(leak);
  sound.playWarning();
  ui.lastContextKey = '';
  toast(`🕳️ Chuột đào hang bể bờ tại ô (${b.gx}, ${b.gz})! Nước đang rỉ ra — chạy tới nhấn <b>E</b> để bịt.`, 'danger', 4800);
}
function removeLeakVisual(leak) {
  if (leak.group) {
    scene.remove(leak.group);
    leak.group.traverse((o) => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); } });
  }
  if (leak.label) {
    leak.label.setVisible(false);
    scene.remove(leak.label.sprite);
    if (leak.label.texture) leak.label.texture.dispose();
    if (leak.label.material) leak.label.material.dispose();
  }
}
function patchLeak(leak) {
  const idx = state.leaks.indexOf(leak);
  if (idx < 0) return;
  removeLeakVisual(leak);
  state.leaks.splice(idx, 1);
  state.leaksPatched++;
  FX.emitMud(leak.x, leak.y + 0.25, leak.z, 10);
  FX.emitWater(leak.x, leak.y + 0.15, leak.z, 5, 0.8, 0.9);
  sound.playPatch();
  ui.lastContextKey = '';
  toast('🧱 Đã bịt hang chuột! Bờ ruộng kín trở lại, nước không còn rỉ.', 'success', 3000);
}
function updateLeaksSim(dt) {
  const s = getStats();
  for (const leak of state.leaks) {
    leak.t += dt;
    const pulse = 1 + 0.18 * Math.sin(leak.t * 5.2);
    leak.ring.scale.set(pulse, pulse, pulse);
    leak.ring.material.opacity = 0.55 + 0.4 * Math.sin(leak.t * 5.2);
    leak.label.setPos(leak.x, leak.y + 1.45 + Math.sin(leak.t * 3.0) * 0.05, leak.z);
    if (s.water > 0.02) {
      leak.emitAcc += dt;
      while (leak.emitAcc > 0.12) {
        leak.emitAcc -= 0.12;
        FX.emitWater(leak.x + rand(-0.12, 0.12), leak.y + 0.08, leak.z + rand(-0.12, 0.12), 2, 0.55, 0.9);
      }
    }
  }
  if (state.leaks.length === 0 && s.water > 0.27 && s.seededCount > 4 && s.maxGrowth > 6 && s.maxGrowth < 97) {
    state.leakTimer -= dt;
    if (state.leakTimer <= 0) {
      spawnLeak();
      state.leakTimer = 24 + Math.random() * 10;
    }
  } else if (state.leaks.length === 0) {
    state.leakTimer = Math.min(state.leakTimer, 15);
  }
}

/* ============================================================
   HIRED SPRAYERS (walker NPCs + drone)
   ============================================================ */
let _workerJobSeq = 1;
function collectSprayTargets(def, s) {
  const infected = field.tiles.filter((t) => t.pestLevel > 0.03 && t.seeded > 0.03);
  const set = new Map();
  const add = (t) => { if (t && t.seeded > 0.03) set.set(t.i, t); };
  for (const t of infected) {
    add(t);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const nx = t.px + dx, nz = t.pz + dz;
      if (nx < 0 || nx >= PADDY_N || nz < 0 || nz >= PADDY_N) continue;
      add(field.tiles[nx * PADDY_N + nz]);
    }
  }
  let list = Array.from(set.values());
  const isEdge = (t) => t.px === 0 || t.px === PADDY_N - 1 || t.pz === 0 || t.pz === PADDY_N - 1;
  if (def.id === 'tu') {
    // Sloppy: skips every 7th edge tile (~15% of edge tiles) -> pest can rebound at field edges
    const edges = list.filter(isEdge);
    const skipped = new Set();
    edges.forEach((t, i) => { if (i % 7 === 0) skipped.add(t.i); });
    list = list.filter((t) => !skipped.has(t.i));
    // nearest-neighbour route: finishes fast
    const ordered = [];
    let cx = POS.workerSpawn.x, cz = POS.workerSpawn.z;
    while (list.length) {
      let bi = 0, bd = 1e9;
      for (let i = 0; i < list.length; i++) {
        const d = Math.hypot(list[i].x - cx, list[i].z - cz);
        if (d < bd) { bd = d; bi = i; }
      }
      const t = list.splice(bi, 1)[0];
      ordered.push(t); cx = t.x; cz = t.z;
    }
    return ordered;
  }
  if (def.id === 'ba') {
    // Methodical row-by-row serpentine, covers all targets (98%+)
    list.sort((a, b) => (a.pz - b.pz) || ((a.pz % 2 === 0) ? (a.px - b.px) : (b.px - a.px)));
    return list;
  }
  list.sort((a, b) => (a.pz - b.pz) || (a.px - b.px));
  return list;
}

function startWalkerJob(def, s) {
  const tiles = collectSprayTargets(def, s);
  if (tiles.length === 0) {
    addMoney(def.price);
    toast('Không còn ô sâu bệnh nào để phun — đã hoàn tiền!', 'info', 2800);
    return;
  }
  const model = buildSprayWorkerModel(def);
  model.group.position.set(POS.workerSpawn.x, HEIGHT.grass, POS.workerSpawn.z);
  model.group.rotation.y = -Math.PI / 2;
  scene.add(model.group);
  const label = world.labels.worker;
  label.setVisible(true);
  state.worker = {
    kind: 'walker', def, model, label, tiles, idx: 0,
    x: POS.workerSpawn.x, z: POS.workerSpawn.z, y: HEIGHT.grass, rot: -Math.PI / 2,
    moving: false, walkPhase: 0, total: tiles.length, progress: 0, emitAcc: 0, jobId: _workerJobSeq++,
    labelAcc: 0
  };
  setMistActive(true);
}
/* ---------------- T70P drone jobs: spray / sow / spread fertilizer ---------------- */
function droneSeedTarget(t) { return clamp(0.68 + (t.noise || 0) * 0.16, 0.68, 0.84); }
function droneFertTarget(t) { return clamp(0.90 + (t.noise || 0) * 0.10, 0.9, 1.0); }
function applyDroneSowTile(t, variety) {
  if (t.lost || t.tilled < 0.3) return false;
  const wasEmpty = t.seeded <= 0.03;
  t.seeded = Math.max(t.seeded, droneSeedTarget(t));
  t.variety = variety;
  if (wasEmpty) {
    // Freshly sown: no green yet — seedlings emerge after SPROUT_DAYS (2 game days) in the mud
    t.sprouted = false; t.sproutT = 0; t.growth = 0; t.grass = 0; t.fallowT = 0; t.lossPct = 0;
  }
  return true;
}
function applyDroneFertTile(t) {
  if (t.lost) return false;
  t.fertLevel = Math.max(t.fertLevel || 0, droneFertTarget(t));
  return true;
}
/* Restore all four rotor arms + clear the dropped wing after a completed job */
function resetDroneWings() {
  const m = world.models.drone;
  if (m && m.parts) for (const r of m.parts.rotors) r.visible = true;
  if (world.models.droneWingDebris) world.models.droneWingDebris.visible = false;
  world.droneDebrisFall = null;
}
/* Point on the motorboat deck where the T70P rides */
function _t70pDeckPoint() {
  const b = t70pLog.boat;
  return { x: b.x + T70P_DECK_X * Math.cos(b.rot), z: b.z - T70P_DECK_X * Math.sin(b.rot), y: T70P_RIDE_Y };
}
function startDroneJob(mode, def, opts = {}) {
  const svc = DRONE.services[mode];
  const model = world.models.drone;
  resetDroneWings();
  // Motorboat leaves the east end of the south canal carrying the T70P; the remote pilot heads to the south bund
  const b = t70pLog.boat;
  b.phase = 'in'; b.x = POS.t70p.boatStartX; b.z = POS.t70p.dockZ; b.rot = Math.PI; b.moving = true; b.wakeAcc = 0;
  const op = t70pLog.op;
  op.active = true; op.visible = true; op.arrived = false; op.returning = false;
  op.x = POS.workerSpawn.x; op.z = POS.workerSpawn.z; op.y = groundHeight(op.x, op.z); op.rot = Math.PI / 2;
  op.walkPhase = 0; op.moving = true;
  const st = worldToTile(op.x, op.z);
  const goal = worldToTile(POS.t70p.opX, POS.t70p.opZ);
  op.path = findPath(st.gx, st.gz, goal.gx, goal.gz, canWalkFoot) || [];
  op.pathBack = findPath(goal.gx, goal.gz, st.gx, st.gz, canWalkFoot) || [];
  op.idx = 0;
  model.group.visible = true;
  model.group.scale.setScalar(1);
  const dp = _t70pDeckPoint();
  model.group.position.set(dp.x, dp.y, dp.z);
  if (world.models.t70pBoat) world.models.t70pBoat.group.visible = true;
  const label = world.labels.worker;
  label.setVisible(true);
  // Occasional tree-clipping accident during the sweep (decided when the job starts)
  const breakAt = Math.random() < DRONE.wingBreakChance ? rand(2.2, DRONE.duration - 1.6) : -1;
  state.worker = {
    kind: 'drone', mode, def, labelTitle: svc.label, model, label,
    phase: 'boat', t: 0, sprayT: 0, outT: 0, duration: DRONE.duration, baseDuration: DRONE.duration,
    x: dp.x, y: dp.y, z: dp.z, rot: b.rot,
    startX: dp.x, startZ: dp.z, startY: dp.y, total: 196, emitAcc: 0, labelAcc: 0, sfxAcc: 0,
    variety: opts.variety || state.selectedVariety,
    wingIntact: true, wingBroken: -1, wingBreakAt: breakAt, missSet: null, wobble: 0
  };
  setMistActive(false);
}
/* The T70P clips a tree: one rotor arm snaps off, the sweep slows down and misses some tiles */
function breakDroneWing(w) {
  if (!w || w.wingBroken >= 0 || w.phase !== 'spray') return false;
  const idx = randi(0, 3);
  w.wingIntact = false; w.wingBroken = idx;
  w.duration = w.baseDuration + DRONE.wingDurationPenalty;
  const miss = new Set();
  for (const t of field.tiles) if (Math.random() < DRONE.wingMissFrac) miss.add(t.i);
  if (miss.size === 0) miss.add(field.tiles[randi(0, field.tiles.length - 1)].i);
  w.missSet = miss;
  const rotors = w.model && w.model.parts ? w.model.parts.rotors : null;
  if (rotors && rotors[idx]) rotors[idx].visible = false;
  // The snapped rotor arm tumbles down onto the paddy and stays there until the next hire
  const deb = world.models.droneWingDebris;
  const fx = clamp(w.x, BOUNDS.paddyMinX + 0.4, BOUNDS.paddyMaxX - 0.4);
  const fz = clamp(w.z, BOUNDS.paddyMinZ + 0.4, BOUNDS.paddyMaxZ - 0.4);
  if (deb) {
    deb.visible = true;
    deb.position.set(fx, w.y, fz);
    world.droneDebrisFall = { t: 0, x: fx, z: fz, y0: w.y, y1: groundHeight(fx, fz) + 0.16, spin: rand(5, 9), seed: Math.random() * 6, done: false };
  }
  w.wobble = 0;
  const fee = Math.min(DRONE.repairFee, Math.max(0, state.money));
  if (fee > 0) addMoney(-fee);
  sound.playDanger(); sound.playSputter();
  FX.emitSparkle(w.x, w.y, w.z, 16, 1.1);
  FX.emitSmoke(w.x, w.y - 0.1, w.z, 1.0, true);
  ui.lastContextKey = '';
  toast(`⚠️ <b>Máy bay T70P va phải tán cây, gãy 1 cánh quạt!</b> Bay chậm hơn (${w.duration.toFixed(0)} giây) và phủ sót một số ô. Phí thay cánh: <b>${fmtMoney(fee)}</b>.`, 'warning', 5200);
  return true;
}
function setMistActive(on) {
  state.mistActive = !!on;
  if (sound.ready) sound.setMist(!!on);
}
/* Evaluate eligibility + per-condition checklist for a T70P service */
function droneChecks(mode) {
  const s = getStats();
  const svc = DRONE.services[mode];
  const checks = [];
  const busy = !!(state.worker || state.combine);
  checks.push({ label: 'Máy bay T70P đã mở khóa', ok: !!state.droneUnlocked, val: state.droneUnlocked ? 'Sẵn sàng' : 'Mở khóa sau vụ thu hoạch đầu tiên' });
  checks.push({ label: 'Không vướng công / máy gặt khác', ok: !busy, val: state.combine ? 'Máy gặt đang làm việc' : state.worker ? `${state.worker.labelTitle || state.worker.def.name} đang làm` : 'Sẵn sàng' });
  if (mode === 'sow') {
    checks.push({ label: 'Ruộng trống, sẵn sàng gieo sạ', ok: s.seededCount === 0 && !state.combine, val: s.seededCount === 0 ? 'Ruộng trống' : `${s.seededCount} ô đã có lúa` });
    checks.push({ label: 'Đất đã cày tơi toàn ruộng', ok: s.tilled >= 0.8 && s.lowTill === 0, val: `Đã cày ${Math.round(s.tilled * 100)}% (cần ≥80%)` });
    const st = Math.floor(state.seedStock[state.selectedVariety] || 0);
    checks.push({ label: `Đủ giống ${VARIETIES[state.selectedVariety].name} (${svc.seedUnits} đơn vị)`, ok: st >= svc.seedUnits, val: `${st}/${svc.seedUnits} đơn vị` });
  } else if (mode === 'fert') {
    checks.push({ label: 'Ruộng đang có lúa (chưa chín)', ok: s.seededCount > 0 && s.growth < 85, val: s.seededCount === 0 ? 'Ruộng trống' : `Lúa ${Math.round(s.growth)}% · ${riceAgeDays(s.growth)}/${CROP_DAYS} ngày` });
    checks.push({ label: 'Chưa bón phân đầy đủ', ok: s.fert < 0.8, val: `Đã bón ${Math.round(s.fert * 100)}%` });
  } else {
    checks.push({ label: 'Có sâu bệnh cần xử lý', ok: s.infected > 0, val: `${s.infected} ô nhiễm` });
  }
  checks.push({ label: 'Đủ tiền thuê dịch vụ', ok: state.money >= svc.fee, val: `${fmtMoney(state.money)} / ${fmtMoney(svc.fee)}` });
  return { mode, fee: svc.fee, checks, ok: checks.every((c) => c.ok) };
}
function startDroneService(mode, opts = {}) {
  const chk = droneChecks(mode);
  if (!chk.ok) {
    const fail = chk.checks.find((c) => !c.ok) || chk.checks[0];
    return { ok: false, reason: fail ? `${fail.label}: ${fail.val}` : 'Chưa đủ điều kiện.' };
  }
  const svc = DRONE.services[mode];
  addMoney(-svc.fee);
  if (mode === 'sow') {
    const variety = opts.variety || state.selectedVariety;
    state.seedStock[variety] = Math.max(0, (state.seedStock[variety] || 0) - svc.seedUnits);
    state.selectedVariety = variety;
    state.fieldVariety = variety;
    if (state.firstSowTime === null) state.firstSowTime = state.time;
    state.lastSowTime = state.time;
    state.ripeNotified = false; state.dryReadyNotified = false;
    startDroneJob('sow', svc, { variety });
  } else if (mode === 'fert') {
    startDroneJob('fert', svc, {});
  } else {
    startDroneJob('spray', WORKERS.find((w) => w.id === 'drone'), {});
  }
  closeModal();
  ui.lastContextKey = ''; ui.lastFieldKey = ''; ui.lastSeedKey = '';
  sound.playClick();
  toast(`${svc.icon} Đã thuê <b>${svc.name}</b> (−${fmtMoney(svc.fee)}). Thuyền máy đang chở T70P tới bến, tài xế cầm remote ra bờ ruộng!`, 'success', 3800);
  return { ok: true };
}
function confirmDroneService(mode) {
  if (state.modalOpen) closeModal();
  const r = startDroneService(mode);
  if (!r.ok) {
    toast(`Chưa thể thuê: ${r.reason}`, 'warning', 3200);
    openDroneModal();
  }
}
function hireWorker(id) {
  if (!state.started) return;
  if (id === 'drone') {
    const r = startDroneService('spray');
    if (!r.ok) toast(r.reason, 'warning', 3200);
    return;
  }
  if (state.worker) {
    toast('Đang có công / máy bay làm việc — đợi xong rồi thuê tiếp nhé!', 'warning', 3000);
    return;
  }
  const def = WORKERS.find((w) => w.id === id);
  if (!def) return;
  const s = getStats();
  if (s.infected === 0) {
    toast('🌿 Ruộng chưa phát hiện sâu bệnh — chưa cần thuê công!', 'info', 3000);
    return;
  }
  if (!canBuyOnCredit(def.price)) {
    toast(`Không đủ tiền thuê <b>${def.name}</b> (cần ${fmtMoney(def.price)} — hiện có ${fmtMoney(state.money)}) và đã chạm hạn mức tạm ứng ${fmtMoney(DISASTER.creditLimit)}!`, 'warning', 3600);
    return;
  }
  addMoney(-def.price);
  closeModal();
  startWalkerJob(def, s);
  ui.lastContextKey = '';
  toast(`Đã thuê <b>${def.name}</b> (−${fmtMoney(def.price)}). Công đang vào ruộng...`, 'success', 3400);
}
function finishWorkerJob() {
  const w = state.worker;
  if (!w) return;
  const mode = w.mode || 'spray';
  if (w.kind === 'walker') {
    if (w.model && w.model.group && w.model.group.parent) scene.remove(w.model.group);
  }
  // (drone stays visible: it has just landed back on the motorboat, which now carries it away)
  w.label.setVisible(false);
  state.worker = null;
  state.mistActive = false;
  if (sound.ready) sound.setMist(false);
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  const dmg = w.kind === 'drone' && w.wingBroken >= 0;
  if (w.kind === 'walker' || mode === 'spray') {
    state.sprayJobsDone++;
    const s = getStats();
    if (s.infected === 0) {
      sound.playSuccess();
      toast(`<b>${w.def.name}</b> đã phun xong — ruộng sạch sâu bệnh 100%!`, 'success', 3600);
    } else {
      sound.playWarning();
      toast(`<b>${w.def.name}</b> đã xong nhưng còn sót <b>${s.infected} ô</b> sâu bệnh${dmg ? ' (do gãy cánh quạt)' : ''}! Hãy thuê lại hoặc xử lý tiếp.`, 'warning', 4800);
    }
  } else if (mode === 'sow') {
    state.droneSowRuns = (state.droneSowRuns || 0) + 1;
    const s = getStats();
    sound.playSuccess();
    toast(`🌾 <b>Máy bay T70P</b> đã gieo sạ xong! Mật độ trung bình <b>${Math.round(s.seeded * 100)}%</b>${dmg ? ' — một số ô bị sót giống do gãy cánh quạt' : ' — chuẩn đều khắp ruộng'}.`, 'success', 4400);
    checkTutorial(s);
  } else if (mode === 'fert') {
    state.fertRuns = (state.fertRuns || 0) + 1;
    sound.playSuccess();
    toast(`🌱 <b>Máy bay T70P</b> đã rải phân xong! Lúa sinh trưởng nhanh hơn <b>+22%</b> và năng suất <b>+15%</b>${dmg ? ' (một số ô bị bỏ sót do gãy cánh quạt)' : ''}.`, 'success', 4400);
  }
}
function updateWalker(w, dt) {
  const target = w.tiles[w.idx];
  if (!target) { finishWorkerJob(); return; }
  const dx = target.x - w.x, dz = target.z - w.z;
  const dist = Math.hypot(dx, dz);
  const speed = w.def.speed;
  if (dist > 0.02) {
    const step = Math.min(dist, speed * dt);
    w.x += dx / dist * step; w.z += dz / dist * step;
    w.rot = angleDamp(w.rot, Math.atan2(dx, dz), 11, dt);
    w.moving = true; w.walkPhase += step * 3.3;
  } else {
    w.moving = false;
  }
  w.y = damp(w.y, groundHeight(w.x, w.z), 13, dt);

  // Spray mist from the wand while walking
  w.emitAcc += dt;
  const nozzleF = 0.58;
  const nx = w.x + Math.sin(w.rot) * nozzleF, nz = w.z + Math.cos(w.rot) * nozzleF;
  while (w.emitAcc > 0.05) {
    w.emitAcc -= 0.05;
    FX.emitMist(nx + rand(-0.22, 0.22), w.y + 0.68, nz + rand(-0.22, 0.22), 2, 0.44, 0.32);
  }

  // Arrive at target: spray it (pest -> 0) and advance
  if (dist < 0.62) {
    target.pestLevel = 0;
    FX.emitMistBurst(target.x, w.y + 0.35, target.z, 10, 0.8);
    // also wipe any adjacent infected tile right under the spray
    for (const t of field.tiles) {
      if (t.pestLevel > 0.02 && Math.hypot(t.x - w.x, t.z - w.z) < 0.85) t.pestLevel = 0;
    }
    w.idx++;
    w.progress = clamp01(w.idx / w.total);
    if (w.idx >= w.tiles.length) {
      world.models.player.group.visible = player.mode !== 'tiller';
      finishWorkerJob();
      return;
    }
  }

  // Model + pose
  const g = w.model.group;
  g.position.set(w.x, w.y, w.z);
  g.rotation.y = w.rot;
  animateFarmer(w.model, w.walkPhase, w.moving ? 1 : 0, 0);
  const parts = w.model.parts;
  parts.armR.rotation.x = -1.02 + Math.sin(w.walkPhase * 2.2) * 0.08;
  parts.armR.rotation.z = 0.18;
  world.models.player.group.visible = player.mode !== 'tiller'; // keep player visible, just guard
}

function updateDrone(w, dt) {
  const model = w.model;
  const g = model.group;
  const mode = w.mode || 'spray';
  const b = t70pLog.boat, op = t70pLog.op;
  // Phase 0: the drone rides on the motorboat until it docks AND the remote pilot is in position
  if (w.phase === 'boat') {
    const dp = _t70pDeckPoint();
    w.x = dp.x; w.y = dp.y; w.z = dp.z;
    w.rot = b.rot;
    g.position.set(w.x, w.y, w.z);
    g.rotation.set(0, b.rot, Math.sin(tSec * 3.0) * 0.02);
    if (b.phase === 'docked' && op.arrived && !op.returning) {
      w.phase = 'in'; w.t = 0;
      w.startX = w.x; w.startZ = w.z; w.startY = w.y;
      FX.emitChaff(w.x, w.y, w.z, 8, 0.9);
      sound.playSeed();
    }
    return;
  }
  w.emitAcc += dt;
  let spin = 34;
  if (w.phase === 'in') {
    w.t += dt;
    const k = smoothstep(0, 1, clamp01(w.t / 1.15));
    const startX = w.startX, startZ = w.startZ, startY = (typeof w.startY === 'number' ? w.startY : 4.2);
    const endX = 10.15, endZ = -10.35;
    w.x = lerp(startX, endX, k); w.z = lerp(startZ, endZ, k);
    w.y = lerp(startY, 4.2, k) + Math.sin(w.t * 5) * 0.06 + Math.sin(k * Math.PI) * 0.9;
    w.rot = angleDamp(w.rot, -Math.PI / 2, 4, dt);
    if (w.t >= 1.15) { w.phase = 'spray'; w.sprayT = 0; setMistActive(mode === 'spray'); }
  } else if (w.phase === 'spray') {
    w.sprayT = Math.min(w.duration, w.sprayT + dt);
    // Occasional mid-sweep accident: clips a tree → one wing snaps off, longer & patchier sweep
    if (w.wingIntact && w.wingBreakAt >= 0 && w.sprayT >= w.wingBreakAt) breakDroneWing(w);
    const laneDur = w.duration / 5;
    const lane = Math.min(4, Math.floor(w.sprayT / laneDur));
    const localT = clamp01((w.sprayT - lane * laneDur) / laneDur);
    const even = lane % 2 === 0;
    const xa = even ? 10.15 : -10.15, xb = even ? -10.15 : 10.15;
    w.x = lerp(xa, xb, localT);
    w.z = lerp(-10.35, 7.35, lane / 4);
    w.y = 4.2 + Math.sin(w.sprayT * 5.2) * 0.1 - (w.wingBroken >= 0 ? 0.35 : 0);
    w.rot = angleDamp(w.rot, even ? -Math.PI / 2 : Math.PI / 2, 5, dt);

    // Payload particles while sweeping
    while (w.emitAcc > 0.035) {
      w.emitAcc -= 0.035;
      if (mode === 'spray') {
        FX.emitMist(w.x + rand(-0.9, 0.9), w.y - 0.45, w.z + rand(-0.9, 0.9), 1, 0.45, 0.05);
        FX.emitMist(w.x + rand(-1.25, 1.25), 0.95 + rand(0, 0.5), w.z + rand(-1.4, 1.4), 1, 0.55, 0.12);
      } else if (mode === 'sow') {
        const tx = clamp(w.x + rand(-1.2, 1.2), BOUNDS.paddyMinX + 0.3, BOUNDS.paddyMaxX - 0.3);
        const tz = clamp(w.z + rand(-1.3, 1.3), BOUNDS.paddyMinZ + 0.3, BOUNDS.paddyMaxZ - 0.3);
        FX.emitDroneSeed(w.x, w.y - 0.35, w.z, tx, tz, 1);
      } else {
        const tx = clamp(w.x + rand(-1.2, 1.2), BOUNDS.paddyMinX + 0.3, BOUNDS.paddyMaxX - 0.3);
        const tz = clamp(w.z + rand(-1.3, 1.3), BOUNDS.paddyMinZ + 0.3, BOUNDS.paddyMaxZ - 0.3);
        FX.emitFert(w.x, w.y - 0.35, w.z, tx, tz, 1);
      }
    }
    if (mode !== 'spray') {
      w.sfxAcc = (w.sfxAcc || 0) + dt;
      if (w.sfxAcc > 0.55) { w.sfxAcc = 0; sound.playSeed(); }
    }
    // Apply the payload to every tile under the sweep lane (a snapped wing makes the spray pattern miss some tiles)
    const miss = w.missSet;
    for (const t of field.tiles) {
      if (miss && miss.has(t.i)) continue;
      if (Math.abs(t.x - w.x) < 1.3 && Math.abs(t.z - w.z) < 2.05) {
        if (mode === 'spray') { if (t.pestLevel > 0.02) t.pestLevel = 0; }
        else if (mode === 'sow') applyDroneSowTile(t, w.variety);
        else applyDroneFertTile(t);
      }
    }
    if (w.sprayT >= w.duration) {
      // Guarantee coverage at the end of the pass — except tiles skipped because of the broken wing
      if (mode === 'spray') {
        for (const t of field.tiles) if (!(miss && miss.has(t.i))) t.pestLevel = 0;
      } else if (mode === 'sow') {
        for (const t of field.tiles) {
          if (miss && miss.has(t.i)) {
            // Thin, patchy stand where the damaged wing dropped no seed (still grows so the crop can ripen)
            if (!t.lost && t.tilled >= 0.3) {
              const wasEmpty = t.seeded <= 0.03;
              t.seeded = Math.max(t.seeded, 0.22 + (t.noise || 0) * 0.12);
              t.variety = w.variety;
              if (wasEmpty) { t.sprouted = false; t.sproutT = 0; t.growth = 0; t.grass = 0; t.fallowT = 0; t.lossPct = 0; }
            }
          } else applyDroneSowTile(t, w.variety);
        }
        state.fieldVariety = w.variety;
        state.lastSowTime = state.time;
        if (state.firstSowTime === null) state.firstSowTime = state.time;
      } else {
        for (const t of field.tiles) if (!(miss && miss.has(t.i))) applyDroneFertTile(t);
      }
      world.field.staticDirty = true;
      w.phase = 'out'; w.outT = 0;
      w.outStartX = w.x; w.outStartZ = w.z; w.outStartY = w.y;
      setMistActive(false);
    }
  } else {
    // Fly back to the motorboat, land on its deck
    w.outT += dt;
    const k = smoothstep(0, 1, clamp01(w.outT / 1.3));
    const dp = _t70pDeckPoint();
    w.x = lerp(w.outStartX ?? -10.15, dp.x, k);
    w.z = lerp(w.outStartZ ?? 7.35, dp.z, k);
    w.y = lerp(w.outStartY ?? 4.2, dp.y, k) + Math.sin(k * Math.PI) * 0.7;
    w.rot = angleDamp(w.rot, b.rot, 4, dt);
    spin = 40;
    if (w.outT >= 1.3) {
      // Landed: the boat heads home with the drone, the pilot walks back to the village, job completes
      b.phase = 'out'; b.moving = true; b.wakeAcc = 0;
      op.arrived = false; op.returning = true;
      if (op.pathBack && op.pathBack.length) { op.path = op.pathBack; op.idx = 0; }
      setMistActive(false);
      finishWorkerJob();
      return;
    }
  }
  // Transform (damaged drone wobbles & tilts toward the missing rotor)
  if (w.wingBroken >= 0) w.wobble = Math.min(1, (w.wobble || 0) + dt * 0.9);
  const dmg = w.wingBroken >= 0;
  const wob = dmg ? (0.06 + (w.wobble || 0) * 0.07) : 0.035;
  g.position.set(w.x, w.y + (dmg ? Math.sin(tSec * 19) * 0.05 * (w.wobble || 0) : 0), w.z);
  g.rotation.y = w.rot;
  g.rotation.z = Math.sin(tSec * (dmg ? 10.5 : 2.4)) * wob + (dmg ? 0.15 * (w.wobble || 0) : 0);
  g.rotation.x = Math.cos(tSec * (dmg ? 8.5 : 2.0)) * wob * 0.6;
  for (let i = 0; i < model.parts.rotors.length; i++) {
    const r = model.parts.rotors[i];
    if (r.visible) r.rotation.y += spin * dt * (dmg ? 0.9 : 1);
  }
}

/* ============================================================
   T70P LOGISTICS — motorboat (brings/returns the drone) + remote pilot NPC
   ============================================================ */
function updateT70pLog(dt) {
  const b = t70pLog.boat, op = t70pLog.op;
  const boatModel = world.models.t70pBoat;
  const pilotModel = world.models.dronePilot;
  const hasDroneJob = !!(state.worker && state.worker.kind === 'drone');

  // --- Motorboat along the south canal
  if (b.phase === 'in' || b.phase === 'out') {
    const dir = b.phase === 'in' ? -1 : 1;
    const targetX = b.phase === 'in' ? POS.t70p.dockX : POS.t70p.boatStartX;
    b.rot = dir < 0 ? Math.PI : 0;
    b.moving = true;
    b.x += dir * 5.0 * dt;
    let arrived = false;
    if (dir < 0 && b.x <= targetX) { b.x = targetX; arrived = true; }
    if (dir > 0 && b.x >= targetX) { b.x = targetX; arrived = true; }
    // wake / foam behind the stern
    b.wakeAcc = (b.wakeAcc || 0) + dt;
    while (b.wakeAcc > 0.055) {
      b.wakeAcc -= 0.055;
      const sternX = b.x - dir * 1.9;
      FX.emitSplash(sternX + rand(-0.2, 0.2), HEIGHT.canalWater + 0.06, b.z + rand(-0.45, 0.45), 1, -dir * 0.65, 0, 0.5);
      if (Math.random() < 0.35) FX.emitWater(sternX, HEIGHT.canalWater + 0.04, b.z + rand(-0.35, 0.35), 1, 0.45, 0.8);
    }
    if (arrived) {
      b.moving = false;
      if (b.phase === 'in') {
        b.phase = 'docked';
        FX.emitSplash(b.x, HEIGHT.canalWater + 0.12, b.z + 0.4, 9, 0, 0, 0.8);
      } else {
        b.phase = 'idle';
        if (boatModel && !hasDroneJob) boatModel.group.visible = false;
        const dm = world.models.drone;
        if (dm && !hasDroneJob) dm.group.visible = false;
      }
    }
  } else if (b.phase === 'docked') {
    b.moving = false;
  }
  if (boatModel) {
    if (b.phase === 'idle') boatModel.group.visible = false;
    else {
      boatModel.group.visible = true;
      boatModel.group.position.set(b.x, HEIGHT.canalWater + 0.02, b.z);
      boatModel.group.rotation.y = b.rot;
      boatModel.parts.prop.rotation.x += (b.moving ? 28 : 3) * dt;
    }
  }
  // While no drone job is active (boat leaving after landing), the drone rides on the deck
  if (!hasDroneJob) {
    const dm = world.models.drone;
    if (dm) {
      if (b.phase === 'out') {
        const dp = _t70pDeckPoint();
        dm.group.visible = true;
        dm.group.position.set(dp.x, dp.y, dp.z);
        dm.group.rotation.set(0, b.rot, 0);
      } else if (b.phase === 'idle') {
        dm.group.visible = false;
      }
    }
  }

  // --- Snapped rotor arm tumbling down onto the paddy
  const fall = world.droneDebrisFall;
  if (fall && !fall.done) {
    const deb = world.models.droneWingDebris;
    fall.t += dt;
    const k = clamp01(fall.t / 1.1);
    const y = lerp(fall.y0, fall.y1, k * k);
    if (deb) {
      deb.position.set(fall.x + Math.sin(fall.seed + k * 6) * 0.3 * (1 - k), y, fall.z + Math.cos(fall.seed * 1.7) * 0.25 * (1 - k));
      deb.rotation.x = fall.seed + k * fall.spin;
      deb.rotation.z = k * fall.spin * 0.6;
    }
    if (k >= 1) fall.done = true;
  }

  // --- Remote pilot NPC: walks to the south bund, stands there holding the remote while the drone works, walks back
  if (op.active && pilotModel) {
    if (!op.arrived) {
      let remaining = 5.2 * dt;
      let guard = 0;
      while (remaining > 0.0001 && guard++ < 8) {
        let tx, tz;
        if (op.path && op.idx < op.path.length) { tx = tileX(op.path[op.idx].gx); tz = tileZ(op.path[op.idx].gz); }
        else if (op.returning) { tx = POS.workerSpawn.x; tz = POS.workerSpawn.z; }
        else { tx = POS.t70p.opX; tz = POS.t70p.opZ; }
        const ddx = tx - op.x, ddz = tz - op.z, dd = Math.hypot(ddx, ddz);
        if (dd <= remaining) {
          op.x = tx; op.z = tz; remaining -= dd;
          if (op.path && op.idx < op.path.length) op.idx++;
          else { op.arrived = true; break; }
        } else {
          op.x += ddx / dd * remaining; op.z += ddz / dd * remaining;
          op.rot = angleDamp(op.rot, Math.atan2(ddx, ddz), 15, dt);
          remaining = 0;
        }
      }
      op.moving = !op.arrived;
      if (op.arrived) {
        op.moving = false;
        if (op.returning) { op.active = false; op.visible = false; }
        else op.rot = Math.PI; // face north, toward the paddy
      }
      if (op.moving) op.walkPhase += 5.2 * dt * 3.4;
    } else {
      op.moving = false;
      op.rot = angleDamp(op.rot, Math.PI, 5, dt);
      op.walkPhase += dt * 1.5;
    }
    if (op.active) {
      op.y = damp(op.y, groundHeight(op.x, op.z), 14, dt);
      const g = pilotModel.group;
      g.visible = true;
      g.position.set(op.x, op.y, op.z);
      g.rotation.y = op.rot;
      animateFarmer(pilotModel, op.walkPhase, op.moving ? 1 : 0, 0);
      const parts = pilotModel.parts;
      if (op.arrived && !op.returning) {
        // Both arms forward gripping the remote controller, gentle steering sway
        const sway = Math.sin(tSec * 2.2) * 0.05;
        parts.armL.rotation.x = -1.24 + sway; parts.armR.rotation.x = -1.24 - sway;
        parts.armL.rotation.z = -0.24; parts.armR.rotation.z = 0.24;
        if (parts.remote) parts.remote.position.y = 0.9 + Math.sin(tSec * 2.6) * 0.012;
      }
    } else {
      pilotModel.group.visible = false;
    }
  } else if (pilotModel) {
    pilotModel.group.visible = false;
  }
}

function updateWorkers(dt) {
  updateT70pLog(dt);
  const w = state.worker;
  if (!w) return;
  if (w.kind === 'walker') updateWalker(w, dt); else updateDrone(w, dt);
}

/* ============================================================
   COMBINE HARVESTER
   ============================================================ */
function buildCombinePath() {
  // Paddy spans x in [-9.75, 11.25]; lanes sit slightly inside both edges so the 2.5-wide header covers every tile
  const eastX = 10.72, westX = -9.22;
  const pts = [{ x: 14.3, z: tileZ(LAYOUT.paddy.z0) }, { x: eastX, z: tileZ(LAYOUT.paddy.z0) }];
  for (let pz = 0; pz < PADDY_N; pz++) {
    const z = tileZ(LAYOUT.paddy.z0 + pz);
    const even = pz % 2 === 0;
    const sx = even ? eastX : westX, ex = even ? westX : eastX;
    if (pz > 0) pts.push({ x: sx, z });
    pts.push({ x: ex, z });
  }
  pts.push({ x: 14.7, z: tileZ(LAYOUT.paddy.z1) });
  return pts;
}
function startCombine() {
  const pts = buildCombinePath();
  const cum = [0];
  for (let i = 0; i < pts.length - 1; i++) cum.push(cum[i] + Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z));
  const total = cum[cum.length - 1];
  // Plan how many 10–30 sacks this harvest will fill (bags appear on the east bund as the combine works)
  let estKg = 0;
  for (const t of field.tiles) {
    if (t.seeded > 0.03) {
      const tv = VARIETIES[t.variety || state.fieldVariety || state.selectedVariety] || VARIETIES.OM18;
      estKg += 4.4 * tv.yieldMult * t.seeded * clamp01(t.health / 100) * (1 + 0.15 * clamp01(t.fertLevel || 0));
    }
  }
  state.bagPlan = bagsForKg(estKg);
  state.riceBoatModalOpened = false;
  setRiceSacksVisible(0);
  // Grain shuttle cart (xe kéo lúa) starts from the lane east of the bund and shuttles sacks from the combine to the block
  const hc = state.harvestCart;
  hc.active = true; hc.phase = 'toCombine'; hc.x = HARVEST_CART.startX; hc.z = HARVEST_CART.startZ; hc.rot = Math.PI;
  hc.t = 0; hc.carrying = 0; hc.deliveredBags = 0; hc.totalBags = state.bagPlan; hc.finishing = false;
  hc.loadAcc = 0; hc.moving = false; hc.loadTarget = 0; hc.exitPending = false; hc.wheelSpin = 0;
  if (world.models.harvestCart) {
    world.models.harvestCart.group.visible = true;
    world.models.harvestCart.parts.loadSacks.forEach((s) => { s.visible = false; });
  }
  const model = world.models.combine;
  model.group.visible = true;
  model.parts.auger.visible = false;
  model.group.position.set(pts[0].x, groundHeight(pts[0].x, pts[0].z) + 0.02, pts[0].z);
  model.group.rotation.set(0, -Math.PI / 2, 0);
  world.labels.combine.setVisible(true);
  state.combine = {
    pts, cum, total, dist: 0, speed: 13.5, x: pts[0].x, z: pts[0].z, rot: -Math.PI / 2,
    progress: 0, harvested: new Set(), sacksShown: 0, emitAcc: 0, chaffAcc: 0,
    // Moisture is judged from field condition when harvesting started (rain mid-harvest won't penalise a drained field)
    waterRef: getStats().water
  };
  state.combineCalls++; state.combineUsed = true; state.harvestCalledOnce = true;
  sound.playHorn();
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  toast('🚜 Máy gặt đập liên hợp đang vào ruộng! Cắt lúa chín & xếp bao lên bờ phía Đông...', 'info', 4200);
}
function callCombine() {
  if (!state.started) return;
  if (state.sale && state.sale.active) { toast('🧑‍🌾 Công đoàn đang bốc lúa xuống ghe — đợi bán xong mới gặt vụ mới nhé!', 'warning', 2600); return; }
  const s = getStats();
  if (state.combine) { toast('Máy gặt đang làm việc mà!', 'info', 2200); return; }
  if (s.seededCount === 0) { toast('Ruộng chưa có lúa để gặt! Hãy cày, sạ và chăm sóc một vụ đã.', 'info', 3000); return; }
  if (state.worker) { toast('Công phun thuốc đang làm việc — đợi xong rồi gọi máy gặt nhé!', 'warning', 3000); return; }
  if (s.growth < 95) { toast(`Lúa chưa chín đều (trung bình <b>${s.growth.toFixed(0)}%</b> — cần ≥95%)!`, 'warning', 3000); return; }
  if (s.water > 0.20) { toast(`Ruộng còn ẩm (nước <b>${s.water.toFixed(2)}</b> — cần ≤0.20). Hãy mở cống <b>xả nước (R)</b> rồi đợi!`, 'warning', 3400); return; }
  if (!canBuyOnCredit(250000)) { toast(`Không đủ tiền thuê máy gặt (cần <b>250.000 ₫</b>) và đã chạm hạn mức tạm ứng ${fmtMoney(DISASTER.creditLimit)}!`, 'warning', 3200); return; }
  closeModal();
  addMoney(-250000);
  startCombine();
}
function harvestTile(t, method) {
  if (!t) return 0;
  if (t.lost) { t.seeded = 0; t.growth = 0; t.sprouted = false; t.sproutT = 0; t.lossPct = 0; return 0; }   // eroded outlet tile: never a crop
  if (t.seeded <= 0.03) return 0;
  const vari = t.variety || state.fieldVariety || state.selectedVariety;
  const v = VARIETIES[vari] || VARIETIES.OM18;
  const density = t.seeded;
  const densityFactor = density < 0.55 ? density / 0.55 : density > 0.9 ? Math.max(0.6, 1 - (density - 0.9) * 1.4) : 1.0;
  const healthFactor = clamp01(t.health / 100);
  const tillFactor = 0.65 + 0.35 * clamp01(t.tilled);
  const maturity = t.growth >= 95 ? 1 : 0.55;
  let kg = 4.4 * v.yieldMult * density * densityFactor * healthFactor * tillFactor * maturity;
  kg *= (1 + 0.15 * clamp01(t.fertLevel || 0));   // NPK fertilizer yield bonus (+15% at full)
  const weatherLoss = clamp01(t.lossPct || 0);     // grain lost to storms / droughts / flood season (thất thoát lúa)
  kg *= (1 - weatherLoss);
  if (method === 'manual') kg *= 0.9;
  const quality = clamp((t.health / 100) * (1 - 0.5 * Math.max(0, t.pestLevel - 0.05)) * (density > 0.9 ? 0.88 : 1) * (1 - 0.35 * weatherLoss), 0.05, 1);
  let waterForMoisture = t.waterLevel;
  if (method === 'combine' && state.combine && typeof state.combine.waterRef === 'number') waterForMoisture = Math.min(waterForMoisture, state.combine.waterRef);
  const moisture = clamp((waterForMoisture - 0.2) / 0.6, 0, 0.35);
  let lot = state.lots.find((l) => l.variety === vari);
  if (!lot) { lot = { variety: vari, kg: 0, qKg: 0, mKg: 0 }; state.lots.push(lot); }
  lot.kg += kg; lot.qKg += kg * quality; lot.mKg += kg * moisture;
  state.harvestedKgTotal += kg;
  // Reset tile for the next crop (stubble left below sowing threshold — re-till before replanting).
  // Fallow grass starts re-growing on the empty stubble right after cutting (full cover in 3 game days).
  t.tilled = 0.25; t.seeded = 0; t.growth = 0; t.pestLevel = 0; t.health = 100; t.variety = null; t.fertLevel = 0;
  t.sprouted = false; t.sproutT = 0; t.grass = 0.12; t.fallowT = 0; t.lossPct = 0;
  world.field.staticDirty = true;
  ui.lastFieldKey = '';
  // The whole field has been harvested → next sale earns one home upgrade
  if (field.tiles.every((x) => x.seeded <= 0.03)) state.seasonUpgradePending = true;
  return kg;
}
function tryManualHarvest(tile) {
  if (!tile) return;
  if (state.sale && state.sale.active) { toast('🧑‍🌾 Đang bốc lúa xuống ghe bán — đợi bán xong rồi gặt tiếp nhé!', 'info', 2400); return; }
  if (tile.seeded <= 0.03) { toast('Ô này không có lúa để gặt.', 'info', 2000); return; }
  if (tile.growth < 85) { toast(`Lúa chưa chín (${tile.growth.toFixed(0)}% — cần ≥85% để gặt tay)!`, 'warning', 2400); return; }
  const wet = tile.waterLevel > 0.2;
  const kg = harvestTile(tile, 'manual');
  FX.emitChaff(tile.x, 0.6, tile.z, 12, 1.2);
  FX.emitSparkle(tile.x, 0.7, tile.z, 5, 0.5);
  sound.playHarvestSwish();
  ui.lastContextKey = '';
  toast(`🌾 Đã gặt tay ô (${tile.px + 1}, ${tile.pz + 1}): <b>+${kg.toFixed(1)} kg</b> lúa.${wet ? ' <i>(Ruộng còn ẩm — sẽ bị trừ giá!)</i>' : ''}`, 'success', 3000);
}
function updateCombine(dt) {
  const c = state.combine;
  if (!c) return;
  c.dist += c.speed * dt;
  if (c.dist >= c.total) { finishCombine(); return; }
  let seg = 0;
  while (seg < c.pts.length - 2 && c.dist > c.cum[seg + 1]) seg++;
  const a = c.pts[seg], b = c.pts[seg + 1];
  const segLen = c.cum[seg + 1] - c.cum[seg];
  const tt = segLen > 0 ? (c.dist - c.cum[seg]) / segLen : 0;
  const prevX = c.x, prevZ = c.z;
  c.x = lerp(a.x, b.x, tt); c.z = lerp(a.z, b.z, tt);
  const dirX = b.x - a.x, dirZ = b.z - a.z;
  if (Math.abs(dirX) + Math.abs(dirZ) > 1e-4) c.rot = angleDamp(c.rot, Math.atan2(dirX, dirZ), 11, dt);
  c.progress = clamp01(c.dist / c.total);

  // Header position ahead of the machine
  const hx = c.x + Math.sin(c.rot) * 1.15, hz = c.z + Math.cos(c.rot) * 1.15;
  for (let i = 0; i < field.tiles.length; i++) {
    const t = field.tiles[i];
    if (c.harvested.has(t.i)) continue;
    if (t.seeded > 0.04 && t.growth >= 60 && Math.hypot(t.x - hx, t.z - hz) < 1.28) {
      harvestTile(t, 'combine');
      c.harvested.add(t.i);
      FX.emitChaff(t.x, 0.75, t.z, 5, 1.1);
      if (Math.random() < 0.5) FX.emitSparkle(t.x, 0.8, t.z, 2, 0.45);
    }
  }
  // Chaff flying out the back
  c.chaffAcc += dt;
  while (c.chaffAcc > 0.04) {
    c.chaffAcc -= 0.04;
    FX.emitChaff(c.x - Math.sin(c.rot) * 1.0 + rand(-0.7, 0.7), 0.7 + rand(0, 0.5), c.z - Math.cos(c.rot) * 1.0 + rand(-0.7, 0.7), 2, 1.2);
  }
  // (The rice-sack block on the east bund is filled by the grain shuttle cart — see updateHarvestCart().)
  // Exhaust smoke
  c.emitAcc += dt;
  while (c.emitAcc > 0.1) {
    c.emitAcc -= 0.1;
    const gy = groundHeight(c.x, c.z) + 0.02;
    const ex = _rotatedOffset(c.x, gy, c.z, c.rot, -0.8, 2.58, -0.18);
    FX.emitSmoke(ex.x, ex.y, ex.z, 1.05, false);
  }
  // Model transform
  const model = world.models.combine;
  const gy = damp(model.group.position.y, groundHeight(c.x, c.z) + 0.02, 10, dt);
  model.group.position.set(c.x, gy + Math.sin(tSec * 16) * 0.012, c.z);
  model.group.rotation.set(Math.sin(tSec * 9) * 0.008, c.rot, Math.sin(tSec * 7) * 0.01);
  const wStep = c.speed * dt;
  for (const w of model.parts.wheels) w.rotation.x += wStep / 0.55;
  model.parts.reel.rotation.x -= 7.5 * dt;
  const moved = Math.hypot(c.x - prevX, c.z - prevZ);
  if (moved > 0.0005) FX.emitMud(c.x - Math.sin(c.rot) * 1.0, gy + 0.12, c.z - Math.cos(c.rot) * 1.0, 1);
}
/* ============================================================
   GRAIN SHUTTLE CART (xe kéo lúa) — a tractor + trailer that shuttles sacks from the combine in
   the field to the east-bund block: chase combine → load (hops sacks onto the trailer) → drive to
   the bund → unload onto the block (visible sack count grows) → back for the next load (6 bags/trip).
   ============================================================ */
function _cartDriveTo(hc, tx, tz, dt, stopDist) {
  const dx = tx - hc.x, dz = tz - hc.z, dist = Math.hypot(dx, dz);
  if (dist <= stopDist) { hc.moving = false; return true; }
  const step = Math.min(dist, HARVEST_CART.speed * dt);
  hc.x += dx / dist * step; hc.z += dz / dist * step;
  hc.rot = angleDamp(hc.rot, Math.atan2(dx, dz), 9, dt);
  hc.moving = true;
  hc.wheelSpin += step;
  return false;
}
function _cartSetLoadVisual(hc) {
  const m = world.models.harvestCart;
  if (!m) return;
  const n = hc.carrying > 0 ? clamp(Math.ceil(hc.carrying / HARVEST_CART.bagsPerTrip * m.parts.loadSacks.length), 1, m.parts.loadSacks.length) : 0;
  m.parts.loadSacks.forEach((s, i) => { s.visible = i < n; });
}
function updateHarvestCart(dt) {
  const hc = state.harvestCart;
  const model = world.models.harvestCart;
  if (!hc.active) { if (model) model.group.visible = false; return; }
  const C = HARVEST_CART;
  const c = state.combine;
  hc.t += dt;
  // where is the combine now? (front/header side of the machine)
  let combX = hc.x, combZ = hc.z;
  if (c) { combX = c.x + Math.sin(c.rot) * 1.3; combZ = c.z + Math.cos(c.rot) * 1.3; }
  const totalBags = Math.max(1, hc.totalBags || state.bagPlan || 10);

  if (hc.phase === 'toCombine') {
    if (c) {
      if (_cartDriveTo(hc, combX, combZ, dt, C.followGap)) hc.phase = 'wait';
    } else {
      hc.phase = 'wait';        // combine already finished — pick up the pending loads right here
    }
  } else if (hc.phase === 'wait') {
    // keep pace alongside the working combine while waiting for the next load's worth of sacks
    if (c) {
      const dx = combX - hc.x, dz = combZ - hc.z, d = Math.hypot(dx, dz);
      if (d > C.followGap + 0.7) {
        const step = Math.min(d - C.followGap, C.speed * 0.94 * dt);
        hc.x += dx / d * step; hc.z += dz / d * step;
        hc.rot = angleDamp(hc.rot, Math.atan2(dx, dz), 8, dt);
        hc.moving = step > 0.004; hc.wheelSpin += step;
      } else hc.moving = false;
    } else hc.moving = false;
    let ready;
    if (c) {
      const produced = Math.min(hc.totalBags, Math.round((state.bagPlan || 10) * c.progress));
      ready = produced - hc.deliveredBags - hc.carrying;
    } else {
      ready = hc.totalBags - hc.deliveredBags - hc.carrying;     // remaining final loads after the combine finished
    }
    if (ready > 0) {
      hc.loadTarget = Math.min(C.bagsPerTrip, ready);
      hc.phase = 'load'; hc.t = 0; hc.loadAcc = 0; hc.moving = false;
    } else if (hc.finishing && hc.carrying <= 0 && hc.deliveredBags >= hc.totalBags) {
      hc.phase = 'leave'; hc.t = 0;
    }
  } else if (hc.phase === 'load') {
    hc.moving = false;
    hc.loadAcc += dt;
    const per = C.loadTime / Math.max(1, hc.loadTarget);
    while (hc.loadAcc >= per && hc.carrying < hc.loadTarget) {
      hc.loadAcc -= per;
      hc.carrying++;
      _cartSetLoadVisual(hc);
      if (Math.random() < 0.7) FX.emitChaff(hc.x - 0.8 + rand(-0.4, 0.4), 1.1, hc.z + rand(-0.5, 0.5), 2, 0.5);
    }
    _cartSetLoadVisual(hc);
    if (hc.carrying >= hc.loadTarget && hc.t >= C.loadTime) { hc.phase = 'toBund'; hc.t = 0; }
  } else if (hc.phase === 'toBund') {
    if (_cartDriveTo(hc, C.dropX, C.dropZ, dt, 0.35)) { hc.phase = 'unload'; hc.t = 0; hc.loadAcc = 0; }
  } else if (hc.phase === 'unload') {
    hc.moving = false;
    hc.loadAcc += dt;
    const per = C.unloadTime / Math.max(1, hc.carrying || 1);
    while (hc.loadAcc >= per && hc.carrying > 0) {
      hc.loadAcc -= per;
      hc.carrying--;
      hc.deliveredBags = Math.min(hc.totalBags, hc.deliveredBags + 1);
      _cartSetLoadVisual(hc);
      // the sack lands on the block on the east bund (visible block grows sack by sack)
      setRiceSacksVisible(Math.min(state.bagPlan || hc.totalBags, hc.deliveredBags));
      FX.emitSparkle(C.dropX - 0.35 + rand(-0.3, 0.3), 0.78, C.dropZ - 0.9 + rand(-0.6, 0.3), 3, 0.4);
      sound.playHarvestSwish();
    }
    if (hc.carrying <= 0 && hc.t >= C.unloadTime) {
      hc.t = 0;
      if (c) hc.phase = 'toCombine';
      else if (hc.deliveredBags >= hc.totalBags) hc.phase = 'leave';
      else hc.phase = 'wait';      // more final loads pending → load again right here
    }
  } else if (hc.phase === 'leave') {
    if (_cartDriveTo(hc, C.exitX, C.exitZ, dt, 0.5) || hc.t > 5) {
      hc.active = false; hc.phase = 'idle'; hc.moving = false; hc.finishing = false;
      if (model) model.group.visible = false;
      ui.lastContextKey = '';
      if (typeof updateHUD === 'function') updateHUD(0, true);
      return;
    }
  }

  // Model transform: drive on the ground, wheels spinning, tractor bouncing over the paddy
  if (model) {
    model.group.visible = true;
    const bob = hc.moving ? Math.abs(Math.sin(hc.wheelSpin * 2.2)) * 0.02 : 0;
    model.group.position.set(hc.x, groundHeight(hc.x, hc.z) + 0.02 + bob, hc.z);
    model.group.rotation.y = hc.rot;
    for (const w of model.parts.wheels) w.rotation.x += (hc.moving ? C.speed * dt : 0) / 0.4;
    if (model.parts.driver && model.parts.driver.parts && model.parts.driver.parts.body) {
      model.parts.driver.parts.body.position.y = hc.moving ? Math.abs(Math.sin(hc.wheelSpin * 2.0)) * 0.03 : 0;
    }
  }
}

function finishCombine() {
  const c = state.combine;
  if (!c) return;
  // Safety net: the hired combine clears every remaining crop tile (lagging tiles yield less via maturity factor)
  for (const t of field.tiles) {
    if (t.seeded > 0.03 && !c.harvested.has(t.i)) {
      harvestTile(t, 'combine'); c.harvested.add(t.i);
    }
  }
  const model = world.models.combine;
  model.group.visible = false;
  model.parts.auger.visible = false;
  world.labels.combine.setVisible(false);
  state.combine = null;
  state.combineUsed = true;
  // Pack the harvest into blocks of 10–30 sacks on the east bund; the cargo boat buys them next morning.
  // The grain shuttle cart keeps bringing the last loads from the combine to the block (see updateHarvestCart).
  state.storedBags = currentStoredBags();
  state.bagPlan = state.storedBags;
  const hc = state.harvestCart;
  if (hc.active) {
    hc.finishing = true; hc.totalBags = state.storedBags;
    if (hc.deliveredBags >= hc.totalBags && hc.carrying <= 0 && hc.phase !== 'leave') hc.phase = 'leave';
    setRiceSacksVisible(Math.min(state.storedBags, hc.deliveredBags));
  } else {
    setRiceSacksVisible(state.storedBags);
  }
  scheduleRiceBoat();
  sound.playSuccess();
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  const arrDay = Math.floor(state.riceBoatReadyTime / 45) + 1;
  toast(`✅ Máy gặt đã đóng gói <b>${state.storedBags} bao</b> lúa thành khối trên bờ Đông! Ghe chở lúa sẽ cập bến thu mua vào <b>06:00 Ngày ${arrDay}</b>.`, 'success', 4600);
  if (!state.auto.on && state.started && !state.modalOpen && state.riceBoat && state.riceBoat.phase === 'docked' && !state.riceBoatModalOpened) {
    state.riceBoatModalOpened = true;
    setTimeout(() => { if (state.started && !state.combine && !state.modalOpen && state.riceBoat && state.riceBoat.phase === 'docked') openTraderModal(); }, 650);
  }
}

/* ============================================================
   RICE PACKING (10–30 sacks) & NEXT-DAY CARGO BOAT (ghe chở lúa)
   ============================================================ */
function currentStoredBags() {
  let kg = 0;
  for (const l of state.lots) kg += l.kg;
  if (state.plotLots) for (const l of state.plotLots) kg += l.kg;
  return bagsForKg(kg);
}

/* ============================================================
   LAND EXPANSION ("mẫu ruộng mới") — rent a new plot once money exceeds 20,000,000 ₫,
   then one more plot for every further +10,000,000 ₫ (20M → 30M → 40M …).
   Rented plots are cultivated automatically by hired hands: they grow, ripen, get harvested
   and their rice joins the next cargo-boat sale via state.plotLots.
   ============================================================ */
function plotsRentedCount() { let n = 0; for (const p of state.plots) if (p.rented) n++; return n; }
function nextPlotThreshold() { return PLOT_CONFIG.baseThreshold + plotsRentedCount() * PLOT_CONFIG.step; }
function nextPlotSpot() { for (const p of state.plots) if (!p.rented) return p; return null; }
/* Opening a new plot = renting the land + hiring its own caretaker ("công canh tác") so all plots are farmed in parallel */
function plotTotalCost() { return PLOT_CONFIG.rentFee + PLOT_CONFIG.hireFee; }
function canRentNextPlot() {
  const p = nextPlotSpot();
  return !!p && state.money > nextPlotThreshold() && state.money >= plotTotalCost();
}
function rentNextPlot(silent = false) {
  const p = nextPlotSpot();
  if (!p) { if (!silent) toast(`Đã thuê tối đa ${state.plots.length} mẫu ruộng mới!`, 'info', 2600); return false; }
  const thr = nextPlotThreshold();
  const total = plotTotalCost();
  if (state.money <= thr) {
    if (!silent) toast(`Cần có <b>hơn ${fmtMoney(thr)}</b> mới đủ điều kiện thuê mở rộng <b>${p.name}</b> (hiện có ${fmtMoney(state.money)}).`, 'warning', 3800);
    return false;
  }
  if (state.money < total) { if (!silent) toast(`Không đủ tiền thuê đất + thuê công canh tác (${fmtMoney(total)})!`, 'warning', 2800); return false; }
  addMoney(-total);
  p.rented = true; p.worker = true; p.growth = 0; p.ripeT = 0; p.lastVisit = state.time; p.boostT = 0;
  const c = plotCenterWorld(p);
  const vp = world.expansionPlots ? world.expansionPlots[p.idx] : null;
  if (vp) vp.group.visible = true;
  FX.emitSparkle(c.x, 1.2, c.z, 26, 3.6);
  FX.emitChaff(c.x, 1.6, c.z, 14, 2.6);
  sound.playSuccess();
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  if (!silent) {
    if (state.modalOpen) closeModal();
    toast(`🏞️ Đã thuê <b>${p.name}</b> (${fmtMoney(PLOT_CONFIG.rentFee)}) và thuê công canh tác <b>${p.workerName}</b> (${fmtMoney(PLOT_CONFIG.hireFee)}) — tổng −${fmtMoney(total)}! ${p.workerName} gieo ${VARIETIES[p.variety].name} và canh tác riêng mẫu ruộng này song song với ruộng chính; lúa thu hoạch nhập kho chờ ghe thu mua.`, 'reward', 6200);
  }
  if (typeof updateHUD === 'function') updateHUD(0, true);
  return true;
}
function _plotAddLot(variety, kg, quality) {
  let lot = state.plotLots.find((l) => l.variety === variety && l.fromPlots);
  if (!lot) { lot = { variety, kg: 0, qKg: 0, mKg: 0, fromPlots: true }; state.plotLots.push(lot); }
  lot.kg += kg; lot.qKg += kg * quality; lot.mKg += 0;
}
function harvestExpansionPlot(p) {
  const tv = VARIETIES[p.variety] || VARIETIES.OM18;
  const tiles = PLOT_CONFIG.cols * PLOT_CONFIG.rows;
  const kg = tiles * 4.4 * tv.yieldMult * PLOT_CONFIG.density * PLOT_CONFIG.quality * PLOT_CONFIG.fertBonus;
  _plotAddLot(p.variety, kg, PLOT_CONFIG.quality);
  p.cycles++; p.totalKg += kg; p.growth = 0; p.ripeT = 0;
  const c = plotCenterWorld(p);
  FX.emitChaff(c.x, 1.0, c.z, 16, 3.0);
  FX.emitSparkle(c.x, 1.2, c.z, 14, 3.0);
  sound.playHarvestSwish();
  toast(`🌾 <b>${p.name}</b> (${p.workerName}) đã thu hoạch xong: <b>+${kg.toFixed(1)} kg ${tv.name}</b> nhập kho chờ ghe chở lúa thu mua.`, 'success', 3600);
  ui.lastFieldKey = ''; ui.lastContextKey = '';
  if (typeof updateHUD === 'function') updateHUD(0, true);
}
/* ---------------- Visiting the expansion plots ("đi thăm mẫu ruộng mới") ----------------
   The farmer must personally visit EVERY rented plot once every 2 game days (90 s): walk up to the plot
   (its bunds, lanes or the caretaker count) and press E. A visit resets the plot's 2-day timer and gives
   its caretaker a short growth boost (+10% for 20 s). If a plot is left unvisited for more than 2 days,
   its caretaker stops working and the rice stops growing until the farmer visits again. */
/* Visit zone: the plot itself plus a 0.32 m margin (just enough to include its 0.56 m bunds, while the
   lanes between adjacent plots are wider — so one spot never counts for two plots at once). */
function plotInVisitZone(p, x, z, extra = 0.32) {
  const C = PLOT_CONFIG, W = C.cols * C.tile, D = C.rows * C.tile;
  return x >= p.x0 - extra && x <= p.x0 + W + extra && z >= p.z0 - extra && z <= p.z0 + D + extra;
}
function playerInPlotVisitZone(p) { return plotInVisitZone(p, player.x, player.z); }
function plotVisitRemaining(p) { return Math.max(0, p.lastVisit + PLOT_VISIT_SECONDS - state.time); }
function plotIsOverdue(p) { return !!(p.rented && p.worker && state.time - p.lastVisit > PLOT_VISIT_SECONDS); }
function visitExpansionPlot(p) {
  if (!p || !p.rented || !p.worker) return false;
  const wasOverdue = plotIsOverdue(p);
  p.lastVisit = state.time;
  p.boostT = PLOT_CONFIG.visitBoostTime;
  const c = plotCenterWorld(p);
  const ct = world.caretakers ? world.caretakers[p.idx] : null;
  const fx = ct ? ct.model.group.position.x : c.x, fz = ct ? ct.model.group.position.z : c.z;
  FX.emitSparkle(fx, 1.5, fz, 20, 2.8);
  FX.emitSparkle(c.x, 1.2, c.z, 14, 3.2);
  sound.playClick();
  const pct = Math.round((PLOT_CONFIG.visitBoostMult - 1) * 100);
  toast(`👋 Bạn đã ghé thăm <b>${p.name}</b> — <b>${p.workerName}</b> phấn khởi${wasOverdue ? ' và làm việc trở lại' : ''}! Lúa lớn nhanh <b>+${pct}%</b> trong ${PLOT_CONFIG.visitBoostTime}s; hẹn ghé lại sau 2 ngày.`, 'success', 3600);
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  if (typeof updateHUD === 'function') updateHUD(0, true);
  return true;
}
const _plotOverdueToastAt = [];
function updateExpansionPlots(dt) {
  for (const p of state.plots) {
    if (!p.rented || !p.worker) continue;   // a plot only grows once its caretaker ("công canh tác") is hired
    if (p.boostT > 0) p.boostT = Math.max(0, p.boostT - dt);
    if (p.growth >= 100) {
      p.ripeT = (p.ripeT || 0) + dt;
      // hold the ripe golden stage for a moment; defer the harvest while the porters are selling (plotLots are cleared on sale)
      if (p.ripeT >= PLOT_CONFIG.ripeHold && !(state.sale && state.sale.active)) harvestExpansionPlot(p);
      continue;
    }
    // Visit rule: the caretaker only keeps working while the owner has visited the plot within the last 2 days
    if (state.time - p.lastVisit > PLOT_VISIT_SECONDS) {
      const now = performance.now();
      if ((!state.auto || !state.auto.on) && (!_plotOverdueToastAt[p.idx] || now - _plotOverdueToastAt[p.idx] > 15000)) {
        _plotOverdueToastAt[p.idx] = now;
        toast(`⚠️ <b>${p.name}</b> đã 2 ngày chưa được ghé thăm — <b>${p.workerName}</b> tạm nghỉ, lúa ngừng lớn! Hãy tới tận ruộng nhấn <b>E</b> để thăm.`, 'warning', 4200);
      }
      continue;
    }
    const tv = VARIETIES[p.variety] || VARIETIES.OM18;
    // caretaker-managed plot: steady growth, slightly faster than the main field (extra fertilizer & irrigation)
    const boost = p.boostT > 0 ? PLOT_CONFIG.visitBoostMult : 1;
    p.growth = Math.min(100, p.growth + BASE_GROWTH_RATE * PLOT_CONFIG.cycleRate * tv.growthMult * boost * dt);
  }
}
/* Show `count` packed sacks in the block (0–30) */
function setRiceSacksVisible(count) {
  const grp = world.models.combineSacks;
  if (!grp) return;
  const n = clamp(Math.round(count), 0, grp.children.length);
  if (grp.__shown === n) return;
  grp.__shown = n;
  for (let i = 0; i < grp.children.length; i++) grp.children[i].visible = i < n;
}
/* Recompute packed sack count from the current harvest in storage (while a combine is running, show its progress instead).
   During a porter sale the block shrinks as sacks are picked up; the HUD count reflects sacks not yet on the boat. */
function syncRiceSacks() {
  const sale = state.sale;
  if (sale && sale.active) { setRiceSacksVisible(sale.totalBags - sale.picked); return; }
  if (sale && sale.finishing && !sale.done) { setRiceSacksVisible(0); return; }
  if (state.combine) {
    const hc = state.harvestCart;
    const shown = (hc && hc.active) ? Math.min(state.bagPlan || 10, hc.deliveredBags)
      : Math.round((state.bagPlan || 10) * state.combine.progress);
    setRiceSacksVisible(shown);
    return;
  }
  const hc2 = state.harvestCart;
  if (hc2 && hc2.active) {
    // sacks are still arriving on the shuttle cart: show only what has actually been delivered so far
    const total = Math.max(state.storedBags || 0, currentStoredBags());
    setRiceSacksVisible(Math.min(total, hc2.deliveredBags));
    return;
  }
  state.storedBags = currentStoredBags();
  setRiceSacksVisible(state.storedBags);
}
/* The cargo boat is scheduled for 06:00 the next calendar day */
function scheduleRiceBoat() {
  const nextDayStart = (Math.floor(state.time / 45) + 1) * 45;
  if (!state.riceBoat || state.riceBoat.phase === 'idle') {
    state.riceBoat = { phase: 'scheduled', x: POS.riceBoat.boatStartX, z: POS.riceBoat.dockZ, wakeAcc: 0 };
    state.riceBoatReadyTime = nextDayStart;
    state.riceBoatModalOpened = false;
  } else if (state.riceBoat.phase === 'scheduled') {
    if (!(state.riceBoatReadyTime > state.time)) state.riceBoatReadyTime = nextDayStart;
  }
}
function updateRiceBoat(dt) {
  const model = world.models.riceBoat;
  if (!state.combine) syncRiceSacks();   // keep packed-sack count/block in sync (incl. manual harvests)
  const hasLots = state.lots.some((l) => l.kg > 0.05) || (state.plotLots && state.plotLots.some((l) => l.kg > 0.05));
  if (hasLots && !state.combine && (!state.riceBoat || state.riceBoat.phase === 'idle')) scheduleRiceBoat();
  let rb = state.riceBoat;
  if (!rb) { if (model) model.visible = false; return; }

  if (rb.phase === 'scheduled') {
    if (model) model.visible = false;
    if (state.time >= state.riceBoatReadyTime) {
      rb.phase = 'in'; rb.x = POS.riceBoat.boatStartX; rb.z = POS.riceBoat.dockZ; rb.wakeAcc = 0;
      toast('🚢 <b>Ghe chở lúa</b> đang cập bến để thu mua lúa của bác!', 'info', 3600);
    } else return;
  }
  if (rb.phase === 'in') {
    rb.x -= RICE_BOAT.speed * dt;
    if (rb.x <= POS.riceBoat.dockX) {
      rb.x = POS.riceBoat.dockX;
      rb.phase = 'docked';
      FX.emitSplash(rb.x, HEIGHT.canalWater + 0.12, rb.z + 0.6, 10, 0, 0, 0.85);
      if (sound.ready) sound.playHorn();
      const bags = state.storedBags || currentStoredBags();
      let kgNow = 0; for (const l of state.lots) kgNow += l.kg;
      toast(`🚢 <b>Ghe chở lúa đã cập bến!</b> Sẵn sàng thu mua <b>${bags} bao</b> (${kgNow.toFixed(1)} kg) — gặp thương lái (<b>B</b>) để bán.`, 'reward', 5200);
      if (!state.auto.on && state.started && !state.modalOpen && !state.riceBoatModalOpened && !state.combine) {
        state.riceBoatModalOpened = true;
        openTraderModal();
      }
    }
  } else if (rb.phase === 'docked') {
    // Stay moored while the porters are still handing over the last sacks / walking back
    const crewBusy = state.sale && state.sale.finishing && !state.sale.done;
    if (!hasLots && !state.combine && !crewBusy) { rb.phase = 'out'; state.riceBoatModalOpened = false; }
  } else if (rb.phase === 'out') {
    rb.x += RICE_BOAT.speed * dt;
    if (rb.x >= POS.riceBoat.boatStartX) {
      rb.x = POS.riceBoat.boatStartX; rb.phase = 'idle';
      state.riceBoatReadyTime = 0;
      if (hasLots && !state.combine) scheduleRiceBoat();
    }
  }
  // Wake behind the cargo boat while it is moving
  if (rb.phase === 'in' || rb.phase === 'out') {
    const dir = rb.phase === 'in' ? -1 : 1;
    rb.wakeAcc = (rb.wakeAcc || 0) + dt;
    while (rb.wakeAcc > 0.07) {
      rb.wakeAcc -= 0.07;
      const sternX = rb.x - dir * 2.8;
      FX.emitSplash(sternX + rand(-0.25, 0.25), HEIGHT.canalWater + 0.06, rb.z + rand(-0.55, 0.55), 1, -dir * 0.7, 0, 0.55);
      if (Math.random() < 0.3) FX.emitWater(sternX, HEIGHT.canalWater + 0.04, rb.z + rand(-0.4, 0.4), 1, 0.5, 0.8);
    }
  }
  if (model) {
    const show = rb.phase === 'in' || rb.phase === 'docked' || rb.phase === 'out';
    model.visible = show;
    if (world.models.gangplank) world.models.gangplank.visible = show;
    if (show) {
      model.position.set(rb.x, HEIGHT.canalWater + 0.02, rb.z);
      model.rotation.y = rb.phase === 'out' ? 0 : Math.PI;
    }
  }
}

/* ============================================================
   SALE PORTERS (công đoàn bốc vác) — 5 workers carry every sack from the east-bund block
   down the gangplank onto the cargo boat. Each sack that lands on the boat adds money instantly.
   Workflows are STRICTLY SEQUENTIAL: while the sale is running, tilling / sowing / harvesting
   for the next crop are locked (and Auto Play waits for the sale to finish).
   ============================================================ */
const saleCrew = [];
let _porterGuardT = 0;

function _porterGroundY(x, z) {
  const S = SALE_PORTERS;
  if (Math.abs(x - S.gangX) < 0.65 && z > 11.05) {
    const k = clamp01((z - 11.1) / (13.6 - 11.1));
    return lerp(HEIGHT.bund + 0.04, 0.02, k);      // walking down the gangplank onto the boat deck
  }
  return groundHeight(x, z);
}
/* Way-points: block edge → south along the east bund → west along the south bund → down the gangplank */
function _porterRoute(pickZ, fromBlock) {
  const S = SALE_PORTERS;
  const pick = { x: S.blockEdgeX, z: pickZ };
  const b = { x: S.blockEdgeX, z: S.southBundZ };
  const c = { x: S.gangX, z: S.southBundZ };
  const d = { x: S.gangX, z: S.boatDropZ };
  return fromBlock ? [pick, b, c, d] : [c, b, { x: S.blockEdgeX, z: S.southBundZ }, pick];
}
function _porterPickZ(bagIdx) {
  const S = SALE_PORTERS;
  const crew = S.count + 1;               // 5 porters + the farmer carrying together
  return -2.6 + (bagIdx % crew) * 1.12 + (Math.floor(bagIdx / crew) % 2 ? 0.34 : -0.12);
}
function _initSaleCrew() {
  const S = SALE_PORTERS;
  saleCrew.length = 0;
  // The farmer (player character) joins the porter crew as the 6th carrier during the sale
  const pm = world.models.player;
  if (pm && pm.parts && pm.parts.carriedSack) {
    const pz = -2.6 + S.count * 1.12;
    const pp = {
      i: -1, isPlayer: true, model: pm, x: S.blockEdgeX, z: pz, y: groundHeight(S.blockEdgeX, pz), rot: Math.PI / 2,
      walkPhase: 0.7, moving: false, carrying: false, state: 'pick', wait: 0.05,
      path: [{ x: S.blockEdgeX, z: pz }], pathIdx: 1
    };
    pm.parts.carriedSack.visible = false;
    player.x = pp.x; player.z = pp.z; player.y = pp.y; player.rot = pp.rot; player.moving = false;
    syncPlayerModel();
    world.models.player.group.visible = true;
    world.models.player.group.position.set(pp.x, pp.y, pp.z);
    world.models.player.group.rotation.y = pp.rot;
    saleCrew.push(pp);
  }
  const models = world.models.porters || [];
  for (let i = 0; i < S.count && i < models.length; i++) {
    const model = models[i];
    const startZ = -2.6 + i * 1.12;
    const p = {
      i, model, x: S.blockEdgeX, z: startZ, y: groundHeight(S.blockEdgeX, startZ), rot: Math.PI / 2,
      walkPhase: i * 1.3, moving: false, carrying: false, state: 'pick', wait: 0.15 + i * 0.12,
      path: [{ x: S.blockEdgeX, z: startZ }], pathIdx: 1
    };
    model.group.visible = true;
    model.parts.carriedSack.visible = false;
    model.group.position.set(p.x, p.y, p.z);
    model.group.rotation.y = p.rot;
    saleCrew.push(p);
  }
}
function _porterMove(p, dt) {
  let remaining = SALE_PORTERS.speed * dt;
  let moved = 0, guard = 0;
  const path = p.path;
  while (remaining > 0.0001 && path && p.pathIdx < path.length && guard++ < 8) {
    const t = path[p.pathIdx];
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
    if (d <= remaining) {
      p.x = t.x; p.z = t.z; remaining -= d; moved += d; p.pathIdx++;
      if (d > 0.001) p.rot = angleDamp(p.rot, Math.atan2(dx, dz), 14, dt);
    } else {
      p.x += dx / d * remaining; p.z += dz / d * remaining; moved += remaining;
      p.rot = angleDamp(p.rot, Math.atan2(dx, dz), 14, dt);
      remaining = 0;
    }
  }
  p.moving = moved > 0.0005;
  if (p.moving) p.walkPhase += moved * 3.3;
  p.y = damp(p.y, _porterGroundY(p.x, p.z), 16, dt);
  return !path || p.pathIdx >= path.length;
}
function startRiceSale(offer) {
  const sale = state.sale;
  if (sale.active) return false;
  const bags = state.storedBags || currentStoredBags();
  if (bags <= 0) return false;
  sale.active = true; sale.done = false; sale.finishing = false;
  sale.hadMainLots = state.lots.some((l) => l.kg > 0.05);   // a sale with main-field rice completes the crop year
  sale.totalBags = bags;
  sale.totalKg = offer.totalKg;
  sale.totalValue = Math.round(offer.totalValue);
  sale.delivered = 0; sale.picked = 0; sale.deliveredValue = 0; sale.queue = bags;
  sale.dry = offer.avgMoist < 0.08;
  sale.moist = offer.avgMoist;
  state.riceBoatModalOpened = false;
  closeModal();
  // The farmer joins the porter crew as an extra carrier: step off any machine first, then take sacks too
  if (player.mode === 'tiller') dismountTiller();
  else if (player.mode === 'pump') dismountPump();
  player.mode = 'foot';
  cancelAutoPath();
  if (player.hopper) { player.hopper = false; syncPlayerModel(); }
  _initSaleCrew();
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  sound.playClick();
  toast(`🧑‍🌾 <b>Chủ ruộng cùng công đoàn bốc vác</b> vào việc! ${SALE_PORTERS.count + 1} người vác <b>${bags} bao</b> từ bờ xuống ghe — mỗi bao xuống ghe được cộng tiền ngay.`, 'info', 4600);
  return true;
}
/* One sack lands on the boat deck → add its share of the sale value right away */
function _porterDeliverBag(p) {
  const sale = state.sale;
  if (!sale.active || sale.delivered >= sale.totalBags) return;
  sale.delivered++;
  state.storedBags = Math.max(0, sale.totalBags - sale.delivered);
  const remaining = sale.totalBags - sale.delivered;
  const amount = remaining <= 0 ? (sale.totalValue - sale.deliveredValue) : Math.round(sale.totalValue / sale.totalBags);
  sale.deliveredValue += amount;
  addMoney(amount);
  sound.playCoin();
  const S = SALE_PORTERS;
  FX.emitSparkle(S.gangX - 0.25, 0.8, S.boatDropZ + 0.1, 10, 0.7);
  FX.emitChaff(S.gangX - 0.1, 0.55, S.boatDropZ, 6, 0.55);
  ui.lastMoney = -1;
  if (sale.delivered >= sale.totalBags) finalizeRiceSale();
}
function finalizeRiceSale() {
  const sale = state.sale;
  if (!sale.active) return;
  const bags = sale.totalBags, kg = sale.totalKg, gain = sale.totalValue, dry = sale.dry;
  const boatX = state.riceBoat ? state.riceBoat.x : POS.riceBoat.dockX;
  const boatZ = state.riceBoat ? state.riceBoat.z : POS.riceBoat.dockZ;
  state.lots = [];
  state.plotLots = [];
  state.storedBags = 0;
  sale.queue = 0;
  sale.finishing = true;
  sale.done = false;
  sale.active = false;            // sale finished → field work for the next crop is unlocked
  setRiceSacksVisible(0);
  // The farmer stops carrying: stays at the block if waiting there, otherwise steps onto the south bund by the gangplank
  const pc = saleCrew.find((p) => p.isPlayer);
  if (pc) {
    pc.carrying = false; pc.moving = false;
    if (pc.model.parts.carriedSack) pc.model.parts.carriedSack.visible = false;
    if (pc.state !== 'pick' && pc.state !== 'idle') {
      pc.x = SALE_PORTERS.gangX + 0.55; pc.z = SALE_PORTERS.southBundZ; pc.y = groundHeight(pc.x, pc.z);
      pc.path = [{ x: pc.x, z: pc.z }]; pc.pathIdx = 1;
    }
    pc.state = 'idle';
    player.x = pc.x; player.z = pc.z; player.y = pc.y; player.rot = pc.rot; player.moving = false;
    const pg = world.models.player.group;
    pg.visible = true; pg.position.set(player.x, player.y, player.z); pg.rotation.y = pc.rot;
    animateFarmer(pc.model, 0, 0, 0);
  }
  state.riceBoatModalOpened = false;
  state.harvestsSold++;
  state.lastSaleDry = dry;
  if (dry) state.soldDry = true;
  sound.playCoin();
  FX.emitSparkle(boatX, 2.4, boatZ, 32, 2.0);
  FX.emitChaff(boatX, 2.2, boatZ, 18, 1.6);
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  toast(`💰 Ghe chở lúa đã thu mua <b>${bags} bao</b> (${kg.toFixed(1)} kg) — nhận <b>${fmtMoney(gain)}</b>! ${dry ? 'Lúa khô ráo, được giá.' : `<i>(Lúa còn ẩm nên bị trừ ~${Math.round(sale.moist * 100)}% giá.)</i>`}`, 'reward', 5200);
  if (state.harvestsSold === 1 && !state.droneUnlocked) {
    state.droneUnlocked = true;
    sound.playSuccess();
    setTimeout(() => {
      if (!state.started) return;
      toast('🚁 Đã mở khóa <b>Máy bay T70P</b>! Bấm nút 🚁 T70P (phím <b>T</b>) để thuê <b>xạ lúa</b>, <b>rải phân</b> hoặc <b>xịt thuốc</b> — thuyền máy chở T70P tới bến, tài xế cầm remote điều khiển, mỗi lượt phủ 196 ô trong 10 giây.', 'reward', 6400);
    }, 1000);
  }
  // Home upgrade after each harvested & sold season
  if (state.seasonUpgradePending) {
    state.seasonUpgradePending = false;
    const upgraded = upgradeHome();
    if (!upgraded) setTimeout(() => { if (state.started) toast('🏠 Ngôi nhà của bạn đã đạt cấp cao nhất: <b>Biệt thự 2 tầng</b>!', 'info', 3200); }, 800);
  }
  // A sold main-field crop completes the crop year → start the next year & roll its disaster hazard
  if (sale.hadMainLots) {
    state.year = (state.year || 1) + 1;
    rollYearHazard();
  }
  checkTutorial(getStats());
  if (typeof updateHUD === 'function') updateHUD(0, true);
}
function updateSalePorters(dt) {
  const sale = state.sale;
  const S = SALE_PORTERS;
  if (!saleCrew.length) return;
  // Once the last sack is on the boat, porters walk back; when everyone is back at the block they leave
  if (sale.finishing && !sale.active) {
    let allIdle = true;
    for (const p of saleCrew) if (p.state !== 'idle') { allIdle = false; break; }
    if (allIdle) {
      for (const p of saleCrew) {
        p.model.parts.carriedSack.visible = false;
        if (!p.isPlayer) p.model.group.visible = false;      // the farmer stays in the world, porters leave
      }
      saleCrew.length = 0;
      sale.finishing = false; sale.done = true;
      return;
    }
  }
  for (const p of saleCrew) {
    // Once the sale is finalised the farmer is free again — updateFoot() takes over at once while the 5 porters
    // are still walking back to the block (do not pin the player to the carrier slot).
    if (p.isPlayer && !sale.active) continue;
    if (p.state === 'idle') {
      p.moving = false;
      animateFarmer(p.model, p.walkPhase, 0, 0);
      p.model.group.position.set(p.x, p.y + (p.carrying ? 0 : 0), p.z);
      p.model.group.rotation.y = p.rot;
      if (p.isPlayer) { player.x = p.x; player.z = p.z; player.y = p.y; player.rot = p.rot; player.moving = false; }
      continue;
    }
    if (p.state === 'pick') {
      const atPick = _porterMove(p, dt);
      if (atPick) {
        p.moving = false;
        if (sale.active && sale.queue > 0) {
          p.wait -= dt;
          if (p.wait <= 0) {
            // hoist the next sack from the block onto the shoulder
            const bagIdx = sale.picked;
            sale.picked++; sale.queue--;
            p.carrying = true;
            const bagZ = _porterPickZ(bagIdx);
            setRiceSacksVisible(sale.totalBags - sale.picked);
            p.model.parts.carriedSack.visible = true;
            p.wait = S.pickTime;
            p.path = _porterRoute(bagZ, true);
            p.pathIdx = 0;
            p.state = 'toBoat';
            sound.playHarvestSwish();
          }
        } else if (!sale.active) {
          p.state = 'idle';
        }
      }
    } else if (p.state === 'toBoat') {
      if (_porterMove(p, dt)) {
        // reached the boat deck → unload the sack; its value is added to the money right now
        p.moving = false; p.carrying = false;
        p.model.parts.carriedSack.visible = false;
        p.state = 'drop'; p.wait = S.dropTime;
        p.rot = angleDamp(p.rot, Math.PI, 8, dt);
        _porterDeliverBag(p);
      }
    } else if (p.state === 'drop') {
      p.moving = false; p.wait -= dt;
      if (p.wait <= 0) {
        p.path = _porterRoute(0, false);
        p.pathIdx = 0;
        p.state = 'return';
      }
    } else if (p.state === 'return') {
      if (_porterMove(p, dt)) {
        if (sale.active) { p.state = 'pick'; p.path = [{ x: p.x, z: p.z }]; p.pathIdx = 1; p.wait = 0.06; }
        else p.state = 'idle';
      }
    }
    // pose: one arm raised to balance the sack on the shoulder while carrying
    animateFarmer(p.model, p.walkPhase, p.moving ? 1 : 0, 0);
    const parts = p.model.parts;
    if (p.carrying) {
      parts.armR.rotation.x = -1.95 + Math.sin(p.walkPhase * 2.0) * 0.06;
      parts.armR.rotation.z = 0.32;
      parts.armL.rotation.x = -0.55 + Math.sin(p.walkPhase * 2.0 + 1.0) * 0.12;
    }
    const g = p.model.group;
    g.position.set(p.x, p.y + (p.moving ? Math.abs(Math.sin(p.walkPhase)) * 0.035 : 0), p.z);
    g.rotation.y = p.rot;
    if (p.isPlayer) {
      // keep the logical farmer in sync with the carrying animation (camera follow, inspector, Auto Play…)
      player.x = p.x; player.z = p.z; player.y = p.y; player.rot = p.rot;
      player.moving = p.moving; player.walkPhase = p.walkPhase;
    }
  }
}

/* ============================================================
   PASSING SAMPAN (ghe xuồng) & "NHẬU TRÊN BỜ" INVITATION
   A sampan now and then cruises along the extended river. Sometimes it pulls in to the bank,
   the boatman invites the farmer to drink ("nhậu") on the bund; accepting shows a little
   seated drinking scene (wine bottle, glasses, snacks) and grants a morale growth buff.
   ============================================================ */
function _clockHour() { const tod = ((state.time / 45) % 1 + 1) % 1; return (6 + tod * 24) % 24; }
function _passBoatMoor(pb) { return pb.lane === 'south' ? PASS_BOAT.southMoor : PASS_BOAT.westMoor; }
function spawnPassBoat() {
  const pb = state.passBoat;
  pb.active = true;
  pb.lane = Math.random() < 0.5 ? 'south' : 'west';
  pb.dir = Math.random() < 0.5 ? 1 : -1;
  const far = 62;
  if (pb.lane === 'south') { pb.x = pb.dir > 0 ? -far : far; pb.z = PASS_BOAT.southMoor.laneZ; pb.rot = pb.dir > 0 ? 0 : Math.PI; }
  else { pb.x = PASS_BOAT.westMoor.laneX; pb.z = pb.dir > 0 ? -far : far; pb.rot = pb.dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
  const hour = _clockHour();
  // Mandatory invitation ("việc nhậu là bắt buộc"): the sampan only pulls in to invite when the farmer is free
  // to come (not while already drinking/resting, during a sale or the combine pass), during daytime and after
  // the post-rest cooldown (NHUA.inviteCooldown). Auto Play is NOT excluded — it must go nhậu too.
  const due = state.time >= (state.nhua.nextInviteAt || 0);
  const hazardBusy = !!(state.disaster && state.disaster.active) || !!(state.yearHazard && state.yearHazard.warned && !state.yearHazard.struck);
  const ok = state.started && !state.nhua.active && !(state.rest && state.rest.active) && !(state.flood && state.flood.active) && !hazardBusy && !state.combine && !(state.sale && state.sale.active) && due;
  pb.willInvite = ok && hour >= 6.5 && hour <= 18.5 && Math.random() < PASS_BOAT.inviteChance;
  pb.phase = 'cruise'; pb.t = 0; pb.inviteT = 0; pb.wakeAcc = 0; pb.nuaFx = 0; pb.nuaSmoke = 0;
  if (world.models.passBoat) {
    world.models.passBoat.group.visible = true;
    world.models.passBoat.parts.boatman.group.visible = true;
  }
}
function endPassBoat() {
  const pb = state.passBoat;
  pb.active = false; pb.phase = 'idle'; pb.t = 0; pb.willInvite = false;
  pb.nextIn = rand(PASS_BOAT.spawnMin, PASS_BOAT.spawnMax);
  if (world.models.passBoat) world.models.passBoat.group.visible = false;
  ui.lastContextKey = '';
}
function acceptNhua() {
  const pb = state.passBoat;
  if (!pb || !pb.active || pb.phase !== 'inviting' || state.nhua.active || (state.rest && state.rest.active)) return false;
  state.nhua.active = true; state.nhua.t = 0;
  pb.phase = 'nua'; pb.t = 0; pb.nuaSmoke = 0;
  cancelAutoPath();
  // The farmer drops everything for the drinking session: stop the pump engine so the paddy doesn't flood meanwhile
  if (pump.engineOn) { pump.engineOn = false; syncPumpSound(); }
  if (player.hopper) { player.hopper = false; syncPlayerModel(); }
  player.x = pb.bankX; player.z = pb.bankZ; player.y = groundHeight(player.x, player.z); player.moving = false;
  world.models.player.group.visible = false;                       // the seated host figure stands in for the farmer
  if (world.models.passBoat) world.models.passBoat.parts.boatman.group.visible = false;   // boatman joins the mat
  const ns = world.models.nhuaSet;
  if (ns) {
    ns.group.visible = true;
    ns.group.position.set(pb.bankX, groundHeight(pb.bankX, pb.bankZ), pb.bankZ);
    ns.group.rotation.y = pb.lane === 'south' ? 0 : -Math.PI / 2;
    // initial smoke puff from the freshly lit wood fire
    const a = ns.group.rotation.y;
    const fl = ns.parts.fireLocal || { x: 0, z: -1.05 };
    const wx = ns.group.position.x + fl.x * Math.cos(a) + fl.z * Math.sin(a);
    const wz = ns.group.position.z - fl.x * Math.sin(a) + fl.z * Math.cos(a);
    for (let i = 0; i < 4; i++) FX.emitSmoke(wx, ns.group.position.y + 0.55 + i * 0.14, wz, 1.25 + i * 0.12, false);
  }
  sound.playSuccess(); sound.playSplashBurst();
  FX.emitSparkle(pb.bankX, 0.7, pb.bankZ, 12, 0.7);
  ui.lastContextKey = '';
  toast('🔥🐟 <b>Dzô!</b> Chủ ruộng ngồi bên đống củi lửa nướng <b>cá lóc</b> & nhậu cùng bác Tư ghe xuồng trên bờ...', 'success', 3000);
  return true;
}
function endNhua() {
  const pb = state.passBoat;
  state.nhua.active = false;
  state.nhua.count++;
  const ns = world.models.nhuaSet;
  if (ns) ns.group.visible = false;
  if (world.models.passBoat) world.models.passBoat.parts.boatman.group.visible = true;
  player.x = pb.bankX + 0.95; player.z = pb.bankZ + 0.35; player.y = groundHeight(player.x, player.z); player.moving = false;
  pb.phase = 'leaving'; pb.t = 0; pb.inviteT = 0;
  ui.lastContextKey = '';
  // MANDATORY consequence: after one drinking session the farmer must lie down at home and rest for 1 full day
  startRest();
}

/* ---------------- "Nằm nghỉ dưỡng sức ở nhà" — 1 full game day (45 s) after every nhậu session ---------------- */
function _showRestScene() {
  const r = state.rest;
  const rs = world.models.restSet;
  if (rs) {
    rs.group.visible = true;
    rs.group.position.set(r.x, groundHeight(r.x, r.z), r.z);
    rs.group.rotation.y = REST.rot || 0;
  }
  world.models.player.group.visible = false;
  if (world.labels && world.labels.balance) world.labels.balance.setVisible(false);
}
function startRest() {
  const r = state.rest;
  r.active = true; r.t = 0; r.x = REST.spotX; r.z = REST.spotZ;
  cancelAutoPath();
  if (pump.engineOn) { pump.engineOn = false; syncPumpSound(); }
  if (player.hopper) { player.hopper = false; syncPlayerModel(); }
  player.x = r.x; player.z = r.z; player.y = groundHeight(player.x, player.z); player.moving = false;
  _showRestScene();
  sound.playHarvestSwish && sound.playHarvestSwish();
  ui.lastContextKey = '';
  ui.lastFieldKey = '';
  toast(`😴 Nhậu xong rồi! Chủ ruộng về nhà nằm nghỉ dưỡng sức <b>1 ngày (${REST.duration}s)</b> — trong lúc này chưa ra ruộng làm được.`, 'info', 5200);
  if (typeof updateHUD === 'function') updateHUD(0, true);
}
function endRest() {
  const r = state.rest;
  r.active = false; r.t = 0;
  const rs = world.models.restSet;
  if (rs) rs.group.visible = false;
  // wake up & stand up beside the mat (on the village road in front of the home)
  player.x = r.x + 0.35; player.z = r.z + 1.15; player.mode = 'foot';
  player.y = groundHeight(player.x, player.z); player.moving = false;
  syncPlayerModel();
  world.models.player.group.visible = true;
  // recovered: the morale boost starts now that the farmer is back on their feet
  state.moraleT = NHUA.buffTime;
  state.nhua.nextInviteAt = state.time + NHUA.inviteCooldown;
  sound.playSuccess();
  FX.emitSparkle(player.x, 1.2, player.z, 18, 1.6);
  toast(`☀️ Đã nghỉ xong 1 ngày ở nhà dưỡng sức! <b>${NHUA.buffLabel}</b>: lúa sinh trưởng <b>+${Math.round((NHUA.buffMult - 1) * 100)}%</b> trong ${NHUA.buffTime} giây — ra ruộng làm tiếp thôi!`, 'reward', 5000);
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  if (typeof updateHUD === 'function') updateHUD(0, true);
}
function updateRest(dt) {
  const r = state.rest;
  if (!r || !r.active) return;
  r.t += dt;
  r.fxT = (r.fxT || 0) + dt;
  if (r.fxT > 1.2) {
    r.fxT = 0;
    FX.emitSparkle(r.x - 0.55, 0.55, r.z, 2, 0.32);   // gentle "sleeping" sparkles (💤-like)
  }
  if (r.t >= REST.duration) endRest();
}

/* ============================================================
   FLOOD SEASON ("mùa lũ miền Tây") — the delta floods above the house roofs; the farmer must sleep on
   a small composite boat ("ghe vỏ lãi") floating on the flood until the water recedes.
   ============================================================ */
function floodCanStart() {
  if (!weatherCanStart()) return false;
  const f = state.flood;
  if (!f || f.active) return false;
  if (state.disaster && state.disaster.active) return false;
  if (state.yearHazard && state.yearHazard.warned && !state.yearHazard.struck) return false;
  if (isAbnormalWeather(state.weather)) return false;
  if (state.nhua.active || (state.rest && state.rest.active)) return false;
  if (state.combine || (state.sale && state.sale.active)) return false;
  if (state.passBoat && state.passBoat.active) return false;
  if (player.mode !== 'foot') return false;
  return true;
}
/* opts.abnormal = an abnormal-disaster flood ("lũ bất thường"): even higher water, longer, darker & wilder */
function startFlood(opts = {}) {
  const f = state.flood;
  if (!f) return;
  const ht = HOME_TIERS[state.homeTier] || HOME_TIERS[0];
  const abnormal = !!opts.abnormal;
  // step off any machine first — the farmer must board the ghe vỏ lãi
  if (player.mode === 'tiller') dismountTiller(); else if (player.mode === 'pump') dismountPump();
  player.mode = 'foot';
  f.active = true; f.t = 0; f.phase = 'rising'; f.level = 0; f.abnormal = abnormal;
  f.peak = HEIGHT.grass + (ht.roofTop || 3.05) + FLOOD.roofClear + (abnormal ? (opts.extraPeak || DISASTER.kinds.flood.extraPeak) : 0);
  f.duration = opts.duration || FLOOD.duration; f.riseT = opts.riseT || FLOOD.riseT; f.recedeT = opts.recedeT || FLOOD.recedeT;
  cancelAutoPath();
  if (pump.engineOn) { pump.engineOn = false; syncPumpSound(); }
  if (player.hopper) { player.hopper = false; syncPlayerModel(); }
  player.x = FLOOD.boatX; player.z = FLOOD.boatZ; player.y = groundHeight(player.x, player.z); player.moving = false;
  world.models.player.group.visible = false;
  if (typeof auto !== 'undefined' && auto) { auto.path = null; auto.tillerGoingHome = false; auto.visitIdx = null; }
  state.nhua.nextInviteAt = Math.max(state.nhua.nextInviteAt || 0, state.time + f.duration + 8);
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  if (sound.ready) sound.playDanger();
  if (abnormal) {
    toast(`🌊 <b>Lũ bất thường (đại hồng thủy)!</b> Nước dâng cao ${f.peak.toFixed(1)} m — vượt xa nóc nhà! Chủ ruộng phải ngủ trên <b>ghe vỏ lãi</b> suốt cơn lũ bất thường.`, 'danger', 6400);
  } else {
    toast(`🌊 <b>Mùa lũ miền Tây về!</b> Nước sông dâng cao ngập khỏi nóc nhà (${f.peak.toFixed(1)} m) — chủ ruộng phải lên <b>ghe vỏ lãi</b> ngủ qua cơn lũ tới khi nước rút!`, 'danger', 6200);
  }
  if (typeof updateHUD === 'function') updateHUD(0, true);
}
function endFlood() {
  const f = state.flood;
  const wasAbnormal = !!f.abnormal;
  f.active = false; f.t = 0; f.level = 0; f.phase = 'idle'; f.abnormal = false;
  f.nextT = FLOOD.gapMin + Math.random() * (FLOOD.gapMax - FLOOD.gapMin);
  // wake up on foot beside the boat landing on the village road
  if (player.mode === 'tiller') dismountTiller(); else if (player.mode === 'pump') dismountPump();
  player.mode = 'foot';
  player.x = FLOOD.boatX + 0.4; player.z = FLOOD.boatZ + 1.1;
  player.y = groundHeight(player.x, player.z); player.moving = false;
  syncPlayerModel();
  world.models.player.group.visible = true;
  sound.playSuccess();
  FX.emitSparkle(player.x, 1.2, player.z, 16, 1.6);
  if (wasAbnormal) {
    if (state.disaster && state.disaster.active) { state.disaster.active = false; state.disaster.kind = null; }
    toast(`⛅ <b>Lũ bất thường</b> đã rút! Bắt đầu <b>Năm ${state.year}</b> — ruộng hoang, phải cày xới & gieo sạ lại từ đầu; ruộng còn ngập nước nhớ <b>xả nước (R)</b>.`, 'warning', 5800);
  } else {
    toast('⛅ Nước lũ đã rút! Chủ ruộng rời ghe vỏ lãi trở về nhà — ruộng còn ngập nước, nhớ <b>xả nước (R)</b> / tắt máy bơm trước khi làm tiếp.', 'warning', 5600);
  }
  ui.lastContextKey = ''; ui.lastFieldKey = '';
  if (typeof updateHUD === 'function') updateHUD(0, true);
}
function updateFlood(dt) {
  const f = state.flood;
  if (!f) return;
  if (!f.active) {
    if (!state.started || state.modalOpen) return;
    if (!weatherCanStart()) { f.nextT = FLOOD.firstDelay; return; }
    f.nextT = (f.nextT === undefined ? FLOOD.firstDelay : f.nextT) - dt;
    if (f.nextT <= 0) {
      if (floodCanStart()) startFlood();
      else f.nextT = Math.max(f.nextT, 1.5);   // wait for a safe moment (on foot, not selling / drinking / resting…)
    }
    return;
  }
  f.t += dt;
  const t = f.t, D = f.duration, R = f.recedeT, rise = f.riseT;
  if (t < rise) {
    f.phase = 'rising';
    const k = clamp01(t / rise);
    f.level = f.peak * (k * k * (3 - 2 * k));         // smooth rise up above the roofs
  } else if (t < D - R) {
    f.phase = 'holding';
    f.level = f.peak + Math.sin(t * 1.6) * 0.06;      // high water gently sloshing
  } else {
    f.phase = 'receding';
    const k = clamp01((t - (D - R)) / R);
    f.level = f.peak * (1 - k) * (1 - k);
    if (f.level < 0.02) f.level = 0;
  }
  // keep the locked farmer on the boat
  player.x = FLOOD.boatX; player.z = FLOOD.boatZ; player.moving = false;
  world.models.player.group.visible = false;
  if (t >= D) endFlood();
}

/* ============================================================
   CROP YEARS & ABNORMAL DISASTERS ("thiên tai bất thường — thất mùa, reset vụ, âm quỹ")
   Every main-field crop season is one "Năm". For each new year there is a DISASTER.yearChance probability
   that an extreme flood / drought / storm will strike: first a forecast warning (warnLead growth → warnTime s),
   then at the strike the standing crop & stored lots are wiped ("thất mùa"), a heavy recovery cost is charged
   (money may go negative; essentials can be bought on credit), the field is reset to fallow and a new year begins.
   ============================================================ */
function rollYearHazard() {
  state.yearHazard = null;
  // Never two abnormal-disaster years in a row: the year right after a thất mùa year is always a recovery year
  if (state.lastDisaster && state.lastDisaster.year === (state.year || 1) - 1) return null;
  if (Math.random() < DISASTER.yearChance) {
    const r = Math.random();
    const kind = r < 0.4 ? 'flood' : r < 0.7 ? 'drought' : 'storm';
    state.yearHazard = { kind, warned: false, warnT: 0, struck: false };
  }
  return state.yearHazard;
}
function updateDisaster(dt) {
  const d = state.disaster;
  // clear the "active" flag once the matching severe event (flood / storm / drought) has finished
  if (d && d.active) {
    if (d.kind === 'flood') { if (!(state.flood && state.flood.active)) { d.active = false; d.kind = null; } }
    else if (!isAbnormalWeather(state.weather)) { d.active = false; d.kind = null; }
    return;
  }
  const h = state.yearHazard;
  if (!h || h.struck) return;
  if (!state.started || state.modalOpen) return;
  // pause the warning countdown while the farmer is locked (selling, drinking, resting, flooded)
  const locked = state.nhua.active || (state.rest && state.rest.active) || (state.flood && state.flood.active) || (state.sale && state.sale.active);
  if (locked) return;
  const s = getStats();
  if (!h.warned) {
    if (state.combine) return;
    if (state.passBoat && state.passBoat.active) return;
    if (s.seededCount >= 6 && s.maxGrowth >= DISASTER.warnLead) {
      h.warned = true; h.warnT = DISASTER.warnTime;
      const def = DISASTER.kinds[h.kind];
      if (sound.ready) sound.playDanger();
      ui.lastContextKey = ''; ui.lastFieldKey = '';
      toast(`⚠️ <b>DỰ BÁO THIÊN TAI BẤT THƯỜNG — Năm ${state.year}: ${def.name} sắp ập tới sau ${DISASTER.warnTime} giây!</b> Năm nay sẽ <b>thất mùa</b>: mất trắng vụ lúa, reset ruộng làm lại và <b>trừ chi phí khắc phục</b> (quỹ có thể bị âm).`, 'danger', 6800);
      if (typeof updateHUD === 'function') updateHUD(0, true);
    }
    return;
  }
  h.warnT -= dt;
  if (h.warnT <= 0) _strikeDisaster(h.kind);
}
function _strikeDisaster(kind) {
  const def = DISASTER.kinds[kind];
  const h = state.yearHazard;
  if (h) { h.struck = true; h.warnT = 0; }
  const failedYear = state.year || 1;
  const rented = state.plots.filter((p) => p.rented);
  const cost = def.cost + def.perPlot * rented.length;
  // estimate the lost standing crop (for the summary board)
  let lostKgEst = 0, cropTiles = 0;
  const defVar = state.fieldVariety || state.selectedVariety;
  for (const t of field.tiles) {
    if (t.lost || t.seeded <= 0.03) continue;
    cropTiles++;
    const v = VARIETIES[t.variety || defVar] || VARIETIES.OM18;
    lostKgEst += 4.4 * v.yieldMult * t.seeded * clamp01(t.health / 100) * (0.65 + 0.35 * clamp01(t.tilled)) * (1 + 0.15 * clamp01(t.fertLevel || 0)) * (1 - clamp01(t.lossPct || 0));
  }
  // ---- chi phí khắc phục: trừ thẳng vào quỹ, CHO PHÉP ÂM (nợ) ----
  addMoney(-cost);
  // ---- THẤT MÙA: wipe standing rice, stored lots, sacks, boats & caretaker plots' standing crop ----
  for (const t of field.tiles) {
    if (t.lost) { t.lossPct = 0; continue; }
    t.tilled = Math.min(t.tilled, 0.25); t.seeded = 0; t.growth = 0; t.pestLevel = 0; t.health = 100; t.variety = null;
    t.fertLevel = 0; t.sprouted = false; t.sproutT = 0; t.grass = 0.12; t.fallowT = 0; t.lossPct = 0;
  }
  world.field.staticDirty = true;
  state.lots = []; state.plotLots = []; state.storedBags = 0; state.bagPlan = 0;
  setRiceSacksVisible(0);
  if (state.riceBoat) {
    if (state.riceBoat.phase === 'docked' || state.riceBoat.phase === 'in') state.riceBoat.phase = 'out';
    else if (state.riceBoat.phase === 'scheduled') state.riceBoat = null;
  }
  state.riceBoatReadyTime = 0; state.riceBoatModalOpened = false;
  state.fieldVariety = null; state.firstSowTime = null; state.lastSowTime = null;
  state.ripeNotified = false; state.dryReadyNotified = false; state.seasonUpgradePending = false;
  for (const p of rented) { p.growth = 0; p.ripeT = 0; }
  // cancel any unfinished Auto Play plans & the farmer's seed sack / paths (the field must be re-tilled from scratch)
  cancelAutoPath();
  if (player.hopper) { player.hopper = false; syncPlayerModel(); }
  if (typeof auto !== 'undefined' && auto) {
    auto.tillPlan = null; auto.sowPlan = null; auto.path = null; auto.tillerGoingHome = false;
    auto.leakTarget = null; auto.visitIdx = null; auto.modalWait = 0;
  }
  // ---- reset vụ: sang Năm mới & gieo lại "số phận" thiên tai cho năm mới ----
  state.year = failedYear + 1;
  state.lastDisaster = {
    year: failedYear, kind, name: def.name, short: def.short, icon: def.icon,
    cost, lostKgEst: +lostKgEst.toFixed(0), cropTiles, plots: rented.length, moneyAfter: state.money, time: state.time
  };
  rollYearHazard();
  // ---- severe matching event visuals ----
  state.disaster = { active: true, kind, t: 0, duration: def.duration };
  if (kind === 'flood') {
    startFlood({ abnormal: true, duration: def.duration, riseT: def.riseT, recedeT: def.recedeT, extraPeak: def.extraPeak });
  } else {
    _startAbnormalWeather(kind, { disaster: true });
  }
  ui.lastContextKey = ''; ui.lastFieldKey = ''; ui.lastSeedKey = '';
  if (typeof updateHUD === 'function') updateHUD(0, true);
  if (typeof showDisasterSummary === 'function') showDisasterSummary(state.lastDisaster, state.year);
}
function updatePassBoat(dt) {
  const pb = state.passBoat;
  if (state.moraleT > 0) state.moraleT = Math.max(0, state.moraleT - dt);
  if (!pb.active) {
    if (!state.started || state.modalOpen) return;
    // no sampans cruising during flood season / abnormal-disaster events or their forecast warning
    if ((state.flood && state.flood.active) || (state.disaster && state.disaster.active)) return;
    if (state.yearHazard && state.yearHazard.warned && !state.yearHazard.struck) return;
    pb.nextIn -= dt;
    if (pb.nextIn <= 0 && state.time > 4) spawnPassBoat();
    return;
  }
  const model = world.models.passBoat;
  const moor = _passBoatMoor(pb);
  pb.t += dt;
  if (pb.phase === 'cruise') {
    // if the farmer became unavailable while the sampan was approaching, it just cruises past (no invitation)
    const hazardBusyC = !!(state.disaster && state.disaster.active) || !!(state.yearHazard && state.yearHazard.warned && !state.yearHazard.struck);
    if (pb.willInvite && (state.nhua.active || (state.rest && state.rest.active) || (state.flood && state.flood.active) || hazardBusyC || state.combine || (state.sale && state.sale.active) || state.time < (state.nhua.nextInviteAt || 0))) pb.willInvite = false;
    const along = pb.lane === 'south' ? pb.x : pb.z;
    const moorAlong = pb.lane === 'south' ? moor.x : moor.z;
    const ahead = (moorAlong - along) * pb.dir;       // > 0 while the mooring point is still ahead
    if (pb.willInvite && ahead > 0.05) {
      const sp = PASS_BOAT.cruiseSpeed, step = sp * dt;
      const lat = pb.lane === 'south' ? pb.z : pb.x;
      const latGoal = pb.lane === 'south' ? moor.z : moor.x;
      const latNext = lerp(lat, latGoal, 1 - Math.exp(-1.6 * dt));
      if (pb.lane === 'south') { pb.x += pb.dir * step; pb.z = latNext; } else { pb.z += pb.dir * step; pb.x = latNext; }
      const newAlong = pb.lane === 'south' ? pb.x : pb.z;
      // The mooring point was still ahead at the start of this frame (ahead > 0.05), so once we reach / pass it
      // (newAhead ≤ 0.08 — tolerant to any frame step size & float rounding) the sampan pulls in to the bank.
      if ((moorAlong - newAlong) * pb.dir <= 0.08) {
        // pull in to the bank & invite the farmer to drink
        pb.x = moor.x; pb.z = moor.z;
        pb.phase = 'inviting'; pb.inviteT = 0; pb.bankX = moor.bankX; pb.bankZ = moor.bankZ;
        ui.lastContextKey = '';
        sound.playSplashBurst();
        FX.emitSplash(pb.x, HEIGHT.canalWater + 0.12, pb.z + (pb.lane === 'south' ? 0.4 : 0), 8, 0, 0, 0.7);
        toast('🔥 <b>Ghe xuồng ghé bờ:</b> “Nhậu không bác chủ ruộng ơi — nay nướng cá lóc!” — việc nhậu là <b>bắt buộc</b>: ra bờ nhấn <b>E</b> (hoặc bấm gợi ý) để nướng cá lóc cùng bác Tư. Xong phải nghỉ 1 ngày ở nhà.', 'warning', 5600);
      }
    } else {
      const step = PASS_BOAT.speed * dt;
      if (pb.lane === 'south') { pb.x += pb.dir * step; pb.z = lerp(pb.z, moor.laneZ, 1 - Math.exp(-1.4 * dt)); }
      else { pb.z += pb.dir * step; pb.x = lerp(pb.x, moor.laneX, 1 - Math.exp(-1.4 * dt)); }
      const cur = pb.lane === 'south' ? pb.x : pb.z;
      if (cur * pb.dir > 66) { endPassBoat(); return; }
    }
  } else if (pb.phase === 'inviting') {
    pb.inviteT += dt;
    // MANDATORY ("việc nhậu là bắt buộc"): the sampan waits at the bank until the farmer comes over — it never leaves on its own
    if (!state.nhua.active && pb.inviteT > 7) {
      tipOnce('nhauMandatory', `🔥 Bác Tư vẫn đang đợi ngoài bờ: việc nhậu là <b>bắt buộc</b>! Ra bờ nhấn <b>E</b> để nướng cá lóc nhậu (xong nghỉ 1 ngày ở nhà).`, 'warning', 11000, 3400);
    }
  } else if (pb.phase === 'nua') {
    state.nhua.t += dt;
    const ns = world.models.nhuaSet;
    if (ns) {
      ns.parts.host.group.rotation.z = Math.sin(tSec * 2.6) * 0.05;
      ns.parts.boatman.group.rotation.z = Math.sin(tSec * 2.2 + 1.2) * 0.05;
      ns.parts.bottle.rotation.z = Math.sin(tSec * 3.1) * 0.06;
      // lively campfire: flickering flames + warm fire light + gently turning fish skewers
      if (ns.parts.flames) {
        for (let i = 0; i < ns.parts.flames.length; i++) {
          const f = ns.parts.flames[i];
          const k = Math.sin(tSec * 9.3 + i * 1.7) * 0.5 + 0.5;
          const k2 = Math.sin(tSec * 13.7 + i * 2.3) * 0.5 + 0.5;
          f.scale.set(0.82 + k * 0.36, 0.78 + k2 * 0.55, 0.82 + k * 0.36);
          f.rotation.y = tSec * (1.1 + i * 0.35);
        }
      }
      if (ns.parts.fireLight) ns.parts.fireLight.intensity = 1.55 + Math.sin(tSec * 11.3) * 0.32 + Math.sin(tSec * 6.9 + 1) * 0.2;
      if (ns.parts.skewers) ns.parts.skewers.rotation.z = Math.sin(tSec * 1.6) * 0.035;
      // wood smoke & embers rising from the fire pit
      pb.nuaSmoke = (pb.nuaSmoke || 0) + dt;
      if (pb.nuaSmoke > 0.13) {
        pb.nuaSmoke = 0;
        const a = ns.group.rotation.y;
        const fl = ns.parts.fireLocal || { x: 0, z: -1.05 };
        const wx = ns.group.position.x + fl.x * Math.cos(a) + fl.z * Math.sin(a);
        const wz = ns.group.position.z - fl.x * Math.sin(a) + fl.z * Math.cos(a);
        const wy = ns.group.position.y + 0.68;
        FX.emitSmoke(wx + rand(-0.05, 0.05), wy, wz + rand(-0.05, 0.05), 1.35 + Math.random() * 0.3, false);
        if (Math.random() < 0.4) FX.emitSparkle(wx + rand(-0.08, 0.08), ns.group.position.y + 0.42, wz + rand(-0.08, 0.08), 1, 0.22);
      }
    }
    pb.nuaFx = (pb.nuaFx || 0) + dt;
    if (pb.nuaFx > 0.9) { pb.nuaFx = 0; FX.emitSparkle(pb.bankX, 0.75, pb.bankZ, 3, 0.45); sound.playClick(); }
    if (state.nhua.t >= NHUA.duration) endNhua();
  } else if (pb.phase === 'leaving') {
    const step = PASS_BOAT.speed * dt;
    if (pb.lane === 'south') { pb.x += pb.dir * step; pb.z = lerp(pb.z, moor.laneZ, 1 - Math.exp(-1.2 * dt)); }
    else { pb.z += pb.dir * step; pb.x = lerp(pb.x, moor.laneX, 1 - Math.exp(-1.2 * dt)); }
    const cur = pb.lane === 'south' ? pb.x : pb.z;
    if (cur * pb.dir > 66) { endPassBoat(); return; }
  }
  // Model transform, bobbing, oar paddling & wake
  if (model) {
    model.group.visible = true;
    const bob = Math.sin(tSec * 2.2 + 0.4) * 0.035;
    model.group.position.set(pb.x, HEIGHT.canalWater + 0.02 + bob, pb.z);
    model.group.rotation.y = pb.rot;
    const moving = pb.phase === 'cruise' || pb.phase === 'leaving';
    if (pb.phase !== 'nua') model.parts.boatman.group.position.y = -0.06 + Math.sin(tSec * 3.0) * 0.012;
    model.parts.oar.rotation.x = moving ? Math.sin(tSec * (pb.phase === 'leaving' || pb.phase === 'cruise' ? 4.6 : 2)) * 0.28 : Math.sin(tSec * 1.8) * 0.06;
    if (moving) {
      pb.wakeAcc += dt;
      while (pb.wakeAcc > 0.075) {
        pb.wakeAcc -= 0.075;
        const bx = pb.lane === 'south' ? pb.x - pb.dir * 1.95 : pb.x + rand(-0.35, 0.35);
        const bz = pb.lane === 'south' ? pb.z + rand(-0.32, 0.32) : pb.z - pb.dir * 1.95;
        FX.emitSplash(bx, HEIGHT.canalWater + 0.06, bz, 1, 0, 0, 0.5);
        if (Math.random() < 0.4) FX.emitWater(bx, HEIGHT.canalWater + 0.04, bz, 1, 0.4, 0.8);
      }
    }
  }
}

/* ============================================================
   MARKET & TRADING
   ============================================================ */
function getMarketIndex() {
  return 1 + 0.085 * Math.sin(state.time / 27 + 0.4) + 0.045 * Math.sin(state.time / 10.5 + 1.6);
}
function computeOffer() {
  const mkt = getMarketIndex();
  const rows = [];
  let totalKg = 0, totalQ = 0, totalM = 0, totalValue = 0;
  // merge lots from the main field and from rented expansion plots by variety
  const merged = new Map();
  for (const src of [state.lots, state.plotLots || []]) {
    for (const lot of src) {
      if (!lot || lot.kg <= 0.0001) continue;
      let m = merged.get(lot.variety);
      if (!m) { m = { variety: lot.variety, kg: 0, qKg: 0, mKg: 0 }; merged.set(lot.variety, m); }
      m.kg += lot.kg; m.qKg += lot.qKg; m.mKg += lot.mKg;
    }
  }
  for (const lot of merged.values()) {
    const v = VARIETIES[lot.variety] || VARIETIES.OM18;
    const avgQ = clamp01(lot.qKg / lot.kg), avgM = clamp(lot.mKg / lot.kg, 0, 0.35);
    const qBonus = clamp((avgQ - 0.75) * 0.55, -0.1, 0.14);
    const price = v.basePrice * mkt * (1 + qBonus) * (1 - avgM);
    const value = lot.kg * price;
    rows.push({ variety: lot.variety, name: v.name, badge: v.badge, kg: lot.kg, avgQ, avgM, qBonus, price, value, base: v.basePrice });
    totalKg += lot.kg; totalQ += lot.qKg; totalM += lot.mKg; totalValue += value;
  }
  return {
    rows, totalKg, totalValue, mkt,
    avgQuality: totalKg > 0 ? totalQ / totalKg : 0,
    avgMoist: totalKg > 0 ? totalM / totalKg : 0
  };
}
/* Player clicks "Bán" (or Auto Play does): the cargo boat is moored → the porter crew starts carrying sacks down
   to the boat. Money is added per sack on delivery (see _porterDeliverBag / finalizeRiceSale). */
function sellAllLots() {
  if (state.sale.active) { toast('🧑‍🌾 Công đoàn đang bốc lúa xuống ghe — đợi xong nhé!', 'info', 2200); return; }
  const offer = computeOffer();
  if (offer.totalKg <= 0.001) { toast('Chưa có lúa để bán!', 'info', 2200); return; }
  if (state.combine) { toast('Máy gặt đang thu hoạch — đợi đóng bao xong rồi bán nhé!', 'info', 2600); return; }
  if (!state.riceBoat || state.riceBoat.phase !== 'docked') {
    const rdy = state.riceBoatReadyTime > state.time ? state.riceBoatReadyTime : (Math.floor(state.time / 45) + 1) * 45;
    toast(`🚢 Ghe chở lúa chưa tới bến! Ghe sẽ cập bến thu mua vào <b>06:00 Ngày ${Math.floor(rdy / 45) + 1}</b> — lúa đang được đóng bao ${state.storedBags || currentStoredBags()} bao chờ sẵn.`, 'info', 3800);
    return;
  }
  startRiceSale(offer);
}
/* Upgrade the player's home one tier (called once per harvested & sold season) */
function upgradeHome() {
  if (state.homeTier >= HOME_TIERS.length - 1) return false;
  const prev = state.homeTier, next = prev + 1;
  setHomeTier(next, true);
  const ht = HOME_TIERS[next];
  sound.playSuccess();
  FX.emitSparkle(POS.home.x, HEIGHT.grass + 2.0, POS.home.z, 34, 2.4);
  FX.emitSparkle(POS.home.x, HEIGHT.grass + ht.roofTop - 0.4, POS.home.z, 26, 2.0);
  FX.emitChaff(POS.home.x, HEIGHT.grass + ht.roofTop + 0.4, POS.home.z, 16, 1.4);
  toast(`🏠 Nâng cấp nhà: <b>${HOME_TIERS[prev].name}</b> → <b>${ht.name}</b>! ${ht.desc}.`, 'reward', 5600);
  ui.lastContextKey = '';
  return true;
}

/* ============================================================
   INTERACTIONS (context-sensitive E / click)
   ============================================================ */
function getInteractionsNear(px, pz, mult = 1) {
  const list = [];
  const dist = (x, z) => Math.hypot(px - x, pz - z);
  // Each context carries its own dedicated hotkey:
  //   E = main interaction, F = jerrycan (pick up / refuel), G = seed & fuel shop,
  //   H = hire sprayers board, B = rice trader.
  const dp = dist(pump.x, pump.z);
  if (pump.tipped) {
    if (dp < 2.2 * mult) list.push({ id: 'pumpTipped', key: 'E', label: `Xe máy dầu đang phục hồi (${Math.ceil(pump.tipTimer)}s)`, ico: '🛠️', x: pump.x, z: pump.z, r: 2.2, disabled: true });
  } else {
    if (player.carryingJerrycan && dp < 2.0 * mult && pump.fuel < pump.maxFuel - 0.05) {
      list.push({ id: 'refuel', key: 'F', label: 'Đổ can dầu vào máy bơm (+20L)', ico: '⛽', x: pump.x, z: pump.z, r: 1.9 });
    }
    if (dp < 1.8 * mult) {
      if (pump.deployed) {
        list.push({ id: 'pumpToggle', key: 'E', label: pump.engineOn ? 'Tắt máy bơm D12' : (pump.fuel <= 0.06 ? 'Máy bơm hết dầu' : 'Nổ máy bơm D12'), ico: pump.engineOn ? '⏹️' : '▶️', x: pump.x, z: pump.z, r: 1.8 });
      } else if (!(player.carryingJerrycan && pump.fuel < pump.maxFuel - 0.05)) {
        list.push({ id: 'pumpHaul', key: 'E', label: 'Kéo xe máy dầu D12', ico: '🛻', x: pump.x, z: pump.z, r: 1.8 });
      }
    }
  }
  if (dist(tiller.x, tiller.z) < 1.7 * mult) list.push({ id: 'tillerBoard', key: 'E', label: 'Lên máy xới tay', ico: '🚜', x: tiller.x, z: tiller.z, r: 1.7 });
  if (dist(POS.notice.x, POS.notice.z) < 1.75 * mult) list.push({ id: 'notice', key: 'H', label: 'Bảng thuê công', ico: '📋', x: POS.notice.x, z: POS.notice.z, r: 1.75 });
  if (dist(POS.shelf.x, POS.shelf.z) < 1.75 * mult) list.push({ id: 'shelf', key: 'G', label: 'Cửa hàng giống & vật tư', ico: '🛒', x: POS.shelf.x, z: POS.shelf.z, r: 1.75 });
  if (!pump.tipped && !player.carryingJerrycan && dist(POS.jerry.x, POS.jerry.z) < 1.45 * mult) {
    const label = state.diesel >= 20 ? 'Lấy can dầu đỏ (20L)' : 'Can dầu đỏ (kho hết dầu — mua ở G)';
    list.push({ id: 'jerry', key: 'F', label, ico: '🛢️', x: POS.jerry.x, z: POS.jerry.z, r: 1.45 });
  }
  if (dist(POS.trader.x, POS.trader.z) < 2.1 * mult) list.push({ id: 'trader', key: 'B', label: 'Gặp thương lái thu mua lúa', ico: '⚖️', x: POS.trader.x, z: POS.trader.z, r: 2.1 });
  // Passing sampan pulled over at the bank & inviting the farmer to drink ("nhậu") on the bund
  const pb = state.passBoat;
  if (pb && pb.active && pb.phase === 'inviting' && !state.nhua.active && !(state.rest && state.rest.active) && !(state.flood && state.flood.active) && dist(pb.bankX, pb.bankZ) < 3.3 * mult) {
    list.push({ id: 'nhau', key: 'E', label: 'Nướng cá lóc nhậu cùng bác Tư 🔥 (bắt buộc — xong nghỉ 1 ngày)', ico: '🔥', x: pb.bankX, z: pb.bankZ, r: 3.3 });
  }
  for (const leak of state.leaks) {
    if (dist(leak.x, leak.z) < 1.8 * mult) list.push({ id: 'patchLeak', key: 'E', leak, label: 'Bịt hang chuột', ico: '🕳️', x: leak.x, z: leak.z, r: 1.8 });
  }
  // Expansion plots ("mẫu ruộng mới"): visit a rented plot when standing on/next to it.
  // The prompt is anchored at the nearest point of that plot (so clicking anywhere on the plot works).
  const VW = PLOT_CONFIG.cols * PLOT_CONFIG.tile, VD = PLOT_CONFIG.rows * PLOT_CONFIG.tile;
  for (const p of state.plots) {
    if (!p.rented || !p.worker) continue;
    if (!plotInVisitZone(p, px, pz)) continue;
    const ax = clamp(px, p.x0, p.x0 + VW), az = clamp(pz, p.z0, p.z0 + VD);
    const overdue = plotIsOverdue(p);
    const boostLeft = p.boostT > 0 ? ` (+${Math.round((PLOT_CONFIG.visitBoostMult - 1) * 100)}% còn ${Math.ceil(p.boostT)}s)` : '';
    const label = overdue
      ? `Ghé thăm ${p.name} — ${p.workerName} đang chờ (lúa ngừng lớn)!`
      : `Thăm ruộng ${p.name} & động viên ${p.workerName}${boostLeft}`;
    list.push({ id: 'visitPlot', key: 'E', plot: p, label, ico: overdue ? '⚠️' : '👋', x: ax, z: az, r: 2.4 });
  }
  // Manual harvest: nearest ripe tile
  let bestTile = null, bestD = 1.4 * mult;
  for (const t of field.tiles) {
    if (t.growth >= 85 && t.seeded > 0.05) {
      const dd = dist(t.x, t.z);
      if (dd < bestD) { bestD = dd; bestTile = t; }
    }
  }
  if (bestTile) list.push({ id: 'manualHarvest', key: 'E', tile: bestTile, label: `Gặt tay ô (${bestTile.px + 1}, ${bestTile.pz + 1})`, ico: '🌾', x: bestTile.x, z: bestTile.z, r: 1.4 });
  return list;
}
function performInteraction(item) {
  if (!item) return;
  switch (item.id) {
    case 'refuel': refuelPump(); break;
    case 'pumpToggle': togglePumpEngine(); break;
    case 'pumpHaul': boardPump(); break;
    case 'pumpTipped': toast(`Xe máy dầu đang được phục hồi (${Math.ceil(pump.tipTimer)} giây nữa)!`, 'info', 2200); break;
    case 'tillerBoard': boardTiller(); break;
    case 'notice': openHireModal(); break;
    case 'shelf': openShopModal(); break;
    case 'jerry': pickJerrycan(); break;
    case 'trader': openTraderModal(); break;
    case 'patchLeak': patchLeak(item.leak); break;
    case 'manualHarvest': tryManualHarvest(item.tile); break;
    case 'nhau': acceptNhua(); break;
    case 'visitPlot': visitExpansionPlot(item.plot); break;
  }
}
function handleInteract() {
  if (!state.started || state.modalOpen || state.nhua.active) return;
  if (state.flood && state.flood.active) { tipOnce('floodE', `🌊 Mùa lũ miền Tây — chủ ruộng đang ngủ trên ghe vỏ lãi, chờ nước rút (còn ${Math.max(0, Math.ceil(state.flood.duration - state.flood.t))}s)!`, 'info', 3200, 2400); return; }
  if (state.rest && state.rest.active) { tipOnce('restingE', `😴 Đang nằm nghỉ dưỡng sức ở nhà — còn ${Math.ceil(REST.duration - state.rest.t)}s nữa mới ra ruộng làm được!`, 'info', 3200, 2400); return; }
  if (state.sale && state.sale.active) { tipOnce('busyCarryE', '🧑‍🌾 Chủ ruộng đang vác lúa cùng công đoàn — bán xong rồi tính tiếp nhé!', 'info', 3200, 2400); return; }
  if (player.mode === 'tiller') { dismountTiller(); return; }
  if (player.mode === 'pump') { pumpInteractE(); return; }
  const near = getInteractionsNear(player.x, player.z, 1.0).filter((i) => !i.disabled);
  // E only performs main interactions (machines, pump engine, leaks, hand harvest) — never the shop / jerrycan / notice board / trader
  const list = near.filter((i) => (i.key || 'E') === 'E');
  list.sort((a, b) => Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z));
  if (list.length > 0) { performInteraction(list[0]); return; }
  if (player.hopper) return;
  // If only dedicated-key objects are nearby, tell the player exactly which key to press
  const others = near.slice().sort((a, b) => Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z));
  if (others.length > 0) {
    const c = others[0];
    tipOnce('useDedicatedKey', `Vật dụng này dùng phím riêng: <b>${c.key}</b> — ${c.label}.`, 'info', 2600, 2400);
  } else {
    tipOnce('noContext', 'Không có gì để tương tác ở đây. Lại gần máy móc hoặc ruộng lúa nhé!', 'info', 2200, 1800);
  }
}
/* Dedicated F key: pick up the red jerrycan at the shed, or pour it into the pump when carrying it */
function handleJerryKey() {
  if (!state.started || state.modalOpen || state.nhua.active) return;
  if (state.flood && state.flood.active) { tipOnce('floodF', `🌊 Mùa lũ miền Tây — chủ ruộng đang ngủ trên ghe vỏ lãi, chờ nước rút (còn ${Math.max(0, Math.ceil(state.flood.duration - state.flood.t))}s)!`, 'info', 3200, 2400); return; }
  if (state.rest && state.rest.active) { tipOnce('restingF', `😴 Đang nằm nghỉ dưỡng sức ở nhà — còn ${Math.ceil(REST.duration - state.rest.t)}s nữa mới ra ruộng làm được!`, 'info', 3200, 2400); return; }
  if (state.sale && state.sale.active) { tipOnce('busyCarryF', '🧑‍🌾 Đang vác lúa cùng công đoàn xuống ghe — bán xong rồi lấy can dầu nhé!', 'info', 3200, 2400); return; }
  if (player.mode !== 'foot') {
    tipOnce('jerryOnVehicle', 'Hãy xuống xe (<b>Q</b>) rồi nhấn <b>F</b> để lấy / đổ can dầu.', 'info', 2400, 2200);
    return;
  }
  const list = getInteractionsNear(player.x, player.z, 1.0).filter((i) => !i.disabled && i.key === 'F');
  list.sort((a, b) => Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z));
  if (list.length > 0) { performInteraction(list[0]); return; }
  if (player.carryingJerrycan) {
    const dPump = Math.hypot(player.x - pump.x, player.z - pump.z);
    if (dPump < 2.0 && pump.fuel >= pump.maxFuel - 0.05) { tipOnce('pumpTankFull', 'Bình dầu máy bơm đã đầy rồi — chưa cần đổ can.', 'info', 2400, 2200); return; }
    tipOnce('bringCanToPump', 'Hãy mang can dầu tới gần <b>máy bơm D12</b> rồi nhấn <b>F</b> để đổ vào bình.', 'info', 2600, 2600);
  } else {
    tipOnce('needCanNear', 'Hãy lại gần <b>can dầu đỏ</b> ở góc kho rồi nhấn <b>F</b> để lấy (kho cần có ít nhất 20L dầu).', 'info', 2600, 2600);
  }
}

/* ============================================================
   TUTORIAL LATCHES
   ============================================================ */
const TUT_LABELS = {
  s1: 'Lên máy xới cày tơi đất (>80%)',
  s2: 'Vác giống đi sạ đều mặt ruộng',
  s3: 'Kéo máy dầu ra kênh bơm nước giữ ẩm',
  s4: 'Thuê công xịt thuốc khi có sâu bệnh',
  s5: 'Xả cạn nước & gọi máy cắt bán lúa'
};
function checkTutorial(stats) {
  const cond = {
    s1: stats.tilled >= 0.8,
    s2: stats.seeded >= 0.55,
    s3: state.pumpedSeconds >= 2 && stats.water >= 0.25,
    s4: state.hadOutbreak && state.sprayJobsDone > 0 && stats.infected === 0,
    s5: state.soldDry
  };
  let changed = false;
  for (const k of ['s1', 's2', 's3', 's4', 's5']) {
    if (!state.tut[k] && cond[k]) {
      state.tut[k] = true;
      changed = true;
      toast(`<b>${TUT_LABELS[k]}</b>`, 'success', 3000);
      sound.playSuccess();
    }
  }
  if (changed && !state.tutorialDone && state.tut.s1 && state.tut.s2 && state.tut.s3 && state.tut.s4 && state.tut.s5) {
    state.tutorialDone = true;
    sound.playSuccess();
    FX.emitSparkle(POS.fieldCenter.x, 2.2, POS.fieldCenter.z, 40, 3.2);
    toast('🎉 <b>Hoàn thành vụ mùa đầu tiên!</b> Bạn đã làm chủ đồng ruộng miền Tây.', 'reward', 5600);
  }
}
