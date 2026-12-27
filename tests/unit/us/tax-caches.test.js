// The per-call memos in the tax code ("7D part 2") must never change a number. Each memo is keyed on every
// input it depends on, so nothing is ever cleared; this test is the guard. Compared with Object.is, never a
// tolerance.
//   * taxIndexFactor: the remembered factor against Math.pow, across inflation changes, whole and fractional
//     year indexes, in both orders, and inside a historical run (which has its own factors).
//   * the per-person state inputs (needsPerPerson): every projection with the flags as compiled against the same
//     projection with the per-person inputs built for every row, in every state the forced flag can change (each
//     income-taxing row without the flag, plus a flagged and a no-tax control), for each of a list of one-input
//     changes, so a row that reads a field the flag skipped, or a stale value left in a reused inputs object,
//     shows as a changed double. Also pins which rows have the flag.
// Converted from tests/tax_caches.js (Playwright); the old script counted 5 checks, this file asserts the same 5.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { withCompiledFlags } from '../helpers/rules.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 6;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

it('taxIndexFactor is the pow, across inflation changes and a historical run', async () => {
  const w = await world();
  const { taxIndexFactor } = await w.load('shared/core/projection/year-factors.js');
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  const e = await engine(w);
  const st = await w.setState();
  const ctx = await w.ctx({ withPlan: false });

  const inflations = [2.5, 3, 0, 7.25, -1, 2.5, 4, 4, 2.5];
  const years = [0, 1, 2, 3, 10, 40, 100, 255, 256, 300, 2.5, 0.5, -1, 7, 7];
  let n = 0, bad = 0;
  const check = (inf, y) => {
    st.inflation = inf;
    const want = Math.pow(1 + (inf || 0) / 100, y);
    n++;
    if (!Object.is(taxIndexFactor(ctx, y), want)) bad++;
  };
  for (const inf of inflations) for (const y of years) check(inf, y);
  for (const y of years.slice().reverse()) for (const inf of inflations.slice().reverse()) check(inf, y);
  c.expect(bad, `taxIndexFactor == Math.pow over ${n} calls`).toBe(0);
  expect(n).toBe(270);

  // Changing inflation between two calls for the same year must miss.
  st.inflation = 3; const a = taxIndexFactor(ctx, 10); st.inflation = 5; const b = taxIndexFactor(ctx, 10); st.inflation = 3; const cc = taxIndexFactor(ctx, 10);
  c.expect(!Object.is(a, b) && Object.is(a, cc), 'a changed inflation misses, the old value returns with it').toBe(true);

  // A historical run leaves the memo unpolluted (the plan's own factor comes back), and a context's own factors are read first.
  st.inflation = 2.5;
  const before = taxIndexFactor(ctx, 5);
  e.simulateHistorical((y) => HIST[40 + y]);
  const after = taxIndexFactor(ctx, 5);
  c.expect(Object.is(before, after) && Object.is(after, Math.pow(1.025, 5)), 'the plan factor is intact after a historical run').toBe(true);
  const ctxOwn = await w.ctx({ taxFactors: [1.5] });
  c.expect(taxIndexFactor(ctxOwn, 0), 'a context with its own taxFactors reads them first').toBe(1.5);
});

