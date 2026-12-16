/* ============================================================
   LÚA MIỀN TÂY — ui.js
   HUD rendering, modals (hire / shop / trader / combine / help),
   toast notifications, tutorial checklist, floating world labels.
   ============================================================ */
'use strict';

const dom = {
  intro: document.getElementById('intro-screen'),
  startBtn: document.getElementById('btn-start'),
  startBtnText: document.getElementById('btn-start-text'),
  modalRoot: document.getElementById('modal-root'),
  toastStack: document.getElementById('toast-stack'),
  cursorHint: document.getElementById('cursor-hint'),
  money: document.getElementById('money-value'),
  chipMoney: document.getElementById('chip-money'),
  diesel: document.getElementById('diesel-value'),
  timeVal: document.getElementById('time-value'),
  timeIco: document.getElementById('time-ico'),
  weatherVal: document.getElementById('weather-value'),
  weatherIco: document.getElementById('weather-ico'),
  fieldVariety: document.getElementById('field-variety'),
  fieldStage: document.getElementById('field-stage'),
  valTill: document.getElementById('val-till'), valSeed: document.getElementById('val-seed'), valWater: document.getElementById('val-water'),
  valGrowth: document.getElementById('val-growth'), valPest: document.getElementById('val-pest'), valHealth: document.getElementById('val-health'),
  barTill: document.getElementById('bar-till'), barSeed: document.getElementById('bar-seed'), barWater: document.getElementById('bar-water'),
  barGrowth: document.getElementById('bar-growth'), barPest: document.getElementById('bar-pest'), barHealth: document.getElementById('bar-health'),
  btnDrain: document.getElementById('btn-drain'), btnCombine: document.getElementById('btn-combine'),
  btnTiller2: document.getElementById('btn-tiller2'), btnPlot: document.getElementById('btn-plot'),
  storedBags: document.getElementById('stored-bags'), riceBoatNote: document.getElementById('rice-boat-note'),
  tileInspector: document.getElementById('tile-inspector'), tileInspTitle: document.getElementById('tile-insp-title'), tileInspBody: document.getElementById('tile-inspector-body'),
  tutCount: document.getElementById('tut-count'), tutComplete: document.getElementById('tut-complete'),
  homeTierName: document.getElementById('home-tier-name'), homeTierNext: document.getElementById('home-tier-next'),
  tutItems: Array.from(document.querySelectorAll('.tut-item')),
  contextCard: document.getElementById('context-card'), contextList: document.getElementById('context-list'), controlsLine: document.getElementById('controls-line'),
  seedStrip: document.getElementById('seed-strip'), seedVarietyName: document.getElementById('seed-variety-name'), seedStockLeft: document.getElementById('seed-stock-left'),
  seedDensity: document.getElementById('seed-density'), seedDensityHint: document.getElementById('seed-density-hint'),
  actHopper: document.getElementById('act-hopper'), actDrone: document.getElementById('act-drone'), actHire: document.getElementById('act-hire'), actShop: document.getElementById('act-shop'),
  actSell: document.getElementById('act-sell'), actCombine: document.getElementById('act-combine'),
  actBtns: Array.from(document.querySelectorAll('#action-bar .act-btn')),
  btnMute: document.getElementById('btn-mute'), btnHelp: document.getElementById('btn-help'),
  speedBtns: Array.from(document.querySelectorAll('.spd'))
};

function setText(el, text) { if (el && el.__lastText !== text) { el.textContent = text; el.__lastText = text; } }
function setHTML(el, html) { if (el && el.__lastHTML !== html) { el.innerHTML = html; el.__lastHTML = html; } }
function setBar(el, pct) { if (el) { const v = clamp(pct, 0, 100).toFixed(1) + '%'; if (el.__lastW !== v) { el.style.width = v; el.__lastW = v; } } }

/* ============================================================
   TOASTS
   ============================================================ */
const TOAST_ICONS = { info: 'ℹ️', success: '✅', warning: '⚠️', danger: '🚨', reward: '🎁' };
let _autoToastEl = null, _autoToastAt = 0;
/* force = true (used by Auto Play start/stop) bypasses the calm-mode filter */
function toast(msg, type = 'info', duration = 4200, force = false) {
  const stack = dom.toastStack;
  if (!stack) return;
  const autoOn = !!(state.auto && state.auto.on);
  if (autoOn && !force) {
    // Calm Auto Play: no per-action toast flood. Only one throttled reward toast (e.g. sale) is shown,
    // reusing a single element so the stack never jumps or piles up.
    if (type !== 'reward') return;
    const now = performance.now();
    if (now - _autoToastAt < 5000) return;
    _autoToastAt = now;
    if (_autoToastEl && _autoToastEl.isConnected) {
      _autoToastEl.querySelector('.t-ico').textContent = TOAST_ICONS.reward;
      _autoToastEl.querySelector('.t-msg').innerHTML = msg;
      clearTimeout(_autoToastEl._t); clearTimeout(_autoToastEl._out);
      _autoToastEl._t = setTimeout(() => {
        _autoToastEl.classList.add('out');
        _autoToastEl._out = setTimeout(() => { if (_autoToastEl) _autoToastEl.remove(); _autoToastEl = null; }, 320);
      }, duration);
      return;
    }
    while (stack.children.length >= 3) stack.firstElementChild.remove();
    const node = document.createElement('div');
    node.className = 'toast reward auto-toast';
    const ico = document.createElement('span'); ico.className = 't-ico'; ico.textContent = TOAST_ICONS.reward;
    const txt = document.createElement('span'); txt.className = 't-msg'; txt.innerHTML = msg;
    node.append(ico, txt);
    stack.appendChild(node);
    _autoToastEl = node;
    node._t = setTimeout(() => {
      node.classList.add('out');
      node._out = setTimeout(() => { node.remove(); if (_autoToastEl === node) _autoToastEl = null; }, 320);
    }, duration);
    return;
  }
  while (stack.children.length >= 3) stack.firstElementChild.remove();
  const node = document.createElement('div');
  node.className = 'toast ' + type;
  const ico = document.createElement('span'); ico.className = 't-ico'; ico.textContent = TOAST_ICONS[type] || 'ℹ️';
  const txt = document.createElement('span'); txt.className = 't-msg'; txt.innerHTML = msg;
  node.append(ico, txt);
  stack.appendChild(node);
  node._t = setTimeout(() => {
    node.classList.add('out');
    node._out = setTimeout(() => node.remove(), 320);
  }, duration);
}
function popMoneyChip() {
  // No pulsing money chip while Auto Play is making rapid transactions
  if (state.auto && state.auto.on) return;
  const c = dom.chipMoney;
  if (!c) return;
  c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
  clearTimeout(popMoneyChip._t);
  popMoneyChip._t = setTimeout(() => c.classList.remove('pop'), 520);
}

/* ============================================================
   MODALS
   ============================================================ */
function openModal(html) {
  state.modalOpen = true;
  dom.modalRoot.innerHTML = html;
  dom.modalRoot.classList.remove('hidden');
  dom.modalRoot.scrollTop = 0;
  ui.lastContextKey = '';
  hideCursorHint();
  if (typeof hideHoverVisuals === 'function') hideHoverVisuals();
}
function closeModal() {
  if (!state.modalOpen) return;
  state.modalOpen = false;
  dom.modalRoot.classList.add('hidden');
  dom.modalRoot.innerHTML = '';
  ui.lastContextKey = '';
}
function _modalShell(icon, title, sub, body, cls = '') {
  return `<div class="modal ${cls}" role="dialog" aria-modal="true">
    <button class="modal-close" data-act="close" aria-label="Đóng">✕</button>
    <div class="modal-head">
      <div class="modal-head-ico">${icon}</div>
      <div><h2 class="modal-title">${title}</h2><p class="modal-sub">${sub}</p></div>
    </div>
    ${body}
  </div>`;
}

/* ---------------- Hire sprayers ---------------- */
function openHireModal() {
  const s = getStats();
  const active = state.worker;
  const activeProg = active ? (active.kind === 'drone' ? (active.phase === 'spray' ? 0.05 + 0.9 * clamp01(active.sprayT / active.duration) : active.phase === 'out' ? 0.97 : 0.02) : active.idx / active.total) : 0;
  const cards = WORKERS.map((w) => {
    const locked = w.id === 'drone' && !state.droneUnlocked;
    const cannotAfford = !canBuyOnCredit(w.price);
    let btn;
    if (locked) {
      btn = `<div class="w-lock-note">🔒 Mở khóa sau vụ thu hoạch đầu tiên</div>`;
    } else if (active) {
      btn = `<button class="btn outline wide small" disabled>${active.def.id === w.id ? 'Đang làm việc...' : 'Đang có công làm việc'}</button>`;
    } else if (s.infected === 0) {
      btn = `<button class="btn outline wide small" disabled>Chưa có sâu bệnh</button>`;
    } else {
      btn = `<button class="btn ${w.id === 'ba' ? 'green' : 'primary'} wide small" data-act="hire" data-arg="${w.id}" ${cannotAfford ? 'disabled' : ''}>${cannotAfford ? 'Không đủ tiền' : 'Thuê ngay · ' + fmtMoney(w.price)}</button>`;
    }
    return `<div class="worker-card ${locked ? 'locked' : ''} ${active && active.def.id === w.id ? 'active-job' : ''}" style="--wcolor:${w.color}">
      <div class="w-stripe"></div>
      <div class="w-top"><div class="w-avatar">${w.icon}</div><div><div class="w-name">${w.name}</div><div class="w-tag">${w.tag}</div></div></div>
      <div class="w-price">${fmtMoney(w.price)} <small>/ lượt</small></div>
      <p class="w-desc">${w.desc}</p>
      <ul class="w-traits">${w.traits.map((t) => `<li><span class="dot"></span><span class="${/sót|Rủi ro/.test(t) ? 'bad' : ''}">${t}</span></li>`).join('')}</ul>
      <p class="w-tip">💡 ${w.tip}</p>
      <div class="w-card-foot">${btn}</div>
    </div>`;
  }).join('');
  const banner = s.infected > 0
    ? `<div class="pest-banner"><span>🐛 Phát hiện <b>${s.infected} ô</b> nhiễm rầy nâu / đạo ôn — mức độ trung bình ${Math.round(s.pest * 100)}%</span><span class="mini-pill">Cần xử lý sớm!</span></div>`
    : `<div class="pest-banner ok"><span>🌿 Ruộng chưa có sâu bệnh — chưa cần thuê công.</span><span class="mini-pill">Sâu bệnh: 0 ô</span></div>`;
  const activeNote = active
    ? `<div class="modal-note">⏳ <b>${active.def.name}</b> ${active.kind === 'drone' && active.phase === 'boat' ? 'đang được thuyền máy chở tới bến' : 'đang làm việc (' + Math.round(activeProg * 100) + '%)'}. Đợi xong rồi thuê tiếp nhé — chỉ một công làm việc cùng lúc.</div>`
    : '';
  const body = `${banner}
    <div class="card-grid">${cards}</div>
    ${activeNote}
    <div class="modal-note">💰 <b>Mẹo:</b> Chú Tư rẻ nhưng có thể bỏ sót ~15% ô sát bờ (sâu bệnh sẽ bùng lại!). Anh Ba đi kỹ theo hàng, phủ 98%. <b>Máy bay T70P</b> phủ 100% trong 10 giây (mở khóa sau vụ đầu) — còn có thể <b>xạ lúa</b> và <b>rải phân NPK</b> ở bảng 🚁 T70P (phím T).</div>`;
  openModal(_modalShell('👷', 'Thuê Công Xịt Thuốc', 'Chọn người phun phù hợp túi tiền. Công sẽ đi bộ (hoặc thuê Máy bay T70P) phun sương từng ô, dứt điểm rầy nâu &amp; đạo ôn.', body));
}

/* ---------------- Seed & fuel shop ---------------- */
function openShopModal() {
  const s = getStats();
  const cards = Object.values(VARIETIES).map((v) => {
    const stock = state.seedStock[v.id] || 0;
    const selected = state.selectedVariety === v.id;
    const fieldLocked = !!(state.fieldVariety && s.seededCount > 0 && state.fieldVariety !== v.id);
    const disabledSelect = stock <= 0 || selected || fieldLocked;
    let selectLabel = 'Chọn giống này';
    if (selected) selectLabel = 'Đang dùng giống này';
    else if (stock <= 0) selectLabel = 'Cần mua bao trước';
    else if (fieldLocked) selectLabel = `Ruộng đang trồng ${VARIETIES[state.fieldVariety].name}`;
    return `<div class="seed-card ${selected ? 'selected' : ''}">
      <div class="s-top"><div><div class="s-name">${v.badge} ${v.name}</div><div class="s-tag">${v.tag}</div></div><span class="s-pill ${stock <= 0 ? 'empty' : ''}">${stock > 0 ? 'Còn ' + Math.floor(stock) + 'đ' : 'Hết giống'}</span></div>
      <p class="s-desc">${v.desc}</p>
      <div class="s-traits">${v.traits.map((t) => `<span>• ${t}</span>`).join('')}</div>
      <div class="s-stock">Bao 400 đơn vị: <b>${fmtMoney(v.price)}</b>${selected ? ' · <span style="color:#2f7d3a;font-weight:800">Đang chọn</span>' : ''}</div>
      <div class="s-btns">
        <button class="btn outline small wide" data-act="buy-seed" data-arg="${v.id}" ${canBuyOnCredit(v.price) ? '' : 'disabled'}>Mua 1 bao · ${fmtMoney(v.price)}</button>
        <button class="btn ${selected ? 'outline' : 'green'} small wide" data-act="select-variety" data-arg="${v.id}" ${disabledSelect ? 'disabled' : ''}>${selectLabel}</button>
      </div>
    </div>`;
  }).join('');
  const lockNote = state.fieldVariety && s.seededCount > 0
    ? `<div class="modal-note">🌱 Ruộng đang trồng <b>${VARIETIES[state.fieldVariety].name}</b>. Chỉ có thể đổi giống khi ruộng trống (sau thu hoạch).</div>`
    : '';
  const creditNote = state.money < 0
    ? `<div class="modal-note" style="border-color:#e2b0a0;background:rgba(220,100,80,.12)">💸 <b>Quỹ đang âm ${fmtMoney(state.money)}</b> (nợ sau thiên tai). Giống, dầu diesel, phí máy gặt &amp; công xịt thuốc giá rẻ được <b>mua tạm ứng</b> tới hạn mức nợ <b>${fmtMoney(DISASTER.creditLimit)}</b> — trả tự động khi bán lúa!</div>`
    : '';
  const body = `${creditNote}<div class="shop-top">
      <span class="shop-stat">💰 Tiền mặt: <b style="${state.money < 0 ? 'color:#c0392b' : ''}">${fmtMoney(state.money)}${state.money < 0 ? ' (nợ)' : ''}</b></span>
      <span class="shop-stat">🌱 Giống đang chọn: <b>${VARIETIES[state.selectedVariety].name}</b></span>
      <span class="shop-stat">📦 Kho giống: <b>${Math.floor(state.seedStock.OM18 || 0)} OM18 · ${Math.floor(state.seedStock.DTM8 || 0)} ĐT8 · ${Math.floor(state.seedStock.ST25 || 0)} ST25</b></span>
    </div>
    <div class="card-grid">${cards}</div>
    ${lockNote}
    <div class="fuel-row">
      <div class="fuel-info">⛽ <b>Dầu diesel dự trữ: ${fmtNum(state.diesel, 1)}L</b> · Bình máy bơm: ${pump.fuel.toFixed(1)}/${pump.maxFuel}L
        <small>Mua 20L để chứa trong kho. Khi máy bơm hết dầu, lại gần <b>can dầu đỏ</b> ở góc kho và nhấn <b>F</b> để lấy 20L mang ra đổ vào máy bơm (cũng nhấn <b>F</b>).</small>
      </div>
      <button class="btn primary" data-act="buy-fuel" ${canBuyOnCredit(100000) ? '' : 'disabled'}>Mua 20L · 100.000 ₫</button>
    </div>
    <div class="fuel-row" style="margin-top:8px">
      <div class="fuel-info">🚁 <b>Máy bay T70P</b> — ${state.droneUnlocked ? 'đã mở khóa' : 'chưa mở khóa'}
        <small>Dịch vụ bay: <b>xạ lúa</b> (400k + 300 đơn vị giống), <b>rải phân NPK</b> (350k), <b>xịt thuốc</b> (600k). ${state.droneUnlocked ? 'Mỗi lượt phủ đều 196 ô trong 10 giây.' : 'Hoàn tất vụ thu hoạch đầu tiên để mở khóa.'}</small>
      </div>
      <button class="btn ${state.droneUnlocked ? 'primary' : 'outline'}" data-act="open-drone" ${state.droneUnlocked ? '' : 'disabled'}>${state.droneUnlocked ? '🚁 Mở dịch vụ T70P' : '🔒 Chưa mở khóa'}</button>
    </div>`;
  openModal(_modalShell('🛒', 'Cửa Hàng Vật Tư', 'Mua giống lúa &amp; dầu diesel. Mỗi bao 400 đơn vị — đủ sạ đều 14×14 nếu tay nghề chuẩn.', body));
}
function buySeed(id) {
  const v = VARIETIES[id];
  if (!v) return;
  if (!canBuyOnCredit(v.price)) { toast(`Không đủ tiền mua bao <b>${v.name}</b> (cần ${fmtMoney(v.price)}) và đã chạm hạn mức tạm ứng ${fmtMoney(DISASTER.creditLimit)}!`, 'warning', 3200); return; }
  addMoney(-v.price);
  state.seedStock[id] = (state.seedStock[id] || 0) + v.bagUnits;
  toast(`Đã mua 1 bao <b>${v.name}</b> (+${v.bagUnits} đơn vị giống).`, 'success', 2800);
  ui.lastSeedKey = '';
  openShopModal();
  updateHUD(0, true);
}
function buyFuel() {
  if (!canBuyOnCredit(100000)) { toast(`Không đủ tiền mua dầu diesel (cần 100.000 ₫) và đã chạm hạn mức tạm ứng ${fmtMoney(DISASTER.creditLimit)}!`, 'warning', 3200); return; }
  addMoney(-100000);
  state.diesel += 20;
  toast('Đã mua <b>20L dầu diesel</b> (+20L vào kho).', 'success', 2600);
  openShopModal();
  updateHUD(0, true);
}
function selectVariety(id) {
  const v = VARIETIES[id];
  if (!v) return;
  if ((state.seedStock[id] || 0) <= 0) { toast(`Chưa có giống <b>${v.name}</b> trong kho — hãy mua 1 bao trước!`, 'warning', 2800); return; }
  const s = getStats();
  if (state.fieldVariety && s.seededCount > 0 && state.fieldVariety !== id) {
    toast(`Ruộng đang trồng <b>${VARIETIES[state.fieldVariety].name}</b> — không thể đổi sang ${v.name} giữa vụ!`, 'warning', 3200);
    return;
  }
  state.selectedVariety = id;
  ui.lastSeedKey = ''; ui.lastContextKey = ''; ui.lastFieldKey = '';
  toast(`Đã chọn giống <b>${v.name}</b> cho vụ tới.`, 'info', 2400);
  openShopModal();
  updateHUD(0, true);
}

