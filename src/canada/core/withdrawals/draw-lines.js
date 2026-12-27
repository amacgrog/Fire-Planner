// Canada income lines the RRSP draws and the meltdown can stop at, and the room left under one

import { figures } from '../tax/year-tables.js';
import { taxIndexFactor } from '../../../shared/core/projection/year-factors.js';

  // A line is one person's net income (`income` picks it from the plan's year tables, year-tables.js; indexed with the plan). 'zero' is no RRSP money beyond the RRIF minimum, which is
  // what keeps GIS and the other income-tested benefits; 'none' is no line at all.
  export const DRAW_LINES = [
    { id: 'zero', income: () => 0, label: 'no RRSP beyond the RRIF minimum' },
    { id: 'basic', income: (T) => T.bpaMin + T.bpaEnhanced, label: 'the basic personal amount' },
    { id: 'age', income: (T) => T.ageThreshold, label: 'the income where the age amount starts to shrink' },
    { id: 'b14', income: (T) => T.fedCaps[0], label: 'the top of the 14% bracket' },
    { id: 'oas', income: (T) => T.oasRecoveryThreshold, label: 'the income where OAS recovery starts' },
    { id: 'b20', income: (T) => T.fedCaps[1], label: 'the top of the 20.5% bracket' },
    { id: 'b26', income: (T) => T.fedCaps[2], label: 'the top of the 26% bracket' },
  ];
  export const DRAW_LINE_IDS = ['none', 'zero', 'basic', 'age', 'b14', 'oas', 'b20', 'b26'];
  export const DRAW_ORDERS = ['taxable', 'rrsp'];
  export function lineIncome(ctx, id, yearIndex) {
    for (let i = 0; i < DRAW_LINES.length; i++) if (DRAW_LINES[i].id === id) return DRAW_LINES[i].income(figures(ctx)) * taxIndexFactor(ctx, yearIndex);
    return Infinity;
  }
  // How much more RRSP / RRIF money the household can draw before a partner's net income passes the line. A draw takes both partners'
  // money in proportion to their balances (tradShareA), so the partner who gets there first sets the limit; a partner with none of
  // the money sets no limit. Gains count at the 50% inclusion, half on each return.
  export function rrspRoomUnder(wd) {
    const line = wd.drawLine;
    if (line === Infinity) return Infinity;
    const p = wd.profile,
      half = Math.max(0, wd.taxableGainGross) * 0.5;
    if (p.singlePerson) return Math.max(0, line - (p.otherA + wd.traditionalGross + half));
    const share = p.tradShareA === undefined ? 0.5 : p.tradShareA,
      meltA = p.meltA || 0,
      meltB = p.meltB || 0,
      drawnA = p.drawnA || 0,
      drawnAll = p.drawnAll || 0,
      drawn = wd.traditionalGross - meltA - meltB - drawnAll,
      roomA = share > 1e-9 ? (line - (p.otherA + meltA + (drawnA + drawn * share) + half / 2)) / share : Infinity,
      roomB = share < 1 - 1e-9 ? (line - (p.otherB + meltB + (drawnAll - drawnA + drawn * (1 - share)) + half / 2)) / (1 - share) : Infinity;
    return Math.max(0, Math.min(roomA, roomB));
  }
