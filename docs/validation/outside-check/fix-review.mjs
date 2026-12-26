// Three fixes of V275 to V298 checked by hand figures and by a second route through the engine.
// node docs/validation/outside-check/fix-review.mjs
//  1. Contributions Pennsylvania, New Jersey and Massachusetts do not deduct are taxed once: when made, not again when drawn.
//  2. Nebraska's income tax is never above the federal tax.
//  3. A path whose inflation is not the plan's gives the same years as a plan typed at that inflation with every
//     nominal growth rate moved with it (pay, rent, property tax, insurance, healthcare, tax brackets, benefits).
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
const E = await loadEngine();
let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', text); };
const base = { singlePerson: true, tenure: 'rent', rent: 0, bondYears: 0, cliffGuardEnabled: false, medicareYearly: 0, healthcare: 0, healthPremiumA: 0, healthPremiumB: 0, cash: 0, cashReserve: 0, trad401kA: 0, trad401kB: 0, tradIraA: 0,
  rothIraA: 0, ssMonthlyA: 0, taxable: 0, dividendYield: 0, medicalInflation: 0, withdrawalTiming: 'end', matchA: 0, catchupPctA: 0 };
const rows = (p) => E.run(E.ctxOf(E.inputsOf({ ...base, ...p }))).rows;

// 1. A single person of 60 earns 90,000 for three years, spends 45,000, then lives on the traditional account at 5% growth.
//    State tax of a working year = the run's tax in that state less its tax in Texas (the same federal return).
const P = { ageA: 60, retireAgeA: 63, lifeExpectancyA: 75, incomeA: 90000, incomeGrowth: 0, inflation: 0, spending: 45000, returnRate: 5, pensionCoverage: 'a' };
// The federal tax of a retired year by hand (single, 2026: 16,100, and 2,050 from 65, the extra 6,000 for seniors having ended in 2028; 10% to 12,400, 12% to 50,400, 22%; the
// gains here fall in the 0% band), so what is left of the year's tax is the state's.
const fedHand = (r) => { const x = Math.max(0, r.out + Math.max(0, r.gain) - 16100 - (r.age >= 65 ? 2050 : 0)), o = Math.max(0, x - r.gain); return Math.min(o, 12400) * 0.1 + Math.max(0, Math.min(o, 50400) - 12400) * 0.12 + Math.max(0, o - 50400) * 0.22; };
const kinds = { k401: { k401PctA: 80, iraPctA: 0 }, ira: { k401PctA: 0, iraPctA: 100, iraTypeA: 'traditional', pensionCoverage: 'none' } };
const LAW = { pa: { rate: 0.0307, taxed: { k401: 1, ira: 1 }, retiredFree: true }, ma: { rate: 0.05, taxed: { k401: 0, ira: 1 } }, nj: { taxed: { k401: 0, ira: 1 } } };
for (const [st, law] of Object.entries(LAW)) for (const [kind, k] of Object.entries(kinds)) {
  const off = { ...P, k401PctA: 0, iraPctA: 0, tradIraA: 300000 }, on = { ...off, ...k };
  const S = (p) => { const a = rows({ ...p, stateTax: st }), b = rows({ ...p, stateTax: 'tx' }); return a.map((r, i) => ({ tax: r.tax - b[i].tax, total: r.tax, contrib: r.contribTraditional, out: r.traditionalWithdrawn, gain: r.magiProxy - r.traditionalWithdrawn - r.wages, age: r.age })); };
  const w = S(on), n = S(off), put = w.slice(0, 3).reduce((s, r) => s + r.contrib, 0);
  // working years: a taxed contribution leaves the state tax as it is without one; a deducted one lowers it
  const gap = n[0].tax - w[0].tax;
  say(law.taxed[kind] ? Math.abs(gap) < 1 : gap > 0.9 * 0.0245 * w[0].contrib, `${st} ${kind}: ${Math.round(w[0].contrib)} put in, first-year state tax ${w[0].tax.toFixed(2)} against ${n[0].tax.toFixed(2)} without it`);
  // retired years: what was taxed going in comes out free. Same draws with and without a basis:
  const law1 = w.slice(3).filter((r) => r.out > 0).map((r) => ({ ...r, tax: r.total - fedHand(r) })), start = law.taxed[kind] ? put : 0;
  if (st === 'pa') say(law1.every((r) => Math.abs(r.tax) < 1), `pa ${kind}: draws after 60 are free (brokerage gains under 6,500 too: Pennsylvania's tax forgiveness)`);
  if (st === 'ma') {
    let basis = start, worst = 0;
    for (const r of law1) { const free = Math.min(basis, r.out); basis -= free; const want = Math.max(0, r.gain + r.out - free - 4400 - (r.age >= 65 ? 700 : 0)) * law.rate; worst = Math.max(worst, Math.abs(want - r.tax)); }
    say(worst < 1, `ma ${kind}: ${Math.round(start)} already taxed comes out first; largest yearly gap to the hand figure ${worst.toFixed(2)}`);
  }
  if (st === 'nj') { const free = law1.filter((r) => Math.abs(r.tax) < 1).length; console.log('     ', `nj ${kind}: retired years' state tax`, law1.slice(0, 5).map((r) => `${Math.round(r.out)}:${r.tax.toFixed(0)}`).join(' '), 'years at zero', free); }
}