/* ---------------- Máy bay T70P — 3 dịch vụ bay: xạ lúa / rải phân / xịt thuốc ---------------- */
function openDroneModal() {
  if (!state.started || state.modalOpen) return;
  const modes = ['sow', 'fert', 'spray'];
  const cards = modes.map((mode) => {
    const svc = DRONE.services[mode];
    const chk = droneChecks(mode);
    const locked = !state.droneUnlocked;
    const fail = chk.checks.find((c) => !c.ok);
    let btn;
    if (locked) btn = `<div class="w-lock-note">🔒 Mở khóa sau vụ thu hoạch đầu tiên</div>`;
    else if (chk.ok) btn = `<button class="btn ${mode === 'sow' ? 'green' : 'primary'} wide small" data-act="drone-${mode}">Thuê ngay · ${fmtMoney(svc.fee)}</button>`;
    else btn = `<button class="btn outline wide small" disabled>${fail ? fail.label : 'Chưa đủ điều kiện'}</button>`;
    const tip = locked ? '🔒 Mở khóa sau vụ thu hoạch đầu tiên.' : (chk.ok ? '✅ Sẵn sàng cất cánh — phủ đều 196 ô trong 10 giây.' : `⏳ ${fail ? fail.label + ': ' + fail.val : 'Chưa đủ điều kiện.'}`);
    return `<div class="worker-card ${locked ? 'locked' : ''}" style="--wcolor:${svc.color}">
      <div class="w-stripe"></div>
      <div class="w-top"><div class="w-avatar">${svc.icon}</div><div><div class="w-name">${svc.short} bằng Drone</div><div class="w-tag">Máy bay T70P · 10 giây</div></div></div>
      <div class="w-price">${fmtMoney(svc.fee)} <small>/ lượt${svc.seedUnits ? ` + ${svc.seedUnits} đơn vị giống` : ''}</small></div>
      <p class="w-desc">${svc.desc}</p>
      <ul class="w-traits">${svc.traits.map((t) => `<li><span class="dot"></span><span>${t}</span></li>`).join('')}</ul>
      <p class="w-tip">${tip}</p>
      <div class="w-card-foot">${btn}</div>
    </div>`;
  }).join('');
  const s = getStats();
  const sel = VARIETIES[state.selectedVariety];
  const selStock = Math.floor(state.seedStock[state.selectedVariety] || 0);
  const banner = state.droneUnlocked
    ? `<div class="pest-banner ok"><span>🚁 <b>Máy bay T70P đã mở khóa</b> · Giống đang chọn: <b>${sel.badge} ${sel.name}</b> (kho ${selStock} đơn vị) · Phân bón ruộng: <b>${Math.round(s.fert * 100)}%</b></span><span class="mini-pill">Mỗi lượt 10 giây</span></div>`
    : `<div class="pest-banner"><span>🔒 <b>Máy bay T70P chưa mở khóa</b> — hoàn tất vụ thu hoạch &amp; bán lúa đầu tiên để thuê xạ lúa, rải phân, xịt thuốc.</span><span class="mini-pill">Sau vụ 1</span></div>`;
  const body = `${banner}
    <div class="card-grid">${cards}</div>
    <div class="modal-note">🌾 <b>Xạ lúa:</b> ruộng phải trống, đã cày tơi toàn bộ (≥ 80%) và có đủ <b>300 đơn vị giống</b> đang chọn — drone gieo đều 196 ô với mật độ chuẩn 68–84%, nhanh hơn hẳn đi bộ sạ tay. Cần thêm giống? Mở <b>Cửa hàng (G)</b>.<br>🌱 <b>Rải phân NPK:</b> dùng khi lúa đang sinh trưởng (chưa chín) — tăng sinh trưởng <b>+22%</b> và năng suất <b>+15%</b>. Mỗi vụ chỉ cần một lượt.<br>🐛 <b>Xịt thuốc:</b> dùng khi ruộng có sâu bệnh — phủ sạch 100% trong 10 giây, không bỏ sót ô nào.<br>🚤 <b>Thuyền máy &amp; tài xế:</b> mỗi lượt thuê, thuyền máy chở T70P tới bến kênh Nam (~2 giây) trong khi tài xế cầm remote ra bờ ruộng điều khiển. <b>Rủi ro:</b> ~30% lượt bay T70P va phải tán cây <b>gãy 1 cánh quạt</b> → bay 14 giây, phủ sót ~14% ô, phí thay cánh 150.000 ₫.</div>
    <div class="modal-foot">
      <button class="btn outline" data-act="open-shop">🛒 Cửa hàng giống</button>
      <button class="btn outline" data-act="close">Đóng</button>
    </div>`;
  openModal(_modalShell('🚁', 'Máy bay T70P — Dịch vụ bay nông nghiệp', 'Flycam T70P đa năng: xạ lúa, rải phân NPK và xịt thuốc bảo vệ thực vật — mỗi lượt quét lưới 5 làn phủ đều 196 ô chỉ trong 10 giây.', body));
}

/* ---------------- 2nd rotary tiller upgrade (2 máy xới song song) ---------------- */
function openUpgradeModal() {
  if (!state.started || state.modalOpen) return;
  const owned = state.tiller2Owned;
  const canBuy = !owned && state.money > TILLER2.minMoney;
  const short = Math.max(0, TILLER2.minMoney + 1 - state.money);
  const body = `<div class="pest-banner ${owned ? 'ok' : ''}">
      <span>🚜 <b>Máy xới thứ 2</b> — canh tác song song: máy xới xanh tự động cày ở làn đối diện mỗi khi bạn lái máy xới chính trên ruộng (nhanh gấp đôi, cùng lúc cày 2 làn).</span>
      <span class="mini-pill">${owned ? 'Đang hoạt động' : canBuy ? 'Đủ điều kiện' : 'Chưa đủ tiền'}</span>
    </div>
    <ul class="check-list">
      <li class="${state.money > TILLER2.minMoney ? '' : 'bad'}"><span class="ck ${state.money > TILLER2.minMoney ? 'ok' : 'bad'}">${state.money > TILLER2.minMoney ? '✓' : '✕'}</span><span>Có hơn ${fmtMoney(TILLER2.minMoney)} tiền mặt</span><span class="cl-val">${fmtMoney(state.money)}</span></li>
      <li class="${!owned ? '' : 'bad'}"><span class="ck ${!owned ? 'ok' : 'bad'}">${!owned ? '✓' : '✕'}</span><span>Chưa sở hữu máy xới thứ 2</span><span class="cl-val">${owned ? 'Đã nâng cấp' : 'Chưa nâng cấp'}</span></li>
      <li class="${state.money >= TILLER2.cost ? '' : 'bad'}"><span class="ck ${state.money >= TILLER2.cost ? 'ok' : 'bad'}">${state.money >= TILLER2.cost ? '✓' : '✕'}</span><span>Phí nâng cấp</span><span class="cl-val">${fmtMoney(TILLER2.cost)}</span></li>
    </ul>
    <div class="modal-note">💡 <b>Cách hoạt động:</b> khi bạn lên máy xới chính và chạy trên ruộng, máy xới thứ 2 (màu xanh) sẽ tự động chạy song song ở <b>làn đối diện</b> (đối xứng qua giữa ruộng), tự cày tơi và tiêu hao dầu diesel. Khi bạn rời máy xới, máy thứ 2 tự về đậu ở sân kho. Auto Play cũng tự mua và tận dụng máy xới thứ 2.</div>
    ${!owned && !canBuy ? `<div class="modal-note" style="border-color:#e2b0a0;background:rgba(220,100,80,.12)">⏳ Còn thiếu <b>${fmtMoney(short)}</b> nữa mới đủ điều kiện “hơn 10 triệu”.</div>` : ''}
    <div class="modal-foot">
      <button class="btn outline" data-act="close">Để sau</button>
      <button class="btn ${canBuy ? 'green' : 'outline'}" data-act="buy-tiller2" ${canBuy ? '' : 'disabled'}>${owned ? '✅ Đã nâng cấp' : canBuy ? '🚜 Nâng cấp ngay · ' + fmtMoney(TILLER2.cost) : '🔒 Chưa đủ điều kiện'}</button>
    </div>`;
  openModal(_modalShell('🚜', 'Nâng Cấp 2 Máy Xới Song Song', 'Một nông trại lớn cần hai máy xới — cày song song hai làn cùng lúc để rút ngắn thời gian làm đất.', body));
}

/* ---------------- Land expansion — rent a new rice plot ("mẫu ruộng mới") ---------------- */
function openPlotModal() {
  if (!state.started || state.modalOpen) return;
  const C = PLOT_CONFIG;
  const rented = plotsRentedCount();
  const next = nextPlotSpot();
  const thr = nextPlotThreshold();
  const can = canRentNextPlot();
  const total = C.rentFee + C.hireFee;
  const fw = C.cols, fh = C.rows, fm = C.cols * C.tile;
  const rows = state.plots.map((p) => {
    const tv = VARIETIES[p.variety] || VARIETIES.OM18;
    if (!p.rented) return `<li class="bad"><span class="ck bad">✕</span><span>${p.name} · ${tv.name}</span><span class="cl-val">Chưa thuê · 👷 ${p.workerName}</span></li>`;
    const ripe = p.growth >= 100;
    const stg = stageInfo(p.growth);
    const overdue = plotIsOverdue(p);
    const remTxt = overdue ? '⚠️ quá 2 ngày chưa ghé — lúa ngừng lớn!' : `⏳ ghé thăm còn ${(plotVisitRemaining(p) / AGE_DAY_SECONDS).toFixed(1).replace('.', ',')} ngày`;
    return `<li><span class="ck ok">✓</span><span>${p.name} · ${tv.name} · 👷 ${p.workerName}</span><span class="cl-val">${ripe ? 'Chín — sắp thu hoạch' : `${stg.name} · ${riceAgeDays(p.growth)}/${CROP_DAYS} ngày`} · ${remTxt} · đã thu ${p.cycles} vụ (${p.totalKg.toFixed(0)} kg)</span></li>`;
  }).join('');
  const body = `<div class="pest-banner ${can ? 'ok' : ''}">
      <span>🏞️ <b>Mở rộng ruộng mới:</b> khi tiền mặt vượt <b>20.000.000 ₫</b> sẽ thuê được <b>1 mẫu ruộng mới</b>; mỗi mốc <b>+10.000.000 ₫</b> tiếp theo (30 triệu, 40 triệu, 50 triệu…) thuê thêm 1 mẫu. Mỗi mẫu do <b>1 công canh tác riêng</b> phụ trách, làm song song nhau. Đã thuê <b>${rented}/${state.plots.length}</b> mẫu.</span>
      <span class="mini-pill">${next ? 'Mẫu kế tiếp: ' + next.name : 'Tối đa'}</span>
    </div>
    <ul class="check-list">${rows}</ul>
    <div class="modal-note">🌾 Mỗi mẫu ruộng mới rộng <b>${fw}×${fh} ô (${fm} m × ${fm} m = ${fw * fh} ô)</b> — <b>bằng đúng kích thước ruộng chính</b>. Khi thuê đất phải <b>thuê thêm 1 công canh tác</b> (Bác Ba, Chú Tư, Cô Sáu…) để người đó gieo ${next ? VARIETIES[next.variety].name : 'lúa'}, chăm sóc, thu hoạch riêng mẫu ruộng của mình <b>song song</b> với ruộng chính và các mẫu khác. Lúa thu được nhập kho chờ <b>ghe chở lúa</b> thu mua chung với ruộng chính. Mẫu ruộng mới không chặn Auto Play.</div>
    <div class="modal-note">👋 <b>Đi thăm ruộng mỗi 2 ngày:</b> cứ <b>2 ngày game</b> bạn phải đích thân ra tận từng mẫu ruộng mới (đứng trên bờ / trong ruộng hoặc cạnh công canh tác) và nhấn <b>E</b> (hoặc bấm nhắc “Thăm ruộng…”) để ghé thăm &amp; động viên. Mỗi lần thăm: công canh tác phấn khởi, lúa lớn nhanh <b>+${Math.round((C.visitBoostMult - 1) * 100)}%</b> trong ${C.visitBoostTime}s và đồng hồ 2 ngày được tính lại. Quá 2 ngày không ghé: công canh tác tạm nghỉ, <b>lúa ngừng lớn</b> tới khi bạn tới thăm. Auto Play cũng tự đi thăm các mẫu ruộng khi gần tới hạn.</div>
    ${next ? `<div class="modal-note">📌 Chi phí mở mẫu: thuê đất <b>${fmtMoney(C.rentFee)}</b> + thuê công canh tác <b>${fmtMoney(C.hireFee)}</b> = <b>${fmtMoney(total)}</b> · Điều kiện: tiền mặt <b>hơn ${fmtMoney(thr)}</b> (hiện có ${fmtMoney(state.money)}).</div>` : ''}
    ${next && !can ? `<div class="modal-note" style="border-color:#e2b0a0;background:rgba(220,100,80,.12)">⏳ Cần thêm <b>${fmtMoney(Math.max(0, thr + 1 - state.money))}</b> nữa để vượt mốc ${fmtMoney(thr)}.</div>` : ''}
    <div class="modal-foot">
      <button class="btn outline" data-act="close">Để sau</button>
      <button class="btn ${can ? 'green' : 'outline'}" data-act="rent-plot" ${can ? '' : 'disabled'}>${next ? (can ? `🏞️ Thuê ${next.name} + công canh tác · ${fmtMoney(total)}` : '🔒 Chưa đủ điều kiện') : '✅ Đã thuê tất cả'}</button>
    </div>`;
  openModal(_modalShell('🏞️', 'Mở Rộng Ruộng Lúa', `Thuê thêm mẫu ruộng ${fw}×${fh} ô (bằng ruộng chính) khi tiền mặt vượt 20 triệu ₫, rồi mỗi mốc +10 triệu ₫ thêm một mẫu — kèm thuê công canh tác riêng cho từng mẫu.`, body));
}

