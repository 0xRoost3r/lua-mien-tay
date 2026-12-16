/* ============================================================
   LÚA MIỀN TÂY — config.js
   Constants, layout, rice varieties, workers, state, utilities
   ============================================================ */
'use strict';

/* ---------------- Math / formatting utilities ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const smoothstep = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function angleDamp(cur, target, lambda, dt) {
  const d = wrapAngle(target - cur);
  return cur + d * (1 - Math.exp(-lambda * dt));
}
function fmtMoney(n) { return Math.round(n).toLocaleString('vi-VN') + ' ₫'; }
function fmtNum(n, digits = 0) { return Number(n).toLocaleString('vi-VN', { maximumFractionDigits: digits, minimumFractionDigits: digits }); }
function pad2(n) { return String(n).padStart(2, '0'); }

/* ---------------- World layout (24 x 24 tiles, TILE_SIZE = 1.5) ---------------- */
const TILE = 1.5;
const GRID = 24;
const HALF_TILES = 11.5;
const WORLD_MIN = -HALF_TILES * TILE;       // -17.25
const WORLD_MAX = (GRID - HALF_TILES) * TILE; // 18.75

/* Performance / thermal budget — keeps the GPU & CPU cool (less heat, lower RAM use) without changing gameplay.
   - render at most 60 fps (a 120 Hz display no longer renders twice as many frames)
   - internal render resolution capped (pixel ratio ≤ 1.25; adaptive scale can drop further on slow devices)
   - no MSAA antialias; 1024² PCF shadow map refreshed at ~10 Hz instead of every frame
   - rice sway / water waves / expansion-plot instance buffers updated at reduced rates (offscreen plots almost frozen)
   - nothing is rendered at all behind the opaque intro screen */
const PERF = {
  maxFps: 60,
  pixelRatioCap: 1.25,
  shadowSize: 1024,
  shadowInterval: 0.1,
  waterWaveHz: 30,
  fieldVisualHz: 30,
  plotVisualHz: 15,
  plotOffscreenHz: 2,
  fieldColorInterval: 0.25,
  plotLabelInterval: 0.35
};

/* Extended navigation bounds: the farmer on foot may walk out of the 24×24 grid on its east side and
   tour the cleared expansion farmland (tiles gx 24..56, gz −29..18 → x 18.75–68.25, z −60.75–11.25).
   Tiller & pump stay inside the grid (their walk functions reject out-of-grid tiles). */
const NAV = {
  minGx: 0, maxGx: 56, minGz: -29, maxGz: 23,
  minX: WORLD_MIN, maxX: 68.25, minZ: -60.75, maxZ: WORLD_MAX
};
function inNavTile(gx, gz) { return gx >= NAV.minGx && gx <= NAV.maxGx && gz >= NAV.minGz && gz <= NAV.maxGz; }
function inExpansionWalkTile(gx, gz) { return gx >= 24 && gx <= NAV.maxGx && gz >= NAV.minGz && gz <= 18; }

const LAYOUT = {
  paddy: { x0: 5, x1: 18, z0: 4, z1: 17, n: 14 },   // 14 x 14 main rice paddy
  bund:  { x0: 4, x1: 19, z0: 3, z1: 18 },          // 1-tile earthen ring around paddy
  farm:  { x0: 4, x1: 8, z0: 0, z1: 2 },            // NW corner farmyard
  westCanalX1: 3,   // gx 0..3 = west canal (directly beside bund gx = 4)
  southCanalZ0: 19  // gz 19..23 = south canal (directly beside bund gz = 18)
};

const HEIGHT = { canalBed: -1.5, canalWater: -0.6, paddy: 0.0, grass: 0.15, bund: 0.25, farm: 0.35 };

/* Tile (gx, gz) covers x in [(gx-11.5)*TILE, (gx-10.5)*TILE] — tileX/tileZ return its CENTER */
function tileX(gx) { return (gx - 11) * TILE; }
function tileZ(gz) { return (gz - 11) * TILE; }
/* Zone boundary coordinates (used for hoses, canals, water planes) */
const BOUNDS = {
  paddyMinX: (LAYOUT.paddy.x0 - 11.5) * TILE,            // -9.75
  paddyMaxX: (LAYOUT.paddy.x1 + 1 - 11.5) * TILE,        // 11.25
  paddyMinZ: (LAYOUT.paddy.z0 - 11.5) * TILE,            // -11.25
  paddyMaxZ: (LAYOUT.paddy.z1 + 1 - 11.5) * TILE,        // 9.75
  westCanalEdgeX: (LAYOUT.bund.x0 - 11.5) * TILE,        // -11.25
  southCanalEdgeZ: (LAYOUT.bund.z1 + 1 - 11.5) * TILE    // 11.25
};
function inGrid(gx, gz) { return gx >= 0 && gx < GRID && gz >= 0 && gz < GRID; }
function worldToTile(x, z) { return { gx: Math.floor(x / TILE + HALF_TILES), gz: Math.floor(z / TILE + HALF_TILES) }; }
function isCanalRaw(gx, gz) { return gx <= LAYOUT.westCanalX1 || gz >= LAYOUT.southCanalZ0; }
function isPaddyRaw(gx, gz) { return gx >= LAYOUT.paddy.x0 && gx <= LAYOUT.paddy.x1 && gz >= LAYOUT.paddy.z0 && gz <= LAYOUT.paddy.z1; }
function isBundRaw(gx, gz) {
  return gx >= LAYOUT.bund.x0 && gx <= LAYOUT.bund.x1 && gz >= LAYOUT.bund.z0 && gz <= LAYOUT.bund.z1 && !isPaddyRaw(gx, gz);
}
function isFarmRaw(gx, gz) { return gx >= LAYOUT.farm.x0 && gx <= LAYOUT.farm.x1 && gz >= LAYOUT.farm.z0 && gz <= LAYOUT.farm.z1; }
function isVillageRaw(gx, gz) { return gx >= 20 && gx <= 23 && gz >= 0 && gz <= 18; }
const SHED_BLOCK = new Set(['4,0', '5,0', '6,0', '4,1', '5,1', '6,1']);
function isShedBlock(gx, gz) { return SHED_BLOCK.has(gx + ',' + gz); }

