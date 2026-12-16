# 🌾 Lúa Miền Tây — Mekong Rice Tycoon

A complete, single-page **3D isometric farming simulation** built with vanilla HTML/CSS/ES6+ and **Three.js** (vendored locally — no CDN, no external images, no audio files, no build step).

⭐ **GitHub:** https://github.com/0xRoost3r/lua-mien-tay — nếu thấy game vui, hãy thả **star** ủng hộ tác giả nhé! (Trong game có nút GitHub + lời nhắc thả sao ở màn hình đầu và góc dưới-trái.)
🎮 **Chơi online:** https://lua-mien-tay.pages.dev/ (Cloudflare Pages)

> From a dry, weedy plot in the Mekong Delta: till the mud with a hand tractor, broadcast rice seeds, haul the heavy D12 diesel pump cart along narrow bunds without tipping it into the canal, irrigate by stage, fight brown-planthopper outbreaks with hired sprayers or a drone, drain the field, call the combine harvester and sell a golden crop to the trader.

---

## ▶️ Run it

**Option A (easiest):** double-click `index.html` — it works directly from `file://` (all scripts are classic scripts, assets are procedural).

**Option B (local server, optional):**
```bash
cd lua-mien-tay
python3 -m http.server 8000
# open http://localhost:8000
```

### ⚡ Hiệu năng & nhiệt độ máy (PERF trong `js/config.js`)
Game được tối ưu để **không nóng máy / tốn ít RAM** hơn:
- **Giới hạn 60 FPS** (`PERF.maxFps = 60`): trên màn hình 120 Hz (ProMotion) không còn render 120 khung/giây.
- **Không render gì sau màn hình intro** (màn intro che kín canvas) — chỉ bắt đầu vẽ khi bấm Bắt đầu/Tiếp tục.
- **Giảm tải GPU:** tắt MSAA (`antialias:false`), tỉ lệ render tối đa **1.25×** thay vì 1.5× (giảm ~31% pixel + bộ nhớ framebuffer), `powerPreference:'default'` (dùng GPU tích hợp trên Mac 2 GPU → đỡ nóng/pin), **shadow map 1024² PCF cập nhật ~10 Hz** (`shadowMap.autoUpdate=false`, `needsUpdate` mỗi 0.1 s) thay vì 1536² PCFSoft mỗi khung hình.
- **Tự điều chỉnh chất lượng:** nếu frame time trung bình > 25 ms trong 2,5 s, tự hạ `world.perfScale` (tối thiểu 0.7×) rồi tăng lại khi máy nhanh.
- **Giảm CPU mỗi khung hình:** lúa ruộng chính cập nhật 30 Hz + màu instance mỗi 0.25 s (bỏ cập nhật bông lúa khi chưa trổ bông); 6 mẫu ruộng mở rộng (784 lúa + 784 bông/mẫu) chỉ cập nhật ~15 Hz khi trong khung hình, ~2 Hz khi ngoài màn hình, màu chỉ đổi khi sinh trưởng đổi >0.3%; sóng nước 30 Hz; nhãn mẫu ruộng vẽ 0.35 s/lần và bỏ qua khi ngoài màn hình; bỏ cấp phát `new THREE.Color` mỗi khung hình.

Click **“Bắt đầu canh tác”** on the intro screen (this also unlocks Web Audio). Headphones recommended.

---

## 📁 Project structure

```
lua-mien-tay/
├── index.html            HUD markup, intro screen, script includes
├── style.css             Warm earthy HUD/UI + responsive breakpoints
├── vendor/three.min.js   Three.js r160 (bundled locally as a global `THREE`)
├── vendor/fonts/         Offline WOFF2 fonts + fonts.css:
│   │                     • Be Vietnam Pro (400/500/600/700/800/900; vietnamese + latin-ext + latin subsets)
│   │                     • Lora (variable 500–700; Vietnamese subset) for display headings
│   │                     • OFL license files
├── js/
│   ├── config.js         Grid/layout, zone helpers, varieties, workers, T70P services, home tiers, state, utilities
│   ├── audio.js          100% procedural Web Audio synth (diesel engines, water, seeds, mist, coins…)
│   ├── particles.js      GPU point-sprite pools, WorldLabel sprites (canvas HUD in 3D), rain system
│   ├── world.js          Renderer, ortho camera, golden-hour lighting, procedural textures, terrain,
│   │                     canal & paddy water, instanced field (soil/furrows/weeds/rice/panicles),
│   │                     static-decor batching, dynamic pump hoses, day/night + weather lighting
│   ├── models.js         Procedural low-poly models: farmer, tiller, D12 pump cart, combine,
│   │                     T70P drone, sprayer worker, shed, 4 upgrade tiers of the player's home
│   │                     (Nhà lá → Nhà gỗ mái ngói → Nhà ngói khang trang → Biệt thự 2 tầng),
│   │                     stilt houses, stalls, palm/banana/bamboo, sampan…
│   ├── gameplay.js       Player/tiller/pump control, sowing, field growth/water rules, weather,
│   │                     pest outbreaks & spread, rat burrows, workers, combine, market, tutorial
│   ├── ui.js             HUD updates, modals (hire/shop/trader/combine/help), toasts, context prompts,
│   │                     floating world labels
│   ├── autoplay.js       Auto Play controller (toggle 🤖 / P): drives the full crop loop via real controls
│   ├── save.js           Save/load/autosave (localStorage + JSON export/import), intro "continue" button
│   └── main.js           Input, pointer raycasting, click proxies, BFS auto-path, init, main loop, debug API
└── README.md
```

No network requests are made at runtime (fonts are vendored locally in `vendor/fonts/`).

### 🔤 Fonts (Vietnamese-first)
- **Body / HUD / modals:** **Be Vietnam Pro** — a typeface designed for Vietnamese with the full set of precomposed diacritics (`ế ộ ữ ẩ ợ ạ ₫ …`), bundled WOFF2 weights 400–900 with `unicode-range` subsets (`vietnamese`, `latin-ext`, `latin`) so browsers only download what the text needs.
- **Display / headings (brand, modal titles, prices, intro title):** **Lora** — warm editorial serif with its own Vietnamese subset, bundled locally (variable weight 500–700).
- **Fallback stack:** `"Segoe UI", system-ui, -apple-system, "Helvetica Neue", "Noto Sans", Arial, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif` for body and `"Be Vietnam Pro", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Times New Roman", serif` for display — every fallback has solid Vietnamese coverage, and colour-emoji fonts are kept at the end of the body stack so all HUD icons still render.
- Loaded via `vendor/fonts/fonts.css` (linked before `style.css`); `font-display: swap`; both families are SIL Open Font License 1.1 (license texts included).

---

## 🎮 Controls

| Input | Action |
|---|---|
| `W A S D` / Arrow keys | Move (strict isometric screen axes: **W** = up-left/NW, **S** = down-right/SE, **A** = down-left/SW, **D** = up-right/NE), drive tiller, haul pump cart |
| `E` | Main interaction: board machines, deploy hose, start/stop pump, patch bund leak, hand-harvest ripe tiles |
| `F` | **Jerrycan**: pick up the red 20 L can at the shed, or pour it into the pump when standing next to it |
| `Space` | Same as `E` when not carrying seeds. While carrying the seed sack (`1`) on foot: **hold to sow** in a forward cone |
| `1` (or “Vác giống”) | Toggle seed sack on foot |
| `Q` | Dismount tiller / pump cart |
| `R` (or panel button) | Open/close the paddy drainage sluice |
| `H` | Hire sprayers panel (or interact with the notice board) |
| `G` | Seed & diesel shop (or interact with the seed shelf) |
| `B` | Rice trader (or interact with the trader stall) |
| `C` | Call combine harvester |
| `M` | Mute / unmute |
| `T` or 🚁 **T70P** button (after unlock) | Open **Máy bay T70P** services: xạ lúa, rải phân NPK, xịt thuốc |
| `P` or 🤖 **Auto Play** button | Toggle **Auto Play** (the AI farmer runs the whole crop cycle for you) |
| `F1` / `?` | Help modal |
| Left click on a context prompt pill | Performs that exact interaction (e.g. click the coloured `F` pill for the jerrycan or the `G` pill for the shop) — ideal when several objects are close together |
| Left click on ground/objects | Smart **BFS auto-walk** to tile or machine, then auto-interact (on foot); auto-drive to tile (tiller) |
| Mouse wheel / `+` `−` / ＋ − buttons | Smooth camera zoom **0.8× → 3.2×** (camera keeps its 45° orthographic angle). At >1.12× the camera automatically follows the character/machine you control; wheel zoom is cursor-anchored when follow is off |
| Right / middle mouse drag | Pan the camera freely (turns follow off); the 🎯 button re-enables follow |
| `0` / ⟲ button | Reset camera to the default overview (`zoom 1`, target `(0,0,0)`) |
| 🎯 button | Toggle follow-actor camera (on by default). At zoom ≤1.12× with follow on, the view glides back to the world centre |
| `Esc` | Close modal |

On viewports ≤ 860 px the field/tutorial panels collapse by default; tap the **📊** button in the top bar to overlay them.

---

## 🌱 Core loop (first crop cycle)

1. **Bơm ẩm ruộng (nếu khô) & cày tơi — Rotary tiller.** **Dry soil cannot be ploughed**: a tile needs `waterLevel ≥ 0.10` (`TILL_MIN_WATER`) to till. If the paddy is dry, first haul the D12 pump to the field edge (below), lay the hoses and run the engine to wet the field. Then walk to the hand tractor at the farmyard, press `E` to mount, drive over the wet paddy tiles. Tiles churn from weedy mud to dark ploughed mud (`tilled 0 → 1`), consume diesel, throw mud clods, emit exhaust smoke and a chugging diesel sound. Goal: **> 80 % tilled**. When tilling is done and you dismount, the empty tiller drives itself back to its parking spot beside the shed (kho).
2. **Sạ lúa — Broadcast sowing & 2-day germination.** Dismount (`Q`), press `1` to carry the seed sack, stand on tilled paddy and **hold `Space`**. Each pulse swings the farmer's arm and throws golden grains in a forward cone. Ideal density is **55–88 %** (`Thưa` / `Chuẩn` / `Quá dày` feedback live). Over-seeding (> 90 %) increases pest risk and causes lodging (lower yield/height); under-seeding lowers yield. **Freshly sown seeds do not sprout green immediately**: they sit in the mud for **2 game days (90 s)** — the field panel shows `Chờ nảy mầm` and the paddy renders bare mud — then green seedlings emerge (age counts as day 2 of the 85-day cycle).
3. **Bơm nước — D12 diesel pump cart at the field edge (gốc ruộng).** Walk to the cart at the shed and press `E` to hitch/pull it. Drive on the farmyard, bunds and roads (not into paddy or canal). On **bund tiles** a **Balance Gauge** appears above the cart: sharp turns, drifting to the bund edge or pushing hard against an obstacle/canal edge tilts it. Counter-steer / recenter to keep it upright. Tipping into the canal costs **200,000 ₫** and **30 s** recovery. Park the cart **right at the field edge ("gốc ruộng") — any bund tile bordering the paddy works: west, south, north or east bund** (`pumpDeploySide()` / `canDeployPump()`), press `E` to build the **vivid blue rising/arching discharge pipe** whose mouth hangs over the paddy edge (suction hose runs into the canal on W/S bunds, or along the bund to the nearest canal on N/E bunds), then press `E` again to start the engine. While pumping, a **thick white water cascade** pours from the blue pipe mouth in an arc down onto the paddy edge with a pulsing foam crown, ballistic water-jet particles, splash droplets, mist and pump + water audio; the cascade hides as soon as the engine stops.
4. **Trị sâu bệnh — Hire sprayers.** Once the field is sown, weather becomes dynamic; the first overcast spell guarantees a localized brown-planthopper/blast outbreak. Open `H` and hire:
   - **Chú Tư Nhanh — 150,000 ₫:** very fast, but skips every ~7th edge tile (~15 % of edge tiles) → pests can rebound at margins.
   - **Anh Ba Kỹ — 300,000 ₫:** walks row-by-row serpentine, targets ~98–100 % of infested/halo tiles.
   - **Dịch Vụ Drone — 600,000 ₫ (unlocks after first completed harvest sale):** quadcopter flies a crisp 5-lane grid sweep, sprays mist, clears all 196 tiles in **10 s** flat.
   Each spawns as a real 3D NPC with conical hat and backpack sprayer (or a quadcopter drone), mist particles, and a floating progress label.
