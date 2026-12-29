// Canada per-year balance growth, required-distribution withdrawals and the withdrawal timing adjustment

import { chargeTimingLoss } from '../../../shared/core/withdrawals/timing-loss.js';
import { heldBasis, basisAfterMissedGrowth, basisWithTimingCredit } from '../../../shared/core/withdrawals/taxable-basis.js';
import { chargeLocked } from '../accounts/locked-in.js';

  // Takes the year's RRIF minimum out of the RRSP/RRIF stock balance first, then out of its bond bucket. Returns the part taken
  // from the stock balance (withdrawal timing prices the rest at the bond return).
  export function withdrawRequiredDistributions(bal, rmd) {
    const rmdFromTraditional = Math.min(bal.traditional, rmd);
    bal.traditional = Math.max(0, bal.traditional - rmdFromTraditional);
    bal.bondTraditional = Math.max(0, bal.bondTraditional - (rmd - rmdFromTraditional));
    return rmdFromTraditional;
  }
  // One year of growth on every account. Stocks (taxable/RRSP/TFSA and the FHSA),
  // bonds (the three bond-reserve buckets) and cash each grow at their own rate;
  // the home appreciates only when owned. Dividends and interest were already
  // taxed this year (`inv`), so reinvesting them raises cost basis rather than
  // leaving untaxed embedded gain.
  export function growBalances(ctx, bal, { stockReturn, bondReturn, hysa, homeGrowth, inv }) {
    bal.taxable *= 1 + stockReturn;
    bal.traditional *= 1 + stockReturn;
    bal.roth *= 1 + stockReturn;
    bal.bondTaxable *= 1 + bondReturn;
    bal.bondTraditional *= 1 + bondReturn;
    bal.bondRoth *= 1 + bondReturn;
    bal.cash *= 1 + hysa;
    bal.taxableBasis = heldBasis(bal.taxable, bal.taxableBasis + inv.divTotal);
    bal.bondTaxableBasis = heldBasis(bal.bondTaxable, bal.bondTaxableBasis + inv.bondInterest);
    bal.fhsa *= 1 + stockReturn;
    if (ctx.inputs.tenure === 'own' || ctx.inputs.tenure === 'rentThenBuy') bal.home *= 1 + homeGrowth;
  }
  // Withdrawal timing (withdrawalTiming 'mid' / 'start', fraction f of a year: withdrawalTimingFraction), as the US
  // applyWithdrawalTiming: growBalances grows every balance for the whole year and the draws come out after it, as if every dollar
  // left on December 31. With f > 0, after the year is settled (none of this is income or tax), each dollar drawn misses f of a
  // year of its own bucket's return and each dollar deposited earns it. The RRIF minimum (`rmd`) is December money: only the part
  // that paid for the year's spending is timed (`rmdSpentStock` at the stock return, `rmdSpentBond` at the bond return). Not timed:
  // the RRSP meltdown, the FHSA's move at a purchase, the ladder build, trims and refills, one-time cash and home equity.
  // Deposits: `cashIn`, `bondsIn`, `taxableIn` (the surplus, already cut to the share the RRIF minimum did not pay) at fSurplus;
  // `tradIn` (RRSP contributions and the match), `rothIn` (TFSA) and `fhsaIn` are already times their partner's fraction.
  // No balance goes below 0 (the basis: taxable-basis.js); a loss an emptied account cannot hold goes to the next account that
  // holds money (chargeTimingLoss), and what none holds is left in wd.timingUnplaced for the caller.
  // Returns the change in the investable balances (credits less losses). Allocates nothing.
  export function applyWithdrawalTimingCA(wd, f, stockReturn, bondReturn, hysa, rmd, rmdSpentStock, rmdSpentBond, cashIn, bondsIn, taxableIn, tradIn, rothIn, fhsaIn, fSurplus = f) {
    const bal = wd.bal,
      before = bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + bal.fhsa,
      sf = stockReturn * f,
      bf = bondReturn * f;
    let lost = 0;
    const trad = bal.traditional - Math.max(0, wd.traditionalWithdrawn - rmd - wd.bondTraditionalWithdrawn) * sf + tradIn * stockReturn,
      bondTrad = bal.bondTraditional - (wd.bondTraditionalWithdrawn + rmdSpentBond) * bf,
      taxable0 = bal.taxable,
      stockDrawn = Math.max(0, wd.taxableWithdrawn - wd.bondTaxableWithdrawn),
      taxable = taxable0 - stockDrawn * sf + taxableIn * stockReturn * fSurplus,
      bondTaxable0 = bal.bondTaxable,
      bondTaxable = bondTaxable0 - wd.bondTaxableWithdrawn * bf + bondsIn * bondReturn * fSurplus,
      roth = bal.roth - Math.max(0, wd.rothWithdrawn - wd.bondRothWithdrawn) * sf + rothIn * stockReturn,
      bondRoth = bal.bondRoth - wd.bondRothWithdrawn * bf,
      cash = bal.cash - wd.cashWithdrawn * hysa * f + cashIn * hysa * fSurplus;
    if (trad < 0) lost -= trad;
    if (bondTrad < 0) lost -= bondTrad;
    if (taxable < 0) lost -= taxable;
    if (bondTaxable < 0) lost -= bondTaxable;
    if (roth < 0) lost -= roth;
    if (bondRoth < 0) lost -= bondRoth;
    if (cash < 0) lost -= cash;
    bal.traditional = Math.max(0, trad);
    bal.bondTraditional = Math.max(0, bondTrad);
    bal.taxable = Math.max(0, taxable);
    bal.bondTaxable = Math.max(0, bondTaxable);
    bal.roth = Math.max(0, roth);
    bal.bondRoth = Math.max(0, bondRoth);
    bal.cash = Math.max(0, cash);
    bal.fhsa = Math.max(0, bal.fhsa + fhsaIn * stockReturn);
    if (rmdSpentStock !== 0) {
      // The spent minimum's stock part: out of RRSP/RRIF stock, then non-registered and TFSA stock when that is empty.
      const stockLoss = rmdSpentStock * sf;
      if (stockLoss > 0) {
        let rest = stockLoss;
        const fromTrad = Math.min(bal.traditional, rest);
        bal.traditional -= fromTrad;
        rest -= fromTrad;
        const fromTaxable = Math.min(bal.taxable, rest);
        bal.taxable -= fromTaxable;
        rest -= fromTaxable;
        if (rest > bal.roth) lost += rest - bal.roth;
        bal.roth = Math.max(0, bal.roth - rest);
      } else bal.traditional -= stockLoss;
    }
    // The basis: an up year's missed growth can take some of it, a down year never does: a draw's credit gives some back under water,
    // a deposit's fall changes nothing. Before chargeTimingLoss, which settles its own charge.
    bal.taxableBasis = stockReturn > 0 ? basisAfterMissedGrowth(taxable0, bal.taxable, bal.taxableBasis) : heldBasis(bal.taxable, basisWithTimingCredit(taxable0, -stockDrawn * sf, bal.taxableBasis));
    bal.bondTaxableBasis = bondReturn > 0 ? basisAfterMissedGrowth(bondTaxable0, bal.bondTaxable, bal.bondTaxableBasis) : heldBasis(bal.bondTaxable, basisWithTimingCredit(bondTaxable0, -wd.bondTaxableWithdrawn * bf, bal.bondTaxableBasis));
    wd.timingUnplaced = lost > 0 ? chargeTimingLoss(wd, lost, rmd, 0, wd.locked ? chargeLocked : null) : 0;
    return bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + bal.fhsa - before;
  }
