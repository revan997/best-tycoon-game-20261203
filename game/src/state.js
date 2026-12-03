// State game: uang, hari, plot 5x3, customer, ledger, dan statistik run.
import { CONFIG } from './config.js';
import { makeRng } from './random.js';

export function slotIndex(col, row) { return row * CONFIG.cols + col; }

export function plotAt(state, col, row) {
  if (col < 0 || col >= CONFIG.cols || row < 0 || row >= CONFIG.rows) return null;
  return state.plots[slotIndex(col, row)];
}

export function isLit(state, slotIndex) {
  const col = slotIndex % CONFIG.cols;
  const row = Math.floor(slotIndex / CONFIG.cols);
  const neighbours = [[col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]];
  return neighbours.some(([c, r]) => {
    const plot = plotAt(state, c, r);
    return plot !== null && plot.buildingId === 'lantern';
  });
}

export function createState(seed) {
  const rng = makeRng(seed);
  // Pre-roll craving 7 hari ke depan: demand bergeser terlihat di strip
  // FORECAST, dan applyEndDay tinggal memakai forecast[day-1] (deterministik
  // dari seed yang sama — bukan roll acak baru tiap hari).
  const forecast = Array.from({ length: CONFIG.totalDays }, () => rng.pick(CONFIG.cravings));
  const state = {
    seed,
    rng,
    money: CONFIG.startMoney,
    day: 1,
    phase: 'title',
    plots: Array(CONFIG.cols * CONFIG.rows).fill(null),
    customers: [],
    ledger: [],
    stats: { earned: 0, spent: 0, served: 0, angry: 0 },
    forecast,
    dailyCraving: forecast[0],
    dayTimerMs: 0,
    servedToday: 0,
    earnedToday: 0,
    upkeepToday: 0,
    customerSeq: 0,
  };
  return state;
}
