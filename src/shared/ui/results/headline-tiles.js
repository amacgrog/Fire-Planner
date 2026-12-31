// The dashboard headline tiles and their safe-withdrawal-rate boxes

import { state } from '../../core/store.js';
import { applyEdit, closeEdit } from '../../core/edits.js';
import { saveInputs } from '../plans/autosave.js';
import { flushRender, scheduleRender } from './render-scheduler.js';
import { isPhone, onPhoneChange, phoneToggle, setToggleExpanded } from '../layout/phone-only.js';

  // The phone's open tile (null when none): its detail is the full-width row #metricDetail, built on open and removed on close.
  let openTile = null;
  // Points the detail's notch at the open tile's centre (px from the detail's left).
  function placeNotch() {
    const detail = document.getElementById('metricDetail');
    if (!openTile || !detail) return;
    const t = openTile.getBoundingClientRect(), d = detail.getBoundingClientRect();
    detail.style.setProperty('--notch-x', `${t.left + t.width / 2 - d.left}px`);
  }
  // Opens or closes a headline tile on the phone. Open: a full-width row #metricDetail (no markup: made here) goes right after
  // the tile's row of the grid, and the tile's children after its strong (the sub lines)
  // move into it under a title with the full kicker; the tiles never move (the open tile keeps its short
  // kicker, so its row does not grow). Close: those children go back after
  // the strong in their order and the row is removed. One tile is open at a time.
  function setTileOpen(tile, open) {
    if (open === (openTile === tile)) return;
    if (openTile) {
      const was = openTile, detail = document.getElementById('metricDetail'), kicker = was.querySelector(':scope > .kicker');
      if (detail) {
        was.querySelector(':scope > strong').after(...[...detail.children].slice(1));
        detail.remove();
      }
      was.classList.remove('metric-open');
      setToggleExpanded(kicker, false);
      kicker.removeAttribute('aria-controls');
      openTile = null;
    }
    if (!open) return;
    const kicker = tile.querySelector(':scope > .kicker'), strong = tile.querySelector(':scope > strong');
    const rowEnd = [...tile.parentElement.querySelectorAll(':scope > .metric')].filter((t) => t.offsetTop === tile.offsetTop).at(-1);
    const detail = document.createElement('div');
    detail.className = 'metric-detail';
    detail.id = 'metricDetail';
    detail.setAttribute('role', 'region');
    detail.setAttribute('aria-label', `${kicker.textContent} details`);
    const title = document.createElement('div');
    title.className = 'metric-detail-title';
    title.textContent = kicker.textContent;
    const parts = [];
    for (let n = strong.nextElementSibling; n; n = n.nextElementSibling) parts.push(n);
    detail.append(title, ...parts);
    rowEnd.after(detail);
    tile.classList.add('metric-open');
    openTile = tile;
    setToggleExpanded(kicker, true);
    kicker.setAttribute('aria-controls', 'metricDetail');
    placeNotch();
  }

  export function wireHeadlineTiles() {
    // The phone's tiles (820 px and under): two to a row, compact; a tap on a tile (or Enter / Space on its kicker) shows its
    // detail in a row of its own (setTileOpen). A click inside the detail is not on a tile, so it never closes it.
    const primary = document.querySelector('.metrics-primary');
    primary.querySelectorAll(':scope > .metric > .kicker').forEach((k) => phoneToggle(k));
    primary.addEventListener('click', (e) => {
      if (!isPhone()) return;
      const tile = e.target.closest('.metric');
      if (tile && tile.parentElement === primary) setTileOpen(tile, openTile !== tile);
    });
    onPhoneChange(() => {
      if (openTile) setTileOpen(openTile, false);
    });
    window.addEventListener('resize', placeNotch);
    // Safe-withdrawal-rate boxes on More results' two nest-egg tiles: two inputs,
    // one state value (state.fiWithdrawalRate), kept in sync by syncControls().
    const swrLabel = (b, a) =>
      b.fiWithdrawalRate === a.fiWithdrawalRate ? 'Withdrawal rate' : `Withdrawal rate: ${b.fiWithdrawalRate}% → ${a.fiWithdrawalRate}%`;
    document.querySelectorAll('.swr-input').forEach((input) => {
      input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        if (!Number.isFinite(v) || v < 0.5 || v > 15) return;
        applyEdit(swrLabel, (s) => {
          s.fiWithdrawalRate = v;
        }, { merge: 'field:fiWithdrawalRate' });
        document.querySelectorAll('.swr-input').forEach((o) => {
          if (o !== input) o.value = String(v);
        });
        scheduleRender(input);
        saveInputs();
      });
      input.addEventListener('change', () => {
        closeEdit('field:fiWithdrawalRate');
        flushRender();
      });
      input.addEventListener('blur', () => {
        closeEdit('field:fiWithdrawalRate');
        input.value = String(state.fiWithdrawalRate);
      });
    });
  }
