// Canada withdrawal strategies: standard cascade and the bucket-step table

import { takeTraditional, takeTraditionalUpTo, solveTraditionalForNetFromNeed, solveTraditionalForNet, takeRoth } from './draws.js';
import { rrspRoomUnder } from './draw-lines.js';
import { takeTaxable, takeBondTaxable, takeCash, takeHomeEquity } from '../../../shared/core/withdrawals/draws.js';

  // More than this many dollars drawn over the need is cash (bankOvershoot), not rounding.
  const OVERSHOOT = 0.01;
  // Takes an RRSP draw's net off the need. A draw can net more than was asked where a benefit starts or stops in a step: the rest stays as a
  // negative need for bankOvershoot; a rounding overshoot is zero.
  function paid(wd, net) {
    const left = wd.need - net;
    wd.need = left > 0 || left < -OVERSHOOT ? left : 0;
  }
  // Smooth withdrawals (the only mix mode Canada has): the year's need is split
  // between taxable and RRSP/RRIF in proportion to their balances, shared by the
  // standard cascade and the bucket strategy. Returns false when smooth is off, so
  // the caller runs its own default order. `solver` is the solver's bracket for
  // the RRSP draw (the two strategies keep their own, see
  // solveTraditionalForNetFromNeed). Written against the take*() primitives so the
  // account model can change underneath.
  function drawSmoothStockAccounts(wd, solver) {
    if (!wd.ctx.inputs.smoothWithdrawals) return false;
    const { bal } = wd;
    const pool = bal.taxable + bal.traditional;
    if (pool > 0 && wd.need > 0) {
      const taxableShare = wd.need * (bal.taxable / pool),
        traditionalShare = wd.need * (bal.traditional / pool);
      wd.need -= takeTaxable(wd, 'taxable', taxableShare);
      if (traditionalShare > 0 && bal.traditional > 0)
        paid(wd, takeTraditionalUpTo(wd, traditionalShare, rrspRoomUnder(wd), solver));
    }
    return true;
  }
  const drawRrspTo = (wd, room) => {
    if (wd.need > 0 && wd.bal.traditional > 0 && room > 0)
      paid(wd, takeTraditionalUpTo(wd, wd.need, room, solveTraditionalForNetFromNeed));
  };
  // The stock accounts with a draw order or an income line set (the settings or a yearly plan), the same in both strategies: the
  // non-registered account and the RRSP / RRIF in the chosen order, the RRSP only up to the line; then the TFSA; then the RRSP money
  // above the line, so a line never leaves spending unpaid. With smooth withdrawals the first two are split by balance
  // instead, and what the line kept in the RRSP comes from the non-registered account.
  function drawStockAccounts(wd, solver) {
    if (!drawSmoothStockAccounts(wd, solver)) {
      if (wd.drawOrder === 'rrsp') drawRrspTo(wd, rrspRoomUnder(wd));
      if (wd.need > 0) wd.need -= takeTaxable(wd, 'taxable', wd.need);
      if (wd.drawOrder !== 'rrsp') drawRrspTo(wd, rrspRoomUnder(wd));
    } else if (wd.need > 0 && wd.drawLine !== Infinity) wd.need -= takeTaxable(wd, 'taxable', wd.need);
    if (wd.need > 0) wd.need -= takeRoth(wd, 'roth', wd.need);
    if (wd.drawLine !== Infinity) drawRrspTo(wd, Infinity);
  }
  // Whether the year is drawn as the planner always has: non-registered, RRSP, TFSA, no line.
  const plainOrder = (wd) => wd.drawOrder !== 'rrsp' && wd.drawLine === Infinity;
  // The bucket strategy's draws, one per bucket, in the two orders (built once, not per year).
  export const BUCKET_STEP = {
    cash: (wd) => (wd.need -= takeCash(wd, wd.need)),
    bondTaxable: (wd) => {
      if (wd.bal.bondTaxable > 0) wd.need -= takeBondTaxable(wd, wd.need);
    },
    taxable: (wd) => {
      if (wd.bal.taxable > 0) wd.need -= takeTaxable(wd, 'taxable', wd.need);
    },
    bondTraditional: (wd) => {
      if (wd.bal.bondTraditional > 0)
        paid(wd, takeTraditional(wd, 'bondTraditional', wd.need, solveTraditionalForNetFromNeed));
    },
    traditional: (wd) => {
      if (wd.bal.traditional > 0)
        paid(wd, takeTraditional(wd, 'traditional', wd.need, solveTraditionalForNetFromNeed));
    },
    bondRoth: (wd) => (wd.need -= takeRoth(wd, 'bondRoth', wd.need)),
    roth: (wd) => (wd.need -= takeRoth(wd, 'roth', wd.need)),
    home: (wd) => {
      const home = takeHomeEquity(wd, wd.need);
      wd.need -= home;
      wd.homeDrawn += home;
    },
    // The stock accounts as one grouped step: smooth withdrawals when enabled (the same
    // code the standard cascade uses), otherwise taxable -> RRSP/RRIF -> TFSA. Cash and
    // the bond buckets keep their own place in the order.
    stocks: (wd) => {
      if (!plainOrder(wd)) {
        drawStockAccounts(wd, solveTraditionalForNetFromNeed);
        return;
      }
      if (!drawSmoothStockAccounts(wd, solveTraditionalForNetFromNeed)) {
        BUCKET_STEP.taxable(wd);
        if (wd.need > 0) BUCKET_STEP.traditional(wd);
      }
      if (wd.need > 0) BUCKET_STEP.roth(wd);
    },
  };
  // Banks what a draw raised over the need in cash; returns it (0: rounding, or none).
  export function bankOvershoot(wd) {
    if (!(wd.need < -OVERSHOOT)) return 0;
    const over = -wd.need;
    wd.bal.cash += over;
    wd.need = 0;
    return over;
  }
  // The standard (non-bucket) withdrawal strategy, used by simulate(). First
  // the discretionary draw from taxable and RRSP/RRIF: with smooth withdrawals,
  // in proportion to balances; otherwise taxable first, then RRSP. Any
  // shortfall then falls through the TFSA, cash, the bond-reserve buckets (a
  // protected sequence-risk reserve, tapped only after everything else) and
  // finally home equity.
  export function withdrawStandard(wd) {
    const { bal } = wd;
    if (!plainOrder(wd)) drawStockAccounts(wd, solveTraditionalForNet);
    else if (!drawSmoothStockAccounts(wd, solveTraditionalForNet)) {
      wd.need -= takeTaxable(wd, 'taxable', wd.need);
      if (wd.need > 0)
        paid(wd, takeTraditional(wd, 'traditional', wd.need, solveTraditionalForNetFromNeed));
    }
    // A sale that raised more than the need (a benefit that stops in a step): the year loop puts the rest into cash (bankOvershoot).
    if (wd.need < -OVERSHOOT) return;
    wd.need -= takeRoth(wd, 'roth', wd.need);
    wd.need -= takeCash(wd, wd.need);
    wd.need -= takeBondTaxable(wd, wd.need);
    if (wd.need > 0 && bal.bondTraditional > 0)
      paid(wd, takeTraditional(wd, 'bondTraditional', wd.need, solveTraditionalForNetFromNeed));
    if (wd.need < -OVERSHOOT) return;
    wd.need -= takeRoth(wd, 'bondRoth', wd.need);
    if (wd.need > 0) {
      const home = takeHomeEquity(wd, wd.need);
      wd.need -= home;
      wd.homeDrawn += home;
    }
  }