/* ---------------- Camera jump option for the expansion plots (below the zoom toolbar) ---------------- */
let _plotCamLabelKey = '';
function updatePlotCamButton() {
  const btn = document.getElementById('btn-plot-cam');
  const lbl = document.getElementById('plot-cam-label');
  if (!btn || !lbl) return;
  const rented = plotsRentedCount();
  let overdue = 0;
  for (const p of state.plots) if (p.rented && p.worker && plotIsOverdue(p)) overdue++;
  const key = rented + '|' + overdue;
  if (key === _plotCamLabelKey) return;
  _plotCamLabelKey = key;
  lbl.textContent = rented > 0 ? `Ruộng mở rộng · ${rented}` : 'Ruộng mở rộng';
  btn.classList.toggle('warn', overdue > 0);
  btn.title = rented > 0
    ? `Camera tới ${rented} mẫu ruộng mở rộng${overdue ? ` · ${overdue} mẫu đang chờ ghé thăm!` : ''}`
    : 'Chưa thuê mẫu ruộng mở rộng nào — khi có hơn 20.000.000 ₫ sẽ thuê được';
  const menu = document.getElementById('plot-cam-menu');
  if (menu && !menu.classList.contains('hidden')) refreshPlotCamMenu();
}
function refreshPlotCamMenu() {
  const menu = document.getElementById('plot-cam-menu');
  if (!menu) return;
  const C = PLOT_CONFIG;
  const rented = plotsRentedCount();
  let html = `<div class="pc-head">Camera tới mẫu ruộng</div>`;
  if (rented === 0) {
    html += `<div class="pc-empty">Chưa thuê mẫu ruộng mở rộng nào. Khi tiền mặt vượt <b>${fmtMoney(C.baseThreshold)} ₫</b>, bấm <b>🏞️ Mở rộng ruộng mới</b> trong bảng ruộng — sau đó chọn mẫu ở đây để camera bay tới ngay.</div>`;
  }
  for (const p of state.plots) {
    if (p.rented) {
      const overdue = plotIsOverdue(p);
      const ripe = p.growth >= 100;
      const stg = stageInfo(p.growth);
      const remDays = (plotVisitRemaining(p) / AGE_DAY_SECONDS).toFixed(1).replace('.', ',');
      const sub = overdue
        ? `⚠️ Quá hạn ghé thăm — lúa ngừng lớn!`
        : (ripe ? `🌾 Chín rộ · sẵn sàng thu hoạch` : `${stg.short} · ${riceAgeDays(p.growth)}/${CROP_DAYS} ngày · ⏳ ${remDays} ngày`);
      html += `<button class="plot-cam-item" role="menuitem" data-plot-cam="${p.idx}" title="Camera di chuyển tới ${p.name}"><span class="pc-item-ico">${overdue ? '⚠️' : (ripe ? '🌾' : '🏞️')}</span><span class="pc-item-main"><span>${p.name}</span><span class="pc-item-sub${overdue ? ' warn' : ''}">👷 ${p.workerName} · ${sub}</span></span><span class="pc-item-tag">Tới</span></button>`;
    } else {
      html += `<button class="plot-cam-item" role="menuitem" disabled><span class="pc-item-ico">🔒</span><span class="pc-item-main"><span>${p.name}</span><span class="pc-item-sub">Chưa thuê · ${(VARIETIES[p.variety] || VARIETIES.OM18).name}</span></span></button>`;
    }
  }
  html += `<div class="plot-cam-sep"></div><button class="plot-cam-item home" role="menuitem" data-plot-cam="home"><span class="pc-item-ico">🏠</span><span class="pc-item-main"><span>Về ruộng chính</span><span class="pc-item-sub">Góc nhìn mặc định giữa làng</span></span></button>`;
  menu.innerHTML = html;
}
function setPlotCamMenu(open) {
  const menu = document.getElementById('plot-cam-menu');
  const btn = document.getElementById('btn-plot-cam');
  if (!menu || !btn) return;
  if (open) refreshPlotCamMenu();
  menu.classList.toggle('hidden', !open);
  btn.classList.toggle('open', !!open);
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

/* ---------------- GitHub star call-to-action (in-game ribbon + dismissal memory) ---------------- */
const GH_STAR_KEY = 'lua-mien-tay-gh-star-dismissed';
function _ghStarDismissed() {
  try { return localStorage.getItem(GH_STAR_KEY) === '1'; } catch (e) { return false; }
}
function _dismissGhStar() {
  try { localStorage.setItem(GH_STAR_KEY, '1'); } catch (e) { /* localStorage blocked: dismiss for this session only */ }
  const el = document.getElementById('gh-ribbon');
  if (el) el.classList.add('hidden');
}
function initGhStarUI() {
  const closeBtn = document.getElementById('gh-ribbon-close');
  if (closeBtn) closeBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); sound.playClick(); _dismissGhStar(); });
  const link = document.getElementById('gh-ribbon-link');
  if (link) link.addEventListener('click', () => { _dismissGhStar(); });
}
/* Show the star ribbon once per browser/session after ~7 s of actual gameplay (never blocks or pauses the game) */
function updateGhRibbon(realDt) {
  const el = document.getElementById('gh-ribbon');
  if (!el || el.dataset.done === '1') return;
  if (!state.started || state.modalOpen) return;
  ui.ghT = (ui.ghT || 0) + realDt;
  if (ui.ghT < 7) return;
  el.dataset.done = '1';
  if (_ghStarDismissed()) return;
  el.classList.remove('hidden');
}

/* ---------------- Abnormal-disaster summary board (non-blocking, auto-hides) ---------------- */
let _disasterSummaryTimer = null;
function showDisasterSummary(info, newYear) {
  const el = document.getElementById('disaster-summary');
  if (!el || !info) return;
  const debt = info.moneyAfter < 0;
  const fundTxt = debt
    ? `<b style="color:#ff9b8a">${fmtMoney(info.moneyAfter)} (âm quỹ — nợ)</b> — vẫn được mua giống/dầu/thuê máy gặt tạm ứng tới hạn mức ${fmtMoney(DISASTER.creditLimit)}, trả tự động khi bán lúa.`
    : `<b>${fmtMoney(info.moneyAfter)}</b>`;
  el.innerHTML = `<div class="ds-head">${info.icon} THIÊN TAI BẤT THƯỜNG — THẤT MÙA</div>
    <div class="ds-title">Năm ${info.year}: ${info.name}</div>
    <ul>
      <li>🌾 Mất trắng <b>${info.cropTiles} ô lúa</b> đang trồng (ước tính ~${fmtNum(info.lostKgEst)} kg) và toàn bộ lúa đã đóng bao — ruộng phải cày xới, gieo sạ lại từ đầu${info.plots ? ` · <b>${info.plots}</b> mẫu ruộng mở rộng cũng mất vụ` : ''}.</li>
      <li>💸 Chi phí khắc phục: <b>−${fmtMoney(info.cost)}</b> (cứu hộ, sửa bờ, bơm nước, giống mới…).</li>
      <li>💰 Quỹ sau thiên tai: ${fundTxt}</li>
      <li>🔄 <b>Reset vụ:</b> bắt đầu <b>Năm ${newYear}</b> — ruộng hoang, làm lại từ đầu. Năm mới có thể lại có thiên tai bất thường!</li>
    </ul>`;
  el.classList.remove('hidden');
  clearTimeout(_disasterSummaryTimer);
  _disasterSummaryTimer = setTimeout(() => el.classList.add('hidden'), 11000);
}

/* ---------------- Trader / cargo rice boat (ghe chở lúa) ---------------- */
function openTraderModal() {
  const offer = computeOffer();
  const mktPct = Math.round((offer.mkt - 1) * 100);
  const marketStrip = `<div class="market-strip">
    <div><div class="m-label">GIÁ THỊ TRƯỜNG HÔM NAY</div><div class="m-note">Ghe chở lúa cân tại bến • Giá biến động theo ngày</div></div>
    <div class="m-value">${mktPct >= 0 ? '+' : ''}${mktPct}%</div>
  </div>`;
  const rb = state.riceBoat;
  const boatDocked = !!(rb && rb.phase === 'docked');
  const bags = state.storedBags || currentStoredBags();
  let body;
  if (offer.totalKg <= 0.001) {
    body = `${marketStrip}
      <div class="empty-state"><span class="e-ico">🌾</span><b>Chưa có lúa trong kho</b><span>Khi lúa chín đều (≥95%) và ruộng đã xả cạn nước (≤0.20), hãy gọi <b>máy gặt (C)</b> hoặc <b>gặt tay (E)</b> để thu hoạch.<br>Lúa sẽ được đóng gói thành khối <b>10–30 bao</b> trên bờ Đông và <b>ghe chở lúa</b> sẽ cập bến thu mua vào sáng hôm sau (06:00).</span></div>
      <div class="modal-foot"><button class="btn outline" data-act="close">Đóng</button></div>`;
    openModal(_modalShell('🚢', 'Ghe Chở Lúa Thu Mua', 'Lúa gặt xong được đóng bao 10–30 bao; sáng hôm sau ghe chở lúa cập bến cân và trả tiền mặt.', body));
    return;
  }
  if (state.sale && state.sale.active) {
    // Sale in progress: porters are carrying sacks to the boat; money is added per sack on delivery
    const sl = state.sale;
    const pct = Math.round((sl.delivered / Math.max(1, sl.totalBags)) * 100);
    body = `${marketStrip}
      <div class="pest-banner ok"><span>🧑‍🌾 <b>Chủ ruộng cùng công đoàn bốc vác</b> đang vác lúa từ bờ xuống ghe: <b>${sl.delivered}/${sl.totalBags} bao</b> đã xuống ghe (${pct}%) — mỗi bao xuống ghe được cộng tiền ngay.</span><span class="mini-pill">Đang giao lúa</span></div>
      <div class="offer-box">
        <div><div class="o-label">ĐÃ CỘNG · ${fmtMoney(sl.deliveredValue)} / ${fmtMoney(sl.totalValue)}</div><div class="o-total">${fmtMoney(sl.deliveredValue)}</div></div>
        <div class="o-break">Còn <b>${sl.totalBags - sl.delivered} bao</b> đang chờ vác xuống ghe • Việc xới đất / sạ lúa vụ mới tạm khoá cho đến khi bán xong.</div>
      </div>
      <div class="modal-foot"><button class="btn outline" data-act="close">Đóng</button></div>`;
    openModal(_modalShell('🧑‍🌾', 'Đang Bán Lúa Cho Ghe', 'Chủ ruộng cùng công đoàn bốc từng bao lúa từ bờ xuống ghe — mỗi bao xuống ghe sẽ cộng tiền ngay.', body));
    return;
  }
  if (!boatDocked) {
    // Harvest is packed and waiting for the cargo boat — show the schedule instead of a sell button
    const readyT = (state.riceBoatReadyTime > state.time) ? state.riceBoatReadyTime : (Math.floor(state.time / 45) + 1) * 45;
    const readyDay = Math.floor(readyT / 45) + 1;
    const rem = Math.max(0, readyT - state.time);
    const stTxt = !rb || rb.phase === 'scheduled' ? 'đang trên đường tới' : rb.phase === 'in' ? 'đang cập bến' : rb.phase === 'out' ? 'đang rời bến' : 'chưa tới';
    body = `${marketStrip}
      <div class="pest-banner"><span>📦 <b>${bags} bao</b> lúa (${offer.totalKg.toFixed(1)} kg) đã được đóng gói thành khối trên bờ Đông, chờ ghe tới cân.</span><span class="mini-pill">${stTxt}</span></div>
      <table class="trader-table">
        <thead><tr><th>Giống lúa</th><th class="num">Sản lượng</th><th>Chất lượng</th><th>Độ ẩm</th><th class="num">Giá ước tính</th><th class="num">Tạm tính</th></tr></thead>
        <tbody>${offer.rows.map((r) => {
          const qLabel = r.avgQ >= 0.9 ? 'Xuất sắc' : r.avgQ >= 0.8 ? 'Tốt' : r.avgQ >= 0.65 ? 'Khá' : 'Thấp';
          return `<tr><td><span class="lot-variety">${r.badge} ${r.name}</span></td><td class="num">${r.kg.toFixed(1)} kg</td><td>${qLabel}</td><td>${r.avgM <= 0.01 ? 'Khô ráo' : 'Hơi ẩm'}</td><td class="num">${fmtNum(r.price)} đ</td><td class="num"><b>${fmtMoney(r.value)}</b></td></tr>`;
        }).join('')}</tbody>
      </table>
      <div class="offer-box">
        <div><div class="o-label">TẠM TÍNH · ${bags} BAO · ${offer.totalKg.toFixed(1)} KG</div><div class="o-total">${fmtMoney(offer.totalValue)}</div></div>
        <div class="o-break">Giá thực tế chốt theo giá thị trường lúc ghe cập bến và độ ẩm lúa.</div>
      </div>
      <div class="modal-note" style="border-color:#e0b08a;background:rgba(230,140,80,.16)">⏳ <b>Ghe chở lúa sẽ cập bến lúc 06:00 Ngày ${readyDay}</b> (còn khoảng <b>${Math.ceil(rem)} giây</b> game). Bạn có thể tranh thủ cày xới, sạ vụ mới; khi ghe tới bến hãy gặp thương lái (<b>B</b>) hoặc bấm nút <b>Bán lúa</b> để bán ngay.</div>
      <div class="modal-foot"><button class="btn outline" data-act="close">Đóng</button></div>`;
    openModal(_modalShell('🚢', 'Ghe Chở Lúa Thu Mua', 'Ghe chở lúa cập bến vào 06:00 sáng hôm sau để cân và thu mua các bao lúa đã đóng gói.', body));
    return;
  }
  const rows = offer.rows.map((r) => {
    const qLabel = r.avgQ >= 0.9 ? 'Xuất sắc' : r.avgQ >= 0.8 ? 'Tốt' : r.avgQ >= 0.65 ? 'Khá' : 'Thấp';
    const mLabel = r.avgM <= 0.01 ? 'Khô ráo' : r.avgM <= 0.08 ? `Hơi ẩm (-${(r.avgM * 100).toFixed(1)}%)` : `Ẩm (-${Math.round(r.avgM * 100)}%)`;
    return `<tr>
      <td><span class="lot-variety">${r.badge} ${r.name}</span><span class="lot-sub">Giá sàn ${fmtNum(r.base)} đ/kg</span></td>
      <td class="num">${r.kg.toFixed(1)} kg</td>
      <td>${qLabel} <span class="lot-sub" style="display:inline">(${Math.round(r.avgQ * 100)}%)</span></td>
      <td>${mLabel}</td>
      <td class="num">${fmtNum(r.price)} đ</td>
      <td class="num"><b>${fmtMoney(r.value)}</b></td>
    </tr>`;
  }).join('');
  const dry = offer.avgMoist < 0.08;
  const moistNote = dry
    ? `<div class="modal-note" style="border-color:#a9d29b;background:rgba(124,193,99,.14)">✅ <b>Lúa khô ráo — không bị trừ ẩm!</b> Thương lái trả giá tối ưu cho chất lượng ${Math.round(offer.avgQuality * 100)}%.</div>`
    : `<div class="modal-note" style="border-color:#e0b08a;background:rgba(230,140,80,.16)">💧 <b>Lúa còn ẩm:</b> bị trừ khoảng <b>${Math.round(offer.avgMoist * 100)}%</b> giá do chưa xả cạn nước trước khi gặt. Lần sau hãy mở cống <b>xả nước (R)</b> và đợi nước ≤ 0.20 để bán giá cao hơn!</div>`;
  const qPct = clamp((offer.avgQuality - 0.75) * 0.55, -0.1, 0.14);
  body = `${marketStrip}
    <table class="trader-table">
      <thead><tr><th>Giống lúa</th><th class="num">Sản lượng</th><th>Chất lượng</th><th>Độ ẩm</th><th class="num">Giá thu mua</th><th class="num">Thành tiền</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="offer-box">
      <div><div class="o-label">GHE THU MUA · ${bags} BAO · ${offer.totalKg.toFixed(1)} KG</div><div class="o-total">${fmtMoney(offer.totalValue)}</div></div>
      <div class="o-break">Giá sàn × thị trường <b>${mktPct >= 0 ? '+' : ''}${mktPct}%</b> × thưởng chất lượng <b>${qPct >= 0 ? '+' : ''}${(qPct * 100).toFixed(1)}%</b> × khấu trừ ẩm <b>-${(offer.avgMoist * 100).toFixed(1)}%</b></div>
    </div>
    ${moistNote}
    <div class="modal-foot">
      <button class="btn outline" data-act="close">Để sau</button>
      <button class="btn green" data-act="sell-all">💰 Bán ${bags} bao · +${fmtMoney(offer.totalValue)}</button>
    </div>`;
  openModal(_modalShell('🚢', 'Ghe Chở Lúa Thu Mua', `Ghe chở lúa đã cập bến — cân đủ ${bags} bao, trả tiền mặt ngay.`, body));
}

