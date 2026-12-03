// shots.js — staging screenshot via ?shot=start|play|build|profit&seed=N.
import { CONFIG } from './config.js';
import { spawnCustomer } from './customers.js';
import { spawnCoin } from './render.js';
import { setShotState } from './main.js';

// Pasar Hari 3: 6 bangunan, campur terang/gelap. Lampion di slot 1 menerangi
// slot 0 (noodle), 2 (tea) dan 6 (booth); toy Lv2 (slot 5) dan firework
// (slot 7) tidak diterangi.
function stageMarket(state) {
  state.plots = Array(CONFIG.cols * CONFIG.rows).fill(null);
  state.plots[0] = { buildingId: 'noodle', level: 1 };
  state.plots[1] = { buildingId: 'lantern', level: 1 };
  state.plots[2] = { buildingId: 'tea', level: 1 };
  state.plots[5] = { buildingId: 'toy', level: 2 };
  state.plots[6] = { buildingId: 'booth', level: 1 };
  state.plots[7] = { buildingId: 'firework', level: 1 };
  state.money = 742;
  state.day = 3;
  state.dailyCraving = 'noodle';
  // Forecast staging: D3 = noodle (cocok dailyCraving), hari berjalan disorot.
  state.forecast = ['tea', 'toy', 'noodle', 'booth', 'tea', 'toy', 'noodle'];
  state.dayTimerMs = 30000;
  state.servedToday = 6;
  state.earnedToday = 54;
  state.upkeepToday = 0;
  state.stats = { earned: 486, spent: 650, served: 18, angry: 2 };
  state.ledger = [
    { day: 3, text: '+$12 Tea House', amount: 12 },
    { day: 3, text: '+$6 Noodle Cart', amount: 6 },
    { day: 3, text: '+$18 Toy Stall', amount: 18 },
    { day: 3, text: '-$150 Game Booth', amount: -150 },
  ];
  state.customers = [];
  state.customerSeq = 0;
  const spots = [
    [16, 88], [32, 74], [50, 60], [68, 80], [84, 66],
  ];
  for (let i = 0; i < 5; i++) {
    const c = spawnCustomer(state);
    c.x = spots[i][0];
    c.y = spots[i][1];
    c.state = 'walk';
  }
}

export function applyShot(state, shotName) {
  if (shotName === 'start') {
    state.phase = 'title';
    setShotState('start');
    return;
  }
  if (shotName === 'play' || shotName === 'build') {
    stageMarket(state);
    // FEEL di gambar diam (kriteria 3): 1 customer sedang membayar (served,
    // wajah 😊) + 4 koin dibekukan di tengah animasi melayang di posisi beda.
    // Loop utama dibekukan saat shot aktif, jadi staging ini tidak bergerak.
    const payer = state.customers[1];
    if (payer) { payer.state = 'served'; payer.paid = 12; }
    spawnCoin(42, 88, 12, true);
    spawnCoin(48, 52, 18, true);
    spawnCoin(66, 68, 6, true);
    spawnCoin(58, 88, 12, true);
    state.phase = 'play';
    setShotState(shotName);
    return;
  }
  if (shotName === 'profit') {
    stageMarket(state);
    state.dayReport = { income: 186, upkeep: 9, profit: 177, stars: 3, served: 21 };
    state.servedToday = 21;
    state.earnedToday = 186;
    state.day = 4; // report-title menampilkan Hari 3 (state.day - 1)
    state.money = 742 + 177;
    state.phase = 'dayEnd';
    setShotState('profit');
    return;
  }
}
