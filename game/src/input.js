// input.js — klik: pilih slot, build, upgrade, kartu customer, tombol.
import { CONFIG } from './config.js';
import { upgradeCost, sellPrice } from './economy.js';
import { isLit } from './state.js';
import { showToast } from './render.js';

const $ = (id) => document.getElementById(id);

export function bindInput(state, callbacks) {
  const cb = callbacks || {};
  // Cegah double-binding kalau main.js memanggil dua kali.
  if (document.body.dataset.inputBound) return;
  document.body.dataset.inputBound = '1';

  let selectedSlot = null; // slot yang sedang dipilih (palet build / panel lapak)

  function openPalette(i) {
    selectedSlot = i;
    $('build-palette').classList.add('open');
    $('slot-panel').classList.add('hidden');
  }
  function closePalette() {
    selectedSlot = null;
    $('build-palette').classList.remove('open');
  }
  function closeSlotPanel() {
    $('slot-panel').classList.add('hidden');
    if (selectedSlot !== null && state.plots[selectedSlot]) selectedSlot = null;
  }
  function closeCustomerCard() {
    if (cb.onCloseCard) cb.onCloseCard();
  }

  function firstEmptySlot() {
    for (let i = 0; i < state.plots.length; i++) {
      if (!state.plots[i]) return i;
    }
    return -1;
  }

  function openSlotPanel(i) {
    const plot = state.plots[i];
    if (!plot) return;
    const b = CONFIG.buildings[plot.buildingId];
    const lit = isLit(state, i);
    const price = b.kind === 'serve' ? sellPrice(state, plot.buildingId, plot.level, lit) : 0;
    const up = plot.level < 2 ? upgradeCost(plot.buildingId) : null;
    selectedSlot = i;
    $('slot-panel-title').textContent = b.icon + ' ' + b.name;
    $('slot-panel-body').innerHTML = '<div class="row"><span>Level</span><strong>'
      + (plot.level >= 2 ? '2 (MAX — golden roof)' : '1') + '</strong></div>'
      + '<div class="row"><span>Light</span><strong>' + (lit ? '💡 Lit — full earnings' : '🌑 Unlit — half earnings') + '</strong></div>'
      + (b.kind === 'serve'
        ? '<div class="row"><span>Earns</span><strong class="money">' + '$' + price + ' / customer</strong></div>'
        : '<div class="row"><span>Effect</span><strong>' + (b.kind === 'light' ? 'Lights 4 neighbours' : '+2 customers/day') + '</strong></div>')
      + '<div class="row"><span>Upkeep</span><strong class="cost">−$' + b.upkeep + '/day</strong></div>'
      + (up !== null
        ? '<div class="row"><span>Upgrade cost</span><strong>$' + up + ' (+50% price)</strong></div>'
        : '<div class="row"><span>Upgrade</span><strong>MAX level</strong></div>');
    $('btn-upgrade').disabled = up === null;
    $('btn-upgrade').textContent = up === null ? 'MAX LEVEL' : '⬆ UPGRADE ($' + up + ')';
    $('btn-sell').style.display = cb.onSell ? '' : 'none';
    $('slot-panel').classList.remove('hidden');
    $('build-palette').classList.remove('open');
  }

  /* ---- klik slot di grid plot ---- */
  $('plot').addEventListener('click', (e) => {
    const slotEl = e.target.closest('.slot');
    if (!slotEl) return;
    const i = Number(slotEl.dataset.slot);
    if (!state.plots[i]) {
      // Slot kosong -> buka palet build.
      openPalette(i);
      if (cb.onSelectSlot) cb.onSelectSlot(i);
    } else {
      // Lapak -> panel upgrade/jual.
      openSlotPanel(i);
    }
  });

  /* ---- klik kartu bangunan di palet ---- */
  $('build-palette').addEventListener('click', (e) => {
    const card = e.target.closest('.build-card');
    if (!card || card.classList.contains('disabled')) return;
    if (cb.onBuild) cb.onBuild(card.dataset.bid);
    closePalette();
  });
  $('btn-close-palette').addEventListener('click', closePalette);

  /* ---- tombol HUD ---- */
  $('btn-build').addEventListener('click', () => {
    const i = firstEmptySlot();
    if (i < 0) { showToast('No empty plots left! Sell a stall first.'); return; }
    openPalette(i);
    if (cb.onSelectSlot) cb.onSelectSlot(i);
  });
  $('btn-end-day').addEventListener('click', () => { if (cb.onEndDay) cb.onEndDay(); });

  /* ---- panel lapak: upgrade / jual / tutup ---- */
  $('btn-upgrade').addEventListener('click', () => {
    if (selectedSlot === null) return;
    if (cb.onUpgrade) cb.onUpgrade(selectedSlot);
    closeSlotPanel();
  });
  $('btn-sell').addEventListener('click', () => {
    if (selectedSlot === null) return;
    if (cb.onSell) cb.onSell(selectedSlot);
    closeSlotPanel();
  });
  $('btn-close-panel').addEventListener('click', closeSlotPanel);

  /* ---- klik customer -> kartu detail (delegasi di area plot) ---- */
  $('plot-wrap').addEventListener('click', (e) => {
    const custEl = e.target.closest('.customer');
    if (!custEl) return;
    if (cb.onCustomer) cb.onCustomer(custEl.dataset.cid);
  });
  $('customer-card-close').addEventListener('click', closeCustomerCard);

  /* ---- tombol layar title / day-end / end ---- */
  $('btn-start').addEventListener('click', () => { if (cb.onStart) cb.onStart(); });
  $('btn-again').addEventListener('click', () => { if (cb.onAgain) cb.onAgain(); });
  $('btn-next-day').addEventListener('click', () => {
    if (cb.onNextDay) cb.onNextDay();
    else if (cb.onStart) cb.onStart();
  });

  /* ---- keyboard: B = build, Enter = start, Esc = tutup ---- */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closePalette();
      closeSlotPanel();
      closeCustomerCard();
      return;
    }
    const playActive = $('screen-play').classList.contains('active');
    if ((e.key === 'b' || e.key === 'B') && playActive) {
      const i = firstEmptySlot();
      if (i < 0) { showToast('No empty plots left! Sell a stall first.'); return; }
      openPalette(i);
      if (cb.onSelectSlot) cb.onSelectSlot(i);
      return;
    }
    if (e.key === 'Enter') {
      if ($('screen-title').classList.contains('active')) {
        if (cb.onStart) cb.onStart();
      } else if ($('screen-dayend').classList.contains('active')) {
        if (cb.onNextDay) cb.onNextDay();
        else if (cb.onStart) cb.onStart();
      }
    }
  });
}
