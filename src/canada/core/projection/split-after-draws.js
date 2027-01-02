// Canada pension splitting once the year's meltdown and draws are known: split again, and draw again for the better split

import { RRIF_PENSION_AGE } from '../tax/rules.js';
import { quebecKeeps, solvePensionSplit, taxFor } from '../tax/tax.js';
import { extraDrawA, taxedForA, taxedForB } from '../accounts/partner-accounts.js';
import { withdrawStandard } from '../withdrawals/strategies.js';
import { withdrawBucket } from '../../../shared/core/withdrawals/bucket-order.js';
import { refillBondReserve } from '../../../shared/core/withdrawals/bond-ladder.js';

  // `split` is buildTaxProfile's: the year's incomes and eligible pension before any draw, and `x`, the transfer the profile holds (A to B).
  // Of the draws, each partner's own count as pension income from RRIF_PENSION_AGE, as incomeTaxCA counts them for the pension credit.
  const eligibleA = (split, profile, trad) => split.eligibleA + (split.age >= RRIF_PENSION_AGE ? extraDrawA(profile, trad) - taxedForB(profile, trad) : 0);
  const eligibleB = (split, profile, trad) => split.eligibleB + (split.ageB >= RRIF_PENSION_AGE ? trad - extraDrawA(profile, trad) - taxedForA(profile, trad) : 0);
  // The best transfer with `trad` of RRSP / RRIF draws and `gains` of taxable gains (half of them income, on both returns alike) in the year.
  function splitWithDraws(ctx, split, profile, trad, gains) {
    const drawA = extraDrawA(profile, trad),
      half = gains * 0.25;
    return solvePensionSplit(ctx, split.totalA + drawA + half, split.totalB + trad - drawA + half, eligibleA(split, profile, trad), eligibleB(split, profile, trad), split.year, split.age, split.ageB, split.oasA, split.oasB, split.kids, split.pay, split.x);
  }
  // Puts a transfer on the profile: every field of it that one changes.
  function setSplit(ctx, split, profile, x) {
    split.x = x;
    profile.otherA = split.totalA - x;
    profile.otherB = split.totalB + x;
    profile.penA = split.eligibleA - x;
    profile.penB = split.eligibleB + x;
    profile.provShift = x === 0 ? 0 : quebecKeeps(ctx, x, split.age, split.ageB);
  }
  // Takes the better split for these draws and returns the tax it saves; 0 when there is none, and the split stays. The comparison is taxFor,
  // which counts what the solver leaves out (dividends, the minimum tax, benefits). The caller prices the year again: a split not
  // taken was the last one priced.
  function takeBetterSplit(ctx, split, profile, trad, gains) {
    const before = split.x,
      x = splitWithDraws(ctx, split, profile, trad, gains);
    if (x === before) return 0;
    const was = taxFor(ctx, profile, gains, trad);
    setSplit(ctx, split, profile, x);
    const saved = was - taxFor(ctx, profile, gains, trad);
    if (saved > 0) return saved;
    setSplit(ctx, split, profile, before);
    return 0;
  }
  // The split with the year's meltdown, before the year's first tax.
  export function splitWithMeltdown(ctx, split, profile, melt) {
    takeBetterSplit(ctx, split, profile, melt, 0);
  }
  // The year's draws, and the reserve refill after them (the bucket strategy's own is inside withdrawBucket).
  function draw(wd, how) {
    if (how.bucket !== null) withdrawBucket(wd, how.bucket);
    else {
      withdrawStandard(wd);
      if (how.refillTarget !== null) refillBondReserve(wd, how.refillTarget, how.refill);
    }
  }
  // Less than this (today's dollars) is not worth drawing the year again for: it goes to cash.
  const REDRAW_FROM = 50;
  // The year's draws for a household that may split. `melt` is the year's meltdown, `factor` its prices. wd.need was worked out from the
  // tax before the draws (the meltdown and a sale for the bond reserve), so another split changes it by the change in that tax. Draws,
  // splits again with the draws, and draws once more when that saves enough. A redraw takes less, so the transfer can then be over half
  // of what is eligible: then it is split and drawn a second time, and what is still over is cut, the tax it costs paid by one small
  // draw more. A year drawn again is split a last time for its final draws, and what that saves goes to cash.
  export function drawWithSplit(ctx, wd, how, split, year) {
    if (split === null) {
      draw(wd, how);
      return;
    }
    const sink = ctx.stats !== null && ctx.stats.splits ? ctx.stats.splits : null,
      before = sink === null ? 0 : held(wd) - wd.need + taxFor(ctx, wd.profile, wd.taxableGainGross, year.melt),
      from = split.x,
      redraws = drawAndSplit(ctx, wd, how, split, year);
    // (a test's sink, unset in the app: a year keeps no other record of its split)
    if (sink !== null) {
      const { profile, traditionalGross: trad, taxableGainGross: gains, need } = wd;
      // `gap`: what left the accounts beyond the need met and the tax the draws added; 0 but for rounding.
      const gap = before - (held(wd) - need + taxFor(ctx, profile, gains, trad));
      sink.push({ from, redraws, gap, trad, gains, need, split: { ...split }, profile: { ...profile }, halfA: 0.5 * eligibleA(split, profile, trad), halfB: 0.5 * eligibleB(split, profile, trad) });
    }
  }
  // Everything a household holds that a draw can take (the test sink's check).
  const held = ({ bal, locked }) => bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + bal.home + (locked === null ? 0 : locked.a + locked.b - locked.taken); // (a LIF pays when the year is settled)
  // Returns how often the year was drawn again: 0 to 2, or 3 when the transfer was cut after the second.
  function drawAndSplit(ctx, wd, how, split, { melt, factor }) {
    const { profile, bal, locked, need } = wd;
    // Everything the draws and the refill write: a new mutable of theirs joins it (tests/unit/canada/split-after-draws.test.js).
    const balThen = { ...bal },
      wdThen = { ...wd },
      profileThen = { ...profile },
      xThen = split.x,
      lockedThen = locked === null ? null : { ...locked };
    const drawAgain = (x) => {
      Object.assign(bal, balThen);
      Object.assign(wd, wdThen);
      Object.assign(profile, profileThen);
      if (locked !== null) Object.assign(locked, lockedThen);
      setSplit(ctx, split, profile, xThen);
      // (taxableGainGross holds the year's sale for the bond reserve here, whose tax was paid at the first split)
      const first = taxFor(ctx, profile, wd.taxableGainGross, melt);
      setSplit(ctx, split, profile, x);
      wd.need = need + (taxFor(ctx, profile, wd.taxableGainGross, melt) - first);
      draw(wd, how);
    };
    draw(wd, how);
    const test = ctx.test.splitStep;
    if (test === 'redraw' || test === 'swap') {
      const x = split.x;
      if (test === 'swap') drawAgain(x / 2);
      drawAgain(x);
    }
    const bank = (saved) => {
      if (saved > 0) wd.need -= saved; // what is over the need goes to cash (bankOvershoot)
    };
    const better = () => takeBetterSplit(ctx, split, profile, wd.traditionalGross, wd.taxableGainGross);
    const saved = better();
    if (!(saved > REDRAW_FROM * factor)) {
      bank(saved);
      return 0;
    }
    drawAgain(split.x);
    if (!overHalf(split, profile, wd.traditionalGross)) {
      bank(better());
      return 1;
    }
    drawAgain(splitWithDraws(ctx, split, profile, wd.traditionalGross, wd.taxableGainGross));
    if (!overHalf(split, profile, wd.traditionalGross)) {
      bank(better());
      return 2;
    }
    const was = taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross);
    setSplit(ctx, split, profile, split.x > 0 ? 0.5 * eligibleA(split, profile, wd.traditionalGross) : -0.5 * eligibleB(split, profile, wd.traditionalGross));
    wd.need += taxFor(ctx, profile, wd.taxableGainGross, wd.traditionalGross) - was;
    if (wd.need > 0) withdrawStandard(wd);
    return 3;
  }
  // Whether the transfer is more than half of what its giver may split (by more than a cent).
  function overHalf(split, profile, trad) {
    return split.x > 0 ? split.x > 0.5 * eligibleA(split, profile, trad) + 0.01 : -split.x > 0.5 * eligibleB(split, profile, trad) + 0.01;
  }