function isCanal(gx, gz) { return inGrid(gx, gz) && isCanalRaw(gx, gz); }
function isPaddy(gx, gz) { return isPaddyRaw(gx, gz); }
function isBund(gx, gz) { return isBundRaw(gx, gz); }
function isFarm(gx, gz) { return inGrid(gx, gz) && isFarmRaw(gx, gz); }
function isVillage(gx, gz) { return inGrid(gx, gz) && isVillageRaw(gx, gz); }

function zoneType(gx, gz) {
  if (!inGrid(gx, gz)) return 'outside';
  if (isCanalRaw(gx, gz)) return 'canal';
  if (isPaddyRaw(gx, gz)) return 'paddy';
  if (isBundRaw(gx, gz)) return 'bund';
  if (isFarmRaw(gx, gz)) return 'farm';
  if (isVillageRaw(gx, gz)) return (gx <= 21 ? 'road' : 'village');
  return 'grass';
}
function zoneHeight(type) {
  switch (type) {
    case 'canal': return HEIGHT.canalWater;
    case 'paddy': return HEIGHT.paddy;
    case 'bund': return HEIGHT.bund;
    case 'farm': return HEIGHT.farm;
    case 'grass': return HEIGHT.grass;
    case 'road': case 'village': return HEIGHT.grass;
    default: return HEIGHT.grass;
  }
}
function tileHeightAt(gx, gz) { return zoneHeight(zoneType(gx, gz)); }
function groundHeight(x, z) {
  const t = worldToTile(x, z);
  if (inGrid(t.gx, t.gz)) return tileHeightAt(t.gx, t.gz);
  // Rented expansion plots ("mẫu ruộng mới"): walk on the mud floor inside, or on top of the earth bunds
  if (typeof state !== 'undefined' && state && state.plots) {
    const C = PLOT_CONFIG, W = C.cols * C.tile, D = C.rows * C.tile, pad = 0.6;
    for (const p of state.plots) {
      if (!p.rented) continue;
      if (x >= p.x0 - pad && x <= p.x0 + W + pad && z >= p.z0 - pad && z <= p.z0 + D + pad) {
        const inner = x >= p.x0 && x <= p.x0 + W && z >= p.z0 && z <= p.z0 + D;
        return inner ? 0.27 : 0.42;
      }
    }
  }
  return 0.13;
}
function canWalkFoot(gx, gz) {
  if (!inGrid(gx, gz)) return inExpansionWalkTile(gx, gz);
  const z = zoneType(gx, gz);
  if (z === 'canal') return false;
  if (isShedBlock(gx, gz)) return false;
  return true;
}
/* The tiller stays inside the 24×24 grid (farmyard, village road, bunds & paddy) */
function canWalkTiller(gx, gz) { return inGrid(gx, gz) && canWalkFoot(gx, gz); }
function canWalkPump(gx, gz) {
  if (!inGrid(gx, gz)) return false;
  const z = zoneType(gx, gz);
  if (z === 'canal' || z === 'paddy') return false;
  if (isShedBlock(gx, gz)) return false;
  return true;
}

/* Paddy tile indexing: i = px * 14 + pz  (px = gx-5, pz = gz-4) */
const PADDY_N = LAYOUT.paddy.n;
function paddyIndex(gx, gz) {
  if (!isPaddyRaw(gx, gz)) return -1;
  return (gx - LAYOUT.paddy.x0) * PADDY_N + (gz - LAYOUT.paddy.z0);
}
function paddyTileAt(gx, gz) {
  const i = paddyIndex(gx, gz);
  return i < 0 ? null : field.tiles[i];
}
function tileWorldCenter(gx, gz) { return { x: tileX(gx), z: tileZ(gz) }; }

/* Key world positions */
const POS = {
  playerStart: { x: -4.45, z: -13.55 },
  tillerStart: { x: -5.85, z: -15.35 },
  pumpStart: { x: -5.35, z: -13.25 },
  notice: { x: -4.15, z: -16.45 },
  shelf: { x: -7.55, z: -13.9 },
  jerry: { x: -8.55, z: -13.75 },
  trader: { x: 14.6, z: -2.1 },
  workerSpawn: { x: 13.7, z: 3.6 },
  combineStart: { x: 14.2, z: tileZ(LAYOUT.paddy.z0) },
  shed: { x: -9.0, z: -15.8 },
  home: { x: 16.75, z: -10.7 },
  fieldCenter: { x: tileX(11.5), z: tileZ(10.5) },
  // T70P logistics: motorboat docks on the south canal, remote pilot stands on the south bund
  t70p: { dockX: 7.4, dockZ: 12.15, boatStartX: 18.3, opX: 7.4, opZ: 10.6 },
  // Cargo rice-buyer boat (ghe chở lúa) docks further out in the south canal
  riceBoat: { dockX: 3.2, dockZ: 14.35, boatStartX: 18.2 }
};

/* Second rotary tiller upgrade — two tillers working in parallel once the farm has > 10,000,000 ₫ */
const TILLER2 = { cost: 10000000, minMoney: 10000000 };
/* Standard crop life: 85 agronomic days (ngày tuổi lúa) from sowing to ripe harvest */
const CROP_DAYS = 85;
/* Base growth rate (%/s). Lowered from 1.35 → 0.90 so a crop genuinely takes longer to grow
   (~+40–50 % real growing time), matching the stretched 85-day crop cycle. */