// About 600 engine runs, CPU-bound: 14 s alone, but 34-42 s inside a full `npm run test:unit` on an 8-thread machine,
// where every worker is busy and the file runs 2.5-3x slower. The project's 60 s limit leaves too little room under that
// load, so this case gets 120 s (measured 2026-11-03).
it('needsPerPerson: compiled flags equal per-person inputs built for every row', { timeout: 120000 }, async () => {
  const w = await world();
  const { stateRuleFor } = await w.load('us/core/tax/state-tax.js');
  const { STATE_RULES: R } = await w.load('us/core/tax/state-rules.js');
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  const { ensureTestPlan } = await w.load('us/core/cliff-plan/planning.js');
  const e = await engine(w);
  const st = await w.setState();
  const base = structuredClone(st);
  const reset = () => { for (const k of Object.keys(st)) delete st[k]; Object.assign(st, structuredClone(base)); };
  const codes = Object.keys(R);
  // Which rows should carry the flag: a per-person retirement kind or the age-and-AGI-tiered Social Security kind.
  const expectFlag = (row) => {
    // (or a row that taxes pre-tax contributions: the basis is each partner's own)
    const hit = (r) => !!r.base.taxedContributions || !!r.base.spouses || (!!r.seniorExemption && r.seniorExemption.kind === 'perSenior' && !!r.seniorExemption.lessSocialSecurity) || r.retirementExclusion.kind === 'perPerson' || (typeof r.base.socialSecurity === 'object' && r.base.socialSecurity.kind === 'ageAgiTiered');
    return hit(row) || (row.schedule || []).some((v) => (v.retirementExclusion ? v.retirementExclusion.kind === 'perPerson' : false) || (v.base && v.base.socialSecurity && v.base.socialSecurity.kind === 'ageAgiTiered'));
  };
  const flagWrong = codes.filter((code) => !!stateRuleFor(code).needsPerPerson !== expectFlag(R[code]));
  c.expect(flagWrong, 'needsPerPerson is set exactly for per-person retirement and age-tiered Social Security rows').toStrictEqual([]);

  const kids = [{ birthYear: 2012, student: false }, { birthYear: 2020, student: false }];
  const changes = [
    ['base', {}], ['single person', { singlePerson: true }], ['filing single', { filingStatus: 'single' }],
    ['children', { children: kids }], ['retired both', { ageA: 68, ageB: 66, retireAgeA: 60, retireAgeB: 60 }],
    ['income A only', { incomeB: 0 }], ['survivor', { lifeExpectancyA: 72 }], ['survivor B', { lifeExpectancyB: 72 }],
    ['roth conversions', { rothConvEnabled: true }],
  ];
  const flat = (v, out) => {
    if (typeof v === 'number') out.push(v);
    else if (Array.isArray(v)) for (const x of v) flat(x, out);
    else if (v && typeof v === 'object') for (const k of Object.keys(v).sort()) flat(v[k], out);
  };
  const run = (code, patch) => {
    reset();
    Object.assign(st, patch, { stateTax: code });
    const out = [];
    // Plan for this household first: simulateRaw applies the stored plan (planForState matches the state object, which
    // reset() keeps), so without it the run would apply the plan of whichever run came before.
    ensureTestPlan();
    const a = e.simulateRaw(st.retireAgeA, st.retireAgeB); flat(a.rows, out);
    const b = e.simulateHistorical((y) => HIST[5 + y], st.retireAgeA, st.retireAgeB); flat(b.rows, out);
    return out;
  };
  // The sweep as compiled, in state order (so a stale per-person value a flagged row leaves in the reused inputs reaches the
  // rows after it), then again with every row forced to build the per-person inputs. taxFor reads the flag only as
  // `stateOn && stateRule.needsPerPerson` (federal-tax.js), so forcing it changes nothing for a row that already has it or a
  // row with no income tax: those forced runs would repeat the compiled ones double for double, and are not run. The forced
  // sweep runs the rows without the flag that tax income, plus one flagged row and one no-tax row as controls (the forced
  // flag must leave them alone too). A no-tax row builds no inputs, so it leaves nothing for the next row: the compiled sweep
  // skips the no-tax rows other than the control. The flagged rows stay in it, for the values they leave.
  const unflagged = codes.filter((code) => !stateRuleFor(code).noTax && !stateRuleFor(code).needsPerPerson);
  const controls = [codes.find((code) => stateRuleFor(code).needsPerPerson), codes.find((code) => stateRuleFor(code).noTax)];
  const sweep = (list) => {
    const all = new Map();
    for (const code of list) changes.forEach(([, patch], j) => all.set(`${code} ${j}`, run(code, patch)));
    return all;
  };
  const asCompiled = sweep(codes.filter((code) => !stateRuleFor(code).noTax || controls.includes(code)));
  const compiledRules = codes.map((code) => stateRuleFor(code));
  const forcedCodes = codes.filter((code) => unflagged.includes(code) || controls.includes(code));
  const forced = withCompiledFlags(compiledRules, 'needsPerPerson', true, () => sweep(forcedCodes));
  reset();
  let bad = 0, first = null;
  for (const [key, row] of forced) {
    const want = asCompiled.get(key);
    for (let k = 0; k < row.length || k < want.length; k++)
      if (!Object.is(want[k], row[k])) { bad++; if (!first) first = { code: key.split(' ')[0], change: changes[Number(key.split(' ')[1])][0], at: k }; break; }
  }
  expect.soft(first).toBe(null);
  c.expect(bad, `${forced.size} state x change projections: compiled flags == per-person inputs built for every row`).toBe(0);
  expect.soft(unflagged.length).toBe(17);
  expect.soft(controls).toStrictEqual(['al', 'ak']);
  expect.soft(forced.size).toBe(171);
  expect.soft(asCompiled.size).toBe(396);
});
