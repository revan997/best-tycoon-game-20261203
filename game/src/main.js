// main.js — boot, loop hari, menang/kalah, dan wiring input/render LUMEN MARKET.
import { CONFIG } from './config.js';
import { createState } from './state.js';
import { buildCost, upgradeCost, canAfford, endDay, applyEndDay } from './economy.js';
import { spawnCustomer, updateCustomers, customersToday } from './customers.js';
import { renderAll, showScreen, spawnCoin, showToast } from './render.js';
import { bindInput } from './input.js';
import { applyShot } from './shots.js';

let state = null;
const ui = { selectedSlot: null, paletteOpen: false, selectedCustomer: null };
let shotName = null;
let lastTs = 0;
let spawnTimerMs = 0;
let spawnedToday = 0;
const coined = new Set();
let slotPanelEl = null;

function pushLedger(text, amount) {
  state.ledger.push({ day: state.day, text, amount });
  if (state.ledger.length > 8) state.ledger.splice(0, state.ledger.length - 8);
}

/* setShotState dipakai shots.js untuk staging screenshot (BUKAN untuk gameplay). */
export function setShotState(name) {
  shotName = name || null;
  // Build shot: kartu customer menempel kiri-bawah (lihat style.css).
  document.body.classList.toggle('shot-build', name === 'build');
  if (!state) return;
  if (name === 'build') {
    ui.paletteOpen = true;
    const empty = state.plots.findIndex((p) => p === null);
    ui.selectedSlot = empty >= 0 ? empty : null;
    const first = state.customers[0];
    if (first) ui.selectedCustomer = first.id;
  } else {
    ui.paletteOpen = false;
    ui.selectedSlot = null;
    ui.selectedCustomer = null;
  }
}

function resetGame(seed) {
  const fresh = createState(seed);
  for (const key of Object.keys(state)) {
    if (!(key in fresh)) delete state[key];
  }
  Object.assign(state, fresh);
  ui.selectedSlot = null;
  ui.paletteOpen = false;
  ui.selectedCustomer = null;
  shotName = null;
  spawnTimerMs = 0;
  spawnedToday = 0;
  coined.clear();
}

function finishDay() {
  if (!state || state.phase !== 'play') return;
  const report = endDay(state);
  state.dayReport = {
    income: report.income,
    upkeep: report.upkeep,
    profit: report.profit,
    stars: report.stars,
    served: state.servedToday,
    // Diagnosis hari ini — disalin SEBELUM applyEndDay mereset *Today.
    missedUnlit: state.stats.missedUnlitToday,
    missedCraving: state.stats.missedCravingToday,
    missedUnlitByCraving: { ...(state.stats.missedUnlitByCraving || {}) },
    halfPrice: state.stats.halfPriceToday,
    halfPriceByCraving: { ...(state.stats.halfPriceByCraving || {}) },
  };
  applyEndDay(state);
  spawnedToday = 0;
  spawnTimerMs = 0;
  if (state.phase === 'won' || state.phase === 'lost') {
    showScreen(state, state.phase);
  } else {
    state.phase = 'dayEnd';
    showScreen(state, 'dayEnd');
  }
}

function nextDay() {
  if (!state || state.phase !== 'dayEnd') return;
  state.phase = 'play';
  state.dayTimerMs = 0;
  spawnedToday = 0;
  spawnTimerMs = 0;
  ui.selectedSlot = null;
  ui.paletteOpen = false;
  ui.selectedCustomer = null;
  showScreen(state, 'play');
}

/* ---------------- callbacks untuk bindInput ---------------- */

function onSelectSlot(i) {
  ui.selectedSlot = i;
  ui.selectedCustomer = null;
}

function onBuild(bid) {
  const slot = ui.selectedSlot;
  const def = CONFIG.buildings[bid];
  if (!def) return;
  if (slot === null || slot === undefined) {
    showToast('Pick an empty plot first.');
    return;
  }
  if (state.plots[slot]) {
    showToast('That plot is already built.');
    return;
  }
  const cost = buildCost(state, bid);
  if (!canAfford(state, cost)) {
    showToast('Not enough money for ' + def.name + '!');
    return;
  }
  state.plots[slot] = { buildingId: bid, level: 1 };
  state.money -= cost;
  state.stats.spent += cost;
  pushLedger('-$' + cost + ' ' + def.name, -cost);
  showToast(def.icon + ' ' + def.name + ' built!');
  ui.selectedSlot = null;
  ui.paletteOpen = false;
}

