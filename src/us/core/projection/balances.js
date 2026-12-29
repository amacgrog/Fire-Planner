// US per-year balance growth, required-distribution withdrawals and the withdrawal timing adjustment

import { chargeTimingLoss } from '../../../shared/core/withdrawals/timing-loss.js';
import { heldBasis, basisAfterMissedGrowth, basisWithTimingCredit } from '../../../shared/core/withdrawals/taxable-basis.js';
import { accountsContribute } from '../accounts/account-ledger.js';

  // One year of growth on every account. Stocks (taxable/traditional/Roth),
  // bonds (the three bond-reserve buckets) and cash each grow at their own
  // rate; the home appreciates only when owned. Dividends and interest were
  // already taxed this year (`inv`), so reinvesting them raises cost basis
  // rather than leaving untaxed embedded gain.
  export function growBalances(ctx, bal, { stockReturn, bondReturn, hysa, homeGrowth, inv }) {
    bal.taxable *= 1 + stockReturn;
    bal.traditional *= 1 + stockReturn;
    bal.roth *= 1 + stockReturn;
    bal.bondTaxable *= 1 + bondReturn;
    bal.bondTraditional *= 1 + bondReturn;
    bal.bondRoth *= 1 + bondReturn;
    if (bal.bridgeBonds > 0) bal.bridgeBonds *= 1 + bondReturn;
    bal.cash *= 1 + hysa;
    bal.taxableBasis = heldBasis(bal.taxable, bal.taxableBasis + inv.divTotal);
    bal.bondTaxableBasis = heldBasis(bal.bondTaxable, bal.bondTaxableBasis + inv.bondInterest);
    if (ctx.inputs.tenure === 'own' || ctx.inputs.tenure === 'rentThenBuy') bal.home *= 1 + homeGrowth;
  }
  // Takes the year's mandatory distribution (RMD + 72(t) SEPP) out of the
  // traditional balance first, then out of the traditional bond bucket.
  // Returns the part taken from the stock traditional balance (withdrawal timing prices the rest at the bond return).
  export function withdrawRequiredDistributions(bal, rmd) {
    const rmdFromTraditional = Math.min(bal.traditional, rmd);
    bal.traditional = Math.max(0, bal.traditional - rmdFromTraditional);
    bal.bondTraditional = Math.max(0, bal.bondTraditional - (rmd - rmdFromTraditional));
    return rmdFromTraditional;
  }
  // Withdrawal timing (withdrawalTiming 'mid' / 'start', fraction f of a year: withdrawalTimingFraction). growBalances grows every
  // balance for the whole year and the year's draws come out after it, as if every dollar left on December 31. With f > 0, after the
  // year has converged (so none of this is income, tax or MAGI), each dollar drawn misses f of a year of its own bucket's return
  // and each dollar deposited earns it. A down year's return is negative, so a draw then avoids part of the loss. The RMD and 72(t)
  // payments (`rmd`) are December money: the part reinvested as surplus is not timed, the part that paid for the year's spending is
  // (`rmdSpentStock` at the stock return, out of stock traditional, then taxable and Roth stock when that is empty, never a bond
  // bucket; `rmdSpentBond` at the bond return; the caller sizes both, run-projection.js). Not timed: the inherited last-resort draws
  // (`inhTrad`, wd.inheritedRothWithdrawn: their own ledger; the scheduled inherited draw is inheritedTimingLoss's), Roth
  // conversions, the backdoor, the ladder build, trims and refills (not in the *Withdrawn totals). Deposits: the
  // surplus to cash, bonds and taxable (`cashIn`, `bondsIn`, `taxableIn`, already cut to the share not funded by the RMD), the fill's
  // kept proceeds (wd.cashKept) and the contributions `acct` ({ trad, roth } by account slot) less the backdoor's IRA dollars
  // (`bdA`, `bdB`), credited per account through the share ledger. No balance goes below 0 (the basis: taxable-basis.js): a loss an
  // account cannot hold (the draw emptied it) goes to the next account that holds money (chargeTimingLoss); what no account holds is
  // left in wd.timingUnplaced for the caller (the inherited accounts, then uncountDraws).
  // Returns the change in the household's investable balances (credits less losses). Allocates only for a contribution's credit
  // (accountsContribute), and only when the setting is on.
  // Months PR 2 (deposit timing): the deposits earn their own fractions instead of f when month-dated pay funded them (the caller
  // sizes them, run-projection.js): `fContribA` / `fContribB` for the contributions of A's slots (0-1) and B's (2-3), `fSurplus`
  // for cashIn, bondsIn and taxableIn. Each defaults to f (the same doubles as before); the draws, the spent RMD, the kept fill
  // proceeds and the inherited rate keep f.
  const TIMING_SLOTS = [0, 0, 0, 0];
  export function applyWithdrawalTiming(wd, f, stockReturn, bondReturn, hysa, rmd, inhTrad, cashIn, bondsIn, taxableIn, acct, bdA, bdB, rmdSpentStock = 0, rmdSpentBond = 0, fContribA = f, fContribB = f, fSurplus = f) {
    const bal = wd.bal;
    const before = bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash;
    const sf = stockReturn * f,
      bf = bondReturn * f,
      cf = hysa * f;
    // the deposit rates: f's own when the fraction is f
    const sfIn = fSurplus === f ? sf : stockReturn * fSurplus,
      bfIn = fSurplus === f ? bf : bondReturn * fSurplus,
      sfA = fContribA === f ? sf : stockReturn * fContribA,
      sfB = fContribB === f ? sf : stockReturn * fContribB;
    // Draws: each bucket loses its own draw times its own rate.
    // `lost`: what the emptied accounts could not hold.
    let lost = 0;
    const trad = bal.traditional - Math.max(0, wd.traditionalWithdrawn - rmd - inhTrad - wd.bondTraditionalWithdrawn) * sf,
      bondTrad = bal.bondTraditional - wd.bondTraditionalWithdrawn * bf,
      taxable0 = bal.taxable,
      stockDrawn = Math.max(0, wd.taxableWithdrawn - wd.bondTaxableWithdrawn),
      taxable = taxable0 - stockDrawn * sf + taxableIn * sfIn,
      bondTaxable0 = bal.bondTaxable,
      bondTaxable = bondTaxable0 - wd.bondTaxableWithdrawn * bf + bondsIn * bfIn,
      roth = bal.roth - Math.max(0, wd.rothWithdrawn - wd.inheritedRothWithdrawn - wd.bondRothWithdrawn) * sf,
      bondRoth = bal.bondRoth - wd.bondRothWithdrawn * bf,
      cash = bal.cash - wd.cashWithdrawn * cf + (fSurplus === f ? (cashIn + wd.cashKept) * cf : cashIn * (hysa * fSurplus) + wd.cashKept * cf);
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
    // The bridge's counter is a part of bondTaxable: it moves in proportion.
    if (bal.bridgeBonds > 0) bal.bridgeBonds = bondTaxable0 > 0 ? Math.min(bal.bondTaxable, (bal.bridgeBonds * bal.bondTaxable) / bondTaxable0) : 0;
    bal.roth = Math.max(0, roth);
    bal.bondRoth = Math.max(0, bondRoth);
    bal.cash = Math.max(0, cash);
    if (rmdSpentStock !== 0 || rmdSpentBond !== 0) {
      // The spent RMD. Its stock part is a stock-rate loss: out of stock traditional, and when that is empty by now (the RMD, the
      // reserve's rotation or refill, or a draw emptied it) out of taxable stock, then Roth stock; a bond bucket only takes the bond
      // part at the bond return, unless no stock is left (chargeTimingLoss).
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
      const bondLeft = bal.bondTraditional - rmdSpentBond * bf;
      if (bondLeft < 0) lost -= bondLeft;
      bal.bondTraditional = Math.max(0, bondLeft);
    }
    // The basis: an up year's missed growth can take some of it, a down year never does: a draw's credit gives some back under water,
    // a deposit's fall changes nothing. Before chargeTimingLoss, which settles its own charge.
    bal.taxableBasis = stockReturn > 0 ? basisAfterMissedGrowth(taxable0, bal.taxable, bal.taxableBasis) : heldBasis(bal.taxable, basisWithTimingCredit(taxable0, -stockDrawn * sf, bal.taxableBasis));
    bal.bondTaxableBasis = bondReturn > 0 ? basisAfterMissedGrowth(bondTaxable0, bal.bondTaxable, bal.bondTaxableBasis) : heldBasis(bal.bondTaxable, basisWithTimingCredit(bondTaxable0, -wd.bondTaxableWithdrawn * bf, bal.bondTaxableBasis));
    wd.timingUnplaced = lost > 0 ? chargeTimingLoss(wd, lost, rmd, inhTrad) : 0;
    // Contributions: the credit lands in the account that took the contribution (the ledger's shares move with it).
    timingCredit(wd.accts.trad, bal, 'traditional', bal.traditional + bal.bondTraditional, acct.trad, bdA, bdB, sfA, sfB);
    timingCredit(wd.accts.roth, bal, 'roth', bal.roth + bal.bondRoth, acct.roth, 0, 0, sfA, sfB);
    return bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash - before;
  }
  // `rateA` prices A's slots (0-1), `rateB` B's (2-3).
  function timingCredit(shares, bal, key, pool, amounts, skipA, skipB, rateA, rateB) {
    TIMING_SLOTS[0] = Math.max(0, amounts[0] - skipA) * rateA;
    TIMING_SLOTS[1] = amounts[1] * rateA;
    TIMING_SLOTS[2] = Math.max(0, amounts[2] - skipB) * rateB;
    TIMING_SLOTS[3] = amounts[3] * rateB;
    const credit = TIMING_SLOTS[0] + TIMING_SLOTS[1] + TIMING_SLOTS[2] + TIMING_SLOTS[3];
    if (credit === 0 || !(pool > 0)) return;
    // A down year's debit larger than the stock bucket (the pool held in bonds) takes the bucket to 0: the ledger records only that.
    const applied = Math.max(-bal[key], credit);
    if (applied !== credit) for (let i = 0; i < 4; i++) TIMING_SLOTS[i] *= applied / credit;
    accountsContribute(shares, pool, TIMING_SLOTS);
    bal[key] += applied;
  }
