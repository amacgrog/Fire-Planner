// Draws the Monte Carlo chart

import { logScale } from '../../core/chart-prefs.js';
import { compact } from '../../core/format/numbers.js';
import { ageAxisTicks, logTicks, niceTicks } from '../../core/format/charts.js';
import { mode, state } from '../../core/store.js';
import { plotPad } from './plot-pad.js';
import { chartAxisColor, chartGridColor, chartZeroLineColor } from './chart-colors.js';

  // Renders a Monte Carlo run as a percentile "fan" (10-90 and 25-75 bands
  // plus a median line) rather than one line per path — with 500-2000 paths,
  // drawing every path individually would be unreadable and slow. Shares the
  // axis/gridline/log-scale logic with renderChart by design, kept as a
  // parallel implementation to avoid destabilizing that function.
  // The last Monte Carlo draw's plot pads and y labels (__test_chartPads).
  export let lastMcDraw = null;
  export function renderMonteCarloChart(summary) {
    const canvas = document.getElementById('chart'),
      rect = canvas.getBoundingClientRect(),
      dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(600, rect.width * dpr);
    canvas.height = Math.max(300, rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const w = canvas.width / dpr,
      h = canvas.height / dpr;
    const maxAge = state.ageA + summary.projectionYears;
    const bands = summary.bands[mode === 'real' ? 'real' : 'nominal'];
    const all = bands.flatMap((b) => [b.p10, b.p90]);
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
    ctx.font = '12px Inter,system-ui';
    const ticks = logScale ? logTicks(floor, Math.pow(10, logMax)) : niceTicks(min, max, 5),
      labels = ticks.map((val) => compact(val)),
      p = plotPad(ctx, labels);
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
    const drawBand = (hiKey, loKey, fill) => {
      ctx.beginPath();
      bands.forEach((b, i) => {
        const px = x(state.ageA + b.year),
          py = y(b[hiKey]);
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      });
      for (let i = bands.length - 1; i >= 0; i--) {
        const px = x(state.ageA + bands[i].year),
          py = y(bands[i][loKey]);
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    lastMcDraw = { p, labels };
    drawBand('p90', 'p10', 'rgba(37,99,235,0.12)');
    drawBand('p75', 'p25', 'rgba(37,99,235,0.26)');
    ctx.beginPath();
    bands.forEach((b, i) => {
      const px = x(state.ageA + b.year),
        py = y(b.p50);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const drawRetirementMarker = (chartAge, label, color, offset = 0) => {
      if (chartAge < state.ageA || chartAge > maxAge) return;
      const rx = x(chartAge);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(rx, p.t);
      ctx.lineTo(rx, h - p.b);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, rx + 2, p.t + 2 + offset);
    };
    drawRetirementMarker(state.retireAgeA, state.singlePerson ? 'Retire' : 'A retires', '#475569');
    if (!state.singlePerson)
      drawRetirementMarker(
        state.ageA + (state.retireAgeB - state.ageB),
        'B retires',
        '#0e7490',
        14,
      );
  }