const BASE_GROWTH_RATE = 0.90;
/* Standard rice sack weight used for packing the harvest into 10–30 bags */
const BAG_KG = 20;
/* Agronomic day length used for crop-age rules (game day = 45 s): newly sown seeds need 2 days
   in the mud before green sprouts appear; after harvest, grass re-grows on the stubble for 3 days. */
const AGE_DAY_SECONDS = 45;
const SPROUT_DAYS = 2;
const SPROUT_TIME = SPROUT_DAYS * AGE_DAY_SECONDS;      // 90 s before green seedlings emerge
const GRASS_DAYS = 3;
const GRASS_TIME = GRASS_DAYS * AGE_DAY_SECONDS;        // 135 s for grass to fully cover the stubble
/* Dry soil cannot be ploughed: a tile needs at least this much water to be tilled */
const TILL_MIN_WATER = 0.10;
/* Auto Play: soak the dry field with the pump up to SOAK_STOP before tilling; re-soak below SOAK_MIN */
const TILL_SOAK_MIN = 0.28;
const TILL_SOAK_STOP = 0.33;
/* ---------------- River, passing boats, "nhậu" invitation, afternoon kids ---------------- */
/* The canal/river now runs well past the 24×24 grid so it reaches every screen edge (L-shaped river). */
const RIVER = { westX0: -17.25, westX1: -11.25, southZ0: 11.25, southZ1: 18.75, reach: 100 };
/* A sampan occasionally cruises along the river; sometimes it pulls over and invites the farmer to drink on the bank */
const PASS_BOAT = {
  /* inviteTimeout is no longer used: the invitation is MANDATORY — the sampan waits at the bank until the farmer comes */
  speed: 4.2, cruiseSpeed: 3.6, firstDelay: 14, spawnMin: 24, spawnMax: 44, inviteChance: 0.9, inviteTimeout: 0,
  southMoor: { x: 10.4, z: 13.35, laneZ: 14.9, bankX: 10.4, bankZ: 10.72 },
  westMoor: { x: -13.55, z: 5.4, laneX: -14.6, bankX: -10.5, bankZ: 5.4 }
};
/* "Nhậu trên bờ" event: sit down with the boatman for a few seconds, then get a morale boost (+growth for a while) */
const NHUA = { duration: 12, buffTime: 75, buffMult: 1.12, buffLabel: 'Tinh thần phấn chấn', inviteCooldown: 65 };
/* After one grilled-fish drinking session the farmer must lie down at home and rest for 1 full game day
   (45 s = AGE_DAY_SECONDS) to recover ("nằm nghỉ dưỡng sức") before any farm work can resume. */
const REST = { days: 1, duration: 45, spotX: POS.home.x - 3.55, spotZ: POS.home.z + 2.1, rot: 0, label: 'Nằm nghỉ dưỡng sức' };
/* Mekong flood season ("mùa lũ miền Tây"): the delta floods above the roofs of the houses; the farmer must
   sleep on a small composite boat ("ghe vỏ lãi") floating on the flood until the water recedes. */
const FLOOD = {
  firstDelay: 60, gapMin: 190, gapMax: 70,
  duration: 44, riseT: 9, recedeT: 12, roofClear: 0.45,
  boatX: POS.home.x - 3.25, boatZ: POS.home.z + 1.95
};
/* Abnormal natural disasters ("thiên tai bất thường") — some crop years are disaster years: an extreme
   flood / drought / storm strikes after a short forecast warning, wipes the whole standing crop ("thất mùa"),
   resets the season (new year, fallow fields) and charges a heavy recovery cost (the farm fund may go negative;
   essential inputs — seeds, fuel, combine fee, cheap sprayer — can be bought on credit up to creditLimit). */
const DISASTER = {
  yearChance: 0.38,     // probability that a new crop year is a "disaster year" (never two years in a row)
  warnLead: 30,         // crop growth % at which the forecast warning begins
  warnTime: 14,         // seconds between the forecast warning and the strike
  creditLimit: 30000000, // allowed negative balance (debt limit) for essential farm inputs
  kinds: {
    flood:   { name: 'Lũ bất thường (đại hồng thủy)', short: 'Lũ bất thường', icon: '🌊', cost: 4000000, perPlot: 600000, duration: 46, riseT: 10, recedeT: 12, extraPeak: 1.35 },
    drought: { name: 'Hạn hán bất thường (khô hạn lịch sử)', short: 'Hạn hán bất thường', icon: '🏜️', cost: 3400000, perPlot: 500000, duration: 36 },
    storm:   { name: 'Bão bất thường (siêu bão)', short: 'Bão bất thường', icon: '🌪️', cost: 3600000, perPlot: 550000, duration: 36 }
  }
};
/* Afternoon river bathing: kids come out between 14:00 and 17:30 (day clock starts at 06:00, day = 45 s) */
const KIDS_AFTERNOON = { startTod: 1 / 3, endTod: 23 / 48 };
/* ---------------- Land expansion: rent a new rice plot ("mẫu ruộng mới") ----------------
   First plot unlocks when money exceeds 20,000,000 ₫; every further plot needs +10,000,000 ₫ more
   (20M → 30M → 40M → 50M → 60M → 70M). Each plot costs a one-time rent fee and is then cultivated
   automatically by hired hands: it grows, ripens and is harvested into rice that joins the next sale. */
