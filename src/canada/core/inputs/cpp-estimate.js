// A rough CPP (Quebec: QPP) pension from today's pay: the Acts' formula on a career at about that pay, offered by a button

import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { figuresFor } from '../tax/year-tables.js';

// The Canada Pension Plan (R.S.C. 1985, c. C-8) and the Act respecting the Quebec Pension Plan (CQLR c. R-9), both read 2027-01-01: one
// formula, but for the share of low months left out. The estimate's one invention is the career: paid work from `cppWorkAge` (22 unless
// changed) at today's pay as a share of the year's ceiling, or at the pay of the best earning years when somebody gives it.
const FROM = 18,
  TO = 65,
  LEAST_MONTHS = 120, // s. 48(4); R-9 s. 116.2
  FULL_MONTHS = 480, // s. 48.1 and 48.2; R-9 s. 116.2.1
  BASIC_EXEMPTION = 3500,
  LEFT_OUT = { cpp: 0.17, qpp: 0.15 }; // s. 48(4); R-9 s. 116.4

// The first additional part came in over 2019 to 2022 (s. 51(1.1); R-9 s. 116.1.1).
const firstStep = (year) => (year < 2019 ? 0 : ([0.15, 0.3, 0.5, 0.75][year - 2019] ?? 1));
// Pay over the ceiling that counts for the second one, as a share of the ceiling: to the year's upper ceiling (s. 18.1), from 2024.
const secondRoom = (T, year) => (year < 2024 ? 0 : year === 2024 ? 73200 / 68500 - 1 : year === 2025 ? 81200 / 71300 - 1 : T.yampe / T.ympe - 1);

// The sum of the best `most` months of `rows` ({ months, value }).
function bestMonths(rows, most) {
  let left = most,
    sum = 0;
  for (const { months, value } of rows.sort((a, b) => b.value - a.value)) {
    const taken = Math.min(left, months);
    sum += taken * value;
    left -= taken;
  }
  return sum;
}
// The three monthly parts at 65 in today's dollars, { base, first, second }, and `baseAt(start)`, the base part for a start at 60 to 65: its
// average ends at the start (s. 49(b)(iii); R-9 s. 101). `career`: rows of { age, months, share }, pay as a share of the year's ceiling;
// `age`: the age now; `year`: the year now; `quebec`: the QPP's share of low months.
export function cppParts(career, { age: now, year, quebec = false }) {
  const T = figuresFor(year),
    average = T.cpp.baseMax * 4, // a month at the average ceiling of five years (s. 51): the largest base pension is 25% of it
    yearOf = (age) => year + age - now,
    counted = career.filter((r) => r.age < TO),
    part = (rate, valueOf) => (rate * average * bestMonths(counted.map((r) => ({ months: r.months, value: valueOf(r) })), FULL_MONTHS)) / FULL_MONTHS,
    baseAt = (start) => {
      const months = (start - FROM) * 12,
        kept = Math.max(LEAST_MONTHS, months - Math.ceil(months * LEFT_OUT[quebec ? 'qpp' : 'cpp']));
      return (0.25 * average * bestMonths(counted.filter((r) => r.age < start).map((r) => ({ months: r.months, value: Math.min(1, r.share) })), kept)) / kept;
    };
  return {
    base: baseAt(TO),
    first: part(0.0833, (r) => Math.min(1, r.share) * firstStep(yearOf(r.age))),
    second: part(0.3333, (r) => Math.max(0, Math.min(r.share - 1, secondRoom(T, yearOf(r.age))))),
    baseAt,
  };
}
// How much more each start at 60 to 64 pays than the amount at 65, before the cut for starting early: null when none does. Not below 1: who works
// on after the start earns post-retirement benefits, which the planner does not count. The additional parts divide by 480 whatever the start.
export function earlyGains({ base, first, second, baseAt }) {
  const total = base + first + second,
    gains = [60, 61, 62, 63, 64].map((start) => Math.round(((Math.max(base, baseAt(start)) + first + second) / total) * 10000) / 10000);
  return gains.some((g) => g > 1) ? gains : null;
}

