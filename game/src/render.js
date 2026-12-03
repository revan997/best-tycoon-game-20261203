// render.js — render DOM (HUD, plot, customers, ledger, layar).
import { CONFIG } from './config.js';
import { isLit } from './state.js';
import { sellPrice, dailyUpkeep } from './economy.js';

const $ = (id) => document.getElementById(id);
const TOTAL_SLOTS = CONFIG.cols * CONFIG.rows; // 15

// Cache supaya render per-frame tidak membangun ulang DOM yang sama.
const slotSig = new Map(); // slotIndex -> signature string
const custEls = new Map(); // customer id -> element
let ledgerKey = '';
let paletteBuilt = false;

function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

/* ---------------- HUD ---------------- */
export function renderHUD(state) {
  const moneyEl = $('hud-money');
  if (!moneyEl) return;
  moneyEl.textContent = money(state.money);
  $('hud-day').textContent = 'Day ' + state.day + '/' + CONFIG.totalDays;
  const pct = Math.max(0, Math.min(100, (state.money / CONFIG.winMoney) * 100));
  $('hud-goal-fill').style.width = pct.toFixed(1) + '%';
  $('hud-goal-text').textContent = money(state.money) + ' / ' + money(CONFIG.winMoney);
  const crave = CONFIG.buildings[state.dailyCraving];
  $('hud-craving').textContent = crave
    ? crave.icon + ' ' + (CONFIG.cravingNames[state.dailyCraving] || crave.name) + ' Night ×2'
    : '—';
  let lit = 0, total = 0;
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (state.plots[i]) { total++; if (isLit(state, i)) lit++; }
  }
  $('hud-lanterns').textContent = '🏮 Lit ' + lit + '/' + total;
  renderForecast(state);
}

/* ---------------- FORECAST (demand 7 hari, kriteria 2) ---------------- */
export function renderForecast(state) {
  const fcEl = $('forecast');
  if (!fcEl || !state.forecast) return;
  const key = state.forecast.join(',') + '|' + state.day;
  if (fcEl.dataset.key === key) return;
  fcEl.dataset.key = key;
  let html = '<span class="fc-label">FORECAST:</span>';
  for (let i = 0; i < state.forecast.length; i++) {
    const b = CONFIG.buildings[state.forecast[i]];
    const cls = 'fc-day'
      + (i === state.day - 1 ? ' fc-today' : '')
      + (i < state.day - 1 ? ' fc-past' : '');
    html += '<span class="' + cls + '">D' + (i + 1) + ' ' + (b ? b.icon : '?') + '</span>';
  }
  fcEl.innerHTML = html;
}

/* ---------------- PLOT ---------------- */
function slotHTML(state, i, ui) {
  const plot = state.plots[i];
  if (!plot) {
    return '<span class="slot-plus">+</span><span class="slot-hint">BUILD</span>';
  }
  const b = CONFIG.buildings[plot.buildingId];
  const lit = isLit(state, i);
  const price = b.kind === 'serve' ? sellPrice(state, plot.buildingId, plot.level, lit) : 0;
  const lvl = plot.level >= 2
    ? '<span class="bldg-lvl gold">★ LV2</span>'
    : '<span class="bldg-lvl">LV1</span>';
  const tag = lit ? '<span class="bldg-lit-tag">💡</span>' : '<span class="bldg-lit-tag">🌑</span>';
  const priceLine = b.kind === 'serve'
    ? '<span class="bldg-price">' + money(price) + '/cust</span>'
    : (b.kind === 'light'
      ? '<span class="bldg-price">lights neighbours</span>'
      : '<span class="bldg-price">+2 customers/day</span>');
  return '<div class="bldg" data-kind="' + plot.buildingId + '">' + lvl + tag
    + '<span class="bldg-ico">' + b.icon + '</span>'
    + '<span class="bldg-name">' + b.name + '</span>' + priceLine + '</div>';
}