5. **Thu hoạch, xe kéo lúa, đóng bao, chủ ruộng cùng công đoàn bốc vác & bán cho ghe chở lúa.** When average growth ≥ 95 % and average water ≤ 0.20, stop pumping and open the sluice (`R`) to drain. Call the **combine harvester (`C`, 250,000 ₫)** — it drives a 14-row serpentine, cuts ripe stalks, sprays chaff — while a **xe kéo lúa (grain shuttle: small tractor + two-wheel trailer with a driver) shuttles between the moving combine and the east bund**, loading up to 6 sacks per trip and stacking them onto the **block of 10–30 cylindrical woven sacks (yellow/white, 20 kg each)** (the block only grows sack-by-sack as the cart unloads; the cart also brings the final loads after the combine finishes, then leaves). You can also **hand-harvest** single ripe tiles (≥ 85 %) with `E`; harvested rice is packed into sacks the same way. After cutting, **grass re-grows on the empty stubble over 3 game days (135 s)** and is cleared again by tilling or sowing. The **cargo rice boat (ghe chở lúa) arrives at 06:00 the next morning**, sounds its horn, docks on the south canal and lowers a wooden gangplank. When you sell (`B`), **5 porters (công đoàn bốc vác)** carry every sack from the bund, along the south bund and down the gangplank onto the boat's deck — **each sack that lands on the boat adds its share of the money immediately**. Tilling / sowing / harvesting the next crop is locked until the sale finishes (sequential workflow). Dry, healthy, properly dense rice earns the best price = base price × market index × quality bonus × (1 − moisture penalty); selling dry completes the tutorial and unlocks the Drone.

The top-right checklist tracks all 5 steps. A crop cycle lasts **≈ 85 ngày tuổi lúa** (see below). After selling, the field is cleared to stubble (`tilled 0.25`) with grass re-growing — re-till and start the next crop, optionally with a different variety.

---

## 🤖 Auto Play

Press **`P`** or click the **🤖 Auto Play** button in the top bar at any time (after starting the game). While active the button turns green and reads *Auto ON*, speed switches to **4x**, and the bottom-left prompt shows the current Auto Play step. Press `P` again to take over manually — movement keys are released, any auto-walk is cancelled and the previous game speed is restored.

What the controller does, using the same controls and rules as a human player (no teleporting, no free resources):

- **Tilling:** walks to the hand tractor (BFS pathfinding), boards it, plans serpentine lanes covering every row that still needs work, drives the lanes via WASD-style steering (with fast-forward-safe finishing taps that still till & burn diesel), repeats a cleanup pass if any tile is under 90%, then **rides the tiller back to the shed (kho)** along a BFS route and only dismounts once it is parked at its home spot (`tiller.homeX/homeZ`). Once the **2nd tiller** is owned it skips any lane the blue tiller has already finished in parallel (see below).
- **Sowing:** picks a variety (OM18 for the first crop; once the Drone is unlocked and funds allow it upgrades to ST25 / Đài Thơm 8), buys a seed bag only when stock is below a full crop's need, selects it, carries the seed sack and walks the 14-pass serpentine plan holding `Space` to broadcast seed. It even opens the sluice during field prep so residual water doesn't half-germinate seeds and dry out mid-sow.
- **Pump hauling & irrigation:** walks to the D12 cart, boards it, drives a BFS route along drivable tiles to the nearest canal-side bund tile, deploying the hoses with `E`. While hauling it pauses whenever the Balance Gauge passes ~0.46 so the cart settles instead of tipping, and drives one axis at a time to stay centred on the bund. After deployment it starts/stops the engine by exact stage targets: **0.14–0.21** for seedlings, **0.46–0.63** for tillering/booting, and stops pumping + opens the sluice at ripening.
- **Fuel & leaks:** when the pump tank runs dry it walks back to the red jerrycan, fetches 20 L (buying diesel in the shop if the shed reserve is empty), carries it to the pump, refuels and restarts. Any rat burrow gets patched first: it dismounts, auto-walks to the leak and presses `E`.
- **Pests:** whenever infected tiles appear it hires the best available sprayer — Drone if unlocked and affordable, otherwise Anh Ba Kỹ, falling back to Chú Tư Nhanh only when money is tight — and keeps watering while the NPC/drone works. If a sloppy job leaves pests behind it hires help again.
- **Strictly sequential harvest → sale → next crop:** at ≥ 85% growth it stops the pump, drains the field to ≤ 0.20, calls the combine as soon as average growth ≥ 95%. The combine packs the harvest into its block of **10–30 sacks** and the cargo boat is scheduled for 06:00 next morning. Auto Play then **waits** — it does **not** start tilling/sowing the next crop in parallel: status `Đã đóng bao — chờ ghe chở lúa tới thu mua (06:00 Ngày X)...` — until the **ghe chở lúa** docks. It then opens the trader modal, briefly shows the offer and clicks **Bán ngay**; the **5 porters** carry the sacks down to the boat while money is added per sack and Auto Play waits (`Đang bán lúa — công đoàn bốc N% số bao xuống ghe...`, quantised in 10 % steps). Only after the last sack is on the boat (lots cleared, money added) does it start soaking/tilling the next crop. Manual play follows the same rule: tilling, sowing, harvesting and combining are refused with a hint while `state.sale.active`.
- **Dry-soil soaking:** tilling needs wet soil. Before ploughing (or when the paddy dries out mid-plough) Auto Play hauls the D12 pump right to the field edge, builds the blue discharge pipe and **pumps the dry paddy up to ~0.33** (`TILL_SOAK_STOP`), turns the pump off, then resumes tilling; if the water drops below 0.13 (`TILL_MIN_WATER + 0.03`) mid-till it dismounts, re-soaks to 0.33 and continues the remaining lanes. During ploughing the sluice is kept closed; before sowing it drains only down to the 0.16–0.27 moist seedbed band.
- **2nd tiller & T70P:** it buys the **2nd rotary tiller** automatically as soon as the farm holds more than 10,400,000 ₫ (upgrade costs 10,000,000 ₫). Once the **Máy bay T70P** is unlocked, it hires the T70P to **sow the whole field in 10s** instead of walking sowing lanes, and hires it once per crop to **spread NPK fertilizer** as soon as tillering begins (+22 % growth, +15 % yield). It tops up diesel automatically if the tiller reserve runs dry, and re-hires a sprayer if a broken T70P wing left pests behind.

In tests (144 Hz harness) it completes three full seasons (including home upgrades 0 → 3, buying the 2nd tiller, waiting overnight for the boat, 5-porter sales and dry-soak pump trips) in **~1,200–1,260 game-seconds** depending on weather and random T70P wing accidents.

**Calm Auto Play UI (no jitter):**
- Bottom-left Auto status is built once and updated **in place** (`textContent` only, no DOM rebuild or fade-in replay); the pill has a fixed width with ellipsis + tabular numerals so changing status never shifts the bar. Status messages are high-level and quantised (no per-frame percentage ticks; detailed progress stays on the smooth world-space drone/combine labels).
- The bottom-right quick-action bar and field-panel buttons are **frozen/dimmed** while Auto Play runs: no `.attn` pulsing, no hopper label/active swaps, no seed-strip show/hide, no drain-button text flicker. They unlock again the instant Auto Play is switched off.
- Routine notifications are **silenced** during Auto Play (no per-action toast flood); only forced start/stop messages appear, plus at most one throttled reward toast per 5 s that reuses the same element (no stacking/spamming). The money chip also stops pulsing while Auto Play is active.

**Frame-rate-safe steering (important for the real loop):** `autoDriveStep()` caps its axis dead-zone relative to the current frame's step (`dead ≤ stepCap × 0.7`) so it can never swallow both axes while the remaining distance is still beyond the nudge threshold, and if no key fires it finishes the residual offset with a direct collision-checked nudge (`autoNudge`). Without this, at high refresh rates (60–144 Hz, small `dt`) the actor pressed no key and Auto Play froze at the first “Đang cày đất…” lane. Verified in the real `requestAnimationFrame` loop and with harnesses at **30 Hz, 60 Hz and 144 Hz** (the `autoDebugRun(seconds, dt)` helper accepts a custom `dt`, e.g. `1/144`, for regression checks).

For automated checks, `LuaMienTay.autoDebugRun(seconds)` fast-forwards the real simulation with Auto Play enabled and returns a summary (cycles sold, money, crop stats, current status).

---

## 🚁 Máy bay T70P — Dịch vụ bay nông nghiệp

Unlocked after the **first completed harvest sale** (same unlock as before). Press **`T`** or click the green **🚁 T70P** button that appears in the action bar (also reachable from the Seed & Fuel shop) to open the three-service panel. Every service flies the T70P on a 5-lane grid sweep covering all 196 tiles in **10 seconds**:

| Dịch vụ | Giá | Yêu cầu | Tác dụng |
|---|---|---|---|
| 🌾 **Xạ lúa** (sowing) | **400.000 ₫** + **300 đơn vị giống** đang chọn | Drone unlocked · ruộng trống · đã cày tơi toàn bộ (≥ 80 %, không ô nào < 30 %) · đủ 300 đơn vị giống · không vướng công/máy gặt | Sets every tilled tile to a uniform ideal density **68–84 %** (avg ~76 %), no over-seeding, no under-seeding, much faster than manual walking passes (2 sweeps). Golden seed streams fall from the drone, seed stock is consumed, tutorial step 2 latches immediately. |
| 🌱 **Rải phân NPK** (fertilizer) | **350.000 ₫** (all-inclusive) | Drone unlocked · ruộng đang có lúa và chưa chín (growth < 85 %) · chưa bón đầy đủ (avg fert < 80 %) · không vướng công/máy gặt | Sets `fertLevel` to **0.90–1.00** on all tiles. Fertilized tiles grow **+22 % faster**, yield **+15 % more kg**, look slightly more vivid green, and show `Phân: xx%` in the tile inspector (growth bar shows `🌱xx%`). Green-gold granules cascade from the drone. One pass per crop. |
| 🐛 **Xịt thuốc** (spray) | **600.000 ₫** | Drone unlocked · có sâu bệnh (infected > 0) · không vướng công/máy gặt | Clears 100 % of brown-planthopper/blast infestation across the field; same service as the “Máy bay T70P” card in the Hire panel. |