/* ---------------- Combine call ---------------- */
function openCombineModal() {
  const s = getStats();
  const cost = 250000;
  const conds = [
    { ok: s.seededCount > 0, label: 'Ruộng có lúa để gặt', val: `${s.seededCount} ô có lúa · TB ${s.growth.toFixed(0)}%` },
    { ok: s.seededCount > 0 && s.growth >= 95, label: 'Lúa chín đều', val: `Trung bình ${s.growth.toFixed(0)}% (cần ≥ 95%)` },
    { ok: s.water <= 0.20, label: 'Ruộng đã xả cạn nước', val: `Nước ${s.water.toFixed(2)} (cần ≤ 0.20)` },
    { ok: !state.worker && !state.combine, label: 'Không vướng công phun / máy gặt', val: state.combine ? 'Máy gặt đang làm việc' : state.worker ? `Đang có ${state.worker.def.name}` : 'Sẵn sàng' },
    { ok: canBuyOnCredit(cost), label: 'Đủ tiền (hoặc còn hạn mức tạm ứng) thuê máy gặt', val: `${fmtMoney(state.money)} / ${fmtMoney(cost)}` }
  ];
  const allOk = conds.every((c) => c.ok);
  const list = conds.map((c) => `<li class="${c.ok ? '' : 'bad'}"><span class="ck ${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '✕'}</span><span>${c.label}</span><span class="cl-val">${c.val}</span></li>`).join('');
  const body = `<ul class="check-list">${list}</ul>
    <div class="modal-note">🚜 <b>Máy gặt sẽ:</b> vào ruộng theo hàng, cắt lúa chín và đóng gói thành khối <b>10–30 bao</b> (20 kg/bao) xếp gọn trên bờ phía Đông. <b>Sáng hôm sau (06:00)</b>, <b>ghe chở lúa</b> sẽ cập bến kênh Nam thu mua — bấm <b>B</b> để bán. <b>Lưu ý:</b> nước còn > 0.20 sẽ bị trừ giá do lúa ẩm — hãy mở cống <b>xả nước (R)</b> trước. Bạn cũng có thể <b>gặt tay</b> từng ô chín bằng E (lúa cũng được đóng bao chờ ghe sáng hôm sau).</div>
    ${allOk ? '' : '<div class="modal-note" style="border-color:#e2b0a0;background:rgba(220,100,80,.12)">⏳ Còn điều kiện chưa đạt — xem danh sách phía trên nhé.</div>'}
    <div class="modal-foot">
      <button class="btn outline" data-act="close">Để sau</button>
      <button class="btn green" data-act="call-combine" ${allOk ? '' : 'disabled'}>🚜 Gọi máy gặt · ${fmtMoney(cost)}</button>
    </div>`;
  openModal(_modalShell('🚜', 'Gọi Máy Gặt Đập Liên Hợp', 'Máy gặt thuê theo vụ — cắt sạch lúa chín, xếp bao gọn gàng trên bờ.', body));
}

