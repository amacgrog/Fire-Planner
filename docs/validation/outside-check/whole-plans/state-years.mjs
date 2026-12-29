// The state tax of single years of the whole plans, in 2026 dollars, for PolicyEngine (../policyengine_check.py reads hh.json).
// node state-years.mjs ours_CA.json ours_NY.json ... ; writes hh.json (each file is ours.mjs's output for that state)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
const E = await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) }), here = path.dirname(fileURLToPath(import.meta.url));
const { taxFor } = await E.src('us/core/tax/federal-tax.js'), { stateIncomeTax, SOURCES_JOINT, SOURCES_SINGLE } = await E.src('us/core/tax/state-tax.js');
const { households, common: C } = JSON.parse(fs.readFileSync(path.join(here, 'households.json'), 'utf8')), out = [];
for (const f of process.argv.slice(2)) {
  const st = f.match(/_(..)\./)[1].toLowerCase(), o = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const h of households) for (const i of [0, 6, 11, 16]) {
    const r = o[h.k].rows[i], prev = i ? o[h.k].rows[i - 1].taxable : h.taxable, d = 1.025 ** i, two = h.ages.length === 2 && !(h.deathA && h.ages[0] + i > h.deathA);
    if (r.wages > 0 || (h.deathA && h.ages[0] + i > h.deathA)) continue;
    const n = (x) => Math.round(x / d), qdiv = n(prev * C.div / 100), trad = n(r.wTrad), ss = n(r.ss), pen = n(r.pension), gain = Math.max(0, n(r.magi) - qdiv - trad - ss - pen);
    const share = two ? h.trad[0] / (h.trad[0] + h.trad[1]) : 1, ssA = two && r.ss > 0 ? Math.round(ss * (h.ages[0] + i >= h.claim[0] ? (h.ages[1] + i >= h.claim[1] ? h.pia[0] / (h.pia[0] + h.pia[1]) : 1) : 0)) : ss;
    const x = { st, k: h.k, year: i, joint: two, ageA: h.ages[0] + i, ageB: two ? h.ages[1] + i : 0, wageA: 0, wageB: 0, pensionA: pen, trad: Math.round(trad * share), tradB: trad - Math.round(trad * share), ssA, ssB: ss - ssA, gain, qdiv, int: 0, planTax: n(r.tax) };
    const run = (s) => { const ctx = E.ctxOf(E.inputsOf({ stateTax: s, singlePerson: !two }));
      const t = taxFor(ctx, { singlePerson: !two, filing: two ? 'mfj' : 'single', otherA: pen, otherB: 0, wageA: 0, wageB: 0, pensionA: pen, pensionB: 0, rmdA: 0, rmdB: 0, ssA: x.ssA, ssB: x.ssB, ageA: x.ageA, ageB: x.ageB, year: 0, invOrd: 0, invQual: qdiv, ownerShareA: share, age: x.ageA }, gain, trad);
      return [t, s === 'tx' ? 0 : stateIncomeTax(ctx, two ? SOURCES_JOINT : SOURCES_SINGLE, two ? 'mfj' : 'single', 0)]; };
    [x.fp_total, x.fp_state] = run(st); x.fp_fed = run('tx')[0]; out.push(x);
  }
}
fs.writeFileSync('hh.json', JSON.stringify(out)); console.log(out.length, 'household-years');
