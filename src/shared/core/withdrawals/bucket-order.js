// withdrawBucket: the bucket strategy's down-year and up-year step orders

import { refillBondReserve } from './bond-ladder.js';
import { BUCKET_STEP } from '#country/core/seam-BUCKET_STEP';

  // load-time: maps step names to BUCKET_STEP entries; BUCKET_STEP is imported from a module outside any cycle
  const BUCKET_DOWN_YEAR_ORDER = ['cash', 'bondTaxable', 'bondTraditional', 'bondRoth', 'stocks', 'home'].map((k) => BUCKET_STEP[k]);
  // load-time: maps step names to BUCKET_STEP entries; BUCKET_STEP is imported from a module outside any cycle
  const BUCKET_UP_YEAR_ORDER = ['stocks', 'cash', 'bondTaxable', 'bondTraditional', 'bondRoth', 'home'].map((k) => BUCKET_STEP[k]);
  // The bucket-strategy withdrawal used by simulateHistorical(): cash and bonds
  // are a sequence-risk reserve. In a market-down year (yearReturn < 0, or `opts.down` when given: the US passes its drawdown trigger there) spending
  // comes from cash, then the bond-reserve buckets, and only then from the
  // stock accounts (taxable, tax-deferred, tax-free) and home equity. In an up
  // year it comes from the stock accounts first, then cash, bonds and home, and
  // any shortfall in the bond reserve versus `bondTarget` is topped back up from
  // the same stock-account order. The stock accounts are one grouped step whose
  // split follows the user's mix mode (see BUCKET_STEP.stocks); `opts` carries
  // what that step needs (age). A step can overshoot the
  // need by a tiny amount (the order / smoothing taxable step does) and leave wd.need slightly negative; the loop only tests
  // wd.need > 0, so the later steps are skipped. `opts.refillTaxable` false (US bond reserve Step 4: a retire-now build plan) keeps
  // the top-up inside traditional and Roth (no brokerage sale); absent (Canada) or true is the brokerage last resort as before.
  // `opts.down` (US bond reserve Step 3) says whether the year is a down year: the run's drawdown trigger, or `yearReturn < 0` with
  // the trigger off; absent (Canada), the year is down when its own return `yearReturn` is below 0.
  export function withdrawBucket(wd, opts) {
    const { yearReturn, bondTarget } = opts;
    // Bond reserve Step 3: the US passes `down` (its drawdown trigger, or yearReturn < 0 with the trigger off); absent, the year's own return.
    const down = opts.down === undefined ? yearReturn < 0 : opts.down;
    for (const step of down ? BUCKET_DOWN_YEAR_ORDER : BUCKET_UP_YEAR_ORDER) if (wd.need > 0) step(wd, opts);
    if (!down)
      refillBondReserve(wd, bondTarget, { maxMove: opts.refillCap, taxable: opts.refillTaxable !== false, tradShare: opts.tradShare });
  }
