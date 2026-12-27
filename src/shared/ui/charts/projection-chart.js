// Draws the main projection chart

import { canvasWidth } from './canvas-width.js';
import { chartView, logScale } from '../../core/chart-prefs.js';
import { compact } from '../../core/format/numbers.js';
import { investmentsEnd } from '../../core/format/answer-text.js';
import { ageAxisTicks, balanceValue, logTicks, niceTicks } from '../../core/format/charts.js';
import { spreadLabels } from '../../core/format/chart-labels.js';
import { marketScenarioWindows, unionWindows } from '../../core/format/market-scenario-text.js';
import { state } from '../../core/store.js';
import { scenarioSnapshot } from '../plans/market-scenario-snapshot.js';
import { isPhone } from '../layout/phone-only.js';
import { plotPad } from './plot-pad.js';
import { chartAxisColor, chartGridColor, chartInkColor, chartZeroLineColor, isDarkTheme } from './chart-colors.js';
import { drawRetirementMarkers } from './retirement-markers.js';

  // The space between the plot and the line-end labels, crossed by a short line from each line's end to its label.
  const END_GAP = 12;
  // Names each line at its right end (its series' endLabel), in the widened right pad; the labels are kept apart.
  function drawEndLabels(ctx, series, valueFn, { y, p, w, h }) {
    const ys = series.map((s) => y(valueFn(s.sim.rows.at(-1)))),
      at = spreadLabels(ys, 16, p.t + 6, h - p.b - 6),
      x0 = w - p.r;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    series.forEach((s, i) => {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, ys[i]);
      ctx.lineTo(x0 + END_GAP - 3, at[i]);
      ctx.stroke();
      ctx.fillStyle = chartInkColor();
      ctx.fillText(s.endLabel, x0 + END_GAP, at[i]);
    });
    ctx.restore();
    return series.map((s, i) => ({ label: s.endLabel, y: at[i] }));
  }
  // series: { sim, color, label (the readout's), highlight (heavier, drawn on top), dash (a canvas dash pattern), endLabel (drawn
  // at the line's end where the chart is wide: above 820 px and at least 640 px across) }.
  // opts.marketBand: shade the ages a running market scenario changes (the projection views pass it, the historical view does not).
  // opts.plan: the plan's own run, the one the tile and the verdict read, for the "Savings run out" mark (the projection views).
  export function renderChart(series, valueFn = (r) => balanceValue(r.total, r), opts = {}) {
    const canvas = document.getElementById('chart'),
      rect = canvas.getBoundingClientRect(),
      dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvasWidth(canvas, dpr);
    canvas.height = Math.max(300, rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const w = canvas.width / dpr,
      h = canvas.height / dpr;
    const all = series.flatMap((s) => s.sim.rows.map(valueFn)),
      maxAge = series[0].sim.rows.at(-1).age;
    let min = Math.min(0, ...all),
      max = Math.max(1, ...all);
    if (min < 0) min *= 1.1;
    max *= 1.08;
    let y, floor, logMin, logMax;
    if (logScale) {
      floor = Math.max(1, max * 0.0005);
      logMax = Math.log10(Math.max(max, floor * 10));
      logMin = Math.log10(floor);
    }
    // The y ticks and their labels come first: on the phone the left pad is sized to the widest label (plotPad).
    ctx.font = '12px "Libre Franklin",Arial,sans-serif';
    const ticks = logScale ? logTicks(floor, Math.pow(10, logMax)) : niceTicks(min, max, 5),
      labels = ticks.map((val) => compact(val)),
      endLabels = !isPhone() && w >= 640 && series.every((s) => s.endLabel),
      p = plotPad(ctx, labels);
    if (endLabels) p.r = END_GAP + Math.ceil(Math.max(...series.map((s) => ctx.measureText(s.endLabel).width))) + 2;
    const x = (age) => p.l + ((age - state.ageA) / (maxAge - state.ageA)) * (w - p.l - p.r);
    if (logScale) {
      y = (v) =>
        p.t + ((logMax - Math.log10(Math.max(v, floor))) / (logMax - logMin)) * (h - p.t - p.b);
    } else {
      y = (v) => p.t + ((max - v) / (max - min)) * (h - p.t - p.b);
    }
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = chartAxisColor();
    ctx.strokeStyle = chartGridColor();
    ctx.lineWidth = 1;
    ticks.forEach((val, i) => {
      const yy = y(val);
      ctx.beginPath();
      ctx.moveTo(p.l, yy);
      ctx.lineTo(w - p.r, yy);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[i], p.l - 9, yy);
    });
    ageAxisTicks(state.ageA, maxAge).forEach(({ age, label }) => {
      ctx.fillStyle = chartAxisColor();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, x(age), h - p.b + 10);
    });
    if (!logScale) {
      const zero = y(0);
      ctx.strokeStyle = chartZeroLineColor();
      ctx.beginPath();
      ctx.moveTo(p.l, zero);
      ctx.lineTo(w - p.r, zero);
      ctx.stroke();
    }
    if (opts.marketBand && scenarioSnapshot !== null && state.marketScenario) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.l, p.t, w - p.l - p.r, h - p.t - p.b);
      ctx.clip();
      ctx.fillStyle = isDarkTheme() ? 'rgba(220,76,100,.14)' : 'rgba(220,76,100,.08)';
      for (const win of unionWindows(marketScenarioWindows(state.marketScenario, state))) {
        const x0 = x(win.fromAge);
        ctx.fillRect(x0, p.t, x(win.toAge + 1) - x0, h - p.t - p.b);
      }
      ctx.restore();
    }
    const drawLine = ({ sim, color, highlight, dash }) => {
      ctx.beginPath();
      sim.rows.forEach((r, i) => {
        const px = x(r.age),
          py = y(valueFn(r));
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = highlight ? 3 : 2;
      ctx.globalAlpha = highlight ? 1 : 0.8;
      if (dash) ctx.setLineDash(dash);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    };
    // The highlighted line last, so no other line covers it.
    series.forEach((s) => !s.highlight && drawLine(s));
    series.forEach((s) => s.highlight && drawLine(s));
    const ends = endLabels ? drawEndLabels(ctx, series, valueFn, { y, p, w, h }) : [];
    // Not the highlighted line's run: the CAGR view draws the return rounded to a tenth, whose savings can end in another year.
    const end = opts.plan && investmentsEnd(opts.plan, state);
    const markers = drawRetirementMarkers(ctx, { x, maxAge, p, w, h, runOut: end?.byHome ? { age: end.age, label: end.mark } : null });
    // labels and view: the y labels drawn and the chart view it was drawn for (__test_chartPads); markers and ends: the
    // retirement and run-out markers and the line-end labels drawn (__test_chartMarks).
    // Every line named at its end: the card needs no key above 820 px (CSS).
    document.getElementById('mainChartCard').classList.toggle('chart-lines-named', ends.length === series.length);
    lastChart = { series, valueFn, opts, x, y, p, w, h, maxAge, labels, markers, ends, view: chartView };
  }
  export let lastChart = null;
