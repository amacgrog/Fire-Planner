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
    UNLOCK_AGE = 54, // s. 20.3(1)(n) and 20.1(1)(l): from the calendar year they reach 55 (age on January 1, as everywhere here)
    UNLOCK_MAX_PCT = 50,
    SMALL_BALANCE = 37300; // half the year's maximum pensionable earnings (2026)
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
  // year's forced payments; roomA / roomB the most each may draw beyond them; lifA / lifB what they paid of it, taken the two together;
  // shareA Partner A's share of the RRSP / RRIF pool during the draws; charged the missed growth the LIFs carried for other accounts.
  export function newLockedRun(inputs) {
    if (!(lockedTotal(inputs) > 0)) return null;
    return { a: ownA(inputs), b: ownB(inputs), unlockedA: false, unlockedB: false, openA: false, openB: false, minA: 0, minB: 0, roomA: 0, roomB: 0, freedA: 0, freedB: 0, taken: 0, lifA: 0, lifB: 0, shareA: 1, couple: false, charged: 0, short: 0 };
  }
  // The partner whose still closed account opens first, or null when every account that holds money is open.
  export function lockedWait(run, inputs, age, ageB) {
    const a = run.a > 0 && !run.openA ? Math.min(inputs.lockedStartAgeA, LIF_LAST_START) - age : Infinity,
      b = run.b > 0 && !run.openB ? Math.min(inputs.lockedStartAgeB, LIF_LAST_START) - ageB : Infinity;
    return a === Infinity && b === Infinity ? null : b < a ? 'B' : 'A';
  }
  export const lockedHeld = (run) => (run === null ? 0 : run.a + run.b);
  function openYear(run, slot, balance, age, start, pct, done, factor, rrifMin) {
    const openKey = slot === 'a' ? 'openA' : 'openB',
      open = run[openKey] || age >= Math.min(start, LIF_LAST_START);
    run[openKey] = open;
    let freed = 0;
    if (age >= UNLOCK_AGE) {
      if (balance <= SMALL_BALANCE * factor) freed = balance; // a LIRA too, before it opens: s. 20(1)(f)
      else if (open && !done) freed = (balance * Math.min(UNLOCK_MAX_PCT, Math.max(0, pct))) / 100;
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
      // A LIF that was paying goes on paying the survivor, whatever their own start age.
      if (deceasedIsA) { if (run.a > 0 && run.openA) run.openB = true; run.b += run.a; run.a = 0; }
      else { if (run.b > 0 && run.openB) run.openA = true; run.a += run.b; run.b = 0; }
    }
    run.charged = run.short = run.taken = run.lifA = run.lifB = 0;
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
