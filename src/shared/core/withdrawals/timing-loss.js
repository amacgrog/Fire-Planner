// Withdrawal timing: missed growth an emptied account cannot hold, charged to the other accounts or taken out of the draws

import { basisAfterMissedGrowth } from './taxable-basis.js';

  // The accounts in the order the withdrawals reach them (strategies.js, withdrawStandard).
  const LOSS_ORDER = ['taxable', 'traditional', 'roth', 'cash', 'bondTaxable', 'bondTraditional', 'bondRoth'];
  // What the year's discretionary draws took from the account LOSS_ORDER[i].
  function drawnFrom(wd, i, rmd, inhTrad) {
    switch (i) {
      case 0: return wd.taxableWithdrawn - wd.bondTaxableWithdrawn;
      case 1: return wd.traditionalWithdrawn - rmd - inhTrad - wd.bondTraditionalWithdrawn;
      case 2: return wd.rothWithdrawn - wd.inheritedRothWithdrawn - wd.bondRothWithdrawn;
      case 3: return wd.cashWithdrawn;
      case 4: return wd.bondTaxableWithdrawn;
      case 5: return wd.bondTraditionalWithdrawn;
      default: return wd.bondRothWithdrawn;
    }
  }
  // Charges `lost`, the missed growth an emptied account could not hold, where the money would have come from: had the account been
  // that much smaller when the draw was made, the draw would have gone on to the next one. So first the accounts that paid this year,
  // then the others, each time in the order of the withdrawals. Like every timing loss it is not income or tax. Returns what no
  // account holds. `chargeLocked` (Canada, a run with locked-in money): the LIFs pay with the RRSP and stand in its place in the order.
  export function chargeTimingLoss(wd, lost, rmd, inhTrad, chargeLocked = null) {
    const { bal } = wd,
      taxable0 = bal.taxable,
      bondTaxable0 = bal.bondTaxable;
    let rest = lost;
    for (let pass = 0; pass < 2 && rest > 0; pass++)
      for (let i = 0; i < 7 && rest > 0; i++) {
        const key = LOSS_ORDER[i],
          held = bal[key];
        if (chargeLocked !== null && i === 1) {
          // (the difference of three totals: under a cent is rounding)
          const drew = drawnFrom(wd, i, rmd, inhTrad) > 0.01;
          if (pass === 1 || drew || wd.locked.taken > 0) rest -= chargeLocked(wd.locked, rest);
          if (pass === 0 && !drew) continue;
        }
        if (!(held > 0) || !(rest > 0) || (pass === 0 && !(drawnFrom(wd, i, rmd, inhTrad) > 0))) continue;
        const taken = Math.min(held, rest);
        bal[key] = held - taken;
        rest -= taken;
        if (key === 'bondTaxable' && bal.bridgeBonds > 0) bal.bridgeBonds = Math.min(bal[key], (bal.bridgeBonds * bal[key]) / held);
      }
    bal.taxableBasis = basisAfterMissedGrowth(taxable0, bal.taxable, bal.taxableBasis);
    bal.bondTaxableBasis = basisAfterMissedGrowth(bondTaxable0, bal.bondTaxable, bal.bondTaxableBasis);
    return rest;
  }
  // The missed growth no account holds (`rest`): the year drew money that was never there. Takes it back out of the draws, the last
  // account first, and returns the spending it leaves unpaid: a dollar not drawn also misses no growth, so each stands for
  // 1 + its rate of `rest`. The tax stays as the year settled it (a little high when the dollar came from a traditional account).
  export function uncountDraws(wd, rest, f, stockReturn, bondReturn, hysa, rmd, inhTrad) {
    let unpaid = 0;
    for (let i = 6; i >= 0 && rest > 0; i--) {
      const drawn = drawnFrom(wd, i, rmd, inhTrad);
      if (!(drawn > 0)) continue;
      const per = 1 + (i < 3 ? stockReturn : i === 3 ? hysa : bondReturn) * f,
        back = Math.min(drawn, rest / per);
      rest = Math.max(0, rest - back * per);
      unpaid += back;
      if (i === 3) wd.cashWithdrawn -= back;
      else if (i === 0 || i === 4) wd.taxableWithdrawn -= back;
      else if (i === 1 || i === 5) wd.traditionalWithdrawn -= back;
      else wd.rothWithdrawn -= back;
      if (i === 4) wd.bondTaxableWithdrawn -= back;
      else if (i === 5) wd.bondTraditionalWithdrawn -= back;
      else if (i === 6) wd.bondRothWithdrawn -= back;
    }
    return unpaid + rest; // (rest: a required withdrawal alone emptied everything)
  }