// 2. Nebraska, single, 66, 2026: the federal tax by hand (deduction 16,100 + 2,050 + 6,000 for seniors; 10% to 12,400, then 12%)
for (const spend of [20000, 25000, 26000, 40000]) {
  const r = rows({ ...P, ageA: 66, retireAgeA: 66, lifeExpectancyA: 68, pensionCoverage: 'none', tradIraA: 2e6, spending: spend, stateTax: 'ne' })[0], x = Math.max(0, r.traditionalWithdrawn - 24150), fed = Math.min(x, 12400) * 0.1 + Math.max(0, x - 12400) * 0.12, st = r.tax - fed;
  say(st >= -1 && st <= fed + 1, `ne: draw ${Math.round(r.traditionalWithdrawn)}, federal ${fed.toFixed(0)}, Nebraska ${st.toFixed(0)}${Math.abs(st - fed) < 1 && fed > 0 ? ' (at the cap)' : ''}`);
}

// 3. Path inflation
const { runProjection } = await E.src('us/core/projection/run-projection.js'), { STANDARD_MODE, BUCKET_MODE } = await E.src('us/core/projection/year-modes.js'),
  { historicalYearSource } = await E.src('shared/core/projection/year-sources.js'), { newRunContext } = await E.src('shared/core/projection/run-context.js');
const HH = {
  worker: { singlePerson: false, ageA: 50, ageB: 48, retireAgeA: 58, retireAgeB: 60, lifeExpectancyA: 92, lifeExpectancyB: 92, incomeA: 120000, incomeB: 70000, incomeGrowth: 3, spending: 80000, tenure: 'rent', rent: 2000, rentGrowth: 3.5, taxable: 500000, trad401kA: 600000, trad401kB: 200000, rothIraA: 80000, rothIraB: 0, ssMonthlyA: 2500, ssStartAgeA: 67, ssMonthlyB: 1500, ssStartAgeB: 67, healthcare: 18000, acaEnabled: true, medicareYearly: 8000, medicalInflation: 1, stateTax: 'ny', dividendYield: 1.5 },
  retiree: { ageA: 66, retireAgeA: 66, lifeExpectancyA: 95, spending: 60000, tenure: 'own', homeValue: 400000, homeGrowth: 3, mortgagePrincipal: 100000, mortgage: 100000, mortgageRate: 5, mortgageYears: 15, maintenance: 4000, propertyTax: 6000, propertyTaxGrowth: 3, homeInsurance: 2000, homeInsuranceGrowth: 4, taxable: 400000, tradIraA: 900000, rothIraA: 100000, ssMonthlyA: 2400, ssStartAgeA: 67, medicareYearly: 4000, medicalInflation: 1, stateTax: 'ma', dividendYield: 1.5 },
};
const G = ['incomeGrowth', 'rentGrowth', 'propertyTaxGrowth', 'homeInsuranceGrowth', 'homeGrowth'];
for (const [k, h] of Object.entries(HH)) for (const path of [5, 0]) {
  const p = { ...base, ...h, inflation: 2.5, returnRate: 6, bondReturn: 6, hysaRate: 3 }, q = { ...p, inflation: path };
  for (const g of G) if (g in p || g in E.inputsOf(p)) q[g] = 100 * ((1 + (p[g] ?? E.inputsOf(p)[g]) / 100) * (1 + path / 100) / 1.025 - 1);
  // healthcare is typed in points above inflation; the engine applies (1 + inflation + points), so the points stay
  const inp = E.inputsOf(p), c = E.ctxOf(inp), ctx = { ...c, taxFactors: [] };
  const hist = runProjection(ctx, { mode: BUCKET_MODE, source: historicalYearSource(inp, (y) => [2000 + y, 6, path, 6, 3], ctx.taxFactors), retireAgeA: inp.retireAgeA, retireAgeB: inp.retireAgeB });
  const plan = E.run(E.ctxOf(E.inputsOf(q)));
  // control: the plan with its growth rates left alone must NOT match
  const loose = E.run(E.ctxOf(E.inputsOf({ ...p, inflation: path })));
  say(Math.abs(loose.rows[8].housing - hist.rows[8].housing) > 100, `${k}, control: with the growth rates left alone, housing in year 8 differs`);
  const worst = {};
  hist.rows.forEach((r, i) => { const s = plan.rows[i]; for (const f of ['wages', 'housing', 'healthcare', 'baseSpend', 'ss', 'tax', 'investable', 'homeEquity']) { const d = Math.abs(r[f] - s[f]) / Math.max(1000, Math.abs(s[f])); if (!(d <= (worst[f]?.[0] ?? 0))) worst[f] = [d, r.age, Math.round(r[f]), Math.round(s[f])]; } });
  const off = Object.entries(worst).filter(([, v]) => v[0] > 1e-6);
  say(off.length === 0, `${k}, a path at ${path}% against a plan typed at ${path}%: ${off.map(([f, v]) => `${f} ${(100 * v[0]).toFixed(2)}% at ${v[1]} (${v[2]} against ${v[3]})`).join('; ') || 'every year equal'}`);
}
console.log(bad ? `${bad} to explain` : 'all as expected');