const PLOT_CONFIG = {
  baseThreshold: 20000000, step: 10000000,
  rentFee: 2500000,       // land rent per plot (one-time)
  hireFee: 1500000,       // hiring the dedicated caretaker ("công canh tác") who farms this plot in parallel
  cols: 14, rows: 14, tile: 1.5, cycleRate: 1.12,   // 14×14 tiles = 21 m × 21 m = 196 tiles — the SAME size as the main field
  density: 0.55, quality: 0.92, fertBonus: 1.12, ripeHold: 4.0,
  clusterFill: 0.72,
  /* Care rule: the farmer must personally visit EVERY rented plot once every 2 game days.
     A visit (walk up to the plot & press E) resets the 2-day timer and gives that plot's caretaker a short
     growth boost; if a plot is left unvisited for more than 2 days its caretaker stops working and the
     rice stops growing until the farmer visits again. */
  visitIntervalDays: 2, visitWarnLead: 12, visitBoostTime: 20, visitBoostMult: 1.10
};
const PLOT_VISIT_SECONDS = 2 * 45;   // 2 game days × 45 s/day = 90 s between visits of the same plot
/* Candidate plots on the cleared farmland east / north-east of the village.
   Each plot is a full 14×14-tile paddy (21 m × 21 m = 196 tiles), exactly the size of the player's main field.
   Columns at x = 20.8 / 43.8 (spans 20.8–41.8 & 43.8–64.8; bunds 20.24–42.36 & 43.24–65.36 → 0.88 m lane),
   rows at z = −10.8 / −33.6 / −56.4 (spans −10.8…10.2, −33.6…−12.6, −56.4…−35.4; 0.68 m lanes),
   all north of the south river (z ≥ 11.25) and clear of the village houses & palms (x ≤ 19.4). */
const PLOT_SPOTS = [
  { x0: 20.8, z0: -10.8, name: 'Mẫu Đông Nam', variety: 'OM18', worker: 'Bác Ba',   shirt: '#a34f38', scarf: '#c94f3f', pouch: '#d9c08a' },
  { x0: 43.8, z0: -10.8, name: 'Mẫu Đông 2',  variety: 'DTM8', worker: 'Chú Tư',   shirt: '#3f7a52', scarf: '#e2c35a', pouch: '#c9a56a' },
  { x0: 20.8, z0: -33.6, name: 'Mẫu Đông Bắc', variety: 'ST25', worker: 'Cô Sáu',   shirt: '#7a5a9c', scarf: '#e8e0c8', pouch: '#d6b27c' },
  { x0: 43.8, z0: -33.6, name: 'Mẫu Đông 4',  variety: 'OM18', worker: 'Anh Bảy',  shirt: '#3a6f9e', scarf: '#d9803f', pouch: '#cfb184' },
  { x0: 20.8, z0: -56.4, name: 'Mẫu Đông 5',  variety: 'DTM8', worker: 'Chị Hai',  shirt: '#b0663a', scarf: '#7fb0d8', pouch: '#dcc49a' },
  { x0: 43.8, z0: -56.4, name: 'Mẫu Đông 6',  variety: 'ST25', worker: 'Bác Tám',  shirt: '#5c6f3a', scarf: '#e8d08a', pouch: '#c8a878' }
];

/* Grain shuttle (xe kéo lúa): during the combine harvest a tractor + trailer shuttles back and forth between the
   moving combine and the east-bund sack block, delivering the packed sacks load by load (6 bags per trip). */
const HARVEST_CART = {
  speed: 15.5, bagsPerTrip: 6, loadTime: 0.5, unloadTime: 0.62,
  startX: 15.3, startZ: 4.8, exitX: 15.9, exitZ: 5.4,
  dropX: 12.05, dropZ: 2.95, followGap: 2.4
};
/* Sluice breach: each time the sluice is opened, the next paddy tile next to the canal is washed away (1 ô mất đi)
   and a water channel flows from the lost tile across the bund into the river. Up to 6 tiles can be lost. */
const DRAIN_BREACH_TILES = [
  { px: 0, pz: 13, side: 'south' }, { px: 0, pz: 6, side: 'west' }, { px: 7, pz: 13, side: 'south' },
  { px: 0, pz: 2, side: 'west' }, { px: 11, pz: 13, side: 'south' }, { px: 0, pz: 10, side: 'west' }
];

/* Rice age in agronomic days (0 → 85) for a given growth value (0–100).
   Age 0–2 = germination in the mud (2 days), then growth 0→100% maps to days 2→85. */
function riceAgeDays(growth) {
  if (!(growth > 0)) return 0;
  return clamp(SPROUT_DAYS + Math.round((growth / 100) * (CROP_DAYS - SPROUT_DAYS)), SPROUT_DAYS, CROP_DAYS);
}
/* Sale porters (công đoàn bốc vác): 5 workers carry every sack from the east-bund block down the gangplank onto the boat */
const SALE_PORTERS = {
  count: 5, speed: 6.4,
  gangX: 3.3, blockEdgeX: 12.6, southBundZ: 10.86, boatDropZ: 13.6,
  pickTime: 0.25, dropTime: 0.3,
  shirts: ['#3f7fa6', '#c0563a', '#3d8f5a', '#8b6fd8', '#d99a2b'],
  accents: ['#ead9b0', '#f0e2c0', '#efe0b8', '#efe2c4', '#f2e4c2']
};
/* Number of 20 kg sacks the harvest is packed into — always a block of 10 to 30 bags */
const RICE_BOAT = { speed: 4.2, minBags: 10, maxBags: 30 };
function bagsForKg(kg) {
  if (kg <= 0.05) return 0;
  return clamp(Math.round(kg / BAG_KG), RICE_BOAT.minBags, RICE_BOAT.maxBags);
}