export function renderPlots(state, ui) {
  const plotEl = $('plot');
  if (!plotEl) return;
  if (plotEl.children.length !== TOTAL_SLOTS) {
    plotEl.innerHTML = '';
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      const d = document.createElement('div');
      d.className = 'slot';
      d.dataset.slot = String(i);
      plotEl.appendChild(d);
    }
    slotSig.clear();
  }
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const plot = state.plots[i];
    const lit = plot ? isLit(state, i) : false;
    const sig = [
      plot ? plot.buildingId : '', plot ? plot.level : 0, lit ? 1 : 0,
      ui && ui.selectedSlot === i ? 1 : 0,
      plot ? sellPrice(state, plot.buildingId, plot.level, lit) : 0,
    ].join('|');
    if (slotSig.get(i) === sig) continue;
    slotSig.set(i, sig);
    const slot = plotEl.children[i];
    slot.className = 'slot'
      + (plot ? ' occupied' : ' empty')
      + (plot ? (lit ? ' lit' : ' unlit') : '')
      + (plot && plot.buildingId === 'lantern' ? ' has-lantern' : '')
      + (ui && ui.selectedSlot === i ? ' selected' : '');
    slot.innerHTML = slotHTML(state, i, ui);
  }
  renderBuildPalette(state, ui);
}

/* ---------------- BUILD PALETTE ---------------- */
function renderBuildPalette(state, ui) {
  const pal = $('build-palette');
  if (!pal) return;
  const cardsEl = $('palette-cards');
  const open = !!(ui && (ui.paletteOpen || ui.selectedSlot !== null && ui.selectedSlot !== undefined));
  pal.classList.toggle('open', open);
  if (!paletteBuilt) {
    cardsEl.innerHTML = '';
    for (const bid of Object.keys(CONFIG.buildings)) {
      const b = CONFIG.buildings[bid];
      const card = document.createElement('div');
      card.className = 'build-card';
      card.dataset.bid = bid;
      const info = b.kind === 'serve'
        ? money(b.price) + '/cust · ' + (b.serveMs / 1000) + 's'
        : (b.kind === 'light' ? 'lights 4 neighbours' : '+2 customers/day');
      card.innerHTML = '<span class="bc-ico">' + b.icon + '</span>'
        + '<span class="bc-name">' + b.name + '</span>'
        + '<span class="bc-cost">' + money(b.cost) + '</span>'
        + '<span class="bc-info">' + info + ' · upkeep ' + money(b.upkeep) + '/day</span>'
        + '<span class="bc-blurb">' + b.blurb + '</span>';
      cardsEl.appendChild(card);
    }
    paletteBuilt = true;
  }
  for (const card of cardsEl.children) {
    const b = CONFIG.buildings[card.dataset.bid];
    card.classList.toggle('disabled', state.money < b.cost);
  }
}

/* ---------------- CUSTOMERS ---------------- */
const CUST_COLORS = ['#ff8fa3', '#7ec8ff', '#ffd166', '#9dff8f', '#d3a6ff', '#ffb27d'];

export function renderCustomers(state, ui) {
  const layer = $('customer-layer');
  if (!layer) return;
  const seen = new Set();
  (state.customers || []).forEach((c, idx) => {
    seen.add(c.id);
    let el = custEls.get(c.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'customer';
      el.dataset.cid = String(c.id);
      el.innerHTML = '<span class="crave-bubble"></span><span class="patience"><i></i></span>';
      layer.appendChild(el);
      custEls.set(c.id, el);
    }
    el.style.left = (c.x || 0) + '%';
    el.style.top = (c.y || 0) + '%';
    el.style.background = CUST_COLORS[idx % CUST_COLORS.length];
    const crave = CONFIG.buildings[c.craving];
    const face = c.state === 'angry' ? '😠' : (c.state === 'served' ? '😊' : '🙂');
    const bubble = el.querySelector('.crave-bubble');
    const want = crave ? crave.icon : '?';
    if (bubble.textContent !== want) bubble.textContent = want;
    // Simpan emoji wajah sebagai teks di belakang bubble (node teks pertama).
    if (!el.dataset.face || el.dataset.face !== face) {
      el.dataset.face = face;
      // Hapus node teks lama, sisipkan wajah baru sebelum bubble.
      for (const n of Array.from(el.childNodes)) {
        if (n.nodeType === 3) el.removeChild(n);
      }
      el.insertBefore(document.createTextNode(face), bubble);
    }
    const pct = c.patienceMax > 0 ? Math.max(0, Math.min(100, (c.patienceMs / c.patienceMax) * 100)) : 0;
    el.querySelector('.patience > i').style.width = pct + '%';
    el.classList.toggle('angry', c.state === 'angry');
    el.classList.toggle('served', c.state === 'served');
    el.classList.toggle('selected', !!(ui && ui.selectedCustomer !== null && ui.selectedCustomer !== undefined
      && String(ui.selectedCustomer) === String(c.id)));
  });
  for (const [id, el] of custEls) {
    if (!seen.has(id)) { el.remove(); custEls.delete(id); }
  }
  renderCustomerCard(state, ui);
}

