// Draws the dashed retirement lines and their labels on the projection, historical and Monte Carlo charts

import { placeMarkerLabels } from '../../core/format/chart-labels.js';
import { state } from '../../core/store.js';
import { chartHaloColor, isDarkTheme } from './chart-colors.js';

  const ROW_H = 16;
  // ctx has its font set; x maps Partner A's age to a pixel. One line per partner whose retirement is on the axis, or one
  // "Both retire" when they retire together. The labels sit beside their lines, on the card's color, clear of each other
  // (placeMarkerLabels). Returns what it drew: { label, x, left, top, width } each, in the canvas's CSS pixels.
  export function drawRetirementMarkers(ctx, { x, maxAge, p, w, h }) {
    const dark = isDarkTheme(),
      colorA = dark ? '#d8d6c6' : '#1e201b',
      colorB = dark ? '#f08a86' : '#bf2f36',
      ageOfB = state.ageA + (state.retireAgeB - state.ageB);
    let marks = [{ age: state.retireAgeA, label: state.singlePerson ? 'Retire' : 'A retires', color: colorA }];
    if (!state.singlePerson) {
      if (Math.abs(ageOfB - state.retireAgeA) < 1e-6) marks[0].label = 'Both retire';
      else marks.push({ age: ageOfB, label: 'B retires', color: colorB });
    }
    marks = marks
      .filter((m) => m.age >= state.ageA && m.age <= maxAge)
      .map((m) => ({ ...m, x: x(m.age), width: ctx.measureText(m.label).width }));
    if (!marks.length) return [];
    const places = placeMarkerLabels(marks, { left: p.l, right: w - p.r });
    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const m of marks) {
      ctx.strokeStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(m.x, p.t);
      ctx.lineTo(m.x, h - p.b);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const drawn = marks.map((m, i) => {
      const left = places[i].left,
        top = p.t + 2 + places[i].row * ROW_H;
      ctx.fillStyle = chartHaloColor();
      ctx.fillRect(left - 3, top - 2, m.width + 6, ROW_H - 1);
      ctx.fillStyle = m.color;
      ctx.fillText(m.label, left, top);
      return { label: m.label, x: m.x, left, top, width: m.width };
    });
    ctx.restore();
    return drawn;
  }