/* Player's home progression — starts as a humble thatched "nhà lá" and upgrades after every harvest sale */
const HOME_TIERS = [
  { tier: 0, name: 'Nhà lá', icon: '🏠', desc: 'Nhà tranh vách lá mộc mạc', roofTop: 3.05 },
  { tier: 1, name: 'Nhà gỗ mái ngói', icon: '🏡', desc: 'Nhà gỗ vững chãi, mái ngói đỏ', roofTop: 3.62 },
  { tier: 2, name: 'Nhà ngói khang trang', icon: '🏡', desc: 'Rộng rãi, hiên cột, sân vườn', roofTop: 4.05 },
  { tier: 3, name: 'Biệt thự 2 tầng', icon: '🏰', desc: 'Cơ ngơi bề thế nhất vùng', roofTop: 5.3 }
];

/* ---------------- Rice varieties ---------------- */
const VARIETIES = {
  OM18: {
    id: 'OM18', name: 'OM18', badge: '🌾', tag: 'Nhanh · Cân bằng · Dễ chăm',
    desc: 'Giống lúa quen thuộc của nông dân miền Tây: chín nhanh, sinh trưởng khỏe, dễ tính với nước, phù hợp vụ đầu tiên.',
    price: 180000, bagUnits: 400, basePrice: 8000,
    growthMult: 1.16, yieldMult: 1.0, pestSens: 1.0, waterStress: 1.0,
    traits: ['Sinh trưởng <b>+16%</b>', 'Giá thu mua <b>8.000đ/kg</b>', 'Chống chịu sâu bệnh <b>khá</b>']
  },
  DTM8: {
    id: 'DTM8', name: 'Đài Thơm 8', badge: '🍚', tag: 'Năng suất cao · Kỹ nước',
    desc: 'Lúa thơm năng suất cao, hạt dài đẹp. Rất kỵ thiếu nước hoặc ngập úng — cần canh mực nước kỹ hơn.',
    price: 260000, bagUnits: 400, basePrice: 10500,
    growthMult: 1.0, yieldMult: 1.14, pestSens: 1.05, waterStress: 1.4,
    traits: ['Năng suất <b>+14%</b>', 'Giá thu mua <b>10.500đ/kg</b>', 'Cần nước chuẩn <b>(dễ stress)</b>']
  },
  ST25: {
    id: 'ST25', name: 'ST25', badge: '🏆', tag: 'Gạo ngon xuất khẩu · Kỹ sâu',
    desc: 'Niềm tự hào gạo ngon Việt Nam, giá thu mua cao nhất. Chậm hơn chút và rất nhạy cảm với rầy nâu, đạo ôn.',
    price: 420000, bagUnits: 400, basePrice: 14500,
    growthMult: 0.94, yieldMult: 1.08, pestSens: 1.45, waterStress: 1.12,
    traits: ['Giá thu mua <b>14.500đ/kg</b>', 'Năng suất <b>+8%</b>', 'Dễ bị sâu bệnh <b>+45%</b>']
  }
};

/* ---------------- Village sprayers ---------------- */
const WORKERS = [
  {
    id: 'tu', name: 'Chú Tư Nhanh', tag: 'Giá rẻ · Làm nhanh', price: 150000, icon: '🧑‍🌾',
    color: '#d99a2b', speed: 4.7, coverage: 0.85, colorShirt: '#3b7fa6',
    desc: 'Đi thoăn thoắt, xong nhanh nhưng làm hơi ẩu — hay bỏ sót ~15% ô sát bờ ruộng.',
    traits: ['Tốc độ <b>rất nhanh</b>', 'Bỏ sót ~15% ô sát bờ', 'Rủi ro sâu bệnh bùng lại'],
    tip: 'Rẻ nhưng có thể phải thuê lại nếu rầy nâu còn sót ở mép ruộng.'
  },
  {
    id: 'ba', name: 'Anh Ba Kỹ', tag: 'Giá chuẩn · Kỹ lưỡng', price: 300000, icon: '👨‍🌾',
    color: '#3f8f58', speed: 3.1, coverage: 0.98, colorShirt: '#3d7d4d',
    desc: 'Đi tuần tự từng hàng, phun kỹ từng khóm lúa, phủ 98% diện tích. Đáng đồng tiền bát gạo.',
    traits: ['Đi theo hàng, <b>phủ 98%</b>', 'Tốc độ vừa phải', 'Dùng thêm thuốc nhưng sạch sâu'],
    tip: 'Lựa chọn an toàn nhất cho vụ mùa đầu tiên.'
  },
  {
    id: 'drone', name: 'Máy bay T70P', tag: 'Xịt thuốc · 10 giây', price: 600000, icon: '🚁',
    color: '#8b6fd8', speed: 99, coverage: 1.0, colorShirt: '#6b5bd1',
    desc: 'Flycam nông nghiệp T70P phun sương theo lưới điện tử, phủ kín 196 ô trong đúng 10 giây, không bỏ sót ô nào.',
    traits: ['Phủ <b>100%</b> diện tích', 'Xong trong <b>10 giây</b>', 'Đa năng: xạ lúa &amp; rải phân ở bảng 🚁 T70P'],
    tip: 'Mở khóa sau vụ thu hoạch đầu tiên. Bấm nút 🚁 T70P (phím T) để thuê xạ lúa hoặc rải phân.'
  }
];

