// Canada spousal RRSP: which partner's account a contribution goes to, and the withdrawals taxed to the contributor under the three-year rule

import { pct } from '../../../shared/core/format/numbers.js';
import { RRSP_LAST_AGE } from './partner-accounts.js';

  // The contributor uses their own room and deduction; the money is the spouse's. A withdrawal by the spouse in the year of a
  // contribution or the two after it is the contributor's income, up to what was contributed in those three years and not yet taxed
  // that way. The RRIF minimum is not (canada.ca, "Withdrawing from spousal or common-law partner RRSPs", read 2026-12-26).
  // The planner keeps no separate spousal plan, so it counts the spouse's draws as the spousal plan's first (not a LIF's). What was paid in
  // during the two years before the plan is one amount (spousalPastA/B), read as last year's: taxed back for the longest time it can be.
  export function newSpousalRun(inputs) {
    if (inputs.singlePerson || !(inputs.spousalPctA > 0 || inputs.spousalPctB > 0 || inputs.spousalPastA > 0 || inputs.spousalPastB > 0)) return null;
    // toB: what A paid into B's plan, newest first; toA the other way. toBNow / toANow: this year's.
    return { toB: [inputs.spousalPastA || 0, 0, 0], toA: [inputs.spousalPastB || 0, 0, 0], toBNow: 0, toANow: 0 };
  }
  // A partner's meltdown waits while more than a tenth of it would be taxed to the spouse who contributed: melting money onto the return of
  // a partner who may still be working is not the aim. A smaller part is taxed there and the meltdown goes on.
  const MELT_TAXED_BACK = 0.1;
  export const meltAfterRule = (melt, attributable) => (attributable > MELT_TAXED_BACK * melt ? 0 : melt);
  const sum3 = (x) => x[0] + x[1] + x[2];
  // The year's contributions split, and on the profile what each contributor can still be taxed on (attrToA: A's, on B's draws).
  // A spouse past the last contribution age takes none.
  export function spousalYearTop(run, inputs, profile, { rrspContribA, rrspContribB, age, ageB }) {
    run.toBNow = !profile.singlePerson && ageB <= RRSP_LAST_AGE ? rrspContribA * pct(inputs.spousalPctA || 0) : 0;
    run.toANow = !profile.singlePerson && age <= RRSP_LAST_AGE ? rrspContribB * pct(inputs.spousalPctB || 0) : 0;
    run.toB.pop();
    run.toB.unshift(run.toBNow);
    run.toA.pop();
    run.toA.unshift(run.toANow);
    if (profile.singlePerson) return;
    profile.attrToA = sum3(run.toB);
    profile.attrToB = sum3(run.toA);
  }
  // The year's draws used up `amount` of the contributions, the oldest first.
  const use = (x, amount) => {
    for (let i = 2; i >= 0 && amount > 0; i--) {
      const n = Math.min(x[i], amount);
      x[i] -= n;
      amount -= n;
    }
  };
  // After the draws: `ownA` and `ownB` are what left each partner's RRSP beyond the RRIF minimum, the meltdown included. Returns what was taxed to the other partner.
  export function settleSpousal(run, ownA, ownB) {
    const onA = Math.min(sum3(run.toB), Math.max(0, ownB)),
      onB = Math.min(sum3(run.toA), Math.max(0, ownA));
    use(run.toB, onA);
    use(run.toA, onB);
    return onA + onB;
  }
