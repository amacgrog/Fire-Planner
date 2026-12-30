// Canada locked-in accounts (LIRA and LIF): each partner's own balance, its yearly minimum and maximum, and the one-time unlocking

import { shareAfter } from './partner-accounts.js';

  // A LIRA (a locked-in RRSP) holds money from a former employer's pension. It pays nothing until it becomes a LIF (life income
  // fund); from then on each year pays at least the RRIF minimum and at most the legal maximum. The two balances cannot join the
  // pooled RRSP: each has its own yearly cap, by its owner's age.
  // Each pension law sets its own yearly maximum, one-time unlocking and small-balance limit (LIF_LAWS; docs/canada-2027-figures.md, section 6).
  // Federal law: Pension Benefits Standards Regulations, 1985 (SOR/87-19), s. 20.1(1)(d) and 20.3(1)(d), read 2026-12-26 in Justice
  // Canada's laws-lois-xml. The maximum is C / F: C the balance on January 1, F the value of $1 a year paid each January 1 up to the year
  // the owner turns 90, at the November average yield of long Canada bonds for 15 years and 6% after. From that year on: all of it.
  // The yield is the plan's first year's (`lifRate` in year-tables.js, OSFI's tables, read), kept for the later years.
  export const LIF_LATE_RATE = 0.06,
    LIF_LAST_START = 71; // as the RRIF: the year the minimum starts
  // load-time: a literal data table (uses the global Infinity); reads nothing
  // One row per pension law. `max`: the yearly maximum, 'bond' (the federal table), 'six' (the same formula at 6% throughout, by the age on
  // January 1), 'factors' (Manitoba and Nova Scotia's printed table) or 'none'; `earned`: last year's investment return when it is
  // more; `free`: from this age all of it can be drawn. `unlock`: [first age, most %] of the one-time unlocking, null for none; `threeMax`: and no
  // more than three yearly maximums. `small`: [from age, share of the year's maximum pensionable earnings] rows, the last reached one counts;
  // `grown`: the balance is first grown at 6% a year to 65. Ages are those on January 1; 54 is the year of the 55th birthday.
  export const LIF_LAWS = {
    // s. 20.3(1)(n) and 20.1(1)(l): from the calendar year they reach 55
    federal: { max: 'bond', earned: false, free: Infinity, unlock: [54, 50], threeMax: false, small: [[54, 0.5]], grown: false },
    // O. Reg. 909, Schedule 1.1
    on: { max: 'six', earned: true, free: Infinity, unlock: [54, 50], threeMax: false, small: [[54, 0.4]], grown: false },
    // Retraite Quebec, "Characteristics of a LIF": no maximum from 55; before it the year's rate (`qcLifRate` in year-tables.js; the temporary income is not modeled)
    qc: { max: 'quebec', earned: false, free: 55, unlock: null, threeMax: false, small: [[65, 0.4]], grown: false },
    // BC Financial Services Authority, read 2026-12-26
    bc: { max: 'six', earned: true, free: Infinity, unlock: null, threeMax: false, small: [[0, 0.2], [65, 0.4]], grown: false },
    // Alberta Interpretive Guideline 18; "Accessing Pension Funds" (January 2026)
    ab: { max: 'six', earned: true, free: Infinity, unlock: [50, 50], threeMax: false, small: [[0, 0.2], [65, 0.4]], grown: false },
    // Saskatchewan FCAA, "Unlocking Pension Money" (December 2025): a prescribed RRIF, no maximum
    sk: { max: 'none', earned: false, free: 0, unlock: null, threeMax: false, small: [[0, 0.2]], grown: false },
    // Manitoba's LIF table and pension pages: all of it from 65
    mb: { max: 'factors', earned: true, free: 65, unlock: [54, 50], threeMax: false, small: [[0, 0.4]], grown: true },
    // Nova Scotia Pension Benefits Regulations
    ns: { max: 'factors', earned: false, free: Infinity, unlock: [54, 50], threeMax: false, small: [[54, 0.5]], grown: false },
    // New Brunswick Regulation 91-195, read 2026-12-29: s. 22(2) and (5), Ontario's formula (FCNB's table prints it by the age reached in the
    // year); s. 22(6.1), once, the lesser of 25% and three yearly maximums; s. 21(16) and the Pension Benefits Act s. 34, under 40% of the
    // year's maximum pensionable earnings, the balance grown at 6% to 65 (the law's age is December 31's; January 1's here)
    nb: { max: 'six', earned: false, free: Infinity, unlock: [0, 25], threeMax: true, small: [[0, 0.4]], grown: true },
    // Newfoundland and Labrador pension Directives 4 and 5 (the 10% limit is a LIRA's, at any age)
    nl: { max: 'six', earned: true, free: Infinity, unlock: null, threeMax: false, small: [[0, 0.1], [54, 0.4]], grown: false },
  };
  // Manitoba's and Nova Scotia's factors from 55 to 87 (.061 under 55, .2 from 88).
  // load-time: a literal data table; reads nothing
  const FACTORS = [0.064, 0.065, 0.065, 0.066, 0.067, 0.067, 0.068, 0.069, 0.07, 0.071, 0.072, 0.073, 0.074, 0.076, 0.077, 0.079, 0.081, 0.083, 0.085, 0.088, 0.091, 0.094, 0.098, 0.103, 0.108, 0.115, 0.121, 0.129, 0.138, 0.148, 0.16, 0.173, 0.189];
  const factorShare = (age) => (age < 55 ? 0.061 : age >= 88 ? 0.2 : FACTORS[age - 55]);
  export function lifMaxShare(age, rate) {
    if (age >= 89) return 1; // (age on January 1: the year they turn 90)
    let factor = 0;
    for (let k = 0; k < 90 - age; k++) factor += Math.pow(1 + rate, -Math.min(k, 15)) * Math.pow(1 + LIF_LATE_RATE, -Math.max(0, k - 15));
    return 1 / factor;
  }
  // load-time: a table of a pure function of its index and this file's constants; reads nothing else
  const SIX_MAX = Array.from({ length: 90 }, (_, age) => lifMaxShare(age, LIF_LATE_RATE));
  // load-time: creates an empty cache Map; reads nothing
  // The federal table of each yield, made once.
  const BOND_MAX = new Map();
  function bondMax(rate) {
    let t = BOND_MAX.get(rate);
    if (t === undefined) BOND_MAX.set(rate, (t = Array.from({ length: 90 }, (_, age) => lifMaxShare(age, rate))));
    return t;
  }
  // The most a LIF of `law` may pay in the year as a share of its balance, before last year's return is compared.
  // `rate`: the federal table's yield, `qcRate` Quebec's share under 55.
  export function lawMaxShare(law, age, rate, qcRate) {
    if (age >= law.free) return 1;
    if (law.max === 'quebec') return qcRate;
    if (law.max === 'factors') return factorShare(age);
    return age >= 89 ? 1 : (law.max === 'bond' ? bondMax(rate) : SIX_MAX)[age];
  }
  // The balance at or under which the whole account can be unlocked at `age`, for a year's maximum pensionable earnings; 0 before any age.
  export function smallBalance(law, age, ympe) {
    let share = 0;
    for (const [from, s] of law.small) if (age >= from) share = s;
    return share * ympe * (law.grown && age < 65 ? Math.pow(1.06, age - 65) : 1);
  }
  const lawOf = (code) => LIF_LAWS[code] || LIF_LAWS.federal;
  // The RRIF minimum by age on January 1 (Income Tax Regulations s. 7308): 1 / (90 - age) before 71, then the table.
  export const lifMinShare = (age, rrifMin) => (age < LIF_LAST_START ? 1 / (90 - age) : rrifMin);

  const ownA = (inputs) => inputs.lockedA || 0,
    ownB = (inputs) => (inputs.singlePerson ? 0 : inputs.lockedB || 0);
  export const lockedTotal = (inputs) => ownA(inputs) + ownB(inputs);
  // The run's locked-in money, or null without any (the year loop then does nothing). a / b are the partners' balances; minA / minB the
  // year's forced payments; roomA / roomB the most each may draw beyond them; lifA / lifB what they paid of it, taken the two together;
  // shareA Partner A's share of the RRSP / RRIF pool during the draws; charged the missed growth the LIFs carried for other accounts.
  export function newLockedRun(inputs) {
    if (!(lockedTotal(inputs) > 0)) return null;
    return { a: ownA(inputs), b: ownB(inputs), lawA: lawOf(inputs.lockedLawA), lawB: lawOf(inputs.lockedLawB), earnedA: 0, earnedB: 0, unlockedA: false, unlockedB: false, openA: false, openB: false, minA: 0, minB: 0, roomA: 0, roomB: 0, freedA: 0, freedB: 0, taken: 0, lifA: 0, lifB: 0, shareA: 1, couple: false, charged: 0, short: 0 };
  }
  // The partner whose still closed account opens first, or null when every account that holds money is open.
  export function lockedWait(run, inputs, age, ageB) {
    const a = run.a > 0 && !run.openA ? Math.min(inputs.lockedStartAgeA, LIF_LAST_START) - age : Infinity,
      b = run.b > 0 && !run.openB ? Math.min(inputs.lockedStartAgeB, LIF_LAST_START) - ageB : Infinity;
    return a === Infinity && b === Infinity ? null : b < a ? 'B' : 'A';
  }
  export const lockedHeld = (run) => (run === null ? 0 : run.a + run.b);
  function openYear(run, slot, balance, age, start, pct, done, ympe, lifRate, qcLifRate, rrifMin) {
    const law = slot === 'a' ? run.lawA : run.lawB,
      earned = law.earned ? (slot === 'a' ? run.earnedA : run.earnedB) : 0,
      openKey = slot === 'a' ? 'openA' : 'openB',
      share = lawMaxShare(law, age, lifRate, qcLifRate),
      canUnlock = law.unlock !== null && age >= law.unlock[0],
      open = run[openKey] || age >= Math.min(start, LIF_LAST_START);
    run[openKey] = open;
    let freed = 0;
    if (balance <= smallBalance(law, age, ympe)) freed = balance; // a LIRA too, before it opens (federal: s. 20(1)(f))
    else if (canUnlock && open && !done) {
      freed = (balance * Math.min(law.unlock[1], Math.max(0, pct))) / 100;
      if (law.threeMax) freed = Math.min(freed, 3 * share * balance);
    }
    const left = balance - freed,
      min = open ? left * lifMinShare(age, rrifMin) : 0,
      max = open ? Math.min(left, Math.max(left * share, earned)) : 0;
    run[slot] = left;
    run[slot === 'a' ? 'freedA' : 'freedB'] = freed;
    run[slot === 'a' ? 'minA' : 'minB'] = min;
    run[slot === 'a' ? 'roomA' : 'roomB'] = Math.max(0, max - min);
    return done || (open && canUnlock);
  }
  // The top of a year: a death passes the balance to the survivor (their own start age and one-time share apply), an opened LIF frees the
  // share the owner chose (or a small balance whole) to their RRSP, and the year's minimum and maximum are set on what is left.
  // `ympe`: the year's maximum pensionable earnings, `lifRate` the federal table's yield, `qcLifRate` Quebec's share under 55.
  export function lockedYearTop(run, inputs, { age, ageB, ympe, lifRate, qcLifRate, isSurvivorPeriod, deceasedIsA, rrifMinPct }) {
    if (isSurvivorPeriod) {
      // A LIF that was paying goes on paying the survivor, whatever their own start age.
      // An account keeps its own law (two of them become one: the survivor's).
      if (deceasedIsA) {
        if (run.a > 0 && run.openA) run.openB = true;
        if (!(run.b > 0)) run.lawB = run.lawA;
        run.b += run.a;
        run.earnedB += run.earnedA;
        run.a = run.earnedA = 0;
      } else {
        if (run.b > 0 && run.openB) run.openA = true;
        if (!(run.a > 0)) run.lawA = run.lawB;
        run.a += run.b;
        run.earnedA += run.earnedB;
        run.b = run.earnedB = 0;
      }
    }
    run.charged = run.short = run.taken = run.lifA = run.lifB = 0;
    run.freedA = run.freedB = run.minA = run.minB = run.roomA = run.roomB = 0;
    if (run.a > 0) run.unlockedA = openYear(run, 'a', run.a, Math.floor(age), inputs.lockedStartAgeA, inputs.lockedUnlockPctA, run.unlockedA, ympe, lifRate, qcLifRate, rrifMinPct(Math.floor(age)));
    if (run.b > 0) run.unlockedB = openYear(run, 'b', run.b, Math.floor(ageB), inputs.lockedStartAgeB, inputs.lockedUnlockPctB, run.unlockedB, ympe, lifRate, qcLifRate, rrifMinPct(Math.floor(ageB)));
  }
  // The year's growth (next year's room under some laws, once the LIF is open), then the minimums leave; what a losing year left caps the rest of the year's room.
  export function growLocked(run, stockReturn) {
    run.earnedA = run.openA ? Math.max(0, run.a * stockReturn) : 0;
    run.earnedB = run.openB ? Math.max(0, run.b * stockReturn) : 0;
    run.a = Math.max(0, run.a * (1 + stockReturn) - run.minA);
    run.b = Math.max(0, run.b * (1 + stockReturn) - run.minB);
    run.roomA = Math.min(run.roomA, run.a);
    run.roomB = Math.min(run.roomB, run.b);
  }
  // Opens the year's draws. `rrspShareA` is Partner A's share of the RRSP / RRIF pool; the run keeps it up to date from here on, since a
  // draw the LIFs share in does not leave the pool in proportion.
  export function openLockedDraws(run, profile, couple, rrspShareA, bal) {
    run.couple = couple;
    run.shareA = couple ? rrspShareA : 1;
    nextIsStock(run, profile, bal);
  }
  // The profile as the next draw on the stocks finds it.
  function nextIsStock(run, profile, bal) {
    profile.tradShareA = stockShareA(run, bal);
    profile.lifDrawnA = run.lifA;
    profile.lifDrawnB = run.lifB;
    profile.lifRoomA = leftA(run);
    profile.lifRoomB = leftB(run);
  }
  const leftA = (run) => Math.max(0, run.roomA - run.lifA),
    leftB = (run) => Math.max(0, run.roomB - run.lifB);
  // What the LIFs can still pay this year.
  export const lockedRoom = (run) => (run ? leftA(run) + leftB(run) : 0);
  // Partner A's part of the next draw on the stocks: what they can still draw (their LIF's room and their RRSP stocks) of what both can.
  function stockShareA(run, bal) {
    if (!run.couple) return 1;
    const own = run.shareA * bal.traditional + leftA(run),
      all = bal.traditional + lockedRoom(run);
    return all > 0 ? own / all : run.shareA;
  }
  // The share a draw from `bucket` is taxed by, set before the draw is sized: a LIF holds no reserve bonds.
  export function lockedStep(run, profile, bucket) {
    if (bucket !== 'bondTraditional') return;
    profile.lifRoomA = profile.lifRoomB = 0;
    if (run.couple) profile.tradShareA = run.shareA;
  }
  // Books a draw of `x` from `bucket`: each partner's own LIF pays before their RRSP (the two are taxed alike, and only the LIF has a
  // yearly limit that is lost when unused). Partner A's taxed part is fixed on the profile (extraDrawA), and the next draw gets its own share.
  export function takeLocked(run, profile, bal, bucket, x) {
    const share = run.couple ? profile.tradShareA : run.roomA > 0 ? 1 : 0,
      partA = share * x,
      stock = bucket === 'traditional',
      lifA = stock ? Math.min(leftA(run), partA) : 0,
      lifB = stock ? Math.min(leftB(run), x - partA) : 0;
    if (run.couple) {
      run.shareA = shareAfter(run.shareA, bal.traditional + bal.bondTraditional, lifA - partA, lifB - (x - partA));
      profile.drawnA += partA;
      profile.drawnAll += x;
    }
    run.lifA += lifA;
    run.lifB += lifB;
    run.taken += lifA + lifB;
    bal[bucket] = Math.max(0, bal[bucket] - (x - lifA - lifB));
    nextIsStock(run, profile, bal);
  }
  // The end of the withdrawals: what the LIFs paid leaves them.
  export function settleLocked(run) {
    run.a = Math.max(0, run.a - run.lifA);
    run.b = Math.max(0, run.b - run.lifB);
  }
  // Withdrawal timing: missed growth an emptied account could not hold. A draw that much larger would have gone on to the LIFs, so they
  // carry it, up to the room they have left (which it uses up), each partner's in proportion. Returns what they took.
  export function chargeLocked(run, lost) {
    const took = payFromRoom(run, lost);
    run.charged += took;
    return took;
  }
  // Takes `amount` out of the LIFs after the draws are settled, up to the room left, each partner's in proportion.
  export function payFromRoom(run, amount) {
    const a = Math.min(run.a, leftA(run)),
      b = Math.min(run.b, leftB(run)),
      took = Math.min(amount, a + b);
    if (!(took > 0)) return 0;
    const fromA = (took * a) / (a + b);
    run.a -= fromA;
    run.b -= took - fromA;
    run.roomA -= fromA;
    run.roomB -= took - fromA;
    return took;
  }
  // Withdrawal timing: the LIFs' payments miss `f` of a year of growth (the minimum's part `spentShare` only: the rest is December
  // money). Returns the change in the balances; `run.short` is what an emptied LIF could not hold.
  export function timeLocked(run, stockReturn, f, spentShare) {
    const lossA = (run.lifA + run.minA * spentShare) * stockReturn * f,
      lossB = (run.lifB + run.minB * spentShare) * stockReturn * f,
      a = Math.max(0, run.a - lossA),
      b = Math.max(0, run.b - lossB),
      change = a + b - run.a - run.b;
    run.short = Math.max(0, lossA + lossB + change);
    run.a = a;
    run.b = b;
    return change;
  }
