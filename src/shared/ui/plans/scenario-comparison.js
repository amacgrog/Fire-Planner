// Scenario metrics and the side-by-side comparison

import { retireShort } from '../../core/format/retire-text.js';
import { canvasWidth } from '../charts/canvas-width.js';
import { escapeHtml, compact, money } from '../../core/format/numbers.js';
import { simulate } from '../../core/projection/simulate.js';
import { ageScale, investmentsEnd } from '../../core/format/answer-text.js';
import { retirementDay } from '../../core/projection/retirement-row.js';
import { deltaAge, deltaMoney, overlayColors, overlayColorsDark } from '../../core/analysis/scenario-helpers.js';
import { balanceValue } from '../../core/format/charts.js';
import { compareIds, scenarios, state } from '../../core/store.js';
import { withTemporaryState } from '../../core/edits.js';
import { chartAxisColor, chartGridColor, chartZeroLineColor, isDarkTheme } from '../charts/chart-colors.js';
import { isReady } from '../../core/inputs/setup-record.js';
import { planReady } from './plan-ready.js';
import { scenarioSnapshot } from './market-scenario-snapshot.js';
import { normalizeState } from '#country/ui/seam-normalizeState';

  const overlayColor = (i) => {
    const colors = isDarkTheme() ? overlayColorsDark : overlayColors;
    return colors[i % colors.length];
  };

  export function computeScenarioMetrics(scenarioState) {
    return withTemporaryState(normalizeState(scenarioState, { save: true }), () => {
      const sim = simulate();
      const retirement = retirementDay(sim.rows, sim.retirementYear),
        end = sim.rows.at(-1),
        invest = investmentsEnd(sim, state),
        scale = ageScale(state);
      return {
        retireLabel: retireShort(state, (a) => `Age ${a}`, (a, b) => `A ${a} / B ${b}`),
        investableAtRetirement: balanceValue(retirement.investable, retirement),
        netWorthAtRetirement: balanceValue(retirement.total, retirement),
        lastsTo: invest.age === null ? invest.text : `${invest.text} (${invest.byHome ? 'then the home' : 'run out'})`,
        lastsToAge: invest.age === null ? scale.end : invest.age + scale.shift,
        depleted: invest.age !== null,
        endAssets: balanceValue(end.total, end),
      };
    });
  }
  function computeOverlaySeriesFor(name, scenarioState) {
    const rows = withTemporaryState(normalizeState(scenarioState, { save: true }), () => {
      const sim = simulate();
      return sim.rows.map((r) => ({ age: r.age, value: balanceValue(r.total, r) }));
    });
    return { name, rows };
  }
  // How many times the overlay chart was drawn (a test reads it: a card the person hid is not drawn).
  export let overlayDraws = 0;
  // The `hidden` writes always run (a conditional card's presence must stay current while it is user-hidden: the layout list
  // and revealCard read it); the series and the canvas are skipped while the person hid the card (card-user-hidden): one
  // projection per compared scenario. Un-hiding renders once. The phone's card screen shows a hidden card (phone-card-shown,
  // set before its render): it is drawn then.
  function renderOverlayChart(active) {
    const card = document.getElementById('overlayCard'),
      canvas = document.getElementById('overlayChart'),
      legend = document.getElementById('overlayLegend');
    if (!active.length) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    if (card.classList.contains('card-user-hidden') && !card.classList.contains('phone-card-shown')) return;
    overlayDraws++;
    const series = [
      computeOverlaySeriesFor(scenarioSnapshot ? 'Current (market scenario)' : 'Current (live inputs)', state),
      ...active.map((sc) => computeOverlaySeriesFor(sc.name, sc.state)),
    ];
    legend.innerHTML = series
      .map(
        (s, i) =>
          `<span><i class="swatch" style="background:${overlayColor(i)}"></i><span>${escapeHtml(s.name)}</span></span>`,
      )
      .join('');
    const rect = canvas.getBoundingClientRect(),
      dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvasWidth(canvas, dpr);
    canvas.height = Math.max(300, rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const w = canvas.width / dpr,
      h = canvas.height / dpr,
      p = { l: 66, r: 18, t: 16, b: 40 };
    const minAge = Math.min(...series.map((s) => s.rows[0].age)),
      maxAge = Math.max(...series.map((s) => s.rows.at(-1).age)),
      ageSpan = maxAge - minAge || 1;
    const all = series.flatMap((s) => s.rows.map((r) => r.value));
    let min = Math.min(0, ...all),
      max = Math.max(1, ...all);
    if (min < 0) min *= 1.1;
    max *= 1.08;
    const x = (age) => p.l + ((age - minAge) / ageSpan) * (w - p.l - p.r),
      y = (v) => p.t + ((max - v) / (max - min || 1)) * (h - p.t - p.b);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '12px "Libre Franklin",Arial,sans-serif';
    ctx.fillStyle = chartAxisColor();
    ctx.strokeStyle = chartGridColor();
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const val = min + (max - min) * (i / 5),
        yy = y(val);
      ctx.beginPath();
      ctx.moveTo(p.l, yy);
      ctx.lineTo(w - p.r, yy);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(compact(val), p.l - 9, yy);
    }
    // Deliberately NOT run through xAxisLabel(): each overlaid scenario
    // was simulated under its own saved `state` (computeOverlaySeriesFor
    // swaps `state` in and restores it after), so these ages aren't all
    // relative to the live state.ageA the way a single chart's rows are
    // — converting to calendar year or Partner B's age here would silently
    // mix each scenario's own timeline with the currently-live one's.
    Array.from({ length: 7 }, (_, i) => Math.round(minAge + ageSpan * (i / 6)))
      .filter((v, i, a) => a.indexOf(v) === i)
      .forEach((age) => {
        ctx.fillStyle = chartAxisColor();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(age, x(age), h - p.b + 10);
      });
    const zero = y(0);
    ctx.strokeStyle = chartZeroLineColor();
    ctx.beginPath();
    ctx.moveTo(p.l, zero);
    ctx.lineTo(w - p.r, zero);
    ctx.stroke();
    series.forEach((s, i) => {
      ctx.beginPath();
      s.rows.forEach((r, ri) => {
        const px = x(r.age),
          py = y(r.value);
        ri ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      ctx.strokeStyle = overlayColor(i);
      ctx.lineWidth = i === 0 ? 3 : 2;
      ctx.stroke();
    });
  }
  // Writes the comparison and overlay cards' `hidden` (after refreshShelfLines() in render(), and alone from scenarios.js), then
  // `card-lines-change` on document, so Explore (explore.js) dims or lights their tiles.
  export function renderScenarioComparison() {
    paintScenarioComparison();
    document.dispatchEvent(new CustomEvent('card-lines-change'));
  }
  function paintScenarioComparison() {
    const compareCard = document.getElementById('scenarioCompareCard'),
      compareRows = document.getElementById('scenarioCompareRows');
    // Only finished plans have results to compare.
    const active = planReady() ? scenarios.filter((sc) => compareIds.has(sc.id) && isReady(sc.state)) : [];
    compareCard.hidden = active.length === 0;
    renderOverlayChart(active);
    if (!active.length) {
      compareRows.innerHTML = '';
      return;
    }
    // The metrics and the rows are skipped while the person hid the card (one projection per compared scenario), unless the
    // phone's card screen shows it; the `hidden` write above always runs.
    if (compareCard.classList.contains('card-user-hidden') && !compareCard.classList.contains('phone-card-shown')) return;
    const current = computeScenarioMetrics(state);
    const rows = [
      { name: scenarioSnapshot ? 'Current (market scenario)' : 'Current (live inputs)', ...current, isCurrent: true },
      ...active.map((sc) => ({ name: sc.name, ...computeScenarioMetrics(sc.state) })),
    ];
    compareRows.innerHTML = rows
      .map(
        (r) =>
          `<tr><td><b>${escapeHtml(r.name)}</b></td><td>${r.retireLabel}</td><td>${money(r.investableAtRetirement)}${r.isCurrent ? '' : deltaMoney(r.investableAtRetirement - current.investableAtRetirement)}</td><td>${money(r.netWorthAtRetirement)}${r.isCurrent ? '' : deltaMoney(r.netWorthAtRetirement - current.netWorthAtRetirement)}</td><td><span class="table-status ${r.depleted ? 'fail' : ''}">${r.lastsTo}</span>${r.isCurrent ? '' : deltaAge(r.lastsToAge - current.lastsToAge)}</td><td>${money(r.endAssets)}${r.isCurrent ? '' : deltaMoney(r.endAssets - current.endAssets)}</td></tr>`,
      )
      .join('');
  }