/* Agricultural drone T70P — 3 services (spray, sow, spread fertilizer), each sweeps the 196-tile grid in 10 seconds */
const DRONE = {
  duration: 10,
  /* occasional tree-clipping accident during a sweep: one rotor arm snaps, sweep slows down & misses some tiles */
  wingBreakChance: 0.3,
  repairFee: 150000,
  wingDurationPenalty: 4,
  wingMissFrac: 0.14,
  services: {
    sow: {
      mode: 'sow', short: 'Xạ lúa', icon: '🌾', fee: 400000, seedUnits: 300, color: '#3f8f58',
      name: 'Máy bay T70P · Xạ lúa', label: 'T70P · Xạ lúa',
      desc: 'Bay theo lưới 5 làn, rải hạt giống đều khắp 196 ô chỉ trong 10 giây — nhanh hơn hẳn đi bộ sạ tay.',
      traits: ['Gieo <b>196 ô</b> trong 10 giây', 'Mật độ chuẩn <b>68–84%</b>', 'Dùng <b>300 đơn vị giống</b> đang chọn']
    },
    fert: {
      mode: 'fert', short: 'Rải phân', icon: '🌱', fee: 350000, seedUnits: 0, color: '#c9874a',
      name: 'Máy bay T70P · Rải phân', label: 'T70P · Rải phân',
      desc: 'Rải đều phân NPK trọn gói khắp mặt ruộng trong 10 giây, giúp lúa bén rễ, đẻ nhánh mạnh và sai hạt hơn.',
      traits: ['Bón đều toàn ruộng trong 10 giây', 'Sinh trưởng <b>+22%</b>', 'Năng suất thu hoạch <b>+15%</b>']
    },
    spray: {
      mode: 'spray', short: 'Xịt thuốc', icon: '🐛', fee: 600000, seedUnits: 0, color: '#8b6fd8',
      name: 'Máy bay T70P · Xịt thuốc', label: 'T70P · Xịt thuốc',
      desc: 'Phun sương thuốc bảo vệ thực vật theo lưới điện tử, dứt điểm rầy nâu và đạo ôn trên toàn bộ 196 ô.',
      traits: ['Phủ <b>100%</b> sâu bệnh', 'Xong trong <b>10 giây</b>', 'Không bỏ sót ô nào']
    }
  }
};

/* ---------------- Growth stages ---------------- */
function stageInfo(growth) {
  if (growth < 0.5) return { name: 'Đất gieo', color: '#c2a06b', short: 'Mới sạ' };
  if (growth < 15) return { name: 'Mạ non', color: '#8fc56b', short: 'Mạ non' };
  if (growth < 45) return { name: 'Đẻ nhánh', color: '#6fbf5a', short: 'Đẻ nhánh' };
  if (growth < 75) return { name: 'Làm đòng', color: '#8bc94e', short: 'Làm đòng' };
  if (growth < 99.5) return { name: 'Trổ bông', color: '#d2c35c', short: 'Trổ bông' };
  return { name: 'Lúa chín vàng', color: '#ffd166', short: 'Chín vàng' };
}
function seedDensityLabel(v) {
  if (v < 0.15) return { text: 'Chưa sạ', cls: '' };
  if (v < 0.55) return { text: 'Thưa', cls: 'warn' };
  if (v <= 0.88) return { text: 'Chuẩn', cls: '' };
  return { text: 'Quá dày', cls: 'bad' };
}
function waterRangeForGrowth(g) {
  if (g < 15) return { lo: 0.10, hi: 0.25, warnLo: 0.08, warnHi: 0.35, dryName: 'Thiếu ẩm', wetName: 'Nguy cơ ngập mầm', okName: 'Đủ ẩm' };
  if (g < 85) return { lo: 0.40, hi: 0.70, warnLo: 0.32, warnHi: 0.82, dryName: 'Thiếu nước', wetName: 'Hơi sâu', okName: 'Đủ nước' };
  return { lo: 0.0, hi: 0.20, warnLo: 0.0, warnHi: 0.30, dryName: 'Khô ráo', wetName: 'Cần xả nước', okName: 'Khô ráo — sẵn sàng gặt' };
}
function waterStatusInfo(growth, water) {
  if (growth < 15) {
    if (water < 0.08) return { text: 'Thiếu ẩm', tone: 'warn' };
    if (water > 0.35) return { text: 'Nguy cơ ngập mầm', tone: 'bad' };
    if (water > 0.25) return { text: 'Hơi nhiều nước', tone: 'warn' };
    return { text: 'Đủ ẩm', tone: 'ok' };
  }
  if (growth < 85) {
    if (water < 0.32) return { text: 'Thiếu nước', tone: 'bad' };
    if (water < 0.40) return { text: 'Hơi khô', tone: 'warn' };
    if (water > 0.82) return { text: 'Hơi sâu', tone: 'warn' };
    return { text: 'Đủ nước', tone: 'ok' };
  }
  if (water > 0.30) return { text: 'Cần xả nước', tone: 'bad' };
  if (water > 0.20) return { text: 'Còn hơi ẩm', tone: 'warn' };
  return { text: 'Khô ráo — sẵn sàng gặt', tone: 'ok' };
}