function renderCustomerCard(state, ui) {
  const card = $('customer-card');
  if (!card) return;
  const sel = ui && ui.selectedCustomer !== null && ui.selectedCustomer !== undefined
    ? (state.customers || []).find((c) => String(c.id) === String(ui.selectedCustomer))
    : null;
  if (!sel) { card.classList.add('hidden'); return; }
  const crave = CONFIG.buildings[sel.craving];
  const pct = sel.patienceMax > 0 ? Math.max(0, Math.min(100, (sel.patienceMs / sel.patienceMax) * 100)) : 0;
  const status = sel.state === 'walk' ? 'Walking in…' : sel.state === 'queue' ? 'Waiting in line'
    : sel.state === 'served' ? 'Served — happy!' : 'Left angry!';
  const target = sel.targetSlot !== null && sel.targetSlot !== undefined && state.plots[sel.targetSlot]
    ? CONFIG.buildings[state.plots[sel.targetSlot].buildingId].name + ' (plot ' + (sel.targetSlot + 1) + ')'
    : 'No stall yet';
  $('customer-card-body').innerHTML = '<div class="row"><span>Craving</span><strong>'
    + (crave ? crave.icon + ' ' + (CONFIG.cravingNames[sel.craving] || crave.name) : sel.craving) + '</strong></div>'
    + '<div class="row"><span>Status</span><strong>' + status + '</strong></div>'
    + '<div class="row"><span>Heading to</span><strong>' + target + '</strong></div>'
    + '<div class="row"><span>Patience</span><strong>' + Math.round(pct) + '%</strong></div>'
    + '<div class="patience-bar"><i style="width:' + pct + '%"></i></div>'
    + (sel.paid ? '<div class="row"><span>Paid</span><strong class="money">' + money(sel.paid) + '</strong></div>' : '');
  card.classList.remove('hidden');
}

/* ---------------- LEDGER ---------------- */
export function renderLedger(state) {
  const list = $('ledger-list');
  if (!list) return;
  const key = JSON.stringify(state.ledger || []);
  if (key === ledgerKey) return;
  ledgerKey = key;
  const entries = (state.ledger || []).slice(-8).reverse();
  if (entries.length === 0) {
    list.innerHTML = '<li><span class="lg-empty">No sales yet — build a stall!</span><span></span></li>';
    return;
  }
  list.innerHTML = entries.map((e) => {
    const amt = (e.amount >= 0 ? '+' : '−') + '$' + Math.abs(Math.round(e.amount));
    const cls = e.amount >= 0 ? 'money' : 'cost';
    return '<li><span>' + e.text + '</span><span class="lg-day">Day ' + e.day + '</span>'
      + '<span class="lg-amt ' + cls + '">' + amt + '</span></li>';
  }).join('');
}

/* ---------------- LAYAR ---------------- */
const SCREEN_IDS = { title: 'screen-title', play: 'screen-play', dayEnd: 'screen-dayend', won: 'screen-end', lost: 'screen-end' };

function starsFor(profit) {
  if (profit >= 150) return 3;
  if (profit >= 75) return 2;
  return 1;
}

