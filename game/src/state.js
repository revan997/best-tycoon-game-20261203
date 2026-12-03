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
    dailyCraving: rng.pick(CONFIG.cravings),
    dayTimerMs: 0,
    servedToday: 0,
    earnedToday: 0,
    upkeepToday: 0,
    customerSeq: 0,
  };
  return state;
}