/* ---------------- Game state ---------------- */
const state = {
  started: false,
  modalOpen: false,
  speed: 1,
  time: 0.08 * 45,                // game seconds (07:55 on day 1)
  day: 1,
  weather: 'sunny',
  weatherTimer: 9,
  forcedOvercast: false,
  /* Abnormal weather (drought / storm) + Mekong flood season */
  abnormalTimer: 50,
  lastAbnormal: '',
  weatherStats: { pumpCost: 0, events: { drought: 0, storm: 0 } },
  pumpFeeAcc: 0,
  flood: { active: false, t: 0, phase: 'idle', level: 0, peak: 3.6, duration: 42, riseT: 9, recedeT: 11, nextT: 95, fxA: 0, abnormal: false },
  /* Crop years & abnormal disasters */
  year: 1,
  yearHazard: null,       // { kind: 'flood'|'drought'|'storm', warned, warnT, struck } or null
  lastDisaster: null,     // summary of the last abnormal disaster (year, kind, cost, lost crop…)
  disaster: { active: false, kind: null, t: 0, duration: 0 },

  money: 2000000,
  diesel: 100,                    // litres in shed reserve (tiller draws from this)
  seedStock: { OM18: 400, DTM8: 0, ST25: 0 },
  selectedVariety: 'OM18',
  fieldVariety: null,
  drainOpen: false,

  leaks: [],
  leakTimer: 20,
  leaksPatched: 0,

  firstSowTime: null,
  lastSowTime: 0,
  pestTimer: 13,
  spreadTimer: 4.2,
  hadOutbreak: false,
  outbreakCount: 0,

  worker: null,
  sprayJobsDone: 0,
  mistActive: false,

  combine: null,
  combineUsed: false,
  combineCalls: 0,

  lots: [],
  harvestedKgTotal: 0,
  harvestsSold: 0,
  soldDry: false,
  lastSaleDry: false,
  droneUnlocked: false,
  droneSowRuns: 0,
  fertRuns: 0,
  tutorialDone: false,
  tut: { s1: false, s2: false, s3: false, s4: false, s5: false },
  pumpedSeconds: 0,
  harvestCalledOnce: false,
  ripeNotified: false,
  dryReadyNotified: false,

  selectedTile: null,
  particleBurstCooldown: 0,

  /* Home progression: 0 = Nhà lá, upgrades once per harvested & sold season */
  homeTier: 0,
  seasonUpgradePending: false,

  /* Second tiller upgrade (parallel tilling) */
  tiller2Owned: false,
  tillerUpgradeHintShown: false,

  /* Harvest packing & next-day rice-buyer boat */
  storedBags: 0,            // 10–30 sacks currently packed in blocks on the east bund
  riceBoatReadyTime: 0,     // game time when the cargo boat arrives (next calendar morning)
  riceBoat: null,           // { phase:'in'|'docked'|'out', t, x, z, ... }
  riceBoatModalOpened: false,
  riceBoatDockedNotified: false,
  bagPlan: 0,               // planned number of sacks during combine harvest

  /* Sequential rice sale with porters (công đoàn bốc vác): money is added per sack carried onto the boat.
     While active, no field work for the next crop (tilling / sowing) may run in parallel. */
  sale: {
    active: false, totalBags: 0, totalKg: 0, totalValue: 0,
    delivered: 0, picked: 0, deliveredValue: 0, queue: 0,
    dry: false, moist: 0, finishing: false, done: false
  },

  /* Expansion plots ("mẫu ruộng mới") rented at 20M ₫ / +10M per further plot; their rice lots wait in plotLots */
  plots: PLOT_SPOTS.map((s, i) => ({
    idx: i, x0: s.x0, z0: s.z0, name: s.name, variety: s.variety, workerName: s.worker,
    rented: false, worker: false, growth: 0, ripeT: 0, cycles: 0, totalKg: 0,
    lastVisit: 0, boostT: 0
  })),
  plotLots: [],

  /* Grain shuttle cart (xe kéo lúa) working alongside the combine during harvest */
  harvestCart: {
    active: false, phase: 'idle', x: HARVEST_CART.startX, z: HARVEST_CART.startZ, rot: Math.PI, t: 0,
    carrying: 0, deliveredBags: 0, totalBags: 0, finishing: false, loadAcc: 0, moving: false,
    loadTarget: 0, exitPending: false, wheelSpin: 0
  },

  /* Sluice/drain erosion: opening the sluice washes away one paddy tile (a breach channel to the river) */
  drainTile: -1,          // field index of the most recent lost tile
  lostTiles: [],          // indices of paddy tiles eroded by the sluice outlet

  /* Passing sampan & "nhậu trên bờ" event + morale buff (growth multiplier while moraleT > 0) */
  passBoat: {
    active: false, phase: 'idle', lane: 'south', dir: 1, x: 0, z: 0, rot: 0, t: 0,
    nextIn: PASS_BOAT.firstDelay, inviteT: 0, willInvite: false, speed: PASS_BOAT.speed, wakeAcc: 0, bankX: 0, bankZ: 0
  },
  nhua: { active: false, t: 0, count: 0, nextInviteAt: 0 },
  rest: { active: false, t: 0, x: REST.spotX, z: REST.spotZ },
  moraleT: 0,             // seconds of "Tinh thần phấn chấn" growth buff remaining
  kidsOut: false,

  /* Auto Play controller state (driven by js/autoplay.js) */
  auto: {
    on: false, status: 'Auto Play đang tắt', prevSpeed: 1,
    path: null, tillPlan: null, sowPlan: null, tillUsePath: false,
    leakTarget: null, modalWait: 0, stuck: 0, cycles: 0, lastActorX: 0, lastActorZ: 0
  }
};

const field = {
  tiles: new Array(PADDY_N * PADDY_N)
};
for (let px = 0; px < PADDY_N; px++) {
  for (let pz = 0; pz < PADDY_N; pz++) {
    const gx = LAYOUT.paddy.x0 + px, gz = LAYOUT.paddy.z0 + pz;
    const i = px * PADDY_N + pz;
    field.tiles[i] = {
      i, px, pz, gx, gz, x: tileX(gx), z: tileZ(gz),
      tilled: 0, seeded: 0, waterLevel: 0, growth: 0, pestLevel: 0, health: 100, variety: null, fertLevel: 0,
      /* germination: seeds sit in the mud for SPROUT_TIME (2 game days) before green sprouts appear */
      sprouted: false, sproutT: 0,
      /* fallow grass: after harvest, grass re-grows on the stubble over GRASS_TIME (3 game days) */
      grass: 0, fallowT: 0,
      seedPhase: (px * 7 + pz * 13) * 0.77, noise: ((px * 37 + pz * 17) % 23) / 23
    };
  }
}

