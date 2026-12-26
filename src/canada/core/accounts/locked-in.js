// Canada locked-in accounts (LIRA and LIF): each partner's own balance, its yearly minimum and maximum, and the one-time unlocking

import { shareAfter } from './partner-accounts.js';

  // A LIRA (a locked-in RRSP) holds money from a former employer's pension. It pays nothing until it becomes a LIF (life income
  // fund); from then on each year pays at least the RRIF minimum and at most the legal maximum. The two balances cannot join the
  // pooled RRSP: each has its own yearly cap, by its owner's age.
  // Federal law: Pension Benefits Standards Regulations, 1985 (SOR/87-19), s. 20.1(1)(d) and 20.3(1)(d), read 2026-12-26 in Justice
  // Canada's laws-lois-xml. The maximum is C / F: C the balance on January 1, F the value of $1 a year paid each January 1 up to the year
  // the owner turns 90, at the November average yield of long Canada bonds for 15 years and 6% after. From that year on: all of it.
  // PLACEHOLDER (docs/canada-figures-to-check.md, 22): every law uses the federal rule until each province's own is read.
  export const LIF_RATE = 0.0349, // PLACEHOLDER (21): November 2025, as a search result quotes OSFI's 2026 table; the page was not read. Kept for later years.
    LIF_LATE_RATE = 0.06,
    LIF_LAST_START = 71, // as the RRIF: the year the minimum starts
    UNLOCK_AGE = 55, // s. 20.3(1)(n) and 20.1(1)(l)
    UNLOCK_MAX_PCT = 50,
    SMALL_BALANCE = 0.5 * 74600; // half the year's maximum pensionable earnings (2026)
  export function lifMaxShare(age, rate = LIF_RATE) {
    if (age >= 89) return 1; // (age on January 1: the year they turn 90)
    let factor = 0;
    for (let k = 0; k < 90 - age; k++) factor += Math.pow(1 + rate, -Math.min(k, 15)) * Math.pow(1 + LIF_LATE_RATE, -Math.max(0, k - 15));
    return 1 / factor;
  }
  // load-time: a table of a pure function of its index and this file's constants; reads nothing else
  const LIF_MAX = Array.from({ length: 90 }, (_, age) => lifMaxShare(age));
  // The RRIF minimum by age on January 1 (Income Tax Regulations s. 7308): 1 / (90 - age) before 71, then the table.
  export const lifMinShare = (age, rrifMin) => (age < LIF_LAST_START ? 1 / (90 - age) : rrifMin);

  const ownA = (inputs) => inputs.lockedA || 0,
    ownB = (inputs) => (inputs.singlePerson ? 0 : inputs.lockedB || 0);
  export const lockedTotal = (inputs) => ownA(inputs) + ownB(inputs);
  // The run's locked-in money, or null without any (the year loop then does nothing). a / b are the partners' balances; minA / minB the
  // year's forced payments; roomA / roomB what each may still draw this year; drawn, taken the year's RRSP / RRIF / LIF draws and
  // the part the LIFs paid.
  export function newLockedRun(inputs) {
    if (!(lockedTotal(inputs) > 0)) return null;
    return { a: ownA(inputs), b: ownB(inputs), unlockedA: false, unlockedB: false, minA: 0, minB: 0, roomA: 0, roomB: 0, freedA: 0, freedB: 0, drawn: 0, taken: 0, share: 1, lifA: 0, lifB: 0 };
  }
  export const lockedHeld = (run) => (run === null ? 0 : run.a + run.b);
  function openYear(run, slot, balance, age, start, pct, done, factor, rrifMin) {
    const open = age >= Math.min(start, LIF_LAST_START);
    let freed = 0;
    if (open && age >= UNLOCK_AGE) {
      if (balance <= SMALL_BALANCE * factor) freed = balance;
      else if (!done) freed = (balance * Math.min(UNLOCK_MAX_PCT, Math.max(0, pct))) / 100;
    }
    const left = balance - freed,
      min = open ? left * lifMinShare(age, rrifMin) : 0,
      max = open ? left * (age >= 89 ? 1 : LIF_MAX[age]) : 0;
    run[slot] = left;
    run[slot === 'a' ? 'freedA' : 'freedB'] = freed;
    run[slot === 'a' ? 'minA' : 'minB'] = min;
    run[slot === 'a' ? 'roomA' : 'roomB'] = Math.max(0, max - min);
    return done || (open && age >= UNLOCK_AGE);
  }
  // The top of a year: a death passes the balance to the survivor (their own start age and one-time share apply), an opened LIF frees the
  // share the owner chose (or a small balance whole) to their RRSP, and the year's minimum and maximum are set on what is left.
  export function lockedYearTop(run, inputs, { age, ageB, factor, isSurvivorPeriod, deceasedIsA, rrifMinPct }) {
    if (isSurvivorPeriod) {
      if (deceasedIsA) { run.b += run.a; run.a = 0; }
      else { run.a += run.b; run.b = 0; }
    }
    run.drawn = run.taken = run.lifA = run.lifB = 0;
    run.freedA = run.freedB = run.minA = run.minB = run.roomA = run.roomB = 0;
    if (run.a > 0) run.unlockedA = openYear(run, 'a', run.a, Math.floor(age), inputs.lockedStartAgeA, inputs.lockedUnlockPctA, run.unlockedA, factor, rrifMinPct(Math.floor(age)));
    if (run.b > 0) run.unlockedB = openYear(run, 'b', run.b, Math.floor(ageB), inputs.lockedStartAgeB, inputs.lockedUnlockPctB, run.unlockedB, factor, rrifMinPct(Math.floor(ageB)));
  }
  // The year's growth, then the minimums leave; what a losing year left caps the rest of the year's room.
  export function growLocked(run, stockReturn) {
    run.a = Math.max(0, run.a * (1 + stockReturn) - run.minA);
    run.b = Math.max(0, run.b * (1 + stockReturn) - run.minB);
    run.roomA = Math.min(run.roomA, run.a);
    run.roomB = Math.min(run.roomB, run.b);
  }
  // Partner A's part of the year's draws with the LIFs' room beside the RRSP pool (1 for one person).
  export function lockedDrawShare(run, couple, rrspShareA, pool) {
    const all = pool + run.roomA + run.roomB;
    run.share = !couple ? 1 : all > 0 ? (rrspShareA * pool + run.roomA) / all : rrspShareA;
    return run.share;
  }
  // What the LIFs can still pay this year.
  export const lockedRoom = (run) => (run ? Math.max(0, run.roomA + run.roomB - run.taken) : 0);
  // Splits a draw of `x`: each partner's own LIF pays before their RRSP (the two are taxed alike, and only the LIF has a yearly limit
  // that is lost when unused). Returns the LIFs' part; `stock` is what the RRSP stocks can pay.
  export function takeLocked(run, x, stock) {
    run.drawn += x;
    const both = run.roomA + run.roomB,
      // one person: whichever slot holds the money
      own = run.share === 1 && run.roomB > 0 && run.roomA === 0 ? Math.min(both, run.drawn) : Math.min(run.roomA, run.share * run.drawn) + Math.min(run.roomB, (1 - run.share) * run.drawn),
      lif = Math.min(x, both - run.taken, Math.max(0, own - run.taken, x - stock));
    run.taken += lif;
    return lif;
  }
  // The end of the withdrawals: each partner's LIF gives up its part. Returns Partner A's share of the RRSP pool (`pool`: before the draws).
  export function settleLocked(run, couple, rrspShareA, pool) {
    const { taken, drawn, share } = run;
    if (!couple) {
      run.lifA = Math.min(taken, run.roomA);
      run.lifB = taken - run.lifA;
    } else {
      run.lifA = Math.min(taken, Math.max(taken - run.roomB, Math.min(run.roomA, share * drawn)));
      run.lifB = taken - run.lifA;
    }
    run.a = Math.max(0, run.a - run.lifA);
    run.b = Math.max(0, run.b - run.lifB);
    return couple && drawn > 0 ? shareAfter(rrspShareA, pool, run.lifA - share * drawn, run.lifB - (1 - share) * drawn) : rrspShareA;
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
