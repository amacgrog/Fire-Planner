// What the growth dropped with an emptied account is worth at the default setting (money leaves through the year): the planner as it is
// against a temporary copy that charges it to the next account. node docs/validation/outside-check/emptied-account.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
const here = path.dirname(fileURLToPath(import.meta.url)), text = fs.readFileSync(path.join(here, 'whole-plans/ours.mjs'), 'utf8');
const P = eval(text.slice(text.indexOf('patches: [') + 9, text.indexOf('].filter')) + ']').slice(2); // rule 2 of ours.mjs
const A = await loadEngine(), B = await loadEngine({ patches: P });
const base = { singlePerson: true, stateTax: 'tx', ageA: 62, retireAgeA: 62, lifeExpectancyA: 95, incomeA: 0, taxable: 300000, basisRatio: 60, tradIraA: 500000, trad401kA: 0, rothIraA: 200000, rothIraBasisA: 200000, roth401kA: 0, cash: 0, cashReserve: 0, bondYears: 0, tenure: 'rent', rent: 0, ssMonthlyA: 2200, ssStartAgeA: 67 };
const rate = (E, p) => { const i = E.inputsOf(p), c = E.historical(E.ctxOf(i)); const l = Array.isArray(c) ? c : c.cycles; return [l.filter((x) => !x.depletedAge).length, l.length]; };
const run = (E, p) => { const r = E.run(E.ctxOf(E.inputsOf(p))); return r; };
const most = (E, p) => { let lo = 10000, hi = 300000; while (hi - lo > 50) { const m = (lo + hi) / 2; if (run(E, { ...p, spending: m }).depletedAge) hi = m; else lo = m; } return Math.round(lo); };
for (const [k, p] of [['the example plan', {}], ...[45000, 50000, 55000, 60000].map((s) => [`single 62, $1M, spending ${s}`, { ...base, spending: s }])]) {
  const a = run(A, p), b = run(B, p), x = a.rows.at(-1), y = b.rows.at(-1);
  console.log(k, '| end', Math.round(x.total), Math.round(y.total), '| runs out', a.depletedAge, b.depletedAge, '| past start years that last', rate(A, p).join(' of '), 'against', rate(B, p).join(' of '), '| most spending', most(A, p), most(B, p));
}