/* Field-wide aggregate stats (computed on demand) */
function getStats() {
  let tilled = 0, seeded = 0, water = 0, growth = 0, pest = 0, health = 0, fert = 0, lowTill = 0;
  let infected = 0, seededCount = 0, growingCount = 0, ripe = 0, healthy = 0, maxGrowth = 0;
  let sproutedCount = 0, sproutingCount = 0, sproutFrac = 0, grassSum = 0, minCropWater = 1, lostN = 0;
  for (const t of field.tiles) {
    if (t.lost) { lostN++; continue; }       // tiles eroded by the sluice outlet are no longer part of the paddy
    tilled += t.tilled; seeded += t.seeded; water += t.waterLevel; growth += t.growth; pest += t.pestLevel; health += t.health; fert += (t.fertLevel || 0);
    if (t.tilled < 0.3) lowTill++;
    if (t.pestLevel > 0.03 && t.seeded > 0.03) infected++;
    if (t.seeded > 0.03) {
      seededCount++;
      if (t.waterLevel < minCropWater) minCropWater = t.waterLevel;
      if (t.sprouted) { sproutedCount++; sproutFrac += 1; if (t.growth > 3) growingCount++; if (t.growth >= 99.5) ripe++; }
      else { sproutingCount++; sproutFrac += clamp01((t.sproutT || 0) / SPROUT_TIME); }
      if (t.growth > maxGrowth) maxGrowth = t.growth;
    }
    if (t.tilled < 0.8 && t.seeded <= 0.03) grassSum += (t.grass || 0);
    if (t.health >= 85) healthy++;
  }
  const n = Math.max(1, field.tiles.length - lostN);
  const notSown = n - seededCount;
  return {
    tilled: tilled / n, seeded: seeded / n, water: water / n, growth: growth / n,
    pest: pest / n, health: health / n, fert: fert / n, lowTill, infected, seededCount, growingCount, ripe,
    healthyFrac: healthy / n, maxGrowth,
    sproutedCount, sproutingCount, sproutFrac: seededCount > 0 ? sproutFrac / seededCount : 0,
    minCropWater: seededCount > 0 ? minCropWater : 0,
    grassAvg: notSown > 0 ? grassSum / notSown : 0, lostCount: lostN
  };
}

/* ---------------- Actors ---------------- */
const player = {
  x: POS.playerStart.x, z: POS.playerStart.z, y: HEIGHT.farm, rot: 0,
  mode: 'foot',            // 'foot' | 'tiller' | 'pump'
  hopper: false,
  carryingJerrycan: false,
  moving: false, walkPhase: 0, speed: 3.25,
  sowCooldown: 0, sowAnim: 0, sowHoldTime: 0,
  autoPath: null, pathIndex: 0, pendingInteract: null,
  marker: null
};

const tiller = {
  x: POS.tillerStart.x, z: POS.tillerStart.z, y: HEIGHT.farm, rot: 0.35,
  speed: 3.7, mounted: false, moving: false, tilling: false, active: false,
  autoTarget: null, exhaustAcc: 0, mudAcc: 0, engineSound: false,
  /* parking spot beside the shed (kho) — the tiller returns here by itself once tilling is done */
  homeX: POS.tillerStart.x, homeZ: POS.tillerStart.z, homeRot: 0.35,
  returning: false, returnPath: null, returnIdx: 0, _retStuck: 0
};

const pump = {
  x: POS.pumpStart.x, z: POS.pumpStart.z, y: HEIGHT.farm, rot: Math.PI * 0.15,
  deployed: false, engineOn: false, fuel: 12, maxFuel: 25,
  balance: 0, speed: 2.75, moving: false, tipped: false, tipTimer: 0,
  dischargeEnd: null, canalSide: null, smokeAcc: 0, waterAcc: 0, runSound: false
};

/* Second (AI-driven) rotary tiller — spawned at the farmyard once upgraded.
   While the player drives the main tiller across the paddy, this one mirrors the same x
   on the opposite lane (z mirrored across the paddy centre-line) and tills in parallel. */
const tiller2 = {
  x: -8.7, z: -14.3, y: HEIGHT.farm, rot: 0.25, homeX: -8.7, homeZ: -14.3,
  owned: false, busy: false, speed: 4.6, moving: false, tilling: false,
  plan: null, path: null, pathIdx: 0, stage: 'idle', walkPhase: 0, mudAcc: 0, smokeAcc: 0,
  stuck: 0, lastX: -8.7, lastZ: -14.3
};

/* T70P logistics runtime: motorboat (brings/takes the drone) + remote-pilot NPC on the south bund */
const T70P_DECK_X = 0.55;
const T70P_RIDE_Y = HEIGHT.canalWater + 0.8;
const t70pLog = {
  boat: { phase: 'idle', x: POS.t70p.boatStartX, z: POS.t70p.dockZ, rot: Math.PI, moving: false, wakeAcc: 0 },
  op: {
    active: false, visible: false, arrived: false, returning: false,
    x: POS.workerSpawn.x, z: POS.workerSpawn.z, y: HEIGHT.grass, rot: Math.PI / 2,
    path: null, pathBack: null, idx: 0, walkPhase: 0, moving: false
  }
};

/* HUD/UI runtime helpers */
const ui = {
  lastStatsUpdate: 0, lastMoney: -1, lastDiesel: -1, lastTutKey: '', lastContextKey: '',
  lastSeedKey: '', lastTileKey: '', lastFieldKey: '', lastWorkerModalRefresh: 0,
  mouseX: 0, mouseY: 0, hoverWorld: null, hoverTile: null, hoverInteract: null,
  lastHoverKey: '', lastLabelsDraw: 0, lastTipToast: 0, lastWarnToast: 0
};
const keyState = Object.create(null);
const tipToastTimes = Object.create(null);
