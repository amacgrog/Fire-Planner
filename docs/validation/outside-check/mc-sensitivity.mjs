// How much the Monte Carlo and history success rates move with the return assumption and the block length. node docs/validation/outside-check/mc-sensitivity.mjs [paths]
// It runs the shipped engine on return series made here; "x points lower" is taken off every year's stock return. About a minute at 1,500 paths.
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
const E = await loadEngine();
const { HIST } = await E.src('shared/core/projection/historical-data.js');
const { simulateHistoricalWith } = await E.src('shared/core/projection/runs.js');
const { newRunContext } = await E.src('shared/core/projection/run-context.js');
const PATHS = +process.argv[2] || 1500, N = HIST.length;
const random = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const draw = (length, block, rand) => {
  const s = [];
  while (s.length < length) for (let i = 0, k = Math.floor(rand() * (N - block + 1)); i < block && s.length < length; i++) s.push(HIST[k + i]);
  return s;
};
const realRate = (rows, c) => Math.pow(rows.reduce((a, r) => (a * (1 + r[c] / 100)) / (1 + r[2] / 100), 1), 1 / rows.length) - 1;
const p1 = (x) => (100 * x).toFixed(1) + '%';
console.log('real return a year, whole record: stocks', p1(realRate(HIST, 1)), 'bonds', p1(realRate(HIST, 3)));
{
  const windows = Array.from({ length: N - 29 }, (_, i) => realRate(HIST.slice(i, i + 30), 1)), rand = random(7);
  let repeats = 0;
  const paths = Array.from({ length: 20000 }, () => { const s = draw(30, 5, rand); if (new Set(s.map((r) => r[0])).size < 30) repeats++; return realRate(s, 1); }).sort((a, b) => a - b);
  console.log('30 years of stocks, real a year: worst in the record', p1(Math.min(...windows)), 'best', p1(Math.max(...windows)), '| paths of 5-year blocks: worst', p1(paths[0]), '1st percentile', p1(paths[200]), 'best', p1(paths.at(-1)));
  console.log('30-year paths in which a calendar year appears twice or more:', p1(repeats / 20000));
}
const base = { stateTax: 'tx', tenure: 'rent', rent: 0, singlePerson: true, incomeA: 0, cash: 0, cashReserve: 0, basisRatio: 60, trad401kA: 0, roth401kA: 0, medicareYearly: 0, healthPremiumA: 0, cliffGuardEnabled: false, rothConvEnabled: false };
const households = {
  'single, retiring at 65': { ...base, healthcare: 0, ageA: 65, retireAgeA: 65, lifeExpectancyA: 95, taxable: 300000, tradIraA: 600000, rothIraA: 100000, rothIraBasisA: 100000, ssMonthlyA: 2000, ssStartAgeA: 67, spending: 58000 },
  'single, retiring at 50': { ...base, healthcare: 9000, acaEnabled: true, ageA: 50, retireAgeA: 50, lifeExpectancyA: 95, taxable: 500000, tradIraA: 1000000, rothIraA: 200000, rothIraBasisA: 200000, ssMonthlyA: 3000, ssStartAgeA: 70, spending: 62000 },
};
const bonds = { 'no bonds': { bondYears: 0 }, 'default bonds': { bondYears: 4, bondGlideYears: 5, bondCapPct: 20, bondDrawdownPct: 10 } };
for (const [name, h] of Object.entries(households)) for (const [kind, b] of Object.entries(bonds)) {
  const ctx = E.ctxOf(E.inputsOf({ ...h, ...b })), length = h.lifeExpectancyA - h.ageA + 1;
  const lasts = (rows, less) => !simulateHistoricalWith(newRunContext({ ...ctx, taxFactors: [] }), (y) => { const r = rows[y]; return less ? [r[0], r[1] - less, r[2], r[3], r[4]] : r; }).depletedAge;
  const history = (less) => { const n = N - length + 1; let k = 0; for (let i = 0; i < n; i++) k += lasts(HIST.slice(i, i + length), less); return `${k}/${n}`; };
  const mc = (block, less) => { const rand = random(11); let k = 0; for (let i = 0; i < PATHS; i++) k += lasts(draw(length, block, rand), less); return p1(k / PATHS); };
  console.log(`${name}, ${kind} | stocks 0/1/2/3 points lower: Monte Carlo ${[0, 1, 2, 3].map((d) => mc(5, d)).join(' ')}, past starts ${[0, 1, 2, 3].map(history).join(' ')} | blocks of 1/3/5/10/20 years: ${[1, 3, 5, 10, 20].map((n) => mc(n, 0)).join(' ')}`);
}