Other details: the drone has a procedural rotor whirr loop (`SoundEngine` rotor noise band) alongside the spray mist hiss; its floating label reads `T70P · Xạ lúa` / `T70P · Rải phân` / `T70P · Xịt thuốc` with live progress; the HUD prompt shows the job progress; combine/call-other-services wait until the T70P finishes. Manual sowing (walking with the seed sack, holding `Space`) remains available at any time, and is used for the first crop before the drone unlocks.

### 🚤 Thuyền máy, tài xế cầm remote & sự cố gãy cánh

Every T70P hire now plays out as a small logistics operation (all real 3D models/actors in the world):

1. **Thuyền máy chở T70P:** a motorboat (wooden hull, blue trim, outboard motor + spinning propeller, boatman at the tiller, flat landing pad on the bow) leaves the east end of the south canal and runs west to the dock at `POS.t70p` (`x 7.4, z 12.15`) with the drone riding on its deck and a foam wake behind. It takes ~2.2 s.
2. **Tài xế cầm remote:** an orange-shirted **remote pilot** walks via BFS from the village road to the south bund (`x 7.4, z 10.6`), turns to face the field, and stands there holding a remote controller (twin sticks, antenna, glowing screen) with both arms forward and a gentle steering sway for the whole flight. He only launches the drone once he is in position (~3 s).
3. **Bay & hạ cánh:** the T70P lifts off from the boat pad, flies to the field, performs its sweep, then flies back and lands on the boat. The boat carries it away east; the pilot walks back to the village and disappears. The job completes on landing.
4. **Sự cố va cây gãy cánh:** each sweep has a **30 % chance** (`DRONE.wingBreakChance`) that at a random moment the T70P clips a tree canopy. One rotor arm snaps off (the model visibly loses that rotor and wobbles/tilts toward the damage), the snapped arm tumbles down onto the paddy and lies there until the next hire (`droneWingDebris`), and a **150,000 ₫ wing-replacement fee** is deducted. The damaged sweep is slower (**10 s → 14 s**) and its spray pattern misses a random **~14 %** of tiles (`DRONE.wingMissFrac`):
   - **Xịt thuốc:** missed tiles stay infested — hire a sprayer / T70P again.
   - **Xạ lúa:** missed tiles only get a thin, patchy stand (22–34 % density → low yield) instead of failing to grow.
   - **Rải phân:** missed tiles stay unfertilised.
   All four rotors are restored and the dropped arm is cleared at the next hire. The drone label and HUD prompt show `🛠️ gãy cánh` while damaged.

---

## 🏠 Nhà ở & nâng cấp sau mỗi mùa thu hoạch

The player's house sits in the village (east side, near the trader stall, with the floating badge **“Nhà của bạn”**). It starts as a humble thatched leaf house and transforms automatically after **each harvested & sold season**:

| Tier | Ngôi nhà | Mô tả hình ảnh |
|---|---|---|
| 0 (mặc định) | 🏠 **Nhà lá** | Nhà tranh vách lá mộc mạc: cột gỗ thấp, vách lá đan, mái tranh dày dốc, hiên tre, lu nước, bếp củi & lều tranh bên hông. |
| 1 (sau vụ 1) | 🏡 **Nhà gỗ mái ngói** | Nhà sàn gỗ vững chãi: vách ván, mái ngói đất nung, cửa sổ kính phát sáng, hiên có lan can, sân lát đá, hàng rào & chậu hoa. |
| 2 (sau vụ 2) | 🏡 **Nhà ngói khang trang** | Nhà rộng tường kem, cột hiên, mái ngói 2 lớp có đỉnh vàng, cửa đôi, cửa sổ lớn, sân vườn có tường rào, trụ cổng & bàn ghế. |
| 3 (sau vụ 3) | 🏰 **Biệt thự 2 tầng** | Cơ ngơi bề thế: 2 tầng, ban công dài có lan can, mái ngói + mái hiên, tấm pin mặt trời, cổng trụ vàng, hàng rào, cây cảnh, đèn lồng. |

- Upgraded once per season: the flag `seasonUpgradePending` is set when the whole field has been harvested (combine or hand-harvest) and consumed on the trader sale — splitting one harvest into multiple sales cannot grant extra upgrades.
- On upgrade the old house is swapped for the new procedural model with a pop animation, gold sparkles/chaff, success chime and a reward toast (`🏠 Nâng cấp nhà: Nhà lá → Nhà gỗ mái ngói!`).
- The HUD checklist card shows **“🏠 Nhà của bạn: … · thu hoạch để lên …”**; the in-world badge above the roof shows the current tier name. At tier 3 it stays as the final Biệt thự 2 tầng (toast notes it is the highest tier).
- Auto Play triggers upgrades naturally every season; in testing, three sold crops upgraded the home 0 → 1 → 2 → 3.

---

## 🏚️ Máy xới tự chạy về kho sau khi xới xong

- **Khi nào là “xới xong”?** `fieldReadyForTillerReturn()`: mọi ô đã có lúa (`seeded > 0.03`) **hoặc** đã cày tới ≥ 80 % (`tilled ≥ 0.8`). Tức là ruộng đã sẵn sàng sạ lúa hoặc vụ lúa đang lớn — không còn ô đất trống nào cần cày.
- **Chơi tay:** khi bạn xuống máy xới (`Q` / `E`) mà ruộng đã xới xong, chiếc máy xới **tự lái về bến đỗ cạnh nhà kho** (`POS.tillerStart`, góc sân vườn Tây Bắc) theo đường BFS (`findPath` với `canWalkTiller`), tự quay bánh, nhả khói, quay lưỡi, tiêu hao dầu (0.24 L/s) và có nhãn nổi **“🚜 Máy xới · Tự chạy về kho”**. Về tới nơi máy tự xoay đúng hướng đỗ, tắt máy và im lặng.
- Nếu còn ô đất trống chưa cày tới 80 % (đang cày dở), máy xới vẫn đứng nguyên tại ruộng để bạn lên cày tiếp.
- Trong lúc máy tự chạy về kho bạn vẫn điều khiển nhân vật bình thường; lại gần bấm `E` hoặc giữ phím lái sẽ tiếp quản máy ngay (huỷ tự lái). Nếu hết dầu giữa đường, máy dừng lại kèm cảnh báo — mua thêm dầu ở `G` rồi lên tiếp tục.
- Nếu bị kẹt (va góc), máy tự tính lại đường sau 0.7 s.
- **Auto Play:** sau khi cày xong các làn (và pass dọn dẹp nếu cần), Auto Play giữ nguyên người lái, tự lái máy xới theo đường BFS về kho (“Cày xong! Máy xới chạy về kho...”), chỉ xuống máy khi đã đỗ cạnh kho rồi mới chuyển sang bước sạ lúa — nên đầu vụ sau máy xới luôn ở sẵn trong kho.
- Máy xới thứ 2 (màu xanh) vẫn tự về bãi đỗ sân kho mỗi khi bạn rời ruộng.
- Debug helpers: `LuaMienTay.startTillerReturnHome()`, `cancelTillerReturnHome()`, `fieldReadyForTillerReturn()`, `tillerAtHome()`.

---

## 🚜 2 máy xới song song — nâng cấp khi có hơn 10.000.000 ₫

- A compact button sits in the field panel: `🔒 2 máy xới song song · cần hơn 10.000.000 ₫`. It unlocks only when `state.money > 10,000,000` (strictly more than 10 million; exactly 10,000,000 ₫ is **not** enough) — then it turns gold, pulses and reads `🚜 Nâng cấp máy xới thứ 2 · 10.000.000 ₫`.
- Clicking opens the **Nâng Cấp 2 Máy Xới Song Song** modal (live eligibility checklist: money > 10M, not owned, fee 10M). Buying costs **10,000,000 ₫** and spawns a second, blue rotary tiller at the farmyard with a pop animation, sparkles and a reward toast.
- **Cách hoạt động:** while you ride the main (red) tiller on the paddy, the blue tiller mirrors your position **point-symmetrically across the paddy centre** — opposite lane (`pz 0 ↔ 13, 1 ↔ 12, …`) and opposite end — so the two machines sweep their full lanes side by side toward each other. The second tiller tills tiles under its tines, throws mud, emits exhaust smoke, spins its wheels/tines and burns diesel (0.2 L/s). When you leave the paddy or dismount, it drives back to its parking spot at the farmyard.
- The second tiller only runs while you are tilling on the paddy; it mirrors the real tiller with a small catch-up boost (10 m/s when far, 5.2 m/s in-lane) so it keeps pace.
- Auto Play purchases it automatically (`buyTiller2(true)`, silent) once money exceeds **10,400,000 ₫**, and skips lanes that are already fully tilled by the parallel machine.
- Debug helpers: `LuaMienTay.buyTiller2()`, `LuaMienTay.tiller2`, `LuaMienTay.TILLER2`, `LuaMienTay.updateTiller2(dt)`.

---

## 📦 Đóng bao 10–30 bao & 🚢 ghe chở lúa thu mua sáng hôm sau