/* ---------------- Help ---------------- */
function openHelpModal() {
  const body = `<div class="help-grid">
    <div class="help-box"><h4>🎮 Điều khiển</h4>
      <div class="help-keys">
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / mũi tên: di chuyển &amp; lái xe</span>
        <span><kbd>E</kbd> / <kbd>Space</kbd>: tương tác chính (lên/xuống máy, bật/tắt bơm, bịt hang chuột, gặt tay)</span>
        <span><kbd>F</kbd>: lấy <b>can dầu đỏ</b> ở kho / đổ can dầu vào máy bơm</span>
        <span><kbd>1</kbd>: vác / cất bao giống</span>
        <span><kbd>Space</kbd> (giữ): sạ lúa khi đang vác giống</span>
        <span><kbd>Q</kbd>: rời máy xới / xe máy dầu</span>
        <span><kbd>R</kbd>: mở / đóng cống xả nước</span>
        <span><kbd>H</kbd>: mở bảng thuê công xịt thuốc (hoặc lại gần bảng tin)</span>
        <span><kbd>G</kbd>: mở cửa hàng giống &amp; dầu (hoặc lại gần kệ giống)</span>
        <span><kbd>B</kbd>: gặp thương lái bán lúa (hoặc lại gần sạp thương lái)</span>
        <span><kbd>C</kbd>: gọi máy gặt</span>
        <span><kbd>P</kbd>: bật / tắt <b>Auto Play</b> (tự canh tác cả vụ)</span>
        <span><kbd>T</kbd>: mở dịch vụ <b>Máy bay T70P</b> — xạ lúa, rải phân NPK, xịt thuốc</span>
        <span><kbd>Chuột trái</kbd>: tự đi tới ô / tự tương tác máy móc</span>
        <span><kbd>Cuộn chuột</kbd> / <kbd>+</kbd> <kbd>−</kbd>: thu phóng <b>0.8×–3.2×</b> (zoom gần tự bám theo nhân vật / máy đang điều khiển)</span>
        <span><kbd>Chuột phải kéo</kbd>: di chuyển camera tự do · <kbd>0</kbd> hoặc ⟲: về góc nhìn mặc định · nút 🎯: bật/tắt bám theo</span>
      </div>
    </div>
    <div class="help-box"><h4>🌾 Quy trình 5 bước</h4>
      <ul>
        <li><b>Bơm ẩm &amp; cày tơi:</b> nếu ruộng đang <b>khô</b> (nước &lt; 0.10) thì phải kéo xe máy dầu D12 ra <b>gốc ruộng</b> (mép bờ sát ruộng — bờ Tây/Nam/Bắc/Đông đều được), thả ống và nổ máy để <b>bơm nước vào ruộng trước</b> — đất khô không xới được. Sau đó lại gần máy xới tay ở sân kho, nhấn <b>E</b> lên máy, lái qua ruộng tới khi cày &gt; 80%. Khi đã cày xong, xuống máy (<b>Q</b>/<b>E</b>) — chiếc máy xới sẽ <b>tự chạy về kho</b> đậu gọn bên cạnh nhà kho.</li>
        <li><b>Sạ lúa &amp; chờ nảy mầm:</b> xuống máy (<b>Q</b>), nhấn <b>1</b> vác bao giống, đứng trên ruộng đã cày và <b>giữ Space</b> để rải giống (hoặc thuê T70P xạ lúa). Mật độ chuẩn 55–88%. <b>Sau khi sạ, hạt nằm trong bùn đủ 2 ngày (2 × 45 giây) mới nảy mầm xanh</b> — trong 2 ngày đó ruộng chỉ là bùn, chưa có mầm xanh.</li>
        <li><b>Bơm nước:</b> lại gần xe máy dầu D12, nhấn <b>E</b> kéo xe ra <b>ngay gốc ruộng</b> (mép bờ sát ruộng). Giữ thăng bằng khi qua bờ hẹp, nhấn <b>E</b> thả ống xả xanh rồi nhấn <b>E</b> nổ máy — nước sẽ phun thành dòng cầu vồng ào ạt xuống ruộng ngay tại gốc ruộng.</li>
        <li><b>Trị sâu bệnh:</b> khi trời âm u, rầy nâu bùng phát — mở <b>Thuê công (H)</b>, chọn Chú Tư / Anh Ba / Drone.</li>
        <li><b>Thu hoạch &amp; bán:</b> khi lúa chín ≥ 95%, tắt máy bơm, mở <b>xả nước (R)</b> tới khi nước ≤ 0.20, gọi <b>máy gặt (C)</b> hoặc gặt tay (<b>E</b>). Lúa được đóng bao 10–30 bao; sáng hôm sau ghe cập bến, bấm <b>B</b> để bán — <b>công đoàn 5 người</b> sẽ vác từng bao từ bờ xuống ghe, mỗi bao xuống ghe cộng tiền ngay. Sau khi cắt, nếu bỏ hoang ruộng thì <b>cỏ mọc phủ dần trong 3 ngày</b> (cày tơi sẽ dọn sạch).</li>
      </ul>
    </div>
    <div class="help-box"><h4>💧 Quy tắc nước theo giai đoạn</h4>
      <ul>
        <li><b>Mới sạ → Mạ non (0–15%):</b> cần bùn ẩm <b>0.10–0.25</b>. Ngập quá 0.35 sẽ làm úng mầm!</li>
        <li><b>Đẻ nhánh → Làm đòng (15–85%):</b> giữ nước <b>0.40–0.70</b>. Thiếu nước lúa còi, sâu bệnh dễ tấn công.</li>
        <li><b>Trổ bông → Chín (85–100%):</b> phải <b>xả cạn ≤ 0.20</b> để ruộng khô, gặt dễ và không bị trừ giá ẩm.</li>
        <li>Mưa rào tự dâng nước; nắng làm bốc hơi nhanh; hang chuột làm rỉ nước — nhớ bịt bờ!</li>
      </ul>
    </div>
    <div class="help-box"><h4>🐛 Sâu bệnh, sự cố &amp; kinh tế</h4>
      <ul>
        <li><b>Sâu bệnh</b> lây lan sang ô kề nếu không xử lý. Chú Tư rẻ nhưng bỏ sót ~15% ô sát bờ; Anh Ba kỹ 98%; <b>Máy bay T70P</b> phủ 100% trong 10 giây (mở khóa sau vụ đầu).</li>
        <li><b>Máy bay T70P (phím T):</b> đa năng 3 dịch vụ — <b>xạ lúa</b> nhanh (400k + 300 đơn vị giống đang chọn, gieo đều 68–84% trong 10 giây), <b>rải phân NPK</b> (350k, +22% sinh trưởng &amp; +15% năng suất) và <b>xịt thuốc</b> (600k).</li>
        <li><b>Thuyền máy &amp; tài xế T70P:</b> mỗi lần thuê, một <b>thuyền máy</b> chở T70P từ cuối kênh Nam tới bến; một <b>tài xế cầm remote</b> đi ra bờ Nam đứng điều khiển suốt lúc máy bay làm việc. Thỉnh thoảng T70P <b>va phải tán cây gãy 1 cánh quạt</b> (xác suất ~30%/lượt): bay chậm hơn (14 giây), phủ sót ~14% ô và mất phí thay cánh 150.000 ₫. Xong việc máy bay hạ cánh xuống thuyền, thuyền chở về.</li>
        <li><b>Máy xới về kho:</b> chiếc máy xới đầu game sau khi cày xong sẽ <b>tự lái về kho</b> (bến đỗ cạnh nhà kho ở sân vườn) theo đường BFS, có khói xả, bánh quay, tiêu hao dầu và nhãn nổi “Tự chạy về kho”. Nếu còn ô đất trống chưa cày tới 80% thì máy vẫn đứng chờ tại ruộng; hết dầu giữa đường máy dừng lại và cần tiếp dầu.</li>
        <li><b>2 máy xới song song:</b> khi có <b>hơn 10.000.000 ₫</b>, bấm nút <b>🚜 2 máy xới song song</b> ở bảng ruộng (phí nâng cấp 10.000.000 ₫). Mỗi khi bạn lái máy xới chính trên ruộng, máy xới thứ 2 (màu xanh) tự động cày song song ở làn đối diện; khi bạn rời ruộng, máy xanh cũng tự về đậu ở sân kho.</li>
        <li><b>Mở rộng ruộng mới (“mẫu ruộng mới”):</b> khi tiền mặt <b>vượt 20.000.000 ₫</b>, bấm nút <b>🏞️ Mở rộng ruộng mới</b> ở bảng ruộng để thuê thêm 1 mẫu ruộng <b>14×14 ô (21 m × 21 m = 196 ô) — bằng đúng kích thước ruộng chính</b> ở vùng đất trống phía đông làng. Mỗi mốc <b>+10.000.000 ₫</b> tiếp theo (30 triệu, 40 triệu, 50 triệu, 60 triệu, 70 triệu) thuê thêm được 1 mẫu — tối đa 6 mẫu. Mỗi lần mở rộng phải thuê đất <b>2.500.000 ₫</b> <b>và thuê thêm 1 công canh tác riêng</b> (Bác Ba, Chú Tư, Cô Sáu, Anh Bảy, Chị Hai, Bác Tám — <b>1.500.000 ₫</b>/người, tổng 4.000.000 ₫/mẫu): người đó xuất hiện đi vòng bờ mẫu ruộng của mình, tự gieo, chăm, thu hoạch <b>song song</b> với ruộng chính và các mẫu khác (có nhãn nổi theo dõi). Lúa thu được nhập kho chờ <b>ghe chở lúa</b> thu mua chung với ruộng chính (không chặn Auto Play). Auto Play cũng tự thuê mẫu mới + công canh tác khi đủ điều kiện.</li>
        <li><b>Đi thăm mẫu ruộng mới mỗi 2 ngày:</b> bạn đi bộ ra vùng ruộng mở rộng phía đông làng (vượt qua làng, hoặc click để tự đi tới) và <b>ghé thăm từng mẫu đã thuê ít nhất 1 lần trong mỗi 2 ngày game (90 giây)</b> — đứng trên bờ/trong ruộng hoặc cạnh công canh tác rồi nhấn <b>E</b> “Thăm ruộng &amp; động viên”. Mỗi lần thăm, công canh tác phấn khởi (lúa lớn nhanh <b>+10%</b> trong 20 giây) và đồng hồ 2 ngày được tính lại; nhãn nổi trên ruộng hiện <b>⏳ thời gian còn lại tới hạn ghé thăm</b>. Quá 2 ngày không ghé, công canh tác đứng chờ (cúi đầu, ngừng cuốc) và <b>lúa ngừng lớn</b> tới khi bạn tới thăm. Auto Play cũng tự đi thăm các mẫu gần tới hạn/trễ hạn.</li>
        <li><b>Xe kéo lúa:</b> trong lúc máy gặt làm việc, một <b>xe kéo lúa</b> (máy kéo nhỏ + rơ-moóc) chạy theo máy gặt trong ruộng, nhận bao (tối đa 6 bao/chuyến), chở ra <b>bờ Đông</b> chất dần lên khối bao rồi quay lại nhận tiếp — khối bao chỉ to lên khi xe kéo chất xuống. Gặt xong xe chở nốt mẻ cuối rồi rời đi.</li>
        <li><b>Đóng bao, công đoàn bốc vác &amp; ghe chở lúa:</b> gặt xong, lúa được đóng thành khối <b>10–30 bao</b> hình trụ (vàng/trắng, 20 kg/bao) trên bờ Đông. <b>Sáng hôm sau (06:00)</b> ghe chở lúa cập bến kênh Nam; khi bán, <b>5 người công đoàn cùng chủ ruộng (6 người)</b> cùng vác từng bao từ bờ Đông men theo bờ Nam xuống cầu ván lên ghe — <b>mỗi bao xuống ghe được cộng tiền ngay</b>. Trong lúc vác lúa, chủ ruộng tạm khoá điều khiển (không xới/sạ/gặt được) và việc bán lúa với làm vụ mới là <b>tuần tự</b> (Auto Play cũng chờ bán xong mới làm vụ mới).</li>
        <li><b>Đất khô không xới được:</b> mỗi ô cần nước ≥ 0.10 mới cày tơi được; ruộng khô phải bơm nước vào trước (Auto Play tự kéo máy dầu ra gốc ruộng bơm ẩm tới ~0.33 trước khi xới, khô giữa chừng thì bơm tiếp).</li>
        <li><b>Cỏ mọc sau thu hoạch:</b> sau khi cắt lúa, cỏ non mọc dần trên gốc rạ và phủ kín ruộng sau <b>3 ngày</b> (135 giây); cày tơi hoặc gieo lúa sẽ dọn sạch cỏ.</li>
        <li><b>Mùa vụ 85 ngày:</b> một vụ lúa kéo dài ≈ <b>85 ngày tuổi lúa</b>: 2 ngày đầu sau khi sạ là giai đoạn ủ mầm trong bùn (chưa có mầm xanh), sau đó sinh trưởng 0 → 100% tương ứng tuổi lúa 2 → 85 ngày. Nhịp sinh trưởng đã được kéo dài để vụ mùa thong thả (~4–4,5 ngày game từ sạ đến chín).</li>
        <li><b>Sông dài, ghe xuồng &amp; kịch bản nướng cá lóc nhậu (BẮT BUỘC):</b> sông Tây – Nam chạy dài tận mép màn hình. Thỉnh thoảng <b>ghe xuồng</b> chạy qua; khi ghé bờ, bác Tư mời <b>nướng cá lóc nhậu</b> — <b>việc nhậu là bắt buộc</b>, ghe đậu chờ ngoài bờ đến khi bạn ra (không bỏ qua được). Lại gần bờ nhấn <b>E</b> (hoặc bấm gợi ý 🔥) để ngồi bên <b>đống củi lửa</b> (lửa cháy, khói bốc lên nghi ngút) <b>nướng cá lóc</b> cùng bác Tư trong ~12 giây. <b>Sau mỗi lần nhậu, chủ ruộng phải về nhà nằm nghỉ dưỡng sức đủ 1 ngày game (45 giây)</b> — nằm chiếu, đội nón lá che mặt, không đi lại/làm ruộng được; nghỉ xong mới tỉnh dậy ra ruộng làm tiếp và nhận buff <b>Tinh thần phấn chấn: lúa sinh trưởng +12% trong 75 giây</b>. Khoảng 1 ngày sau khi tỉnh mới có ghe mời nhậu tiếp. Auto Play cũng tự ra bờ nhậu rồi về nhà nghỉ đủ 1 ngày mới làm tiếp.</li>
        <li><b>Camera tới ruộng mở rộng:</b> ngay <b>bên dưới thanh công cụ zoom</b> (góc dưới-phải) có nút <b>🏞️ Ruộng mở rộng</b> — bấm để chọn 1 mẫu ruộng đã thuê và camera bay tới tận mẫu ruộng đó (hoặc chọn “Về ruộng chính”).</li>
        <li><b>Cống xả &amp; sạt lở:</b> mỗi lần mở cống xả nước (<b>R</b>), dòng nước xoáy làm <b>sạt mất 1 ô ruộng</b> sát bờ (tối đa 6 ô — ô đó thành cửa cống, không cày/sạ được nữa) và có <b>dòng nước chảy qua bờ ra sông</b> kèm bọt nước. Càng mở cống nhiều, ruộng càng mất mép.</li>
        <li><b>Trẻ con tắm sông:</b> vào <b>buổi chiều (14:00–17:30)</b> hằng ngày, mấy đứa nhỏ trong xóm ra tắm ở sông phía Tây, bơi lội &amp; té nước.</li>
        <li><b>Thời tiết bất thường — hạn hán &amp; bão lớn:</b> khi ruộng đã sạ, cứ vài chục giây lại có thể xuất hiện <b>🏜️ Hạn hán</b> (30 giây: nước ruộng bốc hơi rất nhanh 0.017/s, phải bơm nhiều hơn — máy bơm tốn dầu ×1.5 và <b>tốn thêm phí bơm nước 6.000 ₫/giây</b> khi chạy; lúa thiếu nước bị thất thoát) hoặc <b>🌪️ Bão lớn</b> (30 giây: mưa tầm tã 0.046/s dễ gây ngập úng, gió giật mạnh làm lúa đổ/rụng hạt, bơm nước tốn thêm 3.500 ₫/giây; nhớ mở cống <b>xả nước R</b>). Cả hai đều làm lúa <b>thất thoát</b> (chỉ số lossPct từng ô, tối đa 60%) nên <b>thu hoạch được ít lúa &amp; ít tiền hơn</b>; hết đợt có thông báo tổng kết thiệt hại (phí bơm thêm + % thất thoát).</li>
        <li><b>Năm mùa vụ &amp; thiên tai bất thường — thất mùa, reset vụ, âm quỹ:</b> mỗi vụ lúa chính là một <b>Năm</b> (HUD hiện “Năm X · Ngày …”). Bước sang năm mới, có xác suất <b>38%</b> năm đó là <b>năm thiên tai bất thường</b> (không bao giờ có 2 năm thiên tai liên tiếp — năm ngay sau năm thất mùa luôn là năm hồi phục): khi lúa lớn ≥ 30% sẽ có <b>dự báo trước 14 giây</b> (“DỰ BÁO THIÊN TAI BẤT THƯỜNG — Năm X: Lũ bất thường / Hạn hán bất thường / Bão bất thường sắp ập tới!”). Hết giờ cảnh báo, thiên tai ập xuống: <b>mất trắng vụ lúa</b> (toàn bộ lúa đang trồng, lúa đã đóng bao, lúa mẫu ruộng mở rộng đều bị xoá; ruộng reset về đất hoang phải cày xới gieo sạ lại), <b>trừ chi phí khắc phục</b> (Lũ 4.000.000 ₫ + 600k/mẫu, Hạn 3.400.000 ₫ + 500k/mẫu, Bão 3.600.000 ₫ + 550k/mẫu ruộng mở rộng đang thuê) — <b>quỹ có thể bị âm (nợ)</b> — và <b>reset vụ: bắt đầu Năm mới</b> kèm <b>bảng tổng kết thiệt hại</b> (không chặn game). Khi quỹ âm, HUD hiện “· NỢ” màu đỏ; giống, dầu diesel, phí máy gặt và công xịt thuốc rẻ được <b>mua tạm ứng (ghi nợ)</b> tới hạn mức <b>30.000.000 ₫</b>, tự trả khi bán lúa; các khoản nâng cấp/thuê đất/dịch vụ T70P vẫn cần tiền mặt. Trong lúc thiên tai bất thường: Lũ → nước dâng cao hơn nóc nhà ~1,4 m (ngủ trên ghe vỏ lãi lâu hơn, 46 giây); Bão → siêu bão 36 giây; Hạn → khô hạn lịch sử 36 giây.</li>
        <li><b>Mùa lũ miền Tây:</b> định kỳ nước lũ dâng <b>ngập khỏi nóc nhà</b> (cao hơn nóc nhà hiện tại 0.45 m, có màn nước lũ ngầu nâu, lục bình &amp; cành cây trôi, mưa giông sấm chớp) — chủ ruộng <b>phải ngủ trên ghe vỏ lãi</b> (thuyền composite nhỏ có mái che, đèn lồng, nón lá đậy mặt, chữ <b>Z z z</b> bay lên) suốt ~44 giây tới khi nước rút; lúa ngập sâu bị ngừng lớn &amp; thất thoát. Nước rút rồi nhớ xả bớt nước ruộng trước khi làm tiếp.</li>
        <li><b>Nhà ở:</b> khởi đầu là <b>Nhà lá</b>; sau mỗi mùa thu hoạch bán lúa, nhà tự nâng cấp: Nhà gỗ mái ngói → Nhà ngói khang trang → Biệt thự 2 tầng.</li>
        <li><b>Hang chuột:</b> bờ bị rò nước — chạy tới nhấn <b>E</b> để bịt.</li>
        <li><b>Hết dầu máy bơm:</b> lại gần can dầu đỏ ở kho nhấn <b>F</b> để lấy, mang tới máy bơm nhấn <b>F</b> để đổ vào bình. (Phím <b>E</b> chỉ dùng cho tương tác chính, <b>G</b> mở cửa hàng vật tư.)</li>
        <li><b>Lật xe xuống kênh:</b> mất 200.000 ₫ phí vớt và 30 giây phục hồi — giữ cân bằng!</li>
        <li><b>Giống:</b> OM18 dễ chăm; Đài Thơm 8 năng suất cao nhưng kỵ nước; ST25 giá cao nhưng dễ bị sâu bệnh.</li>
      </ul>
    </div>
  </div>
  <div class="modal-note" style="margin-top:12px">🤖 <b>Auto Play (phím P):</b> bật chế độ tự động canh tác — máy tự cày, sạ, kéo máy dầu bơm nước, thuê công/drone, bịt hang chuột, xả nước, gặt và bán lúa, lặp lại vụ mới liên tục. Bạn có thể bật/tắt bất cứ lúc nào.</div>
  <div class="modal-note">💾 <b>Lưu / Load game:</b> tiến trình được <b>tự động lưu mỗi 8 giây</b> (và khi đóng tab) vào trình duyệt; bấm nút 💾 trên thanh trên để lưu ngay. Bấm <b>⬇️ Xuất file lưu</b> để tải file <b>.json</b>; bấm <b>📂 Mở file lưu (.json)</b> (hoặc nút 📂 cạnh 💾 trên thanh trên, hay nút ở màn hình đầu) để <b>nạp lại file .json</b> ngay lập tức — dùng khi localStorage bị xoá, chơi trên máy khác hoặc muốn quay lại bản lưu cũ. Khi đang gặt/máy gặt chạy dở thì tiến trình vẫn được lưu an toàn (lúa đã cắt vẫn còn trong kho).</div>
  <div class="modal-foot">
    <button class="btn outline" data-act="save-game">💾 Lưu game ngay</button>
    <button class="btn outline" data-act="export-save">⬇️ Xuất file lưu</button>
    <button class="btn outline" data-act="import-save">📂 Mở file lưu (.json)</button>
    <button class="btn outline" data-act="restart">🗑️ Xoá bản lưu &amp; chơi lại</button>
    <button class="btn primary" data-act="close">Tiếp tục canh tác</button>
  </div>`;
  openModal(_modalShell('📖', 'Hướng Dẫn Canh Tác', 'Mọi thứ bạn cần để làm chủ một vụ lúa miền Tây — từ cày xới tới bán lúa.', body));
}

/* ============================================================
   MODAL DELEGATED CLICKS
   ============================================================ */
function bindModalEvents() {
  dom.modalRoot.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act, arg = btn.dataset.arg;
    sound.playClick();
    switch (act) {
      case 'close': closeModal(); break;
      case 'hire': hireWorker(arg); break;
      case 'buy-seed': buySeed(arg); break;
      case 'select-variety': selectVariety(arg); break;
      case 'buy-fuel': buyFuel(); break;
      case 'sell-all': sellAllLots(); break;
      case 'call-combine': callCombine(); break;
      case 'restart': if (typeof deleteSave === 'function') deleteSave(); closeModal(); setTimeout(() => location.reload(), 120); break;
      case 'save-game': closeModal(); if (typeof saveGame === 'function') saveGame(false); break;
      case 'export-save': closeModal(); if (typeof exportSaveFile === 'function') exportSaveFile(); break;
      case 'import-save': closeModal(); if (typeof triggerImportSaveJson === 'function') triggerImportSaveJson(); break;
      case 'continue-game': closeModal(); if (typeof continueGame === 'function') continueGame(); break;
      case 'open-drone': openDroneModal(); break;
      case 'open-shop': openShopModal(); break;
      case 'drone-sow': confirmDroneService('sow'); break;
      case 'drone-fert': confirmDroneService('fert'); break;
      case 'drone-spray': confirmDroneService('spray'); break;
      case 'buy-tiller2': buyTiller2(); break;
      case 'rent-plot': rentNextPlot(); break;
    }
  });
  dom.modalRoot.addEventListener('pointerdown', (e) => {
    if (e.target === dom.modalRoot) closeModal();
  });
}

/* ============================================================
   CURSOR HINT
   ============================================================ */
function updateCursorHint(html, x, y) {
  const el = dom.cursorHint;
  if (!html) { el.style.display = 'none'; el.__lastHTML = ''; return; }
  if (el.__lastHTML !== html) { el.innerHTML = html; el.__lastHTML = html; }
  el.style.display = 'block';
  el.style.left = Math.min(x, window.innerWidth - 320) + 'px';
  el.style.top = Math.min(y, window.innerHeight - 92) + 'px';
}
function hideCursorHint() {
  if (!dom.cursorHint) return;
  dom.cursorHint.style.display = 'none';
  dom.cursorHint.__lastHTML = '';
}

/* ============================================================
   TUTORIAL CHECKLIST UI
   ============================================================ */
