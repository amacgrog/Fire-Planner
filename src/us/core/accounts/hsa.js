// Health savings accounts (US): the contribution limits, a year's contributions, and what the accounts pay

  // 2026 limits (Rev. Proc. 2025-19), the employer's money included; the base limits are indexed by limitFactor. The extra from 55 is
  // fixed in the law (IRC 223(b)(3)) and never indexed.
  export const HSA_LIMITS = { self: 4400, family: 8750, catchUp55: 1000 };
  // Reused arguments and results of the two functions below: each is overwritten by the next call, so read a result right after it.
  export const HSA_CONTRIB_IN = {
      inputs: null, limitFactor: 1, share: 1, okA: false, okB: false, payRoomA: 0, payRoomB: 0, age: 0, ageB: 0, joint: false,
    },
    HSA_CONTRIB_OUT = { ownA: 0, ownB: 0, employerA: 0, employerB: 0 },
    HSA_YEAR_IN = {
      balA: 0, balB: 0, r: 0, f: 0, inA: 0, inB: 0, pays: false, careA: 0, careB: 0, ltcA: 0, ltcB: 0, partBA: 0, partBB: 0,
      owner65A: false, owner65B: false, pooled: false,
    },
    HSA_YEAR_OUT = { paidA: 0, paidB: 0, endA: 0, endB: 0 };
  // The standard Medicare Part B premium a month (2026, CMS MLN Matters MM14279).
  export const PART_B_MONTHLY = 202.9;
  // Whether a partner may contribute this year: pay from the main job (`pay`, 0 in an Unemployed change) and not on Medicare: under
  // 65, or later with employer coverage and no Social Security (collecting it from 65 enrols one in Part A).
  export function hsaMayContribute(pay, age, employer, collecting) {
    return pay > 0 && (age < 65 || (employer && !collecting));
  }
  // `x` less the part of it over the limit: `need` is what x needs of the base limit, `total` what all the money cut together needs.
  function fitted(x, need, room, total) {
    const left = Math.max(0, room);
    return total <= left ? x : x - need + (need * left) / total;
  }
  // One year's contributions (inputs in `p`, results in `out`; no allocation). The entered amounts are today's dollars: x limitFactor x share
  // of the year, for a partner who may contribute (okA, okB); a self-employed partner has no employer, so that amount counts as 0. Own money is first held to the pay left (payRoomA, payRoomB). Each account
  // then fills its owner's catch-up room, then the base limit: the employers' money first, then the own money. A joint return with family
  // coverage has one base limit for both accounts: over it own money is cut in proportion, and the employers' only when it alone is
  // over; otherwise each has a limit of their own (unmarried partners with family coverage: the family limit each).
  export function hsaContributions(p, out) {
    const inputs = p.inputs,
      scale = p.limitFactor * p.share,
      family = inputs.hsaCoverage === 'family',
      base = (family ? HSA_LIMITS.family : HSA_LIMITS.self) * scale,
      extra = HSA_LIMITS.catchUp55 * p.share,
      erA = p.okA && inputs.incomeKindA !== 'self' ? inputs.hsaEmployerA * scale : 0,
      erB = p.okB && inputs.incomeKindB !== 'self' ? inputs.hsaEmployerB * scale : 0,
      ownA = p.okA ? Math.min(inputs.hsaContribA * scale, Math.max(0, p.payRoomA)) : 0,
      ownB = p.okB ? Math.min(inputs.hsaContribB * scale, Math.max(0, p.payRoomB)) : 0,
      extraA = p.age >= 55 ? extra : 0,
      extraB = p.ageB >= 55 ? extra : 0,
      // what needs the base limit: the employer's money over the catch-up room, then the own money over what is left of it
      erNeedA = Math.max(0, erA - extraA),
      erNeedB = Math.max(0, erB - extraB),
      ownNeedA = Math.min(ownA, Math.max(0, erA + ownA - extraA)),
      ownNeedB = Math.min(ownB, Math.max(0, erB + ownB - extraB)),
      shared = family && p.joint,
      erTotal = erNeedA + erNeedB,
      ownTotal = ownNeedA + ownNeedB;
    out.employerA = fitted(erA, erNeedA, base, shared ? erTotal : erNeedA);
    out.employerB = fitted(erB, erNeedB, base, shared ? erTotal : erNeedB);
    out.ownA = fitted(ownA, ownNeedA, base - (shared ? erTotal : erNeedA), shared ? ownTotal : ownNeedA);
    out.ownB = fitted(ownB, ownNeedB, base - (shared ? erTotal : erNeedB), shared ? ownTotal : ownNeedB);
    return out;
  }
  // What one account can pay in the year: the payment that leaves it at 0 at the year end.
  function hsaCapacity(bal, r, f, contributed) {
    return Math.max(0, (bal * (1 + r) + contributed * (1 + r * f)) / (1 + r * f));
  }
  function hsaEnd(bal, r, f, contributed, paid, capacity) {
    return paid >= capacity ? 0 : Math.max(0, bal * (1 + r) + (contributed - paid) * (1 + r * f));
  }
  // One year of the accounts (inputs in `p`, results in `out`; no allocation): what each pays and its year-end balance. `r` is the year's
  // return and `f` the withdrawal-timing fraction. Pooled (a joint return, a single person or a survivor): both pay the household's
  // care and long-term care pro rata to what they can pay, then the owners of 65 or more pay the household's Part B pro rata to what they
  // have left. Not pooled: each pays its own side, Part B only from an owner of 65 or more.
  export function hsaYear(p, out) {
    const capA = hsaCapacity(p.balA, p.r, p.f, p.inA),
      capB = hsaCapacity(p.balB, p.r, p.f, p.inB);
    let paidA = 0,
      paidB = 0;
    if (p.pays && p.pooled) {
      const need = p.careA + p.careB + p.ltcA + p.ltcB,
        cap = capA + capB;
      if (need >= cap) {
        paidA = capA;
        paidB = capB;
      } else {
        paidA = (need * capA) / cap;
        paidB = (need * capB) / cap;
        const partB = p.partBA + p.partBB,
          leftA = p.owner65A ? Math.max(0, capA - paidA) : 0,
          leftB = p.owner65B ? Math.max(0, capB - paidB) : 0,
          left = leftA + leftB;
        if (partB >= left) {
          if (p.owner65A) paidA = capA;
          if (p.owner65B) paidB = capB;
        } else {
          paidA += (partB * leftA) / left;
          paidB += (partB * leftB) / left;
        }
      }
    } else if (p.pays) {
      paidA = Math.min(capA, p.careA + p.ltcA + (p.owner65A ? p.partBA : 0));
      paidB = Math.min(capB, p.careB + p.ltcB + (p.owner65B ? p.partBB : 0));
    }
    out.paidA = paidA;
    out.paidB = paidB;
    out.endA = hsaEnd(p.balA, p.r, p.f, p.inA, paidA, capA);
    out.endB = hsaEnd(p.balB, p.r, p.f, p.inB, paidB, capB);
    return out;
  }
