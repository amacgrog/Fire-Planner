// The QPP's combined pension (own retirement pension and surviving spouse's pension): the planner, which uses the CPP's rule, against sections 136 and
// 136.1 of the Act respecting the Québec Pension Plan as search engines quote them (excerpts, not the page). Usage: node --conditions=canada qpp-survivor.mjs
const R = new URL('../../../../src/', import.meta.url).href, L = (r) => import(R + r);
const C = await L('canada/core/income/cpp-oas.js'), Y = await L('canada/core/tax/year-tables.js');
// The fixed part under 65: 2022's amounts (actuarial valuation of the QPP at 31 December 2021, appendix I) x the indexation since: the orphan's
// pension, 264.53 in 2022 and 316.12 in 2027 (Retraite Québec); 2026 is 2027 less 2.7%.
const index = { 2027: 316.12 / 264.53, 2026: 316.12 / 264.53 / 1.027 };
const fixed = (y) => 524.61 * index[y];
const planner = (y, age, late, own, start) => C.survivorCppYearly({ province: 'qc', cppMonthlyA: late, cppMonthlyB: own, cppBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', cppStartAgeA: 65, cppStartAgeB: start, ageA: 60, ageB: 60, dependents: [] }, 'B', age, y);
// a: the deceased's base pension at 65; b the fixed part; c the largest base pension, moved to the survivor's start age; d their own base pension as paid.
export function law(y, age, late, own, start, lowerCap = true) {
  const max = Y.figuresFor(y).qpp.baseMax, share = own / max, m = Math.round((start - 65) * 12);
  const f = m < 0 ? 1 + (0.005 + 0.001 * Math.min(1, share)) * m : 1 + 0.007 * m, full = m < 0 ? (lowerCap ? 1 + 0.006 * m : 1) : f; // the excerpt's cap follows the start age; lowerCap false: the same without a lower cap before 65
  const a = Math.min(late, max), d = Math.min(own, max) * f, c = max * full, more = 0.5 * (late - a), b = fixed(y);
  const base = age >= 65 ? Math.min(Math.max(0, c - d), Math.max(0.375 * a, 0.6 * a - 0.4 * d)) : Math.min(0.375 * a + b, b + Math.max(0, c - d));
  return 12 * (own * f + base + more);
}
const $ = (x) => Math.round(x).toLocaleString('en-US').padStart(7);
for (const y of [2026, 2027]) {
  const q = Y.figuresFor(y).qpp;
  console.log(`\n${y}: fixed part from 45, a month: law ${fixed(y).toFixed(2)}, planner ${(q.survivor45 - 0.375 * q.baseMax - 0.5 * (q.retirement - q.baseMax)).toFixed(2)}`);
  console.log('age  start  deceased    own |  planner      law   planner less law, a year');
  for (const [age, start] of [[62, 60], [70, 60], [70, 65], [72, 70]])
    for (const [late, own] of [[500, 500], [1000, 500], [500, 1000], [1000, 1000], [1400, 700], [q.retirement, 900]]) {
      const p = planner(y, age, late, own, start), l = law(y, age, late, own, start);
      console.log(String(age).padEnd(5), String(start).padEnd(4), $(late), $(own), '|', $(p), $(l), $(p - l));
    }
  for (const lowerCap of [true, false]) for (const [name, ages, starts] of [['under 65', [62], [60, 61, 62]], ['65 and over, own from 60 to 64', [70], [60, 61, 62, 63, 64]], ['65 and over, own at 65', [70], [65]], ['65 and over, own after 65', [72], [66, 68, 70, 72]]]) {
    let lo = 0, hi = 0, at = ['', ''], sum = 0, k = 0;
    for (const age of ages) for (const s of starts) for (let a = 100; a <= q.retirement; a += 25) for (let o = 100; o <= q.retirement; o += 25) {
      const g = planner(y, age, a, o, s) - law(y, age, a, o, s, lowerCap); sum += Math.abs(g); k++;
      if (g < lo) [lo, at[0]] = [g, `${a}/${o} from ${s}`]; if (g > hi) [hi, at[1]] = [g, `${a}/${o} from ${s}`];
    }
    console.log(`${lowerCap ? '' : '[cap not lowered by an early start] '}${name}: ${$(lo)} (${at[0]}) to ${$(hi)} (${at[1]}); average size ${$(sum / k)}`);
  }
}
