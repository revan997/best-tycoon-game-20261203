// Pemasukan, upkeep, harga jual, demand harian, dan profit akhir hari.
import { CONFIG } from './config.js';

export function buildCost(state, buildingId) {
  return CONFIG.buildings[buildingId].cost;
}

export function upgradeCost(buildingId) {
  return Math.round(CONFIG.buildings[buildingId].cost * CONFIG.upgradeCostFactor);
}

export function canAfford(state, amount) {
  return state.money >= amount;
}

export function sellPrice(state, buildingId, level, lit) {
  const def = CONFIG.buildings[buildingId];
  let price = def.price;
  if (level >= 2) price *= CONFIG.upgradePriceFactor;
  if (!lit) price *= CONFIG.unlitEarnFactor;
  if (buildingId === state.dailyCraving) price *= CONFIG.dailyCravingBonus;
  return Math.round(price);
}

export function dailyUpkeep(state) {
  let total = 0;
  for (const plot of state.plots) {
    if (plot !== null) total += CONFIG.buildings[plot.buildingId].upkeep;
  }
  return total;
}

export function endDay(state) {
  const income = state.earnedToday;
  const upkeep = dailyUpkeep(state);
  const profit = income - upkeep;
  const stars = profit >= 100 ? 3 : profit >= 40 ? 2 : 1;
  return { income, upkeep, profit, stars };
}

function pushLedger(state, text, amount) {
  state.ledger.push({ day: state.day, text, amount });
  if (state.ledger.length > 8) state.ledger.splice(0, state.ledger.length - 8);
}

export function applyEndDay(state) {
  const { upkeep } = endDay(state);
  state.money -= upkeep;
  state.upkeepToday = upkeep;
  pushLedger(state, `Day ${state.day} upkeep -$${upkeep}`, -upkeep);
  state.customers = [];
  state.day += 1;
  state.dayTimerMs = 0;
  state.servedToday = 0;
  state.earnedToday = 0;
  // Diagnosis harian direset; angka hari yang baru selesai sudah disalin
  // ke state.dayReport oleh finishDay (main.js) sebelum pemanggilan ini.
  state.stats.missedUnlitToday = 0;
  state.stats.missedCravingToday = 0;
  state.stats.halfPriceToday = 0;
  if (state.money < 0) {
    state.phase = 'lost';
  } else if (state.day > CONFIG.totalDays) {
    state.phase = state.money >= CONFIG.winMoney ? 'won' : 'lost';
  }
  if (state.phase !== 'won' && state.phase !== 'lost') {
    // Craving hari berikut = forecast yang sudah di-pre-roll di createState
    // (ekonomi lain tidak berubah: harga, upkeep, bonus ×2 tetap).
    state.dailyCraving = (state.forecast && state.forecast[state.day - 1])
      || state.rng.pick(CONFIG.cravings);
  }
}
