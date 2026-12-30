// US withdrawal object and the MAGI-capped traditional, Roth, penalized and inherited draws

import { ALL_FREE, accountsDrawGroup, accountsSetFromDollars } from '../accounts/account-ledger.js';
import { tradGroup, rothFreeCaps, groupRoom } from '../accounts/penalty-status.js';
import { taxFor } from '../tax/federal-tax.js';
import { INH_DECEDENT } from '../tax/state-rules.js';
import { rothSlotSplit, rothSlotApply } from '../accounts/roth-ledger.js';
import { drawTaxable, takeTaxable, takeBridgeOnly, takeBondTaxable, takeRetirementBonds } from '../../../shared/core/withdrawals/draws.js';
import { clamp } from '../../../shared/core/format/numbers.js';
import { TAXABLE_BASIS_KEY } from './taxable-basis-key.js';
import { groupTaxableFraction } from '../accounts/ira-basis.js';
import { inheritedSum } from '../income/inherited.js';
import { solveNet, bisectNet, shortTopMayDip, NET_ROOT } from '../../../shared/core/withdrawals/net-solver.js';

  // MAGI room left under this year's target for MAGI-bearing draws: penalty-free traditional draws (takeTraditional) and stock-account
  // taxable sales (takeStockTaxable) and the standard order's down-year bridge sale (takeBridgeBonds). The conversion and any ladder gain are already inside traditionalGross / taxableGainGross when
  // the withdrawal starts.
  export function magiCapLeft(wd) {
    const c = wd.magiCap;
    return !c || c.off ? Infinity : Math.max(0, c.limit - wd.traditionalGross - wd.taxableGainGross);
  }
  // A sale from the stock taxable account (every one the strategies make but the bucket strategy's bond refill and
  // releaseMagiCap's, made with the cap lifted):
  // under the cliff plan's MAGI cap it sells at most what fits the room left (takeTaxableCapped), otherwise takeTaxable. The gain
  // it realizes is added to cappableGain, the gain a stay-under can hold back (the counterpart of cappableTraditional).
  export function takeStockTaxable(wd, amount) {
    const g0 = wd.taxableGainGross;
    const net = wd.magiCap && !wd.magiCap.off ? takeTaxableCapped(wd, 'taxable', amount, magiCapLeft(wd)) : takeTaxable(wd, 'taxable', amount);
    wd.cappableGain += wd.taxableGainGross - g0;
    return net;
  }
  // The down-year bridge sale of the standard order (takeBridgeOnly) within the MAGI room: sells at most the bridge dollars whose
  // gain fits magiCapLeft (all of it with no cap). Its gain is added to cappableGain on every sale, capped or not, so a stay-under
  // sees it (as takeStockTaxable). The bucket orders spend the bridge in the reserve's own uncapped step instead.
  export function takeBridgeBonds(wd, amount) {
    const g0 = wd.taxableGainGross;
    const net = takeBridgeOnly(wd, amount, magiCapLeft(wd));
    wd.cappableGain += wd.taxableGainGross - g0;
    return net;
  }
  // The reserve step's draw on bondTaxable in the standard order: today's takeBondTaxable, except in a capped down year that held
  // bridge dollars back (wd.bridgeHeldBack), when it takes only the retirement reserve's part (releaseMagiCap sells the held-back bridge).
  export function takeReserveBonds(wd, amount) {
    return wd.bridgeHeldBack ? takeRetirementBonds(wd, amount) : takeBondTaxable(wd, amount);
  }
  // takeTaxable within a MAGI room (takeStockTaxable under the cliff plan's cap): sells at most the gross whose gain
  // portion fits `room`. The sale's gain ratio is fixed by the bucket, so the cap is room / gainRatio (the whole pool when the ratio is 0:
  // never 0 / 0). That equals takeTaxable to the bit when the room covers the whole pool's gain; a room that limits the pool but not the amount prorates the basis and can differ in the last bits. Does not add to cappableTraditional (it is not a traditional draw).
  export function takeTaxableCapped(wd, bucket, amount, room) {
    const { bal } = wd;
    const basisKey = TAXABLE_BASIS_KEY[bucket];
    const pool = bal[bucket],
      basis = bal[basisKey],
      gainRatio = clamp(1 - basis / pool, 0, 1),
      poolCap = gainRatio === 0 ? pool : Math.min(pool, room / gainRatio);
    if (!(poolCap > 0)) return 0;
    const d = drawTaxable(wd.ctx, poolCap, poolCap >= pool ? basis : (basis * poolCap) / pool, amount, wd.profile, wd.taxableGainGross, wd.traditionalGross);
    bal[bucket] -= d.taken;
    bal[basisKey] -= d.basisTaken;
    wd.taxableGainGross += d.gain;
    wd.taxableWithdrawn += d.taken;
    return d.net;
  }
  // A year's discretionary withdrawal in progress. `need` is the cash still to
  // be raised; the other fields accumulate what the draws did, for tax, MAGI
  // and the cash-flow display. traditionalGross starts at the Roth conversion
  // (ordinary income already this year) and traditionalWithdrawn at the
  // mandatory distribution; traditionalWithdrawn / taxableWithdrawn fold the
  // bond-reserve buckets into their parent tax status (same tax treatment,
  // just parked in the reserve) so the Sankey does not undercount them. With traditional IRA basis (PR 2) traditionalGross
  // and cappableTraditional hold the taxable part of each draw (drawTaxableFraction), traditionalWithdrawn the gross. `ctx` is
  // the run context every draw and solver of the year reads (wd.ctx). `iraRatio` ([A, B]) is the year's IRA basis ratio in a
  // year that starts with basis (the year loop's basisOn), else null: every draw is then fully taxable, with no basis arithmetic.
  export function newWithdrawal(ctx, { bal, rothAccts, accts, seppActive, profile, conversionAmount, rmd, inh = null, inhRule = null, iraRatio = null }) {
    return {
      iraRatio,
      // E1e: the inherited ledger (null in a legacy run), the last-resort draws of the pass by post-remap slot, and the slot map and compiled
      // state rule the step reads (null without a ledger: nothing is allocated per pass in a legacy run).
      inh,
      inheritedGrossA: 0,
      inheritedGrossB: 0,
      // Withdrawal timing: the pass's inherited Roth last-resort draws (inside rothWithdrawn, out of the inherited ledger), and the
      // draws from each bond bucket (inside the pool's *Withdrawn total), so the timing loss prices each bucket at its own rate.
      inheritedRothWithdrawn: 0,
      bondTraditionalWithdrawn: 0,
      bondTaxableWithdrawn: 0,
      bondRothWithdrawn: 0,
      timingUnplaced: 0, // the missed growth no account of the household could hold (applyWithdrawalTiming)
      inhPost: inh === null ? null : inh.post,
      inhRule,
      bal,
      seppActive,
      rothAccts,
      accts,
      status: ALL_FREE,
      penaltyAware: false,
      profile,
      need: 0,
      homeHold: 0, // the part of this year's need the home may not pay (takeHomeEquity)
      homeDrawn: 0, // this pass's draws on home equity (takeHomeEquity's returns), for the run's homeDrawAge
      // The cash-flow chart's row fields (display only, never read by a draw): the pass's cash draws (takeCash), the fill's
      // after-tax proceeds kept as cash (fillTraditional), and the tax part of a bond-reserve refill's taxable sale.
      cashWithdrawn: 0,
      cashKept: 0,
      saleForTax: 0,
      taxableGainGross: 0,
      traditionalGross: conversionAmount,
      traditionalWithdrawn: rmd,
      cappableTraditional: 0,
      bridgeHeldBack: false, // a capped down year left bridge dollars unsold with need remaining: the reserve step leaves them, releaseMagiCap sells them first
      cappableGain: 0, // the gain of this pass's stock-account taxable sales (takeStockTaxable) and down-year bridge sales (takeBridgeBonds)
      taxableWithdrawn: 0,
      rothWithdrawn: 0,
      earlyPenalty: 0,
      mixCandidate: null,
      magiCap: null,
      onlyPartner: -1,
      taxAwareOrder: null,
      orderable: false,
      splitFirst: -1, // 4d: the split draw's first partner (0 = A, 1 = B), -1 off (takeTraditional, fillTraditional)
      splittable: false,
      ctx,
    };
  }
  // `bucket` is 'traditional' | 'bondTraditional'; `solver` picks the solver's bracket (see
  // solveTraditionalForNetFromNeed). Draws the penalty-free accounts only (no 10%); the penalized
  // ones are takePenalized's job. A group's room in a bucket is its accounts' whole dollars, never more than the bucket
  // (groupRoom). `uncapped` ignores a MAGI cap (the bond reserve's draw in both
  // strategies: cash and bonds keep their place, so the cliff plan never reorders the reserve). With wd.splitFirst set, a
  // penalty-free draw is the split draw (takeTraditionalSplit).
  export function takeTraditional(wd, bucket, amount, solver = solveTraditionalForNet, penalized = false, uncapped = false) {
    if (wd.splitFirst >= 0 && !penalized) return takeTraditionalSplit(wd, bucket, amount, solver === solveTraditionalForNetFromNeed, uncapped);
    const { bal } = wd;
    const { slots, share } = tradGroup(wd, penalized);
    const tau = drawTaxableFraction(wd, slots);
    let cap = groupRoom(bal, bucket, share, bal.traditional + bal.bondTraditional);
    if (!penalized && !uncapped && wd.magiCap) cap = Math.min(cap, magiRoomGross(wd, tau));
    if (!(cap > 0)) return 0;
    const { fromTrad, tradNet, penalty } = solver(
      wd.ctx,
      cap,
      amount,
      wd.taxableGainGross,
      wd.traditionalGross,
      wd.profile,
      penalized ? 1 : 0,
      tau,
    );
    accountsDrawGroup(wd.accts.trad, bal.traditional + bal.bondTraditional, slots, fromTrad);
    bal[bucket] -= fromTrad;
    wd.traditionalGross += fromTrad * tau;
    wd.traditionalWithdrawn += fromTrad;
    if (bucket === 'bondTraditional') wd.bondTraditionalWithdrawn += fromTrad;
    if (!penalized && !uncapped) wd.cappableTraditional += fromTrad * tau;
    wd.earlyPenalty += penalty;
    return tradNet;
  }
  // PR 2 (IRA basis): the taxable fraction of a pro-rata draw from the traditional accounts `slots` this year: exactly 1
  // without basis (wd.iraRatio null), else 1 less the group's IRA basis share (groupTaxableFraction on the shares: the pool
  // cancels out of the ratio, so nothing is allocated).
  function drawTaxableFraction(wd, slots) {
    return wd.iraRatio === null ? 1 : groupTaxableFraction(wd.iraRatio, wd.accts.trad, slots);
  }
  // The MAGI room left (magiCapLeft, taxable dollars) as the gross of a draw whose taxable fraction is `tau`: the room itself
  // at tau 1, unbounded at tau 0 (an all-basis draw adds no MAGI, so the cap does not bind).
  function magiRoomGross(wd, tau) {
    if (tau === 1) return magiCapLeft(wd);
    return tau > 0 ? magiCapLeft(wd) / tau : Infinity;
  }
  // 4d, the split draw (spec 8, D1, D4): the penalty-free draw of takeTraditional from wd.splitFirst's accounts first, then the
  // other partner's (wd.onlyPartner, read by tradGroup), each priced on the realized share of the year's traditional income
  // (solveSplitForNet). attrA is Partner A's dollars already in traditionalGross; after each piece profile.ownerShareA is the
  // realized share. `fromNeed` picks solveTraditionalForNetFromNeed's bracket. Returns the net raised.
  function takeTraditionalSplit(wd, bucket, amount, fromNeed, uncapped) {
    const { bal, profile } = wd;
    let left = amount,
      net = 0;
    for (let k = 0; k < 2 && left > 0; k++) {
      const p = k === 0 ? wd.splitFirst : 1 - wd.splitFirst;
      wd.onlyPartner = p;
      const { slots, share } = tradGroup(wd, false);
      const tau = drawTaxableFraction(wd, slots);
      let cap = groupRoom(bal, bucket, share, bal.traditional + bal.bondTraditional);
      if (!uncapped && wd.magiCap) cap = Math.min(cap, magiRoomGross(wd, tau));
      if (!(cap > 0)) continue;
      const attrA = profile.ownerShareA * wd.traditionalGross;
      const { fromTrad, tradNet } = solveSplitForNet(wd.ctx, cap, left, wd.taxableGainGross, wd.traditionalGross, profile, attrA, p, fromNeed, tau);
      accountsDrawGroup(wd.accts.trad, bal.traditional + bal.bondTraditional, slots, fromTrad);
      bal[bucket] -= fromTrad;
      const taxed = fromTrad * tau;
      wd.traditionalGross += taxed;
      wd.traditionalWithdrawn += fromTrad;
      if (bucket === 'bondTraditional') wd.bondTraditionalWithdrawn += fromTrad;
      if (!uncapped) wd.cappableTraditional += taxed;
      if (wd.traditionalGross > 0) profile.ownerShareA = (attrA + (p === 0 ? taxed : 0)) / wd.traditionalGross;
      net += tradNet;
      left -= tradNet;
    }
    wd.onlyPartner = -1;
    return net;
  }
  // The split draw's solve (solveNet): solveTraditionalForNet's bracket (`fromNeed` false: [0, min(bal, 6 target + 1)]) or
  // solveTraditionalForNetFromNeed's (true: [target, 6 target + 1]), never penalized, with every probe x priced on the realized share
  // (D1): profile.ownerShareA = (attrA + x if `partner` is A) / (gross + x). The base tax (x = 0) uses the share in force. Leaves
  // profile.ownerShareA at the result's share. `taxableFrac` (PR 2, IRA basis: the piece's taxable fraction, 1 without basis):
  // a gross x adds x * taxableFrac to the income and to A's dollars; a share over no income keeps the share in force.
  export function solveSplitForNet(ctx, traditionalBal, target, gain, gross, profile, attrA, partner, fromNeed, taxableFrac = 1) {
    if (traditionalBal <= 0 || target <= 0) return { fromTrad: 0, tradNet: 0 };
    const baseTax = taxFor(ctx, profile, gain, gross);
    const netAt = (g) => {
      const x = g * taxableFrac;
      if (gross + x > 0) profile.ownerShareA = (attrA + (partner === 0 ? x : 0)) / (gross + x);
      return g - (taxFor(ctx, profile, gain, gross + x) - baseTax);
    };
    // The top capped at the balance (the from-need bracket reaches past it) and priced. A balance that nets short is the answer,
    // unless a state's step may hide a smaller covering draw (shortTopMayDip): then the old bisection on the old bracket, clamped
    // to the balance. The probe at 0 rewrites the share to attrA / gross, which can differ from the share in force in
    // the last bit, so the net 0 there is exact only up to an ulp of tax (harmless).
    const lo = fromNeed ? target : 0,
      hi = fromNeed ? target * 6 + 1 : Math.min(traditionalBal, target * 6 + 1),
      top = Math.min(traditionalBal, hi),
      netTop = netAt(top);
    let fromTrad = top;
    if (netTop >= target) {
      solveNet(netAt, target, Math.min(lo, top), top, fromNeed ? NaN : 0, netTop, (top - Math.min(lo, top)) * 2 ** -24);
      fromTrad = NET_ROOT.x;
    } else if (shortTopMayDip(netAt, target, Math.min(lo, top), top, fromNeed ? NaN : 0, netTop))
      fromTrad = Math.min(traditionalBal, bisectNet(netAt, target, lo, hi));
    // priced again at the result, which leaves profile.ownerShareA at the result's share
    const tradNet = netAt(fromTrad);
    return { fromTrad, tradNet };
  }
  // Solves for how much must come out of the traditional balance so that,
  // net of the tax (and early-withdrawal penalty, if applicable) that
  // marginal withdrawal itself triggers, `targetNet` actually lands in
  // hand — the same search every withdrawal branch below needs (a
  // traditional withdrawal's own tax depends on its size, so the size
  // can't be solved for directly). Pulled out as a shared helper so the
  // mix/smoothed/order/default branches don't
  // each carry their own copy of this loop. `taxableFrac` (PR 2, IRA basis) is the draw's taxable fraction (1 without basis):
  // a gross `mid` adds mid * taxableFrac to the income, and the 10% falls on that includible part only (IRC 72(t)).
  export function solveTraditionalForNet(
    ctx,
    traditionalBal,
    targetNet,
    taxableGainGross,
    traditionalGross,
    profile,
    penalizedFraction,
    taxableFrac = 1,
  ) {
    if (traditionalBal <= 0 || targetNet <= 0) return { fromTrad: 0, tradNet: 0, penalty: 0 };
    const baseTax = taxFor(ctx, profile, taxableGainGross, traditionalGross);
    const netAt = (x) =>
      x - (taxFor(ctx, profile, taxableGainGross, traditionalGross + x * taxableFrac) - baseTax) - (x * taxableFrac) * 0.1 * penalizedFraction;
    const hi = Math.min(traditionalBal, targetNet * 6 + 1),
      netHi = netAt(hi);
    // a balance that nets short is the answer, unless a state's step may hide a smaller covering draw (shortTopMayDip): then
    // the old bisection
    let fromTrad = hi,
      tradNet = netHi;
    if (netHi >= targetNet) {
      solveNet(netAt, targetNet, 0, hi, 0, netHi, hi * 2 ** -24);
      fromTrad = NET_ROOT.x;
      tradNet = NET_ROOT.net;
    } else if (shortTopMayDip(netAt, targetNet, 0, hi, 0, netHi)) {
      fromTrad = bisectNet(netAt, targetNet, 0, hi);
      tradNet = netAt(fromTrad);
    }
    return { fromTrad, tradNet, penalty: (fromTrad * taxableFrac) * 0.1 * penalizedFraction };
  }
  // "Fill to the line": `gross` more from penalty-free traditional money (stocks, then bonds), the after-tax
  // proceeds kept as cash. Returns the taxable income added (the gross drawn without IRA basis). With basis (PR 2) `gross` is a
  // taxable room: a draw of taxable fraction tau adds tau of each dollar, so the fill draws gross / tau, and an all-basis group
  // (tau 0) cannot fill and draws nothing.
  export function fillTraditional(wd, gross) {
    if (wd.splitFirst >= 0) return fillTraditionalSplit(wd, gross);
    const { bal, ctx } = wd;
    let left = gross;
    for (const bucket of ['traditional', 'bondTraditional']) {
      if (!(left > 0)) break;
      const { slots, share } = tradGroup(wd, false),
        tau = drawTaxableFraction(wd, slots);
      if (!(tau > 0)) continue;
      const from = Math.min(tau === 1 ? left : left / tau, groupRoom(bal, bucket, share, bal.traditional + bal.bondTraditional));
      if (!(from > 0)) continue;
      const before = taxFor(ctx, wd.profile, wd.taxableGainGross, wd.traditionalGross),
        taxed = from * tau;
      accountsDrawGroup(wd.accts.trad, bal.traditional + bal.bondTraditional, slots, from);
      bal[bucket] -= from;
      wd.traditionalGross += taxed;
      wd.traditionalWithdrawn += from;
      if (bucket === 'bondTraditional') wd.bondTraditionalWithdrawn += from;
      const kept = from - (taxFor(ctx, wd.profile, wd.taxableGainGross, wd.traditionalGross) - before);
      bal.cash += kept;
      wd.cashKept += kept;
      left -= taxed;
    }
    return gross - left;
  }
  // 4d (D4): fillTraditional in a split pass: the bucket loop once per partner, wd.splitFirst's accounts first, each piece taxed
  // at the realized share (D1's rule, as takeTraditionalSplit).
  function fillTraditionalSplit(wd, gross) {
    const { bal, ctx, profile } = wd;
    let left = gross;
    for (let k = 0; k < 2 && left > 0; k++) {
      const p = k === 0 ? wd.splitFirst : 1 - wd.splitFirst;
      wd.onlyPartner = p;
      for (const bucket of ['traditional', 'bondTraditional']) {
        if (!(left > 0)) break;
        const { slots, share } = tradGroup(wd, false),
          tau = drawTaxableFraction(wd, slots);
        if (!(tau > 0)) continue;
        const from = Math.min(tau === 1 ? left : left / tau, groupRoom(bal, bucket, share, bal.traditional + bal.bondTraditional));
        if (!(from > 0)) continue;
        const before = taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross),
          attrA = profile.ownerShareA * wd.traditionalGross,
          taxed = from * tau;
        accountsDrawGroup(wd.accts.trad, bal.traditional + bal.bondTraditional, slots, from);
        bal[bucket] -= from;
        wd.traditionalGross += taxed;
        wd.traditionalWithdrawn += from;
        if (bucket === 'bondTraditional') wd.bondTraditionalWithdrawn += from;
        profile.ownerShareA = (attrA + (p === 0 ? taxed : 0)) / wd.traditionalGross;
        const kept = from - (taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross) - before);
        bal.cash += kept;
        wd.cashKept += kept;
        left -= taxed;
      }
    }
    wd.onlyPartner = -1;
    return gross - left;
  }
  // `bucket` is 'roth' | 'bondRoth'. Roth earnings count as ordinary income (traditionalGross)
  // when the draw is early. While penalized money exists only penalty-free Roth money is drawn
  // here (rothFreeCaps); `caps` overrides that (takePenalized).
  export function takeRoth(wd, bucket, amount, caps = null) {
    const { bal } = wd;
    if (!caps && wd.penaltyAware) caps = rothFreeCaps(wd);
    const d = rothDraw(
      wd.ctx,
      wd.rothAccts,
      wd.accts.roth,
      bal.roth + bal.bondRoth,
      bal[bucket],
      amount,
      wd.taxableGainGross,
      wd.traditionalGross,
      wd.profile,
      wd.status,
      caps,
    );
    bal[bucket] -= d.gross;
    wd.rothWithdrawn += d.gross;
    if (bucket === 'bondRoth') wd.bondRothWithdrawn += d.gross;
    wd.traditionalGross += d.earn;
    wd.earlyPenalty += d.penalty;
    return d.net;
  }
  // Draw `targetNet` (after the tax and penalty the draw itself triggers) from a Roth bucket
  // holding `bucketBal`, updating the per-account ledgers. The pool `pool` (roth + bondRoth) is
  // split among the four accounts by `shares`; by default a draw comes out of every account pro
  // rata, each account applying its own ledger rule and status (rothSlotSplit). With `caps` (a
  // gross room per account, see rothFreeCaps) the draw comes only from those accounts, in
  // proportion to their room, and the share ledger follows; the room is then `caps`' total, never more than the bucket.
  // `dry` prices the draw without applying it. The taxable-earnings part is returned as `earn`
  // so the caller can add it to traditionalGross (ordinary income, and the MAGI lag); `penalty`
  // is the 10% early-withdrawal penalty, which the caller adds to earlyPenalty; `tax` is the
  // income tax the earnings add.
  function rothDraw(ctx, R, shares, pool, bucketBal, targetNet, taxableGainGross, traditionalGross, profile, status, caps = null, dry = false) {
    const none = { gross: 0, net: 0, penalty: 0, earn: 0, tax: 0 };
    const capSum = caps ? caps.reduce((sum, c) => sum + c, 0) : 0,
      avail = caps ? Math.min(capSum, bucketBal) : bucketBal;
    if (targetNet > 0 && avail <= 0) return none;
    // A slightly negative target (the withdrawal solvers above overshoot by up to a tenth of a
    // cent) is handed back to the bucket.
    if (targetNet <= 0) {
      const gross = Math.min(avail, targetNet);
      return { gross, net: gross, penalty: 0, earn: 0, tax: 0 };
    }
    const dollars = shares.map((sh) => sh * pool);
    const weight = caps ? caps.map((c) => c / capSum) : shares;
    const pieces = (g) => {
      const sp = weight.map((w, i) => rothSlotSplit(R[i], i, dollars[i], g * w, status[i]));
      let base = 0,
        earn = 0;
      for (const x of sp) {
        base += x.penaltyBase;
        earn += x.earn;
      }
      return { sp, penalty: 0.1 * base, earn };
    };
    const apply = (sp, gross) => {
      if (dry) return;
      sp.forEach((x, i) => rothSlotApply(R[i], x));
      if (caps) {
        const d = dollars.map((dl, i) => dl - gross * weight[i]);
        accountsSetFromDollars(shares, d);
      }
    };
    // Everything comes out of penalty-free, tax-free money: dollar for dollar.
    const flat = Math.min(avail, targetNet),
      c0 = pieces(flat);
    if (c0.penalty === 0 && c0.earn === 0) {
      apply(c0.sp, flat);
      return { gross: flat, net: flat, penalty: 0, earn: 0, tax: 0 };
    }
    const baseTax = taxFor(ctx, profile, taxableGainGross, traditionalGross);
    const cost = (gross) => {
      const c = pieces(gross),
        tax = c.earn > 0 ? taxFor(ctx, profile, taxableGainGross, traditionalGross + c.earn) - baseTax : 0;
      return { ...c, tax, net: gross - tax - c.penalty };
    };
    const hi = Math.min(avail, targetNet * 6 + 1);
    // `kept` is the cost of the latest covering probe (the test solveNet makes, so a NaN probe is kept as it becomes the top): the
    // cost at the result, with no final probe.
    let kept = cost(hi),
      gross = hi,
      c = kept;
    // a pool that nets short is the answer, unless a state's step may hide a smaller covering draw (shortTopMayDip): then the old
    // bisection, clamped to the pool and priced
    if (kept.net < targetNet) {
      const k0 = kept;
      if (shortTopMayDip((g) => cost(g).net, targetNet, 0, hi, 0, k0.net)) {
        gross = Math.min(avail, bisectNet((g) => cost(g).net, targetNet, 0, hi));
        c = gross === hi ? k0 : cost(gross);
      }
    } else {
      solveNet(
        (g) => {
          const k = cost(g);
          if (!(k.net < targetNet)) kept = k;
          return k.net;
        },
        targetNet,
        0,
        hi,
        0,
        kept.net,
        hi * 2 ** -24,
      );
      gross = NET_ROOT.x;
      c = kept;
    }
    apply(c.sp, gross);
    return { gross, net: c.net, penalty: c.penalty, earn: c.earn, tax: c.tax };
  }
  // The penalized tier: only when every penalty-free source above is exhausted. Repeatedly takes the
  // cheapest source per gross dollar (income tax plus the 10%), probing each at the remaining need:
  // a penalized traditional account (tax plus 10% on the whole draw), a Roth 401(k) (the earnings share
  // only, pro rata), a Roth IRA (conversions inside their 5 years, 10% only; then earnings, tax plus
  // 10%). A tie goes to traditional, which keeps Roth growing tax-free. `solverStocks` is the
  // solver's bracket for traditional stock draws (bond draws always use solveTraditionalForNetFromNeed).
  // E1e (spec 6.6): the last resort. When the household's own money cannot meet the need, the inherited accounts are drawn: Roth rows first
  // (cash only), then traditional rows, oldest receipt first. A traditional draw is taxed exactly like a scheduled draw x larger: on the
  // owner's post-remap return, the state's inherited treatment, MAGI, never penalized. The profile fields (inhExtraS, and under a decedent
  // state inhExclS) stay at the realized values for the rest of the pass, so every later taxFor sees the draw.
  export function takeInherited(wd) {
    const inh = wd.inh;
    if (inh === null) return;
    const ctx = wd.ctx;
    ctx.stats.hooks.inhTakeCount++;
    if (!(wd.need > 0)) return;
    const { bal, profile } = wd;
    for (let i = 0; i < inh.n && wd.need > 0; i++) {
      if (!inh.roth[i] || inh.open[i] !== 1 || !(inh.bal[i] > 0)) continue;
      const x = Math.min(wd.need, inh.bal[i]);
      inh.bal[i] -= x;
      inh.lastResort[i] += x;
      bal.inheritedRoth -= x;
      wd.rothWithdrawn += x;
      wd.inheritedRothWithdrawn += x;
      wd.need -= x;
    }
    const decedent = !!wd.inhRule && wd.inhRule.inhKind === INH_DECEDENT;
    for (let i = 0; i < inh.n && wd.need > 0; i++) {
      if (inh.roth[i] || inh.open[i] !== 1 || !(inh.bal[i] > 0)) continue;
      const slotA = wd.inhPost[i] === 0,
        exKey = slotA ? 'inhExtraA' : 'inhExtraB',
        exclKey = slotA ? 'inhExclA' : 'inhExclB',
        ex0 = profile[exKey],
        excl0 = profile[exclKey],
        room = decedent ? Math.max(0, wd.inhRule.inhCap - inh.draw[i] - inh.lastResort[i]) : 0;
      const baseTax = taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross);
      const netAt = (x) => {
        profile[exKey] = ex0 + x;
        if (decedent) profile[exclKey] = excl0 + Math.min(x, room);
        return x - (taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross) - baseTax);
      };
      const hi = Math.min(inh.bal[i], 6 * wd.need + 1),
        netHi = netAt(hi);
      let x = hi; // an account that nets short is drawn whole, unless a state's step may hide a smaller covering draw: the old bisection
      if (netHi >= wd.need) {
        solveNet(netAt, wd.need, 0, hi, 0, netHi, hi * 2 ** -24);
        x = NET_ROOT.x;
      } else if (shortTopMayDip(netAt, wd.need, 0, hi, 0, netHi)) x = bisectNet(netAt, wd.need, 0, hi);
      // priced again at the result, which leaves the profile's inherited fields at the result's values
      const net = netAt(x);
      if (slotA) wd.inheritedGrossA += x;
      else wd.inheritedGrossB += x;
      wd.traditionalWithdrawn += x;
      inh.lastResort[i] += x;
      inh.bal[i] -= x;
      bal.inheritedTrad -= x;
      wd.need = Math.max(0, wd.need - net);
    }
    // the sum of what is left: subtracting draw by draw can end a hair below 0
    inheritedSum(inh, bal);
  }
  // Same job as solveTraditionalForNet, but on the bracket [need, 6*need + 1]
  // instead of [0, min(balance, 6*need + 1)]. Under the old bisection the two
  // brackets converged ~1e-7 relative apart; solveNet ends both within a tenth of
  // a cent of the need on a continuous curve (a cliff can still give them different
  // crossings), and both stay so no caller changes; the bond-reserve draw and the
  // historical engine use this one. `taxableFrac` as in solveTraditionalForNet.
  export function solveTraditionalForNetFromNeed(ctx, traditionalBal, need, taxableGainGross, traditionalGross, profile, penalizedFraction, taxableFrac = 1) {
    if (traditionalBal <= 0 || need <= 0) return { fromTrad: 0, tradNet: 0, penalty: 0 };
    const baseTax = taxFor(ctx, profile, taxableGainGross, traditionalGross);
    const netAt = (x) =>
      x - (taxFor(ctx, profile, taxableGainGross, traditionalGross + x * taxableFrac) - baseTax) - (x * taxableFrac) * 0.1 * penalizedFraction;
    // the top capped at the balance and priced; a balance that nets short is the answer, unless a state's step may hide a smaller
    // covering draw (shortTopMayDip): then the old bisection on the old bracket [need, 6 need + 1], clamped to the balance
    const top = Math.min(traditionalBal, need * 6 + 1),
      netTop = netAt(top);
    let fromTrad = top,
      tradNet = netTop;
    if (netTop >= need) {
      const lo = Math.min(need, top);
      solveNet(netAt, need, lo, top, NaN, netTop, (top - lo) * 2 ** -24);
      fromTrad = NET_ROOT.x;
      tradNet = NET_ROOT.net;
    } else if (shortTopMayDip(netAt, need, Math.min(need, top), top, NaN, netTop)) {
      fromTrad = Math.min(traditionalBal, bisectNet(netAt, need, need, need * 6 + 1));
      tradNet = netAt(fromTrad);
    }
    return { fromTrad, tradNet, penalty: (fromTrad * taxableFrac) * 0.1 * penalizedFraction };
  }
  // Penalty-free traditional dollars available to a discretionary draw this year.
  export function freeTraditional(wd) {
    return tradGroup(wd, false).share * (wd.bal.traditional + wd.bal.bondTraditional);
  }
  // Whether a fill could add MAGI from the penalty-free traditional accounts (the cliff plan's canFill): penalty-free dollars,
  // and with IRA basis (PR 2) a taxable fraction above 0 (an all-basis group adds no MAGI, so fillTraditional draws nothing).
  // Without basis it is freeTraditional(wd) > 0.
  export function freeTraditionalFills(wd) {
    const g = tradGroup(wd, false);
    if (!(g.share * (wd.bal.traditional + wd.bal.bondTraditional) > 0)) return false;
    return wd.iraRatio === null || drawTaxableFraction(wd, g.slots) > 0;
  }
  // Lifts the cap and takes any remaining need first from the bridge dollars the pre-step held back (wd.bridgeHeldBack), then from the taxable money the cap held back, then penalty-free traditional money (stocks, then the bond
  // bucket): runs before penalized money and before home equity, so a target never strands money.
  export function releaseMagiCap(wd, solver) {
    if (!wd.magiCap || wd.magiCap.off) return;
    wd.magiCap.off = true;
    if (wd.bridgeHeldBack) {
      wd.bridgeHeldBack = false;
      if (wd.need > 0) wd.need -= takeBridgeOnly(wd, wd.need);
    }
    if (wd.need > 0 && wd.bal.taxable > 0) wd.need -= takeTaxable(wd, 'taxable', wd.need);
    if (wd.need > 0) wd.need = Math.max(0, wd.need - takeTraditional(wd, 'traditional', wd.need, solver));
    if (wd.need > 0 && wd.bal.bondTraditional > 0)
      wd.need = Math.max(0, wd.need - takeTraditional(wd, 'bondTraditional', wd.need, solveTraditionalForNetFromNeed));
  }
  export function takePenalized(wd, solverStocks) {
    const { bal } = wd,
      pen = tradGroup(wd, true);
    for (let guard = 0; wd.need > 0.005 && guard < 40; guard++) {
      const cands = [];
      if (pen.share > 0)
        for (const [bucket, solver] of [['traditional', solverStocks], ['bondTraditional', solveTraditionalForNetFromNeed]]) {
          const cap = groupRoom(bal, bucket, tradGroup(wd, true).share, bal.traditional + bal.bondTraditional);
          if (cap > 0)
            cands.push({
              probe: () => {
                const r = solver(wd.ctx, cap, wd.need, wd.taxableGainGross, wd.traditionalGross, wd.profile, 1, drawTaxableFraction(wd, pen.slots));
                return { gross: r.fromTrad, net: r.tradNet };
              },
              run: () => takeTraditional(wd, bucket, wd.need, solver, true),
            });
        }
      for (const bucket of ['roth', 'bondRoth'])
        for (let i = 0; i < 4; i++) {
          const room = groupRoom(bal, bucket, wd.accts.roth[i], bal.roth + bal.bondRoth);
          if (!(room > 0)) continue;
          const caps = [0, 0, 0, 0];
          caps[i] = room;
          cands.push({
            probe: () => {
              const pool = bal.roth + bal.bondRoth,
                d = rothDraw(wd.ctx, wd.rothAccts, wd.accts.roth, pool, bal[bucket], wd.need, wd.taxableGainGross, wd.traditionalGross, wd.profile, wd.status, caps, true);
              return { gross: d.gross, net: d.net };
            },
            run: () => takeRoth(wd, bucket, wd.need, caps),
          });
        }
      let best = null;
      for (const c of cands) {
        const pr = c.probe();
        if (!(pr.gross > 1e-9)) continue;
        const cost = 1 - pr.net / pr.gross;
        if (!best || cost < best.cost - 1e-5) best = { c, cost };
      }
      if (!best) return;
      wd.need = Math.max(0, wd.need - best.c.run());
    }
  }