// The same five factors from a stored plan: anything else is none.
export const storedGains = (v) => (Array.isArray(v) && v.length === 5 && v.every((g) => typeof g === 'number' && g >= 1 && g <= 1.25) ? v : null);

// The pay partner `p` has at `age` from work entered as income streams, and with `main` from the main job until the retirement age, unless that is reached
// (self-employed pay counts whole).
function payAt(s, p, age, main) {
  let pay = main && s['retireAge' + p] > s['age' + p] && age < Math.floor(s['retireAge' + p]) ? s['income' + p] : 0;
  for (const r of s.incomeSources) if ((s.singlePerson ? 'A' : r.owner) === p && (r.kind === 'wages' || r.kind === 'self') && r.startAge <= age && age <= r.endAge) pay += r.amount;
  return pay;
}
// { career, to, after } for partner `p`: work from `cppWorkAge` to the retirement age at today's pay, or to `best.to` at `best` = { pay (a year, today's
// dollars), to (the age those years ended) }, then the plan's own later pay. `to`: the age it ends; `after`: whether later pay follows. Null without pay.
function careerOf(s, p, best) {
  const now = s['age' + p],
    end = best !== null ? best.to : s['retireAge' + p],
    ceiling = figuresFor(CURRENT_YEAR).ympe;
  if (!Number.isFinite(end) || (best === null ? !(s['income' + p] > 0) || end <= now : !(best.pay > 0) || end > now)) return null;
  const career = [],
    add = (age, months, pay) => {
      if (pay > BASIC_EXEMPTION && months > 0) career.push({ age, months, share: pay / ceiling }); // s. 53(1): at or under the exemption counts as nothing
    };
  let after = false;
  for (let age = FROM; age < TO; age++) {
    const months = age < s['cppWorkAge' + p] ? 0 : Math.round(12 * Math.max(0, Math.min(1, end - age)));
    add(age, months, best !== null ? best.pay : s['income' + p]);
    const later = age + 1 > end ? payAt(s, p, age, best !== null) : 0;
    add(age, 12 - months, later);
    if (later > BASIC_EXEMPTION && months < 12) after = true;
  }
  return { career, to: Math.min(TO, Math.floor(end)), after };
}
// CPP has started: an answered start age that is behind (an unanswered one holds only a placeholder; the record is read here, since
// setup-record.js imports this file's user).
export const cppStarted = (s, p) => !s.setupRecord?.open?.includes('cppStartAge' + p) && s['cppStartAge' + p] < s['age' + p];
// { monthly, early, from, to, after } for partner `p`: the pension at 65 in today's dollars, to the nearest $25, and earlyGains.
// Null without pay, when the pension has started, for best years that end after the age now, and when it rounds to nothing.
export function cppEstimate(s, p, best = null) {
  const work = cppStarted(s, p) ? null : careerOf(s, p, best);
  if (work === null) return null;
  const parts = cppParts(work.career, { age: s['age' + p], year: CURRENT_YEAR, quebec: s.province === 'qc' }),
    monthly = Math.round((parts.base + parts.first + parts.second) / 25) * 25;
  return monthly > 0 ? { monthly, early: earlyGains(parts), from: s['cppWorkAge' + p], to: work.to, after: work.after } : null;
}
// What the button writes, for the setup's table: the amount with the basis it is in and what an early start gains.
export function cppEstimateAnswer(s, p, best = null) {
  const e = cppEstimate(s, p, best);
  return e === null ? null : { amount: e.monthly, set: { ['cppMonthly' + p]: e.monthly, ['cppBenefitBasis' + p]: 'at65', ['cppEarly' + p]: e.early }, needs: ['income' + p, 'age' + p, 'retireAge' + p] };
}