function updateTutorialUI(stats) {
  const keys = ['s1', 's2', 's3', 's4', 's5'];
  let count = 0, currentSet = false;
  let lotKg = 0;
  for (const lot of state.lots) lotKg += lot.kg;
  let s5Detail;
  if (state.tut.s5) s5Detail = 'Đã bán lúa khô ráo thành công';
  else if (lotKg > 0.05) {
    const bags = bagsForKg(lotKg);
    if (state.sale && state.sale.active) s5Detail = `Có ${bags} bao (${lotKg.toFixed(1)} kg) — chủ ruộng & công đoàn đang bốc ${state.sale.delivered}/${state.sale.totalBags} bao xuống ghe`;
    else if (state.riceBoat && state.riceBoat.phase === 'docked') s5Detail = `Có ${bags} bao (${lotKg.toFixed(1)} kg) — ghe đã tới bến, gặp thương lái (B) để bán`;
    else s5Detail = `Có ${bags} bao (${lotKg.toFixed(1)} kg) — chờ ghe chở lúa sáng hôm sau (06:00)`;
  } else if (stats.seededCount === 0) s5Detail = 'Ruộng trống — bắt đầu vụ mới hoặc bán lúa còn trong kho';
  else if (stats.sproutedCount === 0 && stats.sproutingCount > 0) s5Detail = `Đã gieo — chờ nảy mầm ${(stats.sproutFrac * SPROUT_DAYS).toFixed(1)}/${SPROUT_DAYS} ngày`;
  else if (stats.growth >= 95) s5Detail = stats.water > 0.2 ? `Xả bớt nước (còn ${Math.round(stats.water * 100)}% > 20%)` : 'Sẵn sàng — gọi máy gặt (C) hoặc gặt tay (E)';
  else s5Detail = `Lúa ${riceAgeDays(stats.growth)}/${CROP_DAYS} ngày · ${Math.round(stats.growth)}% · Nước ${Math.round(stats.water * 100)}%`;
  const details = [
    state.tut.s1 ? 'Đã cày tơi > 80% ruộng' : `Đã cày ${Math.round(stats.tilled * 100)}% (cần > 80%)`,
    state.tut.s2 ? 'Đã sạ đều khắp ruộng' : `Mật độ trung bình ${Math.round(stats.seeded * 100)}% (cần ≥ 55%)`,
    state.tut.s3 ? 'Máy D12 đã bơm nước vào ruộng' : (state.pumpedSeconds > 0 || pump.deployed ? `Đã bơm ${state.pumpedSeconds.toFixed(0)}s · Nước ${Math.round(stats.water * 100)}%` : `Kéo xe ra gốc ruộng (mép bờ sát ruộng) · Nước ${Math.round(stats.water * 100)}%`),
    state.tut.s4 ? 'Sâu bệnh đã được dứt điểm' : (state.worker ? `${state.worker.def.name} đang phun thuốc...` : state.hadOutbreak ? `Còn ${stats.infected} ô sâu bệnh — thuê công (H)` : 'Chưa có sâu bệnh — chờ trời âm u...'),
    s5Detail
  ];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], done = !!state.tut[k];
    if (done) count++;
    const isCurrent = !done && !currentSet;
    if (isCurrent) currentSet = true;
    const item = dom.tutItems[i];
    if (!item) continue;
    item.classList.toggle('done', done);
    item.classList.toggle('current', isCurrent);
    setText(document.getElementById('tut-detail-' + (i + 1)), details[i]);
  }
  setText(dom.tutCount, `${count}/5`);
  dom.tutComplete.classList.toggle('hidden', !(state.tut.s1 && state.tut.s2 && state.tut.s3 && state.tut.s4 && state.tut.s5));
}

/* ============================================================
   CONTEXT PROMPTS & CONTROLS LINE
   ============================================================ */
function updateContextUI(force = false) {
  const s = getStats();
  // Auto Play status replaces manual prompts while active.
  // Built ONCE and updated in place (textContent only) — no innerHTML rebuild, no re-animation, fixed width → zero jitter.
  if (state.auto && state.auto.on) {
    ui.promptContexts = null;
    let statusEl = dom.contextList.querySelector('.auto-status');
    if (!statusEl) {
      dom.contextCard.classList.remove('empty');
      dom.contextList.innerHTML = `<span class="prompt primary auto-prompt"><kbd>AUTO</kbd><span class="p-ico">🤖</span><span class="auto-status"></span></span><span class="prompt auto-off-hint"><kbd>P</kbd>Tắt Auto Play</span>`;
      statusEl = dom.contextList.querySelector('.auto-status');
      setHTML(dom.controlsLine, `<b>Auto Play</b> đang tự canh tác: cày xới → sạ lúa (T70P) → bơm nước → rải phân &amp; trị sâu bệnh → gặt &amp; bán lúa. Nhấn <b>P</b> để tắt và tự điều khiển.`);
      dom.controlsLine.style.display = '';
    }
    setText(statusEl, state.auto.status);
    ui.lastContextKey = 'auto';
    return;
  }
  if (ui.lastContextKey === 'auto') {
    // Leaving Auto Play: drop the auto bar so manual prompts rebuild cleanly
    ui.lastContextKey = '';
    dom.contextList.innerHTML = ''; dom.contextList.__lastHTML = '';
    dom.controlsLine.innerHTML = ''; dom.controlsLine.__lastHTML = '';
  }
  const resting = !!(state.rest && state.rest.active);
  const flooded = !!(state.flood && state.flood.active);
  let prompts = [], controls = '', keyParts = [player.mode, player.hopper ? 1 : 0, pump.deployed ? 1 : 0, pump.engineOn ? 1 : 0, state.diesel < 1 ? 1 : 0, pump.fuel <= 0.06 ? 1 : 0, state.leaks.length];
  if (flooded) {
    ui.promptContexts = null;
    const left = Math.max(0, Math.ceil(state.flood.duration - state.flood.t));
    const abFlood = !!(state.flood && state.flood.abnormal);
    prompts.push(`<span class="prompt primary"><span class="p-ico">🌊</span>${abFlood ? 'Lũ bất thường — nước ngập vượt nóc nhà!' : 'Mùa lũ miền Tây — nước ngập khỏi nóc nhà!'}</span>`);
    prompts.push(`<span class="prompt"><span class="p-ico">😴</span>Chủ ruộng ngủ trên <b>ghe vỏ lãi</b> chờ nước rút — còn <b>${left}s</b></span>`);
    controls = `<b>Mùa lũ miền Tây:</b> nước sông dâng ngập khỏi nóc nhà — chủ ruộng phải ngủ trên <b>ghe vỏ lãi</b> tới khi nước rút (còn <b>${left} giây</b>). Lúa ngập sâu bị thất thoát; sau khi nước rút nhớ <b>xả nước (R)</b> trước khi làm ruộng tiếp.`;
    keyParts.push('flood', left);
  } else if (resting) {
    ui.promptContexts = null;
    const left = Math.max(0, Math.ceil(REST.duration - state.rest.t));
    prompts.push(`<span class="prompt primary"><span class="p-ico">😴</span>Nằm nghỉ dưỡng sức ở nhà — còn <b>${left}s</b></span>`);
    prompts.push(`<span class="prompt"><span class="p-ico">💤</span>Nhậu xong phải nghỉ đủ 1 ngày mới ra ruộng làm được</span>`);
    controls = `<b>Nghỉ dưỡng sức</b> sau trận nhậu: nằm nghỉ đủ <b>1 ngày (${REST.duration} giây)</b> ở nhà rồi mới ra ruộng làm tiếp. Trong lúc nghỉ có thể xem camera / đổi tốc độ.`;
    keyParts.push('rest', left);
  } else if (player.mode === 'foot') {
    const ctx = getInteractionsNear(player.x, player.z, 1.0).filter((c) => !c.disabled)
      .sort((a, b) => Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z));
    const shown = ctx.slice(0, 4);
    ui.promptContexts = shown;
    if (state.worker && state.worker.kind === 'drone') {
      const dw = state.worker;
      const dpct = dw.phase === 'boat' ? 0 : dw.phase === 'in' ? 0.04 : dw.phase === 'spray' ? 0.05 + 0.9 * clamp01(dw.sprayT / dw.duration) : 0.97;
      const phaseTxt = dw.phase === 'boat' ? 'thuyền máy đang chở tới' : (dw.labelTitle || dw.def.name);
      prompts.push(`<span class="prompt primary"><kbd>T70P</kbd><span class="p-ico">${dw.wingBroken >= 0 ? '🛠️' : '🚁'}</span>${phaseTxt} (${Math.round(dpct * 100)}%)${dw.wingBroken >= 0 ? ' · gãy cánh' : ''}</span>`);
      keyParts.push('dronejob', dw.mode, dw.phase, Math.round(dpct * 20), dw.wingBroken >= 0 ? 1 : 0);
    }
    if (player.hopper) prompts.push(`<span class="prompt primary"><kbd>Space</kbd><span class="p-ico">🌱</span>Giữ để sạ lúa</span>`);
    shown.forEach((c, i) => {
      const isPrimary = prompts.length === 0;
      prompts.push(`<button type="button" class="prompt prompt-btn key-${c.key}${isPrimary ? ' primary' : ''}" data-ctx="${i}" title="Bấm để thực hiện: ${c.label}"><kbd>${c.key}</kbd><span class="p-ico">${c.ico}</span>${c.label}</button>`);
      keyParts.push(c.id, c.key, c.label);
    });
    controls = `<b>WASD</b> di chuyển<span class="sep">·</span><b>E</b> tương tác<span class="sep">·</span><b>F</b> can dầu<span class="sep">·</span><b>G</b> vật tư<span class="sep">·</span><b>H</b> thuê công<span class="sep">·</span><b>B</b> bán lúa<span class="sep">·</span><b>1</b> vác giống<span class="sep">·</span><b>Space</b> sạ<span class="sep">·</span><b>Click</b> tự đi`;
  } else if (player.mode === 'tiller') {
    ui.promptContexts = null;
    prompts.push(`<span class="prompt primary"><kbd>WASD</kbd><span class="p-ico">🚜</span>Lái máy xới cày đất</span>`);
    prompts.push(`<span class="prompt"><kbd>E</kbd>/<kbd>Q</kbd>Xuống máy</span>`);
    if (state.diesel <= 0.01) prompts.push(`<span class="prompt" style="border-color:#ff7a66;color:#ffd0c6"><span class="p-ico">⛽</span>Hết dầu — mua thêm ở Cửa hàng (G)</span>`);
    controls = `<b>WASD</b> lái máy xới<span class="sep">·</span><b>E/Q</b> xuống máy<span class="sep">·</span><b>Click</b> lái tới ô<span class="sep">·</span>Mỗi ô cày tơi cần đi qua khi máy đang chạy`;
  } else {
    ui.promptContexts = null;
    if (pump.deployed) {
      prompts.push(`<span class="prompt primary"><kbd>E</kbd><span class="p-ico">${pump.engineOn ? '⏹️' : '▶️'}</span>${pump.engineOn ? 'Tắt máy bơm D12' : 'Nổ máy bơm D12'}</span>`);
      prompts.push(`<span class="prompt"><kbd>Q</kbd>Rời xe</span>`);
      if (pump.fuel <= 0.06) prompts.push(`<span class="prompt" style="border-color:#ff7a66;color:#ffd0c6"><span class="p-ico">🛢️</span>Hết dầu — xuống xe (Q), lấy can đỏ ở kho (<b>F</b>) mang ra đổ (<b>F</b>)</span>`);
      controls = `<b>E</b> bật/tắt máy bơm<span class="sep">·</span><b>Q</b> rời xe<span class="sep">·</span><b>R</b> xả nước ruộng<span class="sep">·</span>Máy bơm tiêu tốn ${(0.4).toFixed(1)}L dầu/giây`;
    } else {
      const canDep = canDeployPump();
      if (canDep) prompts.push(`<span class="prompt primary"><kbd>E</kbd><span class="p-ico">💧</span>Dựng ống xả xanh ngay gốc ruộng &amp; thả ống hút</span>`);
      prompts.push(`<span class="prompt ${canDep ? '' : 'primary'}"><kbd>${canDep ? 'Q' : 'E'}</kbd><span class="p-ico">🚶</span>${canDep ? 'Rời xe' : 'Rời xe (chưa tới gốc ruộng)'}</span>`);
      controls = `<b>WASD</b> kéo xe máy dầu<span class="sep">·</span><b>E</b> thả ống / rời xe<span class="sep">·</span><b>Q</b> rời xe<span class="sep">·</span>Đưa xe ra <b>ngay gốc ruộng</b> (mép bờ sát ruộng — bờ Tây/Nam/Bắc/Đông) rồi thả ống xả xanh`;
    }
    keyParts.push('pump', pump.deployed ? 1 : 0, pump.engineOn ? 1 : 0, pump.fuel <= 0.06 ? 1 : 0, canDeployPump() ? 1 : 0);
  }
  const key = keyParts.join('|');
  if (!force && key === ui.lastContextKey) return;
  ui.lastContextKey = key;
  dom.contextCard.classList.toggle('empty', prompts.length === 0);
  setHTML(dom.contextList, prompts.join(''));
  setHTML(dom.controlsLine, controls);
  dom.controlsLine.style.display = controls ? '' : 'none';
}

/* ============================================================
   FLOATING 3D WORLD LABELS
   ============================================================ */