export function showScreen(state, name) {
  const target = SCREEN_IDS[name] || 'screen-play';
  for (const id of new Set(Object.values(SCREEN_IDS))) {
    $(id).classList.toggle('active', id === target);
  }
  if (name === 'dayEnd') {
    const rep = state.dayReport || {};
    const income = rep.income !== undefined ? rep.income : (state.earnedToday || 0);
    const upkeep = rep.upkeep !== undefined ? rep.upkeep : dailyUpkeep(state);
    const profit = rep.profit !== undefined ? rep.profit : (income - upkeep);
    const stars = rep.stars || starsFor(profit);
    $('report-title').textContent = 'DAY ' + (state.day - 1) + ' REPORT';
    $('report-income').textContent = '+' + money(income);
    $('report-upkeep').textContent = '−' + money(upkeep);
    $('report-served').textContent = String(state.servedToday || rep.served || 0);
    const profitEl = $('report-profit');
    profitEl.textContent = (profit >= 0 ? '+' : '−') + money(Math.abs(profit));
    profitEl.className = profit >= 0 ? 'money' : 'cost';
    $('report-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('report-note').textContent = profit >= 150
      ? 'A golden night! The crowd loved your market.'
      : profit >= 0
        ? 'A decent night. Light more stalls to earn more.'
        : 'A bad night — upkeep ate your profit. Too many lanterns?';
    // Diagnosis "avoidable loss" (kriteria 3): SATU baris TIP bila ada
    // customer yang pergi marah karena lapak craving-nya tak diterangi
    // (atau karena lapaknya belum dibangun). Sumber: dayReport hari ini,
    // fallback ke stats (dipakai staging profit).
    const tipEl = $('report-tip');
    if (tipEl) {
      const mu = rep.missedUnlit !== undefined ? rep.missedUnlit
        : (state.stats.missedUnlitToday || state.stats.missedUnlit || 0);
      const mc = rep.missedCraving !== undefined ? rep.missedCraving
        : (state.stats.missedCravingToday || state.stats.missedCraving || 0);
      const hp = rep.halfPrice !== undefined ? rep.halfPrice
        : (state.stats.halfPriceToday || state.stats.halfPrice || 0);
      let tip = '';
      if (mu > 0) {
        const by = rep.missedUnlitByCraving || state.stats.missedUnlitByCraving || {};
        let top = null, topN = 0;
        for (const [k, v] of Object.entries(by)) {
          if (v > topN) { top = k; topN = v; }
        }
        const name = top ? (CONFIG.cravingNames[top] || top) : 'Noodle';
        tip = 'TIP: ' + mu + ' ' + name.toLowerCase() + ' customer' + (mu > 1 ? 's' : '')
          + ' left — their stall was unlit during ' + name + ' Night. Light it with a lantern!';
      } else if (hp > 0) {
        // Kerugian yang sama-sama bisa dihindari: dilayani tapi bayar
        // setengah karena lapak tak diterangi.
        const by = rep.halfPriceByCraving || state.stats.halfPriceByCraving || {};
        let top = null, topN = 0;
        for (const [k, v] of Object.entries(by)) {
          if (v > topN) { top = k; topN = v; }
        }
        const name = top ? (CONFIG.cravingNames[top] || top) : 'Noodle';
        tip = 'TIP: ' + hp + ' ' + name.toLowerCase() + ' customer' + (hp > 1 ? 's' : '')
          + ' paid half price — their stall was unlit during ' + name + ' Night. Light it with a lantern!';
      } else if (mc > 0) {
        tip = 'TIP: ' + mc + ' customer' + (mc > 1 ? 's' : '')
          + ' left — no stall served their craving. Build one before tonight!';
      }
      tipEl.textContent = tip;
      tipEl.classList.toggle('hidden', !tip);
    }
  }
  if (name === 'won' || name === 'lost') {
    const won = name === 'won';
    $('end-title').textContent = won ? '★ FESTIVAL LEGEND! ★' : 'THE MARKET FADES…';
    $('end-text').textContent = won
      ? 'You reached ' + money(CONFIG.winMoney) + ' — the Lumen Market is yours!'
      : 'The festival ends before you reached ' + money(CONFIG.winMoney) + '. The lanterns dim… for now.';
    const s = state.stats || {};
    $('end-stats').innerHTML = '<div class="row"><span>Final money</span><strong class="money">' + money(state.money) + '</strong></div>'
      + '<div class="row"><span>Total earned</span><strong>' + money(s.earned || 0) + '</strong></div>'
      + '<div class="row"><span>Total spent</span><strong>' + money(s.spent || 0) + '</strong></div>'
      + '<div class="row"><span>Customers served</span><strong>' + (s.served || 0) + '</strong></div>'
      + '<div class="row"><span>Customers lost angry</span><strong>' + (s.angry || 0) + '</strong></div>';
  }
}

/* ---------------- ALL ---------------- */
export function renderAll(state, ui) {
  renderHUD(state);
  renderPlots(state, ui);
  renderCustomers(state, ui);
  renderLedger(state);
  if (state.phase) showScreen(state, state.phase);
}

/* ---------------- EFEK (dipakai main.js / customers.js) ---------------- */
export function spawnCoin(xPct, yPct, amount, freeze) {
  const layer = $('coin-layer');
  if (!layer) return;
  const c = document.createElement('div');
  c.className = 'coin' + (freeze ? ' frozen' : '');
  c.style.left = xPct + '%';
  c.style.top = yPct + '%';
  c.textContent = '+' + money(amount || 0);
  layer.appendChild(c);
  // Koin staging (freeze=true, dipakai shots.js) dibekukan di tengah
  // animasi dan tidak dihapus — koin gameplay normal tetap hilang 1,2 dtk.
  if (!freeze) setTimeout(() => c.remove(), 1200);
}

let toastTimer = null;
export function showToast(msg, ms) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms || 2200);
}