function onUpgrade(i) {
  const plot = state.plots[i];
  if (!plot) return;
  if (plot.level >= 2) {
    showToast('Already max level!');
    return;
  }
  const cost = upgradeCost(plot.buildingId);
  if (!canAfford(state, cost)) {
    showToast('Not enough money to upgrade!');
    return;
  }
  const def = CONFIG.buildings[plot.buildingId];
  state.money -= cost;
  state.stats.spent += cost;
  plot.level = 2;
  pushLedger('-$' + cost + ' Upgrade ' + def.name, -cost);
  showToast(def.icon + ' ' + def.name + ' upgraded to LV2 — golden roof!');
}

function onSell(i) {
  const plot = state.plots[i];
  if (!plot) return;
  const def = CONFIG.buildings[plot.buildingId];
  const refund = Math.round(def.cost * 0.5);
  state.plots[i] = null;
  state.money += refund;
  pushLedger('+$' + refund + ' Sold ' + def.name, refund);
  showToast(def.icon + ' Sold ' + def.name + ' for $' + refund + '.');
  if (ui.selectedSlot === i) ui.selectedSlot = null;
}

function onCustomer(custId) {
  ui.selectedCustomer = String(ui.selectedCustomer) === String(custId) ? null : custId;
}

function onCloseCard() {
  ui.selectedCustomer = null;
}

function onStart() {
  if (!state) return;
  shotName = null; // pemain main sungguhan: hentikan pembekuan staging
  document.body.classList.remove('shot-build');
  if (state.phase === 'title' || state.phase === 'dayEnd') {
    state.phase = 'play';
    state.dayTimerMs = 0;
    spawnedToday = 0;
    spawnTimerMs = 0;
    showScreen(state, 'play');
  }
}

function onAgain() {
  resetGame(Date.now());
  state.phase = 'play';
  showScreen(state, 'play');
}

/* ---------------- loop ---------------- */

function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dtMs = Math.min(Math.max(ts - lastTs, 0), 100);
  lastTs = ts;

  if (state.phase === 'play' && shotName === null) {
    state.dayTimerMs += dtMs;

    // Customer datang tersebar sepanjang hari.
    const total = customersToday(state);
    if (spawnedToday < total) {
      spawnTimerMs += dtMs;
      const interval = (CONFIG.daySeconds * 1000) / total;
      while (spawnTimerMs >= interval && spawnedToday < total) {
        spawnTimerMs -= interval;
        spawnCustomer(state);
        spawnedToday += 1;
      }
    }

    const servedBefore = state.stats.served;
    updateCustomers(state, dtMs);
    if (state.stats.served > servedBefore) {
      for (const c of state.customers) {
        if (c.state === 'served' && c.paid > 0 && !coined.has(c.id)) {
          coined.add(c.id);
          spawnCoin(c.x, c.y, c.paid);
        }
      }
    }
    if (coined.size > 0) {
      const alive = new Set(state.customers.map((c) => c.id));
      for (const id of coined) {
        if (!alive.has(id)) coined.delete(id);
      }
    }

    if (state.dayTimerMs >= CONFIG.daySeconds * 1000) finishDay();
  }

  // Panel lapak dibuka input.js tanpa callback: jangan biarkan palet build
  // ikut terbuka di belakangnya (render.js membuka palet selama ada slot terpilih).
  if (slotPanelEl && !slotPanelEl.classList.contains('hidden') && ui.selectedSlot !== null) {
    ui.selectedSlot = null;
    ui.paletteOpen = false;
  }

  renderAll(state, ui);
  requestAnimationFrame(loop);
}

/* ---------------- boot ---------------- */

function boot() {
  const params = new URLSearchParams(window.location.search);
  const seedParam = Number(params.get('seed'));
  const seed = Number.isSafeInteger(seedParam) ? seedParam : Date.now();
  state = createState(seed);
  window.__game = { state };
  slotPanelEl = document.getElementById('slot-panel');

  bindInput(state, {
    onSelectSlot,
    onBuild,
    onUpgrade,
    onSell,
    onCustomer,
    onEndDay: finishDay,
    onStart,
    onAgain,
    onNextDay: nextDay,
    onCloseCard,
  });

  // input.js tidak memberi callback saat palet/panel ditutup: bersihkan juga
  // pilihan di ui, kalau tidak render.js akan membuka lagi paletnya tiap frame.
  const closePalette = document.getElementById('btn-close-palette');
  if (closePalette) {
    closePalette.addEventListener('click', () => {
      ui.selectedSlot = null;
      ui.paletteOpen = false;
    });
  }
  const closePanel = document.getElementById('btn-close-panel');
  if (closePanel) {
    closePanel.addEventListener('click', () => { ui.selectedSlot = null; });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ui.selectedSlot = null;
      ui.paletteOpen = false;
      ui.selectedCustomer = null;
    }
  });

  const shot = params.get('shot');
  if (shot === 'start' || shot === 'play' || shot === 'build' || shot === 'profit') {
    applyShot(state, shot);
  }

  renderAll(state, ui);
  requestAnimationFrame(loop);
}

boot();