const _labelAcc = { tiller: 0, pump: 0, combine: 0, worker: 0, pest: 0, jerry: 0, home: 0 };
function updateLabels(realDt) {
  const L = world.labels;
  if (!L || !L.tiller) return;
  // Keep world labels readable at any viewport size / zoom
  const zf = (typeof labelScaleFactor === 'function') ? labelScaleFactor() : 1;
  for (const key of ['tiller', 'pump', 'combine', 'worker', 'balance', 'pest', 'jerry', 'home', 'passBoat', 'rest', 'flood', 'harvestCart']) {
    if (L[key]) L[key].setZoomScale(zf);
  }
  if (L.plots) for (const lp of L.plots) if (lp) lp.setZoomScale(zf);
  for (const leak of state.leaks) if (leak.label) leak.label.setZoomScale(zf);
  // --- Tiller label (small pill floating above the machine, clear of the handles/wheels)
  // Also shown while the empty tiller is driving itself back to the shed (kho) after tilling is done.
  if (player.mode === 'tiller' || tiller.returning) {
    L.tiller.setVisible(true);
    L.tiller.setPos(tiller.x, tiller.y + 2.42, tiller.z);
    _labelAcc.tiller += realDt;
    if (_labelAcc.tiller > 0.1) {
      _labelAcc.tiller = 0;
      if (player.mode !== 'tiller' && tiller.returning) {
        drawBarLabel(L.tiller, { icon: '🚜', title: 'Máy xới', sub: 'Tự chạy về kho', value: clamp01(state.diesel / 100), color: '#f2a13c' });
      } else {
        drawBarLabel(L.tiller, { icon: '🚜', title: 'Máy xới', sub: `Dầu ${state.diesel.toFixed(0)}L`, value: clamp01(state.diesel / 100), color: '#f2a13c', warn: state.diesel < 10 });
      }
    }
  } else {
    L.tiller.setVisible(false);
    _labelAcc.tiller = 0.1;
  }

  // --- Pump / Balance / Recovery
  if (pump.tipped) {
    L.balance.setVisible(false); L.jerry.setVisible(false);
    L.pump.setVisible(true);
    L.pump.setPos(pump.x, pump.y + 2.62, pump.z);
    _labelAcc.pump += realDt;
    if (_labelAcc.pump > 0.12) {
      _labelAcc.pump = 0;
      drawWarnLabel(L.pump, { icon: '🛠️', title: `Phục hồi ${Math.max(0, Math.ceil(pump.tipTimer))}s`, sub: 'Xe gặp nạn dưới kênh', color: '#ffb347', fill: 'rgba(48,30,12,.95)' });
    }
  } else if (player.mode === 'pump' && !pump.deployed) {
    L.pump.setVisible(false);
    L.jerry.setVisible(false);
    L.balance.setVisible(true);
    L.balance.setPos(pump.x, pump.y + 2.95, pump.z);
    drawBalanceLabel(L.balance, pump.balance);
    _labelAcc.pump = 0.1;
  } else if (pump.deployed) {
    L.balance.setVisible(false);
    L.pump.setVisible(true);
    L.pump.setPos(pump.x, pump.y + 2.68, pump.z);
    _labelAcc.pump += realDt;
    if (_labelAcc.pump > 0.1) {
      _labelAcc.pump = 0;
      if (pump.engineOn) {
        drawBarLabel(L.pump, { icon: '💧', title: 'Máy bơm', sub: `Đang bơm · ${pump.fuel.toFixed(1)}L`, value: pump.fuel / pump.maxFuel, color: '#48b7d6' });
      } else if (pump.fuel <= 0.06) {
        drawWarnLabel(L.pump, { icon: '⛽', title: 'Hết dầu!', sub: 'Lấy can đỏ ở kho (F)', color: '#ff6a55' });
      } else {
        drawBarLabel(L.pump, { icon: '🔧', title: 'Máy bơm', sub: `Sẵn sàng · ${pump.fuel.toFixed(1)}L`, value: pump.fuel / pump.maxFuel, color: '#f5b942' });
      }
    }
  } else {
    L.balance.setVisible(false); L.pump.setVisible(false);
    _labelAcc.pump = 0.1;
  }

  // --- Combine label
  if (state.combine) {
    const c = state.combine;
    L.combine.setVisible(true);
    L.combine.setPos(c.x, 3.95, c.z);
    _labelAcc.combine += realDt;
    if (_labelAcc.combine > 0.1) {
      _labelAcc.combine = 0;
      drawBarLabel(L.combine, { icon: '🚜', title: 'Máy gặt', sub: `${Math.round(c.progress * 100)}%`, value: c.progress, color: '#7bc45a' });
    }
  } else { L.combine.setVisible(false); _labelAcc.combine = 0.1; }

  // --- Grain shuttle cart label (xe kéo lúa) while it carries sacks from the combine to the bund block
  if (L.harvestCart) {
    const hc = state.harvestCart;
    if (hc && hc.active) {
      L.harvestCart.setVisible(true);
      L.harvestCart.setPos(hc.x, groundHeight(hc.x, hc.z) + 2.45, hc.z);
      _labelAcc.harvestCart = (_labelAcc.harvestCart || 0) + realDt;
      if (_labelAcc.harvestCart > 0.1) {
        _labelAcc.harvestCart = 0;
        const total = Math.max(1, hc.totalBags || state.bagPlan || 10);
        const sub = hc.phase === 'unload' ? `Đang chất bao lên bờ (${hc.deliveredBags}/${total})`
          : hc.phase === 'load' ? `Đang nhận bao từ máy gặt (${hc.carrying}/${hc.loadTarget})`
            : hc.carrying > 0 ? `Chở ${hc.carrying} bao ra bờ (${hc.deliveredBags}/${total})`
              : `Theo máy gặt (${hc.deliveredBags}/${total})`;
        drawBarLabel(L.harvestCart, { icon: '🚜', title: 'Xe kéo lúa', sub, value: clamp01(hc.deliveredBags / total), color: '#f2a13c' });
      }
    } else { L.harvestCart.setVisible(false); _labelAcc.harvestCart = 0.1; }
  }

  // --- Hired worker / drone label (raised above the conical hat / rotors so the farmer stays visible)
  const w = state.worker;
  if (w) {
    L.worker.setVisible(true);
    _labelAcc.worker += realDt;
    let progress = 0;
    if (w.kind === 'walker') {
      progress = clamp01(w.idx / w.total);
      L.worker.setPos(w.x, w.y + 2.5, w.z);
    } else {
      progress = w.phase === 'boat' ? 0 : w.phase === 'in' ? 0.04 : w.phase === 'spray' ? 0.05 + 0.9 * clamp01(w.sprayT / w.duration) : 0.97;
      L.worker.setPos(w.x, w.y + 1.2, w.z);
    }
    if (_labelAcc.worker > 0.1) {
      _labelAcc.worker = 0;
      const droneBroken = w.kind === 'drone' && w.wingBroken >= 0;
      let sub = `${Math.round(progress * 100)}%`;
      if (w.kind === 'drone') {
        if (w.phase === 'boat') sub = 'Thuyền máy chở tới';
        else if (w.phase === 'in') sub = 'Cất cánh';
        else if (w.phase === 'out') sub = 'Hạ cánh xuống thuyền';
        if (droneBroken) sub += ' · 🛠️ gãy cánh';
      }
      drawBarLabel(L.worker, {
        icon: w.kind === 'drone' ? (droneBroken ? '🛠️' : '🚁') : w.def.icon, title: w.labelTitle || w.def.name,
        sub, value: progress, color: droneBroken ? '#ff8a5c' : (w.def.color || '#f5b942')
      });
    }
  } else { L.worker.setVisible(false); _labelAcc.worker = 0.1; }

  // --- Pest cluster label
  _labelAcc.pest += realDt;
  if (_labelAcc.pest > 0.2) {
    _labelAcc.pest = 0;
    let n = 0, sx = 0, sz = 0, maxP = 0;
    for (const t of field.tiles) {
      if (t.pestLevel > 0.03 && t.seeded > 0.03) { n++; sx += t.x; sz += t.z; if (t.pestLevel > maxP) maxP = t.pestLevel; }
    }
    ui.pestInfo = n > 0 ? { n, x: sx / n, z: sz / n, maxP } : null;
    if (n > 0) {
      if (!L.pest.visible) { drawWarnLabel(L.pest, { icon: '🐛', title: `Sâu bệnh: ${n} ô`, sub: 'Thuê công (H)', color: '#ff8a4c', fill: 'rgba(40,22,10,.95)' }); }
      else {
        // redraw only when count changes
        if (L.pest.__n !== n) { L.pest.__n = n; drawWarnLabel(L.pest, { icon: '🐛', title: `Sâu bệnh: ${n} ô`, sub: 'Thuê công (H)', color: '#ff8a4c', fill: 'rgba(40,22,10,.95)' }); }
      }
      L.pest.setVisible(true);
      L.pest.setPos(ui.pestInfo.x, 3.35 + Math.sin(tSec * 2.4) * 0.06, ui.pestInfo.z);
    } else {
      L.pest.setVisible(false);
      L.pest.__n = 0;
    }
  }

  // --- Jerrycan hint when pump runs low on fuel
  const needCan = !pump.tipped && pump.deployed && pump.fuel <= 3.5 && !player.carryingJerrycan;
  if (needCan) {
    L.jerry.setVisible(true);
    L.jerry.setPos(POS.jerry.x, HEIGHT.farm + 1.6 + Math.sin(tSec * 3) * 0.05, POS.jerry.z);
    _labelAcc.jerry += realDt;
    if (_labelAcc.jerry > 0.4) { _labelAcc.jerry = 0; drawBarLabel(L.jerry, { icon: '🛢️', title: 'Can dầu 20L', sub: 'Nhấn F để lấy', color: '#f5b942' }); }
    const ring = world.models.jerryRing;
    ring.visible = true;
    const ps = 1 + 0.15 * Math.sin(tSec * 5.5);
    ring.scale.set(ps, ps, ps);
    ring.material.opacity = 0.7 + 0.3 * Math.sin(tSec * 5.5);
  } else if (!pump.deployed || pump.tipped) {
    L.jerry.setVisible(false); world.models.jerryRing.visible = false; _labelAcc.jerry = 0.4;
  } else {
    L.jerry.setVisible(false); world.models.jerryRing.visible = false;
  }
  if (needCan && player.carryingJerrycan) world.models.jerryRing.visible = false;

  // --- Passing sampan label: invitation to drink on the bank / "đang nhậu" countdown
  if (L.passBoat) {
    const pb = state.passBoat;
    if (pb && pb.active && (pb.phase === 'inviting' || pb.phase === 'nua')) {
      L.passBoat.setVisible(true);
      if (pb.phase === 'nua') L.passBoat.setPos(pb.bankX, HEIGHT.grass + 2.75 + Math.sin(tSec * 2.2) * 0.04, pb.bankZ - 0.3);
      else L.passBoat.setPos(pb.x, HEIGHT.canalWater + 2.35 + Math.sin(tSec * 2.2) * 0.05, pb.z);
      _labelAcc.passBoat = (_labelAcc.passBoat || 0) + realDt;
      if (_labelAcc.passBoat > 0.12) {
        _labelAcc.passBoat = 0;
        if (pb.phase === 'inviting') {
          drawWarnLabel(L.passBoat, { icon: '🔥', title: 'Nướng cá lóc nhậu — BẮT BUỘC!', sub: 'Ra bờ sông nhấn E — bác Tư đang đợi', color: '#ffb648', fill: 'rgba(44,24,10,.95)' });
        } else {
          drawBarLabel(L.passBoat, { icon: '🔥', title: 'Nướng cá lóc nhậu', sub: `${Math.max(0, Math.ceil(NHUA.duration - state.nhua.t))}s · nghỉ 1 ngày`, value: clamp01(state.nhua.t / NHUA.duration), color: '#ffb347' });
        }
      }
    } else {
      L.passBoat.setVisible(false);
      _labelAcc.passBoat = 0.12;
    }
  }

  // --- Rest label: lying at home recovering for 1 full day after the drinking session
  if (L.rest) {
    if (state.rest && state.rest.active) {
      L.rest.setVisible(true);
      L.rest.setPos(state.rest.x, 1.85, state.rest.z);
      _labelAcc.rest = (_labelAcc.rest || 0) + realDt;
      if (_labelAcc.rest > 0.12) {
        _labelAcc.rest = 0;
        const left = Math.max(0, REST.duration - state.rest.t);
        const leftDays = left / AGE_DAY_SECONDS;
        drawBarLabel(L.rest, {
          icon: '😴', title: 'Nằm nghỉ dưỡng sức',
          sub: `còn ${Math.ceil(left)}s (${leftDays.toFixed(1).replace('.', ',')} ngày)`,
          value: clamp01(state.rest.t / REST.duration), color: '#8fb8ff'
        });
      }
    } else {
      L.rest.setVisible(false);
      _labelAcc.rest = 0.12;
    }
  }

  // --- Flood season label: sleeping on the ghe vỏ lãi while the delta is under water
  if (L.flood) {
    const f = state.flood;
    if (f && f.active) {
      L.flood.setVisible(true);
      L.flood.setPos(FLOOD.boatX, (f.level || 0) + 2.15 + Math.sin(tSec * 1.25) * 0.04, FLOOD.boatZ);
      _labelAcc.flood = (_labelAcc.flood || 0) + realDt;
      if (_labelAcc.flood > 0.12) {
        _labelAcc.flood = 0;
        const left = Math.max(0, f.duration - f.t);
        const dep = Math.max(0, (f.level || 0) - HEIGHT.grass);
        drawBarLabel(L.flood, {
          icon: '🌊', title: f.abnormal ? 'Lũ bất thường · ngủ trên ghe vỏ lãi' : 'Mùa lũ miền Tây · ngủ trên ghe vỏ lãi',
          sub: `nước +${dep.toFixed(1)}m · còn ${Math.ceil(left)}s`,
          value: clamp01(f.t / f.duration), color: f.abnormal ? '#ff8a6a' : '#63bfe0', warn: !!f.abnormal
        });
      }
    } else {
      L.flood.setVisible(false);
      _labelAcc.flood = 0.12;
    }
  }

  // --- Expansion plot labels ("mẫu ruộng mới") — growth progress & harvest status
  if (L.plots) {
    _labelAcc.plots = (_labelAcc.plots || 0) + realDt;
    // Perf: redraw rented-plot canvas labels ~3×/s (was ~7×/s) and skip redraws while the plot is offscreen
    const doPlots = _labelAcc.plots > PERF.plotLabelInterval;
    if (doPlots) _labelAcc.plots = 0;
    for (let i = 0; i < L.plots.length; i++) {
      const lp = L.plots[i], p = state.plots[i];
      if (!lp) continue;
      if (p && p.rented) {
        lp.setVisible(true);
        if (doPlots) {
          const c = plotCenterWorld(p);
          lp.setPos(c.x, 3.45, c.z);
          if (!isXZOnScreen(c.x, c.z, 9)) continue;
          const ripe = p.growth >= 100;
          const stg = stageInfo(p.growth);
          const overdue = plotIsOverdue(p);
          const remSec = plotVisitRemaining(p);
          const remDays = remSec / AGE_DAY_SECONDS;
          const pctBoost = Math.round((PLOT_CONFIG.visitBoostMult - 1) * 100);
          const sub = overdue
            ? `👷 ${p.workerName} · Chờ ghé thăm!`
            : (ripe ? `👷 ${p.workerName} · Chín rộ · thu hoạch` : `👷 ${p.workerName} · ${stg.short} · ${riceAgeDays(p.growth)}/${CROP_DAYS}n`);
          const sub2 = overdue
            ? `⚠️ Quá 2 ngày chưa thăm — lúa ngừng lớn!`
            : `⏳ Ghé thăm: còn ${remDays.toFixed(1).replace('.', ',')} ngày${p.boostT > 0 ? ` · 💪+${pctBoost}%` : ''}`;
          drawBarLabel(lp, {
            icon: overdue ? '⚠️' : (ripe ? '🌾' : '🏞️'), title: p.name, sub, sub2,
            value: clamp01(p.growth / 100), color: ripe ? '#ffd166' : '#7bc45a', warn: overdue
          });
        }
      } else lp.setVisible(false);
    }
  }

  // --- Player home badge (upgrades after each harvest season)
  if (L.home) {
    const ht = HOME_TIERS[state.homeTier] || HOME_TIERS[0];
    L.home.setVisible(true);
    L.home.setPos(POS.home.x, HEIGHT.grass + ht.roofTop + 0.85, POS.home.z);
    _labelAcc.home += realDt;
    if (_labelAcc.home > 0.25) {
      _labelAcc.home = 0;
      drawBarLabel(L.home, { icon: '🏠', title: ht.name, sub: 'Nhà của bạn', color: '#f5b942' });
    }
  }
}

/* ============================================================
   MAIN HUD UPDATE (throttled ~10 Hz)
   ============================================================ */
