// Canada RRSP meltdown: fills a tax bracket with RRSP withdrawals each year

import { federalBracketCeilingCA } from '../tax/tax.js';
import { taxIndexFactor } from '../../../shared/core/projection/year-factors.js';

  // One person's meltdown: each partner fills their own bracket from their own RRSP.
  export function solveMeltdown(ctx, otherIncome, maxAvailable, yearIndex, target = null) {
    if (maxAvailable <= 0) return 0;
    const factor = taxIndexFactor(ctx, yearIndex);
    // Brackets apply to income itself (credits come off the tax), so the top of
    // the chosen bracket is the income to fill up to.
    // `target`: a yearly plan's own income line in place of the bracket.
    const targetGross = target === null ? federalBracketCeilingCA(ctx, ctx.inputs.meltdownBracket) * factor : target;
    if (otherIncome >= targetGross) return 0;
    return Math.min(maxAvailable, targetGross - otherIncome);
  }
  // The RRSP meltdown ladder: moves the year's meltdown amount from the pooled
  // RRSP balance (then the RRSP bond bucket) into the TFSA, after it has been
  // withdrawn and taxed as income. `toTfsa` is the part the partners' TFSA room takes; the rest goes to the non-registered account, at
  // full cost. The part taken from the RRSP bond bucket lands
  // in a bond bucket (Batch 5 step 5b): the meltdown does not move the
  // bond reserve into stocks.
  export function applyRrspMeltdown(bal, meltdownAmount, toTfsa) {
    if (meltdownAmount <= 0) return;
    const fromTrad = Math.min(bal.traditional, meltdownAmount),
      fromBond = Math.min(bal.bondTraditional, meltdownAmount - fromTrad),
      stockIn = Math.min(fromTrad, toTfsa),
      bondIn = Math.min(fromBond, toTfsa - stockIn);
    bal.traditional -= fromTrad;
    bal.bondTraditional -= fromBond;
    bal.roth += stockIn;
    bal.bondRoth += bondIn;
    bal.taxable += fromTrad - stockIn;
    bal.taxableBasis += fromTrad - stockIn;
    bal.bondTaxable += fromBond - bondIn;
    bal.bondTaxableBasis += fromBond - bondIn;
  }