- **🚜 Xe kéo lúa (grain shuttle cart):** `buildHarvestCartModel()` (small red tractor with seated driver, steering wheel, exhaust, headlights + hitched wooden two-wheel trailer with 5 load-sack props) is spawned at `startCombine()` (`state.harvestCart`, `HARVEST_CART`: speed 15.5, 6 bags/trip, 0.5 s load, 0.62 s unload, drop point `(12.05, 2.95)` just south of the sack block). `updateHarvestCart(dt)` loops: **toCombine** (chase the moving combine's header → follow alongside) → **wait** until `round(bagPlan × progress) − delivered − carrying ≥ 1` → **load** (sacks hop onto the trailer, up to 6) → **toBund** (drive to the east bund) → **unload** (one sack at a time lands on the block: `deliveredBags++`, block visible count grows, sparkles + swish) → back to the combine. After `finishCombine()` the cart keeps working (`finishing = true`): it delivers its current load, returns for any remaining bags (final loads), then **leave** → hides + deactivates (the block then shows the full final count). A floating label `🚜 Xe kéo lúa` shows its phase & delivered/total. While the cart is active, `syncRiceSacks()` shows only `min(total, deliveredBags)` so the block never fills before the sacks actually arrive. Auto Play's combine phase simply waits while `state.combine` runs; the cart works in both manual and Auto Play harvests.
- **Đóng bao:** when the combine finishes (or as hand-harvested lots are stored), the harvest is packed into **`bags = clamp(round(kg / 20), 10, 30)`** sacks of **20 kg** (`BAG_KG`, `bagsForKg()` in `config.js`); the planned count (`bagPlan`) is estimated at combine start and the final count is locked at completion.
- **Khối bao trên bờ Đông — bao hình trụ vàng/trắng:** 30 procedural **plump cylindrical woven-PP sacks** (`_makeRiceSack()` / `buildRiceSackBlock()` in `models.js`): a bulging lathe cylinder (Ø 0.47 m × 0.8 m) with gathered, tied "bag ears" at both ends and a canvas-printed woven label (red band on yellow bags, blue band on white bags, with `LÚA MIỀN TÂY`, `GẠO NGON · 25 KG`, rice-sheaf roundel and chevrons; woven cross-hatch, folded end seams). Roughly two-thirds are yellow and one-third white, stacked in a neat block on the east bund (2 columns × 8 rows on the ground + a 14-sack second layer, slight natural jitter). Exactly `state.storedBags` of them are visible (0 when nothing is stored, 30 for a full bumper crop).
- **Hẹn ghe:** finishing the harvest schedules the **ghe chở lúa** for **06:00 the next game day** (`(floor(time / 45) + 1) × 45`), shown in the checklist card as `📦 Lúa đã đóng bao: N bao · ghe tới 06:00 Ngày X` and in the trader modal with an ETA countdown and estimated value. Trying to sell before the boat arrives explains when it will come and does not sell.
- **Ghe cập bến & cầu ván:** at 06:00 the camera-visible **cargo boat** (5 m wooden hull, red gunwales, arched leaf-roof cabin, cargo hold with sample sacks, weighing table + lantern, bow flag) steams in from the east along the south canal, sounds its horn, docks at `POS.riceBoat` (`x 3.2, z 14.35`), a **wooden gangplank (cầu ván)** with rails & cleats appears from the south bund down onto its deck, and the **Ghe Chở Lúa Thu Mua** modal opens automatically (once; not during Auto Play or an ongoing combine). The modal shows the full offer with `N bao`, kg, quality, moisture, price and `💰 Bán N bao · +…`.
- **🧑‍🌾 Chủ ruộng + công đoàn bốc vác (6 người) — trả tiền theo từng bao:** clicking **Bán** (or `sellAllLots()` while docked) does **not** pay the whole sum at once. `startRiceSale()` closes the modal, steps the farmer off any machine, and sends **5 porter NPCs + the player character** (`SALE_PORTERS.count = 5`, so **6 carriers**: varied shirts + conical hats, each with a rice sack slung on the shoulder while carrying — the farmer gets a shoulder sack attached to the player model, `playerModel.parts.carriedSack`) from the sack block → south along the east bund → west along the south bund → down the gangplank onto the boat deck → back for more. During the sale the farmer is driven by `updateSalePorters()` (same route as the crew, WASD/click/E/F/1 locked, `updateFoot` paused) and can be followed by the zoomed camera. Bags are picked from the block one by one (visible block shrinks on pick-up); **each sack that lands on the boat adds `round(totalValue / totalBags)` to the money instantly** (`addMoney`, coin sound, sparkles & chaff at the boat; the last sack adds the remainder so the total is exact). The HUD shows `chủ ruộng & công đoàn đang bốc X/N bao xuống ghe`; opening the trader modal during the sale shows a live `ĐÃ CỘNG … / …` progress card (no sell button). A 30-bag sale takes ≈ 34 s with 6 carriers. When the last sack is on the boat the farmer is released (standing at the block if he was waiting there, otherwise on the south bund by the gangplank) and regains full control; the 5 porters walk back and leave.
- **Kết thúc bán:** when the last sack is on the boat, `finalizeRiceSale()` clears the lots, marks the season as sold, unlocks the drone after the first sale and upgrades the home; the porters walk back to the block and leave, the boat stays moored until they are back, then steams off east. It only returns next morning after the next harvest.
- **Tuần tự — không song song bán lúa & làm vụ mới:** while `state.sale.active`, tilling (main tiller, 2nd tiller and Auto Play nudges), hand/drone sowing, hand harvesting, calling the combine and selling again are all blocked with hints. Auto Play waits for the boat overnight, sells via the porters and only then starts soaking/tilling the next crop.

---

## 🌾 Mùa vụ 85 ngày, nảy mầm 2 ngày & cỏ mọc 3 ngày

- **85 ngày tuổi lúa + nhịp sinh trưởng dài hơn:** `CROP_DAYS = 85`. `riceAgeDays(g) = 2 + round(g / 100 × 83)` (so 0–2 days = germination in the mud, 2 → 85 days as growth goes 0 → 100 %). Base growth was lowered from **1.35 → 0.90 %/s** (`BASE_GROWTH_RATE`), so a crop now genuinely takes longer: roughly **90 s (2 days) germination + ~100–125 s growth** depending on variety/fertilizer/weather (about 4–4.5 game days from sowing to ripe, vs ~1.7 before).
- **Nảy mầm sau 2 ngày (sửa lỗi “vừa sạ đã xanh”):** freshly sown tiles (manual `doSowPulse`, T70P `applyDroneSowTile`, broken-wing patchy sow) start with `sprouted = false, sproutT = 0, growth = 0`. In `updateFieldSim` they accumulate `sproutT` while sitting in the mud and **only after `SPROUT_TIME = 2 × 45 = 90 s`** become `sprouted = true` with growth `0.55`; until then growth stays 0 and `updateFieldVisuals` renders **no rice blades** (bare wet mud, `emerged` flag). HUD shows stage badge `Chờ nảy mầm` and the growth row `Đã gieo · chờ nảy mầm 1.2/2 ngày`; the tile inspector shows `Lúa: Đã gieo — chờ nảy mầm (x/2 ngày)`.
- **Cỏ mọc sau thu hoạch 3 ngày:** when a tile is harvested, `harvestTile()` resets it to stubble (`tilled = 0.25`, `grass = 0.12`, `fallowT = 0`). `updateGrassSim(dt)` grows `t.grass` on empty tiles (tilled < 0.8, not sown) from 0.12 → **1.0 over `GRASS_TIME = 3 × 45 = 135 s`** (fallow); the instanced weed tufts use `t.grass` for density & height, so grass visibly takes over the stubble over 3 days. Tilling the tile to ≥ 0.8 or sowing a crop clears `grass`/`fallowT`. The tile inspector shows `Cỏ mọc: 80% (2/3 ngày sau thu hoạch)`.
- **Đất khô không xới được — phải bơm nước trước:** `TILL_MIN_WATER = 0.10`; tilling loops in `updateTiller`, `updateTiller2` and Auto Play `autoNudge` skip any tile with `waterLevel < TILL_MIN_WATER` (and any tile with a growing crop), while the main tiller shows a throttled hint. Dry tiles show `Đất khô: cần bơm nước vào ruộng trước khi xới` in the inspector. Auto Play solves this with `autoDoSoak()`: haul the D12 pump to the field edge (`autoDeployPump`), close the sluice, pump up to `TILL_SOAK_STOP = 0.33`, switch off, till; if water falls below 0.13 mid-till it dismounts, soaks to 0.33 again and resumes the remaining lanes; before sowing it drains only to the 0.16–0.27 band (`autoPrepDry`).
- **Hiển thị:** field panel growth row e.g. `62% · 54/85 ngày · 🌱95%` (stage name in the badge), tile inspector `Lúa: 62% — Làm đòng (54/85 ngày)`, checklist `Lúa 54/85 ngày · 62% · Nước 50%`, T70P fertilizer check `Lúa 62% · 54/85 ngày`; the Help modal explains the 85-day cycle, 2-day sprout, 3-day grass and dry-soil rule.

---

## 🌊 Sông dài, ghe xuồng qua lại & kịch bản nướng cá lóc nhậu (BẮT BUỘC) + nghỉ dưỡng sức 1 ngày

- **Sông dài ra đến cuối màn hình:** the L-shaped river (west reach `x −17.25…−11.25`, south reach `z 11.25…18.75`) is rendered **200 m long in both directions** (`RIVER.reach = 100`): the west river runs far north & south, the south river runs far west & east, so water reaches every screen edge at any zoom/pan. Far land planes are carved around the river, and **earth-textured mud shoulders + vertical earth bank walls** line every extended reach; the non-bund bank stretches inside the grid are also earth-textured.
- **Ghe xuồng chạy qua:** every 24–44 s (`PASS_BOAT.spawnMin/Max`, first pass ~14 s) a wooden **sampan with a rowing boatman** cruises along either the south or west river from one edge to the other at 4.2 m/s.
- **Rủ nhậu — BẮT BUỘC (“việc nhậu là bắt buộc”):** khoảng 90 % chuyến ghe vào ban ngày (06:30–18:30), khi chủ ruộng rảnh (không đang nhậu/nghỉ, không lúc gặt máy hay đang bán lúa) và đã qua thời gian chờ `NHUA.inviteCooldown = 45 s` kể từ lần nghỉ trước, ghe xuồng tấp vào bờ (`southMoor` x 10.4 z 13.35 hoặc `westMoor` x −13.55 z 5.4). Nhãn nổi đỏ-vàng **“🔥 Nướng cá lóc nhậu — BẮT BUỘC!”** + toast hiện ra; **ghe đậu chờ ngoài bờ vô thời hạn, không còn tự bỏ đi sau 26 giây** (nhắc lại mỗi ~11 giây nếu chưa ra). Người chơi (và cả Auto Play) **không thể từ chối**: phải ra bờ nhấn **E** / bấm gợi ý `🔥 Nướng cá lóc nhậu cùng bác Tư 🔥 (bắt buộc — xong nghỉ 1 ngày)`.
  - **Kịch bản ~12 giây (`NHUA.duration = 12`)** — `buildNhuaSceneModel()` trong `js/models.js`: chủ ruộng và bác Tư ngồi trên chiếu bên **bếp củi lửa** (vòng đá, bùn tro, 5 thanh củi chụm + **bó củi dự phòng** chất bên cạnh, than hồng phát sáng), **6 ngọn lửa hình nón trong suốt** chập chờn to nhỏ & xoay, **đèn lửa PointLight ấm nhấp nháy**, **giàn tre hai chạc + thanh ngang + 2 xiên cá lóc nướng** (thân cá vàng nâu, bụng sáng, đầu cá lóc to, đuôi, vệt cháy sém, xiên tre) đặt trên lửa và đưa qua đưa lại; chai rượu, ly, bát muối ớt, đĩa rau. Trong lúc nhậu, `updatePassBoat` phun **khói củi bay lên nghi ngút** (`FX.emitSmoke` mỗi 0.13 s từ đúng tâm bếp, xoay theo hướng scene) + tàn lửa lấp lánh; nhân vật khoá điều khiển, hình người ngồi thay cho nhân vật, máy bơm (nếu đang chạy) tự tắt.
  - **Sau khi nhậu xong — nằm nghỉ 1 ngày ở nhà dưỡng sức (`REST`):** bắt buộc! Chủ ruộng về nhà, nằm trên **chiếu tre** trước nhà (`REST.spotX = POS.home.x − 3.55`, `spotZ = POS.home.z + 2.1`; `buildRestSceneModel()`: gối, chăn mỏng, **nón lá đậy mặt**, thở nhẹ phập phồng, ghế đất có ấm trà, đôi guốc, chai rượu rỗng) và **nằm nghỉ đủ 1 ngày game = 45 giây (`REST.duration = 45`)**. Trong 45 s đó: hoàn toàn khoá đi lại/làm ruộng (WASD, E/F/Q/1/G/H/B/C/T/R, click bản đồ, nút hành động đều bị chặn kèm nhắc “Đang nằm nghỉ dưỡng sức ở nhà — còn Xs”); chỉ xem camera/zoom/tốc độ/tắt tiếng/Auto còn hoạt động; nhãn nổi **“😴 Nằm nghỉ dưỡng sức · còn Xs (X,X ngày)”** + thanh tiến độ; Auto Play cũng tự đứng chờ đủ 45 s. Hết giờ: chủ ruộng tỉnh dậy đứng cạnh chiếu, nhận buff **“Tinh thần phấn chấn”: lúa sinh trưởng +12 % trong 75 s** (`state.moraleT`), và phải chờ `NHUA.inviteCooldown = 45 s` nữa mới có ghe mời nhậu tiếp. `state.nhua.count` đếm số lần nhậu.
  - **Auto Play:** không từ chối được — khi ghe gọi, Auto cho nhân vật xuống xe (nếu đang lái), đi bộ theo đường BFS ra bờ sông (kể cả đang cày/sạ/bơm nước), nhấn nhậu, chờ hết 12 s cảnh nướng cá rồi chờ hết 45 s nghỉ ở nhà, sau đó tự động làm tiếp công việc còn dở (kể cả tự đeo lại bao giống nếu bị ngắt giữa lúc sạ tay). Các khoản mua tuỳ chọn (máy xới 2, thuê mẫu ruộng, dịch vụ T70P) chỉ được Auto chi khi vẫn giữ lại `AUTO_CASH_FLOOR = 1.500.000 ₫` dự trữ, tránh việc downtime nhậu/nghỉ làm hết tiền thuê máy gặt.
- **Chữ Z z z khi ngủ:** cả cảnh nằm nghỉ ở nhà lẫn cảnh ngủ trên ghe vỏ lãi đều có **3 chữ “Z” sprite bay lên lơ lửng trên đầu người ngủ** (`_getZTexture()`, `_makeZzzSprites()`, `_animateZzz()` trong `models.js`, gọi mỗi frame trong `world.updateAmbient`): mỗi chữ Z to dần, trôi chếch lên trên, nghiêng nhẹ và mờ dần theo chu kỳ so le.
- Debug helpers: `LuaMienTay.spawnPassBoat()`, `updatePassBoat(dt)`, `acceptNhua()`, `endNhua()`, `startRest()`, `endRest()`, `updateRest(dt)`, `state.passBoat`, `state.nhua` (`active, t, count, nextInviteAt`), `state.rest` (`active, t, x, z`), `PASS_BOAT`, `NHUA`, `REST`.

---

## 🌪️ Thời tiết bất thường (hạn hán, bão lớn) & 🌊 mùa lũ miền Tây

- **Hạn hán 🏜️ (`state.weather = 'drought'`, 30 giây):** nước ruộng bốc hơi **0.017/s** (gấp ~4 lần nắng đẹp), nên phải bơm nước nhiều hơn hẳn. Khi máy bơm chạy trong thời tiết bất thường: **tốn thêm phí bơm nước 6.000 ₫/giây** (trừ tiền theo từng 1.000 ₫, cộng dồn vào `state.weatherStats.pumpCost`) và **hao dầu ×1.5** (0,6 L/s thay vì 0,4 L/s). Lúa bị khô (mầm <0,07 · đẻ nhánh/làm đòng <0,30 · chín <0,05) bị giảm sức khỏe và **thất thoát hạt** `t.lossPct` tăng 0,32%/giây (tối đa 60%), lớn chậm ×0.88.
- **Bão lớn 🌪️ (`state.weather = 'storm'`, 30 giây):** mưa rất to **0.046/s** dễ gây ngập úng (nhớ mở cống **xả nước R**), trời tối sầm, mưa xiên giật mạnh, **chớp sét** ngẫu nhiên, lúa đổ nghiêng nhiều hơn; bơm nước tốn thêm **3.500 ₫/giây** và hao dầu ×1.25. Lúa bị **thất thoát** `lossPct`: lúa chín ≥75% tăng 0,42%/giây, lúa 45–75% ~0,26%/giây, lúa non ~0,15%/giây; sức khỏe giảm thêm, lớn chậm ×0.7.
- **Hậu quả lên tiền bán lúa:** `harvestTile()` nhân sản lượng với `(1 - t.lossPct)` và giảm chất lượng `×(1 - 0.35 × lossPct)` → **thu hoạch được ít lúa & ít tiền hơn**; `lossPct` lưu theo từng ô (phần tử thứ 14 trong save), reset khi thu hoạch/gieo lại. Hết mỗi đợt hạn/bão có toast tổng kết: phí bơm thêm + % thất thoát. Lịch: sau khi ruộng đã sạ & ổn định, đợt bất thường đầu tiên sau ~52 s, các đợt sau cách 90–150 s (`ABNORMAL_WEATHER.gapMin/Max`), ưu tiên đan xen hạn/bão.
- **Mùa lũ miền Tây 🌊 (`state.flood`, `FLOOD`):** định kỳ (đầu tiên ~60 s sau khi có vụ, sau đó cách 190–260 s) nước lũ dâng trong 9 giây tới đỉnh **cao hơn nóc nhà hiện tại 0,45 m** (nhà lá 3,65 m … biệt thự 5,9 m — “ngập khỏi nóc nhà”), giữ đỉnh ~23 giây rồi rút trong 12 giây (tổng 44 giây). Hiệu ứng: **mặt nước lũ ngầu nâu** phủ toàn bản đồ (`world.floodPlane`, trong suốt 0.9, gợn sóng), **lục bình & cành cây trôi** (`world.floodDebris`), mưa giông + chớp sét + trời tối, nhà cửa ngập chìm dưới nước. Chủ ruộng bị khoá điều khiển và **phải ngủ trên ghe vỏ lãi** (`buildFloodBoatModel()`: thuyền composite xanh-đỏ có mái che lá, đèn lồng, giỏ cá, mái chèo, người nằm chiếu đội nón lá + **Z z z** bay lên) lắc lư trên mặt nước; lúa ngập sâu ngừng lớn, giảm sức khỏe & thất thoát ~0,14%/giây; nước rút thì tỉnh dậy bên bờ, ruộng còn nhiều nước phải xả bớt. Auto Play cũng ngủ trên ghe tới khi nước rút rồi làm tiếp. Flood là trạng thái tạm: lưu game giữa lúc lũ sẽ dọn cảnh lũ khi tải lại.
- **Năm mùa vụ & thiên tai bất thường — thất mùa, reset vụ, âm quỹ (`DISASTER`, `state.year`, `state.yearHazard`, `state.disaster`, `state.lastDisaster`):** mỗi vụ lúa chính là một **Năm** (HUD: “Năm X · Ngày Y · HH:MM”); bán xong vụ chính hoặc sau thiên tai thì sang năm mới (`finalizeRiceSale` → `rollYearHazard()`). `DISASTER.yearChance = 0.38`: mỗi năm có 38% là **năm thiên tai bất thường** (không bao giờ 2 năm liên tiếp — năm ngay sau năm thất mùa luôn an toàn để hồi phục), chọn ngẫu nhiên Lũ 40% / Hạn 30% / Bão 30%. Khi lúa lớn ≥ `warnLead = 30%` sẽ hiện **dự báo trước `warnTime = 14` giây**; đếm ngược tạm dừng khi đang bán/nhậu/nghỉ/lũ, và không cho ghe xuồng mời nhậu hay thiên tai thường chen ngang. Hết giờ cảnh báo, `_strikeDisaster(kind)`:
  - **Thất mùa:** xoá toàn bộ lúa đang trồng (196 ô về đất hoang `tilled 0.25`, cỏ mọc lại), xoá lúa đã đóng bao (`state.lots`, `state.plotLots`, ghe chở lúa), mẫu ruộng mở rộng đang thuê cũng mất vụ (`growth = 0`), huỷ kế hoạch Auto Play đang dở.
  - **Chi phí khắc phục — quỹ âm (nợ):** trừ thẳng `cost` (Lũ bất thường 4.000.000 ₫ + 600.000 ₫/mẫu; Hạn hán bất thường 3.400.000 ₫ + 500.000 ₫/mẫu; Bão bất thường 3.600.000 ₫ + 550.000 ₫/mẫu) → tiền có thể âm; HUD hiện “−X ₫ · NỢ” màu đỏ. Các đầu vào thiết yếu (giống, dầu diesel, phí máy gặt 250k, công xịt thuốc) được **mua tạm ứng/ghi nợ** tới `DISASTER.creditLimit = 30.000.000 ₫` qua `canBuyOnCredit(cost)` (nâng cấp máy xới 2, thuê đất, dịch vụ T70P vẫn cần tiền mặt); nợ tự trả khi bán lúa.
  - **Reset vụ:** `state.year++`, `rollYearHazard()` cho năm mới, hiện **bảng tổng kết thiệt hại** (`#disaster-summary`, `showDisasterSummary()`: năm mất mùa, số ô lúa/ước tính kg mất, phí khắc phục, quỹ sau thiên tai âm/dương, “Bắt đầu Năm mới”) trong ~11 giây, không chặn game.
  - **Diễn biến thiên tai tương ứng:** Lũ bất thường → `startFlood({abnormal:true})`: nước dâng cao hơn nóc nhà thêm 1,35 m (nhà lá ~5,0 m), kéo dài 46 giây, nước lũ sẫm màu & cuộn nhanh hơn, sấm chớp dày, chủ ruộng ngủ trên ghe vỏ lãi; Bão bất thường → siêu bão 36 giây; Hạn hán bất thường → khô hạn lịch sử 36 giây. Kết thúc đợt có toast “đã qua — bắt đầu Năm mới, ruộng hoang cày xới lại”.
- **Zzz & lưu game:** trạng thái `flood` không lưu (tạm), `weather`/`weatherTimer`/`abnormalTimer`/`weatherStats`/`lastAbnormal` và `lossPct` từng ô, `year`, `yearHazard`, `lastDisaster`, `disaster` (riêng lũ bất thường là tạm) được lưu. Debug helpers: `startAbnormalWeather(kind)`, `endAbnormalWeather(kind)`, `isAbnormalWeather(w)`, `ABNORMAL_WEATHER`, `WEATHER_META`, `startFlood()`, `endFlood()`, `updateFlood(dt)`, `floodCanStart()`, `state.flood` (`active, t, phase, level, peak, duration, nextT, abnormal`), `FLOOD`, `state.weatherStats`, `DISASTER`, `rollYearHazard()`, `updateDisaster(dt)`, `strikeDisaster(kind)`, `canBuyOnCredit(cost)`, `showDisasterSummary()`, `state.year`, `state.yearHazard`, `state.disaster`, `state.lastDisaster`.

---

## 🕳️ Mở cống xả: mất 1 ô ruộng & nước chảy ra sông

- Every time the sluice is **opened** (`toggleDrain()` / `R` / Auto Play draining), `breachDrainTile()` washes away the **next paddy tile next to the canal** (`DRAIN_BREACH_TILES`: 3 tiles along the south edge + 3 along the west edge, up to **6 tiles** total — after that further openings reuse the existing outlet).
- A lost tile (`tile.lost = true`) becomes a **breach outlet**: its soil/furrows/weeds disappear and a **dark water pit** shows in the paddy corner, with collapsed mud chunks around the rim and a **cut channel through the bund** (wet bed, mud lips, animated flowing-water strip) leading **straight out into the river** (`buildDrainHoles()` in `world.js`).
- While the sluice is open and water remains (`drainOpen && getStats().water > 0.008`): the flow strip pulses, water particles slide along the cut and splash/mist rises where it pours into the canal (`updateDrainBreachFx`). Closing the sluice hides the flowing streams (the water pit stays).
- Lost tiles are excluded from `getStats()` denominators (so growth/tilled/seeded thresholds, tutorial, drone checks and Auto Play all stay correct), can never be tilled/sown/fertilized/harvested, and show `Ô bị xói lở (cửa cống)` in the tile inspector.
- Debug helpers: `breachDrainTile()`, `updateDrainBreachFx(dt)`, `state.lostTiles`, `state.drainTile`, `world.drainHoles`, `DRAIN_BREACH_TILES`.

---

## 👧 Trẻ con tắm sông buổi chiều

- Between **14:00 and 17:30** game time (`KIDS_AFTERNOON.startTod/endTod`, day clock starts 06:00, 1 day = 45 s) five village kids (small bare-headed farmers in bright shirts, `buildKidModel`) come out to bathe in the **west river**: they paddle in small elliptical swim loops with bobbing bodies, waving arms, continuous splashes & water droplets (`updateAmbient`); outside that window they disappear (`state.kidsOut`). Visible in the afternoon screenshots near the drifting sampan.

---

## 🟤 Texture bờ mẫu (bund) chân thật màu đất

- All 72 bund tiles ("bờ mẫu") are now a **separate instanced mesh with a realistic earth texture** (`_makeEarthTexture()` → `TEX.earth`): warm brown soil gradient, damp/dry patches, thousands of grain speckles, shaded clods, fine dried cracks, pebbles and sparse dry-grass bits. Each bund tile is rotated in 90° steps and tinted slightly (`0.88–1.04`) so the texture never looks stamped/repeated. The same earth material is used for the river-bank shoulders, the drain-channel mud lips and the breach pits.

---

## 🏞️ Mở rộng ruộng mới ("mẫu ruộng mới") — mốc 20 triệu ₫, rồi mỗi +10 triệu thêm 1 mẫu

- **Điều kiện & phí:** khi tiền mặt **vượt 20.000.000 ₫** (đúng 20.000.000 ₫ chưa đủ), bấm nút **🏞️ Mở rộng ruộng mới** ở bảng ruộng (hoặc để Auto Play tự làm) để thuê **1 mẫu ruộng 14×14 ô (21 m × 21 m = 196 ô) — bằng đúng kích thước ruộng chính** ở vùng đất trống phía đông làng. Mỗi mẫu kế tiếp cần thêm **+10.000.000 ₫**: 20M → 30M → 40M → 50M → 60M → 70M (`PLOT_CONFIG.baseThreshold = 20000000`, `step = 10000000`). Mỗi lần mở rộng gồm **thuê đất 2.500.000 ₫** (`rentFee`) **+ thuê thêm 1 công canh tác riêng 1.500.000 ₫** (`hireFee`) = **4.000.000 ₫/mẫu** (`plotTotalCost()`): người canh tác (Bác Ba, Chú Tư, Cô Sáu, Anh Bảy, Chị Hai, Bác Tám — mỗi người một mẫu) được thuê ngay khi mở mẫu và làm việc **song song** với chủ ruộng và các công khác. Ruộng chưa có công (`worker = false`) thì chưa canh tác. Tối đa **6 mẫu** (`PLOT_SPOTS`: 2 cột × 3 hàng ở x 20,8–41,8 / 43,8–64,8 và z −56,4…10,2, bờ cách nhau ≥ 0,68 m; tên Mẫu Đông Nam, Đông 2, Đông Bắc, Đông 4, Đông 5, Đông 6; giống lần lượt OM18, ĐTM8, ST25, OM18, ĐTM8, ST25).
- **Mô hình 3D:** mỗi mẫu (`buildExpansionPlots()` trong `world.js`) là một thửa ruộng 21 m × 21 m thật trên vùng đất trống phía đông làng (cách khu nhà & hàng dừa trong làng ≥ 0,8 m, bờ các mẫu cách nhau ≥ 0,68 m): nền đất texture lặp, bờ đất 4 cạnh, mặt bùn ẩm, mặt nước ruộng gợn sóng, cọc bảng nhỏ và **tối đa 784 bụi lúa instanced** (4 bụi/ô như ruộng chính, hiển thị ~72% cho thấy bùn nước xen kẽ) + **bông lúa vàng** từ giai đoạn trổ bông, lớn dần & đổi màu xanh → vàng → chín theo tiến độ; nhãn nổi `🏞️ Mẫu … · 👷 tên công · giai đoạn · tuổi lúa/85 ngày` + thanh tiến độ. Mỗi mẫu đã thuê có **công canh tác 3D riêng** (`buildCaretakerModel()` trong `models.js`, `buildCaretakers()` trong `world.js`): nón lá, áo màu riêng, khăn quàng, túi hạt giống, cầm cuốc — đi tuần vòng quanh bờ mẫu ruộng của mình (lệch pha nhau nên tất cả cùng làm song song), dừng lại cuốc bờ mỗi vòng. Toàn bộ cây cối trang trí được dời ra ngoài vùng ruộng mở rộng (dừa nền chỉ còn ở x ≥ 70 / z ≤ −62 hoặc bờ nam sông), không còn cây nào mọc giữa ruộng.
- **Tự canh tác & thu hoạch:** mẫu mới được gieo ngay khi thuê; `updateExpansionPlots(dt)` cho lúa lớn với tốc độ `BASE_GROWTH_RATE × 1.12 × growthMult` (OM18 ≈ 85s, ĐTM8 ≈ 100s, ST25 ≈ 105s), giữ ruộng chín vàng ~4s rồi **tự thu hoạch**: nhập `196 ô × 4.4 kg × yieldMult × 0.55 × 0.92 × 1.12` kg (≈ 489–557 kg/mẫu, tùy giống — tương đương năng suất ruộng chính) vào **`state.plotLots`** — lô lúa này được `computeOffer()` gộp chung với lúa ruộng chính khi **ghe chở lúa** tới thu mua (đóng bao 10–30 bao, trả tiền theo từng bao như thường). Mẫu mới không cần cày/bơm tay, không làm gián đoạn Auto Play; lúa mẫu thu hoạch trong lúc đang bán sẽ chờ bán xong mới nhập kho.
- **Đi thăm ruộng mỗi 2 ngày (bắt buộc):** người chơi phải **đích thân tới thăm từng mẫu ruộng đã thuê ít nhất 1 lần trong mỗi 2 ngày game (90 giây = `PLOT_VISIT_SECONDS = 2 × 45`)**. Đi bộ được ra vùng ruộng mở rộng ở phía đông làng (vượt qua làng; có thể giữ WASD hoặc click để tự đi tới — lưới điều hướng BFS mở rộng tới `NAV`, còn máy xới/xe bơm vẫn chỉ chạy trong lưới 24×24). Đứng trên bờ / trong ruộng hoặc cạnh công canh tác sẽ hiện nhắc **E 👋 Thăm ruộng … & động viên …** (quá hạn: **E ⚠️ Ghé thăm … đang chờ**); nhấn **E** để thăm. Mỗi lần thăm: đồng hồ 2 ngày tính lại từ đầu và công canh tác phấn khởi giúp mẫu đó lớn nhanh **+10% trong 20 giây** (`visitBoostMult = 1.10`, `visitBoostTime = 20`). Nếu quá 2 ngày không ghé: công canh tác **đứng yên, cúi đầu chờ** (không đi tuần/cuốc bờ), **lúa ngừng lớn** và nhãn nổi chuyển đỏ **⚠️ Quá 2 ngày chưa thăm — lúa ngừng lớn!** kèm cảnh báo; tới thăm là công làm việc & lúa lớn tiếp. Nhãn nổi mỗi mẫu hiển thị 2 dòng: tên mẫu + công + giai đoạn/tuổi lúa, dòng dưới **⏳ Ghé thăm: còn X,X ngày** (hoặc 💪+10% khi đang được buff); bảng Mở rộng ruộng cũng ghi rõ hạn ghé thăm từng mẫu. Vùng thăm = lòng ruộng + bờ (nới 0,32 m) nên đứng giữa làn không tính cho 2 mẫu cùng lúc.
- **Auto Play:** tự thuê mẫu kế tiếp + công canh tác khi tiền vượt mốc (+ để dư 0.4M + 4.0M chi phí thuê đất & người); lúa mẫu (plotLots) không chặn Auto Play như lúa ruộng chính đang chờ ghe — khi ghe cập bến, Auto bán cả hai; nếu chỉ có lúa mẫu chờ bán thì Auto bán gọn trong ~12s rồi làm tiếp. **Tự đi thăm ruộng:** khi có mẫu trễ hạn hoặc còn ≤16 giây tới hạn (`AUTO_VISIT_LEAD`), Auto cho nhân vật xuống xe (nếu đang lái), tự đi bộ theo đường BFS ra tận ruộng và nhấn E thăm (ưu tiên mẫu trễ hạn, rồi mẫu gần hết hạn nhất); tranh thủ lúc chờ ghe chở lúa và chỉ bắt đầu bán lúa mẫu sau khi đã đi thăm các mẫu tới hạn, tránh chuỗi bán liên tiếp làm bỏ lỡ lượt thăm.
- **Camera tới ruộng mở rộng (tuỳ chọn dưới thanh zoom):** bên dưới thanh công cụ zoom in/zoom out (góc dưới-phải, `.cam-stack`) có nút **🏞️ Ruộng mở rộng · N ▾** (`#btn-plot-cam`). Bấm để mở danh sách: từng mẫu đã thuê (kèm công canh tác, giai đoạn, hạn ghé thăm, hoặc ⚠️ nếu quá hạn) → chọn là camera tắt bám theo, **bay tới giữa mẫu ruộng** và zoom 1.25× (`focusPlotCamera(plot)`); các mẫu chưa thuê hiện 🔒; cuối danh sách có **🏠 Về ruộng chính** (`resetCamera()`). Nút có badge số mẫu đã thuê và viền cảnh báo nếu có mẫu quá hạn ghé thăm. Nút dùng chung `NAV`/giới hạn pan (x tới 68, z tới −61) nên xem được cả 6 mẫu.
- Debug helpers: `rentNextPlot()`, `canRentNextPlot()`, `plotTotalCost()`, `nextPlotThreshold()`, `plotsRentedCount()`, `harvestExpansionPlot(plot)`, `updateExpansionPlots(dt)`, `plotCenterWorld(plot)`, `PLOT_CONFIG`, `PLOT_SPOTS`, `state.plots` (mỗi mẫu có `rented`, `worker`, `workerName`, `growth`, `cycles`, `totalKg`, `lastVisit`, `boostT`), `state.plotLots`, `world.caretakers`, `visitExpansionPlot(plot)`, `plotVisitRemaining(plot)`, `plotIsOverdue(plot)`, `plotInVisitZone(plot, x, z)`, `playerInPlotVisitZone(plot)`, `PLOT_VISIT_SECONDS`, `NAV`.

---

## 💾 Lưu / tải game (autosave + file .json)

- **Tự động lưu:** game tự lưu vào `localStorage` (`SAVE_KEY = 'lua-mien-tay-save-v2'`, `SAVE_VERSION = 2`) **mỗi 8 giây** khi đang chơi (bỏ qua lúc mở modal), khi **ẩn tab** (`visibilitychange`) và **trước khi đóng tab** (`beforeunload`). Nút **💾** trên thanh trên lưu ngay lập tức; Help (F1) có thêm nút **💾 Lưu game ngay**, **⬇️ Xuất file lưu** và **🗑️ Xoá bản lưu & chơi lại**.
- **Chơi tiếp:** khi mở lại game, màn hình đầu hiện nút **📂 Tiếp tục canh tác** kèm tóm tắt (Ngày · tiền · cấp nhà · giờ lưu) nếu có bản lưu. Bấm **“Bắt đầu canh tác”** sẽ chơi vụ mới và xoá bản lưu cũ.
- **Xuất / nhập file .json (Load JSON ngay trong game):** nút **⬇️ Xuất file lưu** (trong bảng Hướng dẫn F1) tải file `.json`; để nạp lại, bấm **📂** trên thanh trên (cạnh nút 💾), hoặc **📂 Mở file lưu (.json)** trong bảng Hướng dẫn, hoặc nút **⬆️ Mở file lưu (.json)** ở màn hình đầu. File `.json` được đọc và **áp dụng ngay lập tức** kể cả khi đang chơi giữa ván (tự đóng modal, tắt Auto Play, dọn hiệu ứng tạm, ghi đè bản lưu localStorage); file lỗi/sai phiên bản bị từ chối và giữ nguyên tiến trình hiện tại. (`triggerImportSaveJson()`, `exportSaveFile()`, `importSaveData(raw/json)`).
- **Nội dung lưu (`buildSaveData()` / `applySaveData(data)` trong `js/save.js`):** toàn bộ tiến trình — thời gian/ngày/thời tiết, tiền, dầu, kho giống, giống chọn, vụ ruộng, 196 ô ruộng (cày, sạ, nước, sinh trưởng, sâu bệnh, sức khỏe, giống, phân, nảy mầm, cỏ, ô xói lở), vị trí nhân vật/máy xới/máy xới 2/xe máy dầu (kể cả ống bơm đang dựng), kho lúa & lô lúa mẫu, bao đã đóng, ghe chở lúa (lịch/đang cập bến/đang đậu), nhà cấp, T70P/máy xới 2, **mẫu ruộng mới đã thuê & tiến độ**, thành tích hướng dẫn, buff tinh thần… Khi tải lại: các hiệu ứng tạm (máy gặt/xe kéo lúa đang chạy dở, công/drone đang bay, hang chuột, ghe xuồng/nhậu) được dọn sạch; nếu **đang bán lúa dở** thì công đoàn + chủ ruộng được tạo lại tại khối bao và tiếp tục bán nốt đúng số bao/tiền còn lại. Auto Play luôn tắt khi vừa tải bản lưu (người chơi tiếp quản tay).
- Debug helpers: `saveGame()`, `continueGame()`, `exportSaveFile()`, `importSaveData()`, `buildSaveData()`, `applySaveData(data)`, `readSave()`, `hasSave()`, `deleteSave()`.

---

## 💧 Water rules by stage (per tile)

| Stage | Growth | Target water | Notes |
|---|---|---|---|
| Mạ non (seedling) | 0–15 % | **0.10–0.25** | Flooding > 0.35–0.42 drowns seeds (growth ~stops, health drops). Dry soil stalls growth. |
| Đẻ nhánh → Làm đòng (tillering → booting) | 15–85 % | **0.40–0.70** | Drought < 0.30 stalls growth and stresses health; very deep water slows growth. |
| Trổ bông → Chín (heading → ripe) | 85–100 % | **≤ 0.20** | Standing water > 0.32 stalls ripening (and causes stress); close the sluice once ~0.16 remains. |

Aggregate: `pumping +0.038/s`, `rain +0.022/s`, evaporation `−0.0042/s` sunny / `−0.0012/s` overcast, sluice drain `−0.060/s`, each rat leak `−0.012/s`.

---

## 🍚 Varieties, economy, weather & events

| Variety | Bag price | Base buyer price | Growth | Yield | Pest sensitivity | Water stress | Character |
|---|---|---|---|---|---|---|---|
| **OM18** | 180,000 ₫ | 8,000 ₫/kg | ×1.16 | ×1.00 | ×1.00 | ×1.00 | Fast, forgiving, ideal first crop |
| **Đài Thơm 8** | 260,000 ₫ | 10,500 ₫/kg | ×1.00 | ×1.14 | ×1.05 | ×1.40 | High yield, sensitive to water mistakes |
| **ST25** | 420,000 ₫ | 14,500 ₫/kg | ×0.94 | ×1.08 | ×1.45 | ×1.12 | Premium export price, pest-sensitive |

- **Start:** 2,000,000 ₫ · 100 L diesel in shed reserve · 1 bag OM18 (400 seed units) · pump tank 12/25 L.
- **Shop (`G`):** buy seed bags (400 units) and diesel (20 L for 100,000 ₫); select the active variety (only switchable while the field is empty or already that variety). One bag is enough to sow a full 14×14 field at a good density with reasonable passes.
- **Fuel & jerrycan:** tiller draws from shed diesel (0.24 L/s while moving). Pump burns 0.4 L/s from its own tank; when empty it sputters and stops. The red **20 L jerrycan** at the shed is picked up with **`F`** (takes 20 L from reserve, appears carried by the farmer) and poured into the pump with **`F`** as well — `E` never steals the jerrycan/shop action. Near the shed you will see separate coloured prompts: `F Lấy can dầu đỏ`, `G Cửa hàng giống & vật tư`, `H Bảng thuê công`; each can also be clicked directly with the mouse.
- **Rat burrows:** when the paddy holds water, a random bund tile can spring a leak with a pulsing red ring and floating warning; run over and press `E` to patch it. Leaks drain water until patched.
- **Weather & time:** 1 game day = 45 real seconds, speed `1x / 2x / 4x`. Weather cycles once the field is sown and you pause from sowing: **Nắng đẹp** (fast evaporation), **Âm u** (higher pest spawn/spread), **Mưa rào** (water rises automatically; drain if seedlings are young or crop is ripening).
- **Pests:** outbreaks infect a cluster of crop tiles; untreated pests worsen and spread (max 4 new tiles per 5.4 s cycle). Infected tiles turn sickly brown in the instanced rice colours, grow much slower and lose health. Pest simulation pauses while a hired sprayer is working so jobs complete cleanly.
- **Combine economics:** yield per tile = `4.4 kg × variety yield × density × densityFactor × (health/100) × (0.65 + 0.35×tilled) × maturity(×0.9 manual) × fertilizer bonus(1 + 0.15 × fertLevel)`. Quality blends health/over-seeding/pest; moisture penalty grows for water above 0.20 at harvest (combine harvests judge moisture from the field's drained state when you called it, so a rain shower mid-harvest won't unfairly penalise you). Fertilizer (`fertLevel`, set by the T70P rải phân service) also multiplies growth by `1 + 0.22 × fertLevel`, and resets to 0 after each harvest.
- **Market:** price index oscillates around 1.0 (±~12 %); quality bonus up to +14 %; wet rice can lose up to 35 %.
- **Night:** moonlit floor keeps the farm readable; shed lamp and house windows glow.

---

## 🎨 Visual, audio & performance notes

- **Camera:** `OrthographicCamera` locked to a true 45° isometric angle; at default it sits at `(22, 22, 22)` looking at `(0, 0, 0)`. It can smoothly zoom **0.8×–3.2×** (wheel / `+` `−` / HUD buttons), automatically **follow the controlled actor** when zoomed in, pan freely with right/middle-drag (or lift follow), and reset with `0`/⟲. The camera always remains at `target + (22, 22, 22)` looking at `target`, so the isometric angle never changes. World-space labels scale partially inversely with zoom (`zoom^-0.65`) so they stay compact and don't hide enlarged characters/equipment; HUD zoom controls show the current level and follow state.
- **Lighting:** warm golden-hour directional sun with `PCFSoftShadowMap`, hemisphere sky/ground fill, cool fill light, warm point lamps at the shed/trader at night, gentle fog blending the far delta into the sky. Sun direction, colour and sky/fog hue follow the 45 s day cycle.
- **World:** 24×24 tiles (`TILE_SIZE = 1.5`): L-shaped west/south canal at `y = −0.6` with animated vertex waves + scrolling normal map and drifting sampan/lotus; NW farmyard & thatched shed at `y = +0.35`; 1-tile earthen bund ring at `y = +0.25`; 14×14 paddy at `y = 0`.
- **Instanced paddy:** `THREE.InstancedMesh` for 196 soil tiles, 588 furrow ridges, 588 weeds, **784 multi-blade rice clusters** (≈ 3,920 blades with vertex-coloured blade gradients + per-instance colour and scale), and 784 panicle heads. Heights, sway, and colours (lush green → yellow → golden; sickly brown under pests) update every frame at 60 FPS. The paddy water plane rises/falls with live water level, animates ripples and uses a procedural normal map.
- **All models & textures procedural:** no `.glb`, `.gltf`, PNG or audio URLs. Canvas textures for thatch, roof tiles, wood, striped awning, signs, D12 label, water normal map. Rich low-poly models for the farmer (nón lá, swinging arms, seed sack, jerrycan), tiller (treaded wheels, rotary tines, exhaust), D12 pump cart (engine, flywheel, pump casing, coiled hose, dynamic deployed hoses), combine, quadcopter, worker, shed, stilt houses, trader stall, notice board, seed shelf, palms, bananas, bamboo, lotus, sampan, clouds and birds.
- **Static batching:** static decor and buildings are merged per material (`mergeMeshGroup`) reducing the scene from ~1,100 to ~330–380 draw calls (including the shadow pass). Pixel ratio capped at 1.5, shadow map 1536².
- **Audio (Web Audio API, zero files):**
  - two `DieselEngineSound` synths produce the uneven double-thump **“phành phạch”** chug (tiller: lighter/faster; D12 pump: deeper/slower) with low rumble + exhaust noise puffs;
  - looping filtered-noise **water splash/modulation** while pumping;
  - **seed scatter rustle** (band-passed noise swishes + tiny grain ticks) on each sow pulse;
  - looping high-band **spray mist hiss** while a worker/drone is active;
  - **cash register / coin chime** arpeggio (E6–G#6–B6–E7–G#7) plus clunk when selling;
  - extras: harvest swish, mud patch thump, warning/danger beeps, sputter, combine horn, UI clicks, rain loop, mute.
- **Floating world-space UI:** compact canvas-sprite pills above the tiller, pump cart, combine, hired worker/drone, pest hotspots, rat burrows, jerrycan hint, and a compact live **Balance Gauge** while hauling. They are deliberately small and raised clear of hats/engines/handles (auto-fit text, shortened labels, scaling capped at 1.35×) so they never hide the characters, equipment or facing direction; detailed state stays in the HUD panels.
- **Particles:** pooled GPU point sprites (custom shader, per-particle size/colour/alpha) for mud clods, exhaust smoke, water droplets/splash, seed arcs, spray mist, harvest chaff and sparkles. Line-segment rain when raining.
- **HUD:** Vietnamese translucent earthy cards — money/diesel/clock/weather/speed chips, field status bars, tile inspector (click a paddy tile), tutorial checklist, context `E` prompts, seed-density strip, quick action buttons with hotkeys, toasts, cursor hints, and modals for hiring, shop, trader, combine and help.

---

## 🧪 Debug / test API

`window.LuaMienTay` exposes state and actions for inspection and automated testing (not shown in the UI): `state`, `field`, `player`, `tiller`, `pump`, `tiller2`, `t70pLog`, `world`, `FX`, `sound`, `getStats()`, `computeOffer()`, `getInteractionsNear()`, `debugStep(seconds)` (deterministic simulation fast-forward), `simulateStep(dt)`, `boardTiller()`, `boardPump()`, `deployPump()`, `togglePumpEngine()`, `hireWorker(id)`, `callCombine()`, `sellAllLots()`, `spawnLeak()`, `patchLeak(leak)`, `spawnPestOutbreak()`, `tipPump()`, `buyTiller2()`, `updateTiller2(dt)`, `updateT70pLog(dt)`, `breakDroneWing(worker)`, `updateRiceBoat(dt)`, `scheduleRiceBoat()`, `currentStoredBags()`, `bagsForKg(kg)`, `riceAgeDays(growth)`, `pumpDeploySide()`, `rebuildPumpHoses()`, `updateGrassSim(dt)`, `startRiceSale(offer)`, `updateSalePorters(dt)`, `saleCrew`, `SPROUT_TIME`, `GRASS_TIME`, `TILL_MIN_WATER`, `SALE_PORTERS`, `startTillerReturnHome()`, `spawnPassBoat()`, `updatePassBoat(dt)`, `acceptNhua()`, `endNhua()`, `PASS_BOAT`, `NHUA`, `RIVER`, `KIDS_AFTERNOON`, `breachDrainTile()`, `updateDrainBreachFx(dt)`, `DRAIN_BREACH_TILES`, `updateHarvestCart(dt)`, `HARVEST_CART`, `state.harvestCart`, `zoomBy()`, `setZoom()`, `resetCamera()`, etc.

Example from DevTools console:
```js
LuaMienTay.debugStep(10);            // fast-forward 10 game seconds
LuaMienTay.getStats();               // {tilled, seeded, water, growth, pest, health, infected…}
LuaMienTay.state.money;
```

---

## 🔧 Tuning quick reference

| What | Where |
|---|---|
| Base growth rate (`BASE_GROWTH_RATE = 0.90 %/s`), water/pest stress multipliers, moisture penalty | `js/config.js` (`BASE_GROWTH_RATE`), `js/gameplay.js` → `updateFieldSim()`, `harvestTile()` |
| Crop age (`CROP_DAYS 85`), germination (`SPROUT_DAYS 2` / 90 s), fallow grass (`GRASS_DAYS 3` / 135 s) | `js/config.js`, `js/gameplay.js` → `updateFieldSim()`, `updateGrassSim()`, `harvestTile()`; `js/world.js` → `_updateStaticFieldVisuals()`, `updateFieldVisuals()` |
| Dry-soil tilling rule & Auto Play soaking (`TILL_MIN_WATER 0.10`, soak 0.13 → 0.33) | `js/config.js` (`TILL_MIN_WATER`, `TILL_SOAK_MIN/STOP`), `js/gameplay.js` → `updateTiller()`, `updateTiller2()`; `js/autoplay.js` → `autoDoSoak()`, `autoFieldTooDryToTill()` |
| Pump at field edge (4 bund sides), blue discharge pipe, water cascade/jet | `js/gameplay.js` → `pumpDeploySide()`, `updatePumpStation()`; `js/world.js` → `rebuildPumpHoses()`; `js/particles.js` → `emitPumpJet()` |
| Packed sack model (yellow/white cylindrical bags) | `js/models.js` → `_sackTexture()`, `_makeRiceSack()`, `buildRiceSackBlock()` |
| Grain shuttle cart (xe kéo lúa) during harvest | `js/config.js` (`HARVEST_CART`, `state.harvestCart`), `js/models.js` → `buildHarvestCartModel()`, `js/gameplay.js` → `startCombine()`, `updateHarvestCart()`, `finishCombine()`, `syncRiceSacks()` |
| Sale porters (5 workers, per-sack payout, sequential lock) | `js/config.js` (`SALE_PORTERS`, `state.sale`), `js/gameplay.js` → `startRiceSale()`, `updateSalePorters()`, `_porterDeliverBag()`, `finalizeRiceSale()`; `js/models.js` → `buildPorterModel()`, `buildGangplankModel()`; `js/autoplay.js` (sale wait block) |
| Extended river, passing sampan, mandatory grilled-fish (cá lóc) drinking scene with wood fire/smoke & 1-day home rest (Zzz sprites) | `js/config.js` (`RIVER`, `PASS_BOAT`, `NHUA`, `state.passBoat`, `state.nhua`, `state.moraleT`); `js/world.js` → `buildTerrain()`, `buildWater()`; `js/models.js` → `buildPassBoatModel()`, `buildNhuaSceneModel()` (fire pit, flames, fish grill), `buildRestSceneModel()`; `js/gameplay.js` → `updatePassBoat()`, `acceptNhua()`, `endNhua()`, `spawnPassBoat()`, `startRest()`, `endRest()`, `updateRest()`; `js/autoplay.js` → `autoDoNhau()`, mandatory nhậu/rest waits |
| Abnormal weather (drought/storm: pump fees, fuel burn, crop loss) & Mekong flood season (flood sheet, debris, sleeping on ghe vỏ lãi) | `js/config.js` (`FLOOD`, `state.flood`, `state.weatherStats`, `abnormalTimer`); `js/gameplay.js` → `WEATHER_META`, `ABNORMAL_WEATHER`, `updateWeather()`, `updateFieldSim()`, `updatePumpStation()`, `harvestTile()`, `startFlood()`, `endFlood()`, `updateFlood()`; `js/models.js` → `_getZTexture()`, `_makeZzzSprites()`, `_animateZzz()`, `buildFloodBoatModel()`; `js/world.js` → `buildFloodVisuals()`, `updateLighting()`, `updateAmbient()`, `weatherSwayMul()`; `js/particles.js` → `RainSystem` storm mode; `js/autoplay.js` (flood wait, cash floor, sprayer choice); `js/save.js`; `js/ui.js` (flood prompts & label) |
| Crop years & abnormal disasters (thất mùa wipe, season reset, negative fund/debt + credit, summary board) | `js/config.js` (`DISASTER`, `state.year`, `yearHazard`, `disaster`, `lastDisaster`); `js/gameplay.js` → `rollYearHazard()`, `updateDisaster()`, `_strikeDisaster()`, `startFlood({abnormal})`, `canBuyOnCredit()`; `js/autoplay.js` (credit-aware inputs, credit sprayer, cleared plans); `js/ui.js` → `showDisasterSummary()`, debt HUD & shop notes; `index.html`/`style.css` (`.disaster-summary`, `.money-chip.debt`); `js/save.js` |
| Camera jump option to expansion plots below zoom bar | `index.html` (`#cam-stack`, `#btn-plot-cam`, `#plot-cam-menu`); `style.css` (`.cam-stack`, `.plot-cam*`); `js/world.js` → `focusPlotCamera()`; `js/ui.js` → `updatePlotCamButton()`, `refreshPlotCamMenu()`, `setPlotCamMenu()`; `js/main.js` (bindings) |
| Sluice breach (lose 1 tile per opening + water flowing to river) | `js/config.js` (`DRAIN_BREACH_TILES`); `js/world.js` → `buildDrainHoles()`, `_updateStaticFieldVisuals()`; `js/gameplay.js` → `toggleDrain()`, `breachDrainTile()`, `updateDrainBreachFx()` |
| Afternoon kids bathing (14:00–17:30) | `js/config.js` (`KIDS_AFTERNOON`); `js/models.js` → `buildKidModel()`; `js/world.js` → `buildSceneModels()`, `updateAmbient()` |
| Bund & river-bank earth texture | `js/world.js` → `_makeEarthTexture()`, `buildTerrain()` (bund instanced mesh, bank shoulders & walls) |
| Land expansion plots (14×14-tile parcels = main-field size, thresholds 20M + 10M steps, rent 2.5M + caretaker hire 1.5M, parallel caretaker NPCs, plotLots, 2-day visit rule + extended foot navigation) | `js/config.js` (`PLOT_CONFIG`, `PLOT_SPOTS`, `state.plots`, `state.plotLots`); `js/world.js` → `buildExpansionPlots()`, `updateAmbient()`; `js/gameplay.js` → `rentNextPlot()`, `plotTotalCost()`, `updateExpansionPlots()`, `harvestExpansionPlot()`, `computeOffer()`, `currentStoredBags()`; `js/models.js` → `buildCaretakerModel()`; `js/autoplay.js`; `js/ui.js` → `openPlotModal()`, `#btn-plot`, plot labels (`sub2` in `drawBarLabel`); visit rule: `visitExpansionPlot()`, `plotInVisitZone()`, `updateExpansionPlots()`; navigation: `NAV`, `findPath()`, `nearestWalkableTile()`, `canWalkFoot()` in `js/config.js`/`js/gameplay.js` |
| Save / load / autosave / JSON export-import (in-game 📂 Load JSON after saving) | `js/save.js` (`buildSaveData()`, `applySaveData()`, `saveGame()`, `continueGame()`, `exportSaveFile()`, `importSaveData()`, `triggerImportSaveJson()`); `index.html` (`#btn-save`, `#btn-load-json`, `#btn-continue`, `#btn-import`); `js/ui.js` (help modal buttons) |
| Tiller/pump speeds, fuel burn, balance coefficients, tip fee | `js/config.js` (`tiller`, `pump`), `js/gameplay.js` → `updatePumpHaulAndModel()`, `tipPump()` |
| Tiller self-drive home (home spot, readiness rule, BFS return, re-plan) | `js/config.js` (`tiller.homeX/homeZ/homeRot`), `js/gameplay.js` → `fieldReadyForTillerReturn()`, `startTillerReturnHome()`, `updateTiller()`, `dismountTiller()`; `js/autoplay.js` → `autoTillerDriveHome()` |
| Varieties, prices, bags, worker fees/traits, T70P service fees & home tiers | `js/config.js` → `VARIETIES`, `WORKERS`, `DRONE`, `HOME_TIERS` |
| T70P sweep effects (sow density, fertilizer level, spray clearing) | `js/gameplay.js` → `applyDroneSowTile()`, `applyDroneFertTile()`, `updateDrone()` |
| T70P logistics (boat speed, dock, pilot, wing-break chance/fee/penalty/miss rate) | `js/config.js` → `POS.t70p`, `DRONE`, `t70pLog`; `js/gameplay.js` → `startDroneJob()`, `breakDroneWing()`, `updateT70pLog()`, `updateDrone()` |
| 2nd tiller upgrade (threshold/cost/park/mirror logic) | `js/config.js` → `TILLER2`, `tiller2`; `js/gameplay.js` → `buyTiller2()`, `updateTiller2()` |
| Rice packing (bags, 20 kg/sack), cargo boat schedule/dock/speed | `js/config.js` → `CROP_DAYS`, `BAG_KG`, `RICE_BOAT`, `bagsForKg()`; `js/gameplay.js` → `setRiceSacksVisible()`, `scheduleRiceBoat()`, `updateRiceBoat()`, `sellAllLots()` |
| 85-day rice age / sprout / grass display | `js/config.js` → `riceAgeDays()`; `js/ui.js` → `updateHUD()`, `updateTutorialUI()` |
| Fertilizer growth/yield bonuses | `js/gameplay.js` → `updateFieldSim()` (+0.22), `harvestTile()` (+0.15) |
| Weather rates & pest timers | `js/gameplay.js` → `WEATHER_META`, `updateWeather()`, `updatePestSim()` |
| Combine path/speed/fee & moisture rule | `js/gameplay.js` → `buildCombinePath()`, `callCombine()`, `startCombine()`, `harvestTile()` |
| Day length (`45 s`) | `js/config.js` / `js/gameplay.js` / `js/world.js` (`state.time / 45`) |

Enjoy your harvest! 🌾
