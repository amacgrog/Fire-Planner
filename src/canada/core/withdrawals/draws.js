// Canada withdrawal object and the RRSP/RRIF and TFSA draw solvers

import { taxFor } from '../tax/tax.js';
import { lockedRoom, lockedStep, takeLocked } from '../accounts/locked-in.js';
import { solveNet, bisectNet, NET_ROOT } from '../../../shared/core/withdrawals/net-solver.js';

  // How much RRSP to withdraw to net `targetNet` after tax, on the bracket [0, min(balance, 3*target + 1)] (solveRrspNet).
  // Used for the smooth-withdrawal RRSP share.
  export function solveTraditionalForNet(ctx, traditionalBal, targetNet, taxableGainGross, traditionalGross, profile) {
    if (traditionalBal <= 0 || targetNet <= 0) return { fromTrad: 0, tradNet: 0 };
    return solveRrspNet(ctx, traditionalBal, targetNet, taxableGainGross, traditionalGross, profile, 0, Math.min(traditionalBal, targetNet * 3 + 1));
  }
  // Same job, on the bracket [need, 6*need + 1]. The two brackets used to converge to slightly different values (~1e-7 relative,
  // the bisection's final width); the solver now ends both within a tenth of a cent of the need on a continuous curve. The default
  // draw, the bond-reserve draw and the historical engine use this one.
  export function solveTraditionalForNetFromNeed(ctx, traditionalBal, need, taxableGainGross, traditionalGross, profile) {
    if (traditionalBal <= 0 || need <= 0) return { fromTrad: 0, tradNet: 0 };
    return solveRrspNet(ctx, traditionalBal, need, taxableGainGross, traditionalGross, profile, need, need * 6 + 1);
  }
  // The two RRSP solvers' search on [lo, hi]: the top capped at the balance and priced, widened (doubling, at most 12 times, up to
  // the balance) while it nets short of the target (a benefit that stops in a step, see drawTaxable), then solveNet; a balance
  // that nets short runs the old bisection on the old bracket (its answer on a curve that is not monotone).
  function solveRrspNet(ctx, traditionalBal, targetNet, taxableGainGross, traditionalGross, profile, lo0, hi0) {
    const baseTax = taxFor(ctx, profile, taxableGainGross, traditionalGross);
    const netAt = (x) => x - (taxFor(ctx, profile, taxableGainGross, traditionalGross + x) - baseTax);
    let lo = lo0,
      netLo = lo0 === 0 ? 0 : NaN,
      top = Math.min(traditionalBal, hi0),
      netTop = netAt(top);
    for (let w = 0; w < 12 && netTop < targetNet && top < traditionalBal; w++) {
      lo = top;
      netLo = netTop;
      top = Math.min(traditionalBal, top * 2);
      netTop = netAt(top);
    }
    if (netTop >= targetNet) {
      if (lo > top) lo = top;
      solveNet(netAt, targetNet, lo, top, netLo, netTop, (top - lo) * 2 ** -24);
      return { fromTrad: NET_ROOT.x, tradNet: NET_ROOT.net };
    }
    let hi = hi0;
    lo = lo0;
    for (let w = 0; w < 12 && hi < traditionalBal && netAt(hi) < targetNet; w++) {
      lo = hi;
      hi = Math.min(traditionalBal, hi * 2);
    }
    const fromTrad = Math.min(traditionalBal, bisectNet(netAt, targetNet, lo, hi));
    return { fromTrad, tradNet: netAt(fromTrad) };
  }
  // A year's discretionary withdrawal in progress. `need` is the cash still to
  // be raised; the other fields accumulate what the draws did, for tax and the
  // cash-flow display. traditionalGross starts at the RRSP meltdown (ordinary
  // income already this year) and traditionalWithdrawn at the mandatory RRIF
  // minimum; traditionalWithdrawn / taxableWithdrawn fold the bond-reserve
  // buckets into their parent tax status so the Sankey does not undercount them. `ctx` is the run context the
  // draws read (wd.ctx).
  // `drawOrder` and `drawLine` (one person's net income, Infinity: no line) say how the stock accounts are drawn (drawStockAccounts).
  export function newWithdrawal(ctx, { bal, profile, meltdownAmount, rmd, drawOrder = 'taxable', drawLine = Infinity, locked = null }) {
    return {
      bal,
      profile,
      need: 0,
      // The cash-flow chart (display only, never read by a draw): the cash draws (takeCash), the TFSA draws (takeRoth), the
      // home-equity draws (takeHomeEquity's returns) and the tax part of a bond-reserve refill's taxable sale.
      cashWithdrawn: 0,
      rothWithdrawn: 0,
      homeHold: 0, // the part of this year's need the home may not pay (takeHomeEquity)
      homeDrawn: 0,
      saleForTax: 0,
      taxableGainGross: 0,
      traditionalGross: meltdownAmount,
      traditionalWithdrawn: rmd,
      taxableWithdrawn: 0,
      // Withdrawal timing: the bond buckets' part of the three totals above (each is its own rate of return); Canada has no
      // inherited accounts, whose draws the shared timing-loss.js leaves out.
      bondTraditionalWithdrawn: 0,
      bondTaxableWithdrawn: 0,
      bondRothWithdrawn: 0,
      inheritedRothWithdrawn: 0,
      timingUnplaced: 0,
      drawOrder,
      drawLine,
      locked, // the run's LIFs (locked-in.js), or null
      ctx,
    };
  }
  // TFSA withdrawals are tax-free, so the net cash is simply what is taken.
  // `bucket` is 'roth' | 'bondRoth' (the TFSA and its bond bucket).
  export function takeRoth(wd, bucket, amount) {
    const from = Math.min(wd.bal[bucket], amount);
    wd.bal[bucket] -= from;
    wd.rothWithdrawn += from;
    if (bucket === 'bondRoth') wd.bondRothWithdrawn += from;
    return from;
  }
  // RRSP/RRIF withdrawals are fully taxable income. `bucket` is 'traditional' |
  // 'bondTraditional'; `solver` picks the solver's bracket.
  export function takeTraditional(wd, bucket, amount, solver = solveTraditionalForNet) {
    const { bal } = wd,
      lif = wd.locked !== null && bucket === 'traditional' ? lockedRoom(wd.locked) : 0;
    if (wd.locked !== null) lockedStep(wd.locked, wd.profile, bucket);
    const { fromTrad, tradNet } = solver(wd.ctx, bal[bucket] + lif, amount, wd.taxableGainGross, wd.traditionalGross, wd.profile);
    // With a LIF, its part of the draw leaves the LIF at the year's end (settleLocked), not the RRSP.
    if (wd.locked === null) bal[bucket] -= fromTrad;
    else takeLocked(wd.locked, wd.profile, bal, bucket, fromTrad);
    wd.traditionalGross += fromTrad;
    wd.traditionalWithdrawn += fromTrad;
    if (bucket === 'bondTraditional') wd.bondTraditionalWithdrawn += fromTrad;
    return tradNet;
  }
  // A draw of at most `cap` gross with a LIF beside the RRSP: the solver sees the cap as the balance.
  function takeCapped(wd, amount, cap, solver) {
    return takeTraditional(wd, 'traditional', amount, (ctx, balance, ...rest) => solver(ctx, Math.min(balance, cap), ...rest));
  }
  // What a draw from the RRSP / RRIF stocks can take: the LIFs' room this year with them.
  export const rrspStock = (wd) => (wd.locked === null ? wd.bal.traditional : wd.bal.traditional + lockedRoom(wd.locked));
  // The same draw from the RRSP / RRIF stocks, of at most `room` gross: the income line's limit.
  export function takeTraditionalUpTo(wd, amount, room, solver) {
    const { bal } = wd,
      held = Math.max(0, rrspStock(wd) - room);
    if (wd.locked !== null && held > 0) return room > 0 ? takeCapped(wd, amount, room, solver) : 0;
    if (held === 0) return takeTraditional(wd, 'traditional', amount, solver);
    bal.traditional -= held;
    const net = bal.traditional > 0 ? takeTraditional(wd, 'traditional', amount, solver) : 0;
    bal.traditional += held;
    return net;
  }