function updateHUD(dtReal, force = false) {
  const now = performance.now();
  if (!force && now - (ui.lastHudUpdate || 0) < 90) return;
  ui.lastHudUpdate = now;
  const s = getStats();
  ui.stats = s;

  // Money
  if (ui.lastMoney !== state.money) {
    ui.lastMoney = state.money;
    setText(dom.money, state.money < 0 ? `${fmtMoney(state.money)} · NỢ` : fmtMoney(state.money));
    if (dom.chipMoney) dom.chipMoney.classList.toggle('debt', state.money < 0);
    if (dom.chipMoney) dom.chipMoney.title = state.money < 0 ? `Quỹ đang âm (nợ) — hạn mức tạm ứng ${fmtMoney(DISASTER.creditLimit)} cho giống/dầu/máy gặt` : 'Tiền mặt';
  }
  // Diesel
  const dTxt = `${fmtNum(state.diesel, 1)}L`;
  if (ui.lastDiesel !== dTxt) { ui.lastDiesel = dTxt; setText(dom.diesel, dTxt); }
  // Clock & day
  const tod = ((state.time / 45) % 1 + 1) % 1;
  const clockHour = (6 + tod * 24) % 24;
  const hh = Math.floor(clockHour), mm = Math.floor((clockHour - hh) * 60);
  const timeTxt = `Năm ${state.year || 1} · Ngày ${Math.floor(state.time / 45) + 1} · ${pad2(hh)}:${pad2(mm)}`;
  setText(dom.timeVal, timeTxt);
  const sunH = Math.sin(tod * Math.PI * 2);
  setText(dom.timeIco, sunH > 0.02 ? '☀️' : '🌙');
  // Weather (flood season overrides the chip with its own name/icon)
  const wm = WEATHER_META[state.weather] || WEATHER_META.sunny;
  if (state.flood && state.flood.active) { setText(dom.weatherIco, '🌊'); setText(dom.weatherVal, 'Mùa lũ miền Tây'); }
  else if (state.weather === 'drought' || state.weather === 'storm') { setText(dom.weatherIco, wm.icon); setText(dom.weatherVal, `${wm.name} ⚠️`); }
  else { setText(dom.weatherIco, wm.icon); setText(dom.weatherVal, wm.name); }

  // Field panel
  const stage = stageInfo(s.growth);
  const fieldVar = state.fieldVariety ? VARIETIES[state.fieldVariety] : null;
  setText(dom.fieldVariety, fieldVar ? `${fieldVar.badge} ${fieldVar.name}` : `Chọn: ${VARIETIES[state.selectedVariety].badge} ${VARIETIES[state.selectedVariety].name}`);
  // Freshly sown seeds sit in the mud for 2 game days before green sprouts appear (sproutingCount > 0, sproutedCount = 0)
  const sproutingOnly = s.seededCount > 0 && s.sproutedCount === 0;
  setText(dom.fieldStage, s.seededCount === 0 ? 'Đất trống' : (sproutingOnly ? 'Chờ nảy mầm' : stage.name));
  setText(dom.valTill, `${Math.round(s.tilled * 100)}%`);
  setBar(dom.barTill, s.tilled * 100);
  const seedLbl = seedDensityLabel(s.seeded);
  setText(dom.valSeed, `${Math.round(s.seeded * 100)}% · ${seedLbl.text}`);
  dom.valSeed.style.color = seedLbl.cls === 'bad' ? '#ff8a7a' : seedLbl.cls === 'warn' ? '#ffc36b' : s.seeded >= 0.55 ? '#b8e6a0' : '';
  setBar(dom.barSeed, s.seeded * 100);
  dom.barSeed.classList.toggle('over', s.seeded > 0.88 && s.seededCount > 0);
  const ws = waterStatusInfo(s.growth, s.water);
  setText(dom.valWater, `${s.water.toFixed(2)} · ${s.seededCount === 0 ? (s.water > 0.45 ? 'Nhiều nước — có thể xả bớt' : s.water > 0.02 ? 'Đất ẩm' : 'Khô') : ws.text}`);
  dom.valWater.style.color = s.seededCount === 0 ? '' : ws.tone === 'bad' ? '#ff8a7a' : ws.tone === 'warn' ? '#ffc36b' : '#b8e6a0';
  setBar(dom.barWater, s.water * 100);
  // Growth value stays short (stage name is already shown in the panel's stage badge): % · tuổi lúa / 85 ngày · phân
  if (sproutingOnly) {
    setText(dom.valGrowth, `Đã gieo · chờ nảy mầm ${(s.sproutFrac * SPROUT_DAYS).toFixed(1)}/${SPROUT_DAYS} ngày`);
  } else {
    setText(dom.valGrowth, `${Math.round(s.growth)}% · ${riceAgeDays(s.growth)}/${CROP_DAYS} ngày${s.fert > 0.03 ? ` · 🌱${Math.round(s.fert * 100)}%` : ''}`);
  }
  setBar(dom.barGrowth, s.growth);
  setText(dom.valPest, `${Math.round(s.pest * 100)}% · ${s.infected} ô`);
  dom.valPest.style.color = s.infected > 0 ? '#ff8a7a' : '#b8e6a0';
  setBar(dom.barPest, Math.min(100, s.pest * 100 * 2.6 + (s.infected > 0 ? 7 : 0)));
  setText(dom.valHealth, `${Math.round(s.health)}%`);
  dom.valHealth.style.color = s.health < 60 ? '#ff8a7a' : s.health < 85 ? '#ffc36b' : '#b8e6a0';
  setBar(dom.barHealth, s.health);

  const autoOn = !!(state.auto && state.auto.on);
  // 2nd tiller upgrade button (field panel): needs STRICTLY MORE than 10,000,000 ₫ to unlock
  if (dom.btnTiller2) {
    const t2Can = !state.tiller2Owned && state.money > TILLER2.minMoney;
    const t2Txt = state.tiller2Owned
      ? '✅ 2 máy xới song song đang hoạt động'
      : t2Can
        ? `🚜 Nâng cấp máy xới thứ 2 · ${fmtMoney(TILLER2.cost)}`
        : `🔒 2 máy xới song song · cần hơn ${fmtMoney(TILLER2.minMoney)}`;
    setText(dom.btnTiller2, t2Txt);
    const t2Dis = autoOn || state.tiller2Owned || !t2Can;
    if (dom.btnTiller2.disabled !== t2Dis) dom.btnTiller2.disabled = t2Dis;
    const wantAttn = !autoOn && t2Can;
    if (dom.btnTiller2.classList.contains('attn') !== wantAttn) dom.btnTiller2.classList.toggle('attn', wantAttn);
    dom.btnTiller2.classList.toggle('owned', state.tiller2Owned);
  }
  // Land expansion button: rent a new rice plot when money > 20M ₫, then +10M for every further plot
  if (dom.btnPlot) {
    const nextP = nextPlotSpot();
    const pThr = nextPlotThreshold();
    const pRented = plotsRentedCount();
    const pCan = canRentNextPlot();
    const pTxt = !nextP
      ? `✅ Đã thuê tối đa ${pRented} mẫu ruộng mới`
      : pCan
        ? `🏞️ Thuê mẫu mới #${pRented + 1} + công canh tác · ${fmtMoney(plotTotalCost())}`
        : `🔒 Mở rộng ruộng mới #${pRented + 1} · cần hơn ${fmtMoney(pThr)}`;
    setText(dom.btnPlot, pTxt);
    const pDis = autoOn || !pCan;
    if (dom.btnPlot.disabled !== pDis) dom.btnPlot.disabled = pDis;
    const pAttn = !autoOn && pCan;
    if (dom.btnPlot.classList.contains('attn') !== pAttn) dom.btnPlot.classList.toggle('attn', pAttn);
    dom.btnPlot.classList.toggle('owned', !nextP);
  }
  updatePlotCamButton();
  const combineReady = s.seededCount > 0 && s.growth >= 95 && s.water <= 0.20 && !state.combine && !state.worker;
  if (autoOn) {
    // Freeze field-panel controls while Auto Play runs (no label/active/attn flicker)
    dom.btnDrain.classList.remove('active');
    setText(dom.btnDrain, '🌊 Xả nước ruộng');
    dom.btnCombine.classList.remove('gold'); dom.btnCombine.classList.remove('attn');
    if (!dom.btnDrain.disabled) dom.btnDrain.disabled = true;
    if (!dom.btnCombine.disabled) dom.btnCombine.disabled = true;
  } else {
    if (dom.btnDrain.disabled) dom.btnDrain.disabled = false;
    if (dom.btnCombine.disabled) dom.btnCombine.disabled = false;
    dom.btnDrain.classList.toggle('active', state.drainOpen);
    setText(dom.btnDrain, state.drainOpen ? '🌊 Đang xả nước — đóng cống' : '🌊 Xả nước ruộng');
    dom.btnCombine.classList.toggle('gold', combineReady);
    dom.btnCombine.classList.toggle('attn', combineReady);
  }

  // Tile inspector
  if (state.selectedTile !== null && state.selectedTile !== undefined) {
    const t = field.tiles[state.selectedTile];
    if (t) {
      dom.tileInspector.classList.remove('hidden');
      setText(dom.tileInspTitle, `Ô (${t.px + 1}, ${t.pz + 1}) · ${t.lost ? 'Bị xói lở (cửa cống)' : (t.seeded > 0.03 ? (VARIETIES[t.variety || state.fieldVariety] || VARIETIES.OM18).name : 'Đất trống')}`);
      if (t.lost) {
        setHTML(dom.tileInspBody, `<b>Ô ruộng bị nước xả xoáy sạt mất</b> — trở thành <b>cửa cống xả</b> ra sông. Mỗi lần mở cống xả nước, 1 ô sát bờ bị xói lở (tối đa ${world.drainHoles ? world.drainHoles.length : 6} ô). Không thể cày/sạ trên ô này.`);
      } else if (t.seeded <= 0.03) {
        const wInfo = t.waterLevel > 0.45 ? 'nhiều nước' : t.waterLevel > 0.08 ? 'ẩm' : 'khô';
        const grassInfo = (t.grass || 0) > 0.05
          ? `<br><b>Cỏ mọc:</b> ${Math.round(clamp01(t.grass) * 100)}% (${Math.min(GRASS_DAYS, Math.floor((t.fallowT || 0) / AGE_DAY_SECONDS))}/${GRASS_DAYS} ngày sau thu hoạch) — cày tơi sẽ dọn sạch cỏ.`
          : '';
        const dryWarn = (t.tilled < 0.8 && t.waterLevel < TILL_MIN_WATER) ? '<br><b>Đất khô:</b> cần bơm nước vào ruộng trước khi xới.' : '';
        setHTML(dom.tileInspBody, `<b>Cày tơi:</b> ${Math.round(t.tilled * 100)}% · <b>Nước:</b> ${t.waterLevel.toFixed(2)} (${wInfo})<br>${t.tilled < 0.8 ? 'Cần cày tơi hơn rồi vác giống sạ lúa.' : 'Đất đã sẵn sàng — vác giống (<b>1</b>) và giữ <b>Space</b> để sạ.'}${grassInfo}${dryWarn}`);
      } else {
        const st = stageInfo(t.growth), sd = seedDensityLabel(t.seeded), wt = waterStatusInfo(t.growth, t.waterLevel);
        const cropTxt = !t.sprouted
          ? `Đã gieo — chờ nảy mầm (${(clamp01((t.sproutT || 0) / SPROUT_TIME) * SPROUT_DAYS).toFixed(1)}/${SPROUT_DAYS} ngày)`
          : `${Math.round(t.growth)}% — ${st.name} (${riceAgeDays(t.growth)}/${CROP_DAYS} ngày)`;
        setHTML(dom.tileInspBody, `<b>Cày:</b> ${Math.round(t.tilled * 100)}% · <b>Sạ:</b> ${Math.round(t.seeded * 100)}% (${sd.text})<br><b>Nước:</b> ${t.waterLevel.toFixed(2)} (${wt.text}) · <b>Lúa:</b> ${cropTxt}<br><b>Sâu bệnh:</b> <span class="${t.pestLevel > 0.1 ? 'ti-pest' : 'ti-ok'}">${Math.round(t.pestLevel * 100)}%</span> · <b>Sức khỏe:</b> ${Math.round(t.health)}% · <b>Phân:</b> ${Math.round((t.fertLevel || 0) * 100)}%`);
      }
    }
  } else {
    dom.tileInspector.classList.add('hidden');
  }

  // Tutorial + home tier + packed sacks / cargo-boat note
  updateTutorialUI(s);
  const htInfo = HOME_TIERS[state.homeTier] || HOME_TIERS[0];
  setText(dom.homeTierName, htInfo.name);
  const htNext = HOME_TIERS[state.homeTier + 1];
  setText(dom.homeTierNext, htNext ? `· thu hoạch để lên ${htNext.name}` : '· cấp cao nhất');
  if (dom.storedBags) setText(dom.storedBags, `${state.storedBags || 0} bao`);
  if (dom.riceBoatNote) {
    let note = '· chưa có lúa';
    const rb = state.riceBoat;
    const sl = state.sale;
    if (sl && sl.active) note = `· chủ ruộng & công đoàn đang bốc ${sl.delivered}/${sl.totalBags} bao xuống ghe`;
    else if (sl && sl.finishing && !sl.done) note = '· công đoàn đang về chỗ cũ';
    else if (rb) {
      if (rb.phase === 'scheduled') note = `· ghe tới 06:00 Ngày ${Math.floor(state.riceBoatReadyTime / 45) + 1}`;
      else if (rb.phase === 'in') note = '· ghe đang cập bến';
      else if (rb.phase === 'docked') note = '· ghe đã tới bến — bán ngay (B)';
      else if (rb.phase === 'out') note = '· ghe đang rời bến';
    } else if (state.lots.some((l) => l.kg > 0.05)) note = '· ghe tới sáng mai';
    setText(dom.riceBoatNote, note);
  }

  // Seed strip (hidden during Auto Play so the bottom-left stack stays fixed-height)
  const showSeed = !autoOn && player.mode === 'foot' && player.hopper;
  dom.seedStrip.classList.toggle('hidden', !showSeed);
  if (showSeed) {
    const vari = state.selectedVariety, v = VARIETIES[vari];
    setText(dom.seedVarietyName, `${v.badge} ${v.name}`);
    setText(dom.seedStockLeft, String(Math.floor(state.seedStock[vari] || 0)));
    const pt = worldToTile(clamp(player.x, WORLD_MIN + 0.1, WORLD_MAX - 0.1), clamp(player.z, WORLD_MIN + 0.1, WORLD_MAX - 0.1));
    const tile = paddyTileAt(pt.gx, pt.gz);
    const val = tile ? tile.seeded : s.seeded;
    const dl = seedDensityLabel(val);
    let hint = '';
    if (!tile) hint = '— đứng trên ruộng đã cày để sạ';
    else if (tile.tilled < 0.3) hint = '— ô này chưa cày tơi!';
    else if (dl.cls === 'bad') hint = '— nguy cơ sâu bệnh & đổ ngã!';
    else if (dl.cls === 'warn') hint = '— giữ Space sạ thêm cho đều';
    else if (dl.text === 'Chuẩn') hint = '— giữ Space nếu muốn sạ thêm';
    else hint = '— giữ Space để sạ';
    setText(dom.seedDensity, `${dl.text} (${Math.round(val * 100)}%)`);
    dom.seedDensity.className = dl.cls;
    setText(dom.seedDensityHint, hint);
  }

  // Action buttons — completely steady during Auto Play (no pulsing .attn, no active/label swap, disabled to avoid accidental clicks)
  dom.actHopper.classList.toggle('active', !autoOn && player.hopper);
  const hopperLabel = dom.actHopper.querySelector('span:not(.emoji)');
  if (hopperLabel) setText(hopperLabel, (!autoOn && player.hopper) ? 'Cất bao giống' : 'Vác giống');
  if (dom.actDrone) {
    dom.actDrone.classList.toggle('hidden', !state.droneUnlocked);
    dom.actDrone.classList.toggle('active', !autoOn && !!(state.worker && state.worker.kind === 'drone'));
  }
  dom.actHopper.classList.toggle('attn', !autoOn && s.tilled >= 0.55 && s.seeded < 0.55 && !player.hopper && player.mode === 'foot' && hasAnySeedStock());
  dom.actCombine.classList.toggle('attn', !autoOn && combineReady);
  dom.actSell.classList.toggle('attn', !autoOn && state.lots.some((l) => l.kg > 0.05));
  dom.actHire.classList.toggle('attn', !autoOn && s.infected > 0 && !state.worker);
  for (const b of dom.actBtns) { if (b.disabled !== autoOn) b.disabled = autoOn; }
  setText(dom.btnMute, sound.muted ? '🔇' : '🔊');

  // Context prompts + controls
  updateContextUI(force);
}
function hasAnySeedStock() {
  for (const k in state.seedStock) if (state.seedStock[k] >= 1) return true;
  return false;
}
function updateSpeedUI() {
  for (const b of dom.speedBtns) b.classList.toggle('active', +b.dataset.speed === state.speed);
}
