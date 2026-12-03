// Spawn, jalan, craving, dan kesabaran customer pasar malam.
import { CONFIG } from './config.js';
import { isLit } from './state.js';
import { sellPrice } from './economy.js';

const WALK_SPEED_PCT_PER_S = 14; // % posisi plot per detik
const GATE_X = 50;
const GATE_Y = 104;

function slotCenter(slot) {
  const col = slot % CONFIG.cols;
  const row = Math.floor(slot / CONFIG.cols);
  return { x: ((col + 0.5) / CONFIG.cols) * 100, y: ((row + 0.5) / CONFIG.rows) * 100 };
}

export function customersToday(state) {
  let magnets = 0;
  for (const plot of state.plots) {
    if (plot !== null && plot.buildingId === 'firework') magnets += 1;
  }
  return CONFIG.baseCustomersPerDay + magnets * 2 + (state.day - 1);
}

export function spawnCustomer(state) {
  const craving = state.rng.pick(CONFIG.cravings);
  const candidates = [];
  state.plots.forEach((plot, i) => {
    if (plot !== null && plot.buildingId === craving) {
      candidates.push({ slot: i, weight: isLit(state, i) ? 1 : CONFIG.unlitAttract });
    }
  });
  let targetSlot = null;
  if (candidates.length > 0) {
    let total = 0;
    for (const c of candidates) total += c.weight;
    let roll = state.rng.next() * total;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) { targetSlot = c.slot; break; }
    }
    if (targetSlot === null) targetSlot = candidates[candidates.length - 1].slot;
  }
  const target = targetSlot !== null ? slotCenter(targetSlot) : { x: 50, y: 50 };
  const patienceMax = 12000 + state.rng.int(0, 6000);
  const customer = {
    id: ++state.customerSeq,
    craving,
    x: GATE_X + state.rng.int(-12, 12),
    y: GATE_Y,
    tx: target.x,
    ty: target.y,
    patienceMs: patienceMax,
    patienceMax,
    state: 'walk',
    targetSlot,
    paid: 0,
    serveLeftMs: 0,
  };
  state.customers.push(customer);
  return customer;
}

function moveToward(c, dtMs) {
  const dx = c.tx - c.x;
  const dy = c.ty - c.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) return true;
  const step = (WALK_SPEED_PCT_PER_S * dtMs) / 1000;
  if (step >= dist) { c.x = c.tx; c.y = c.ty; return true; }
  c.x += (dx / dist) * step;
  c.y += (dy / dist) * step;
  return false;
}

function sendHome(c) {
  c.tx = GATE_X;
  c.ty = GATE_Y;
}

function pushLedger(state, text, amount) {
  state.ledger.push({ day: state.day, text, amount });
  if (state.ledger.length > 8) state.ledger.splice(0, state.ledger.length - 8);
}

export function updateCustomers(state, dtMs) {
  for (const c of state.customers) {
    if (c.state === 'walk') {
      c.patienceMs -= dtMs;
      if (c.patienceMs <= 0) {
        c.state = 'angry';
        state.stats.angry += 1;
        sendHome(c);
        continue;
      }
      if (moveToward(c, dtMs)) {
        if (c.targetSlot === null) {
          c.state = 'angry';
          state.stats.angry += 1;
          sendHome(c);
          continue;
        }
        const plot = state.plots[c.targetSlot];
        if (plot === null || plot.buildingId !== c.craving) {
          c.state = 'angry';
          state.stats.angry += 1;
          sendHome(c);
          continue;
        }
        c.state = 'queue';
        c.serveLeftMs = CONFIG.buildings[c.craving].serveMs;
      }
    } else if (c.state === 'queue') {
      c.patienceMs -= dtMs;
      c.serveLeftMs -= dtMs;
      if (c.patienceMs <= 0 && c.serveLeftMs > 0) {
        c.state = 'angry';
        state.stats.angry += 1;
        sendHome(c);
        continue;
      }
      if (c.serveLeftMs <= 0) {
        const plot = state.plots[c.targetSlot];
        const lit = isLit(state, c.targetSlot);
        const price = sellPrice(state, c.craving, plot.level, lit);
        c.paid = price;
        c.state = 'served';
        state.money += price;
        state.stats.earned += price;
        state.stats.served += 1;
        state.earnedToday += price;
        state.servedToday += 1;
        pushLedger(state, `+$${price} ${CONFIG.buildings[c.craving].name}`, price);
        sendHome(c);
      }
    } else if (c.state === 'served' || c.state === 'angry') {
      moveToward(c, dtMs);
    }
  }
  state.customers = state.customers.filter((c) => {
    const leaving = c.state === 'served' || c.state === 'angry';
    return !(leaving && c.y >= GATE_Y - 0.5 && Math.abs(c.x - GATE_X) < 1);
  });
}
