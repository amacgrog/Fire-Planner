// Canada, formulas no earlier script reached: the education grant, the meltdown's size in whole plans, the Canada Workers Benefit, the minimum tax and the
// last return of the estate. `node --conditions=canada formulas.mjs make` runs the first two and writes cases.json with the planner's answers of the rest;
// `node taxtips-cases.cjs <part> <parts>` asks TaxTips (about half a second a case); `... formulas.mjs compare` compares.
import fs from 'node:fs';
const R = new URL('../../../../src/', import.meta.url).href, L = (r) => import(R + r);
const Real = Date, Y = +(process.env.TAX_YEAR || 2027), PIN = Real.UTC(Y, 5, 15, 12); // the grant and the meltdown are for 2027
// TaxTips' 2027 form already has the Canada Workers Benefit of a bill that is not law, so compare that benefit with TAX_YEAR=2026.
globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(PIN); } static now() { return PIN; } };
let s = 20270102; const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }, U = (a, b) => Math.round(a + (b - a) * rnd()), pick = (a) => a[U(0, a.length - 1)];
const P = ['on', 'bc', 'ab', 'sk', 'mb', 'nb', 'ns', 'pe', 'nl'];
if (process.argv[2] === 'make') {
  const { normalizeState } = await L('canada/core/inputs/normalize-state.js'), store = await L('shared/core/store.js'), { simulateFresh } = await L('shared/core/projection/simulate.js'), { storeContext } = await L('canada/core/projection/store-context.js'),
    D = (await L('canada/core/inputs/defaults.js')).defaults, { newRespRun, respYear } = await L('canada/core/accounts/resp.js'), { BEN, benefitsFor } = await L('canada/core/benefits/benefits.js'), { incomeTaxCA, payrollItems, personTaxCA } = await L('canada/core/tax/tax.js'), { afterTaxEstate } = await L('canada/core/analysis/estate.js');
  const set = (x) => { store.assignState(normalizeState({ ...D, ...x })); return storeContext({ withPlan: false }); };
  // The grant, from the government's page: 20%, $500 of room a calendar year from birth, at most $1,000 a year and $7,200 in all, to 17; at 16 and 17 only
  // with $2,000, or $100 in each of four years, paid in by the end of the year of 15; $50,000 a child.
  let n = 0, bad = 0, ex = [];
  for (let t = 0; t < 5000; t++) {
    const born = U(2011, 2031), start = 2027, yearly = pick([0, 50, 100, 400, 1000, 2500, 5000, 12000]), had = Math.max(0, 2027 - born) * pick([0, 0, 100, 500]), grants = Math.min(7200, had), bal = grants ? Math.round(grants * (1 + 7 * rnd())) : rnd() < 0.3 && born < 2027 ? U(1, 60) * 100 : 0;
    if (!yearly && !bal) continue;
    const run = newRespRun({ children: [{ birthYear: born, respYearly: yearly, respGrants: grants, respBalance: bal, respStudyAge: 18 }] });
    let g = grants, paid = grants * 5, early = Math.max(grants * 5, bal - grants), years = 0; // what was paid in before the plan is the planner's own assumption
    for (let y = start; y < born + 18; y++) {
      const age = y - born, got = respYear(run, y, 0, 1); if (age < 0) continue;
      const put = Math.min(yearly, 50000 - paid), ok = age < 16 || early >= 2000 || years >= 4, want = ok ? Math.max(0, Math.min(0.2 * put, 1000, Math.min(7200, 500 * (age + 1)) - g)) : 0;
      if (age < 16) { early += put; if (put >= 100) years++; }
      paid += put; g += want; n++; if (Math.abs(got.grant - want) > 0.01 || Math.abs(got.contrib - put) > 0.01) { bad++; if (ex.length < 4) ex.push([born, y, yearly, got.grant, want]); }
    }
  }
  console.log('education grant', n, 'child-years, different', bad, ex);
  if (Y === 2027) meltdown();
  // The meltdown: with no inflation and no other income than CPP, OAS, pension, the RRIF minimum and the meltdown, the year's income is the top of the bracket.
  function meltdown() {
  const TOP = { 14: 60044, 20.5: 120088, 26: 186157 };
  let at = 0, empty = 0, over = 0, odd = [];
  for (let t = 0; t < 300; t++) {
    const two = rnd() < 0.5, age = U(60, 72), own = { rrsp: U(100, 2500) * 1000, cpp: U(0, 14) * 100, pen: U(5, 50) * 1000, has: rnd() < 0.5 }, br = pick([14, 20.5, 26]), pr = pick([...P, 'qc']);
    set({ province: pr, singlePerson: !two, incomeA: 0, incomeB: 0, ageA: age, ageB: age, retireAgeA: age, retireAgeB: age, lifeExpectancyA: age + 14, lifeExpectancyB: age + 14, spending: U(30, 90) * 1000, inflation: 0, returnRate: U(0, 6), bondYears: 0, hysaRate: 0, dividendYield: 0, basisRatio: 100, taxable: 3e6, cash: 0, cashReserve: 0, tenure: 'rent', rent: 0, healthcare: 0, medicalInflation: 0, withdrawalTiming: 'end', rrspA: own.rrsp, rrspB: two ? own.rrsp : 0, tfsaA: 0, tfsaB: 0, cppMonthlyA: own.cpp, cppMonthlyB: own.cpp, cppStartAgeA: 65, cppStartAgeB: 65, pensionCoverage: !own.has ? 'none' : two ? 'both' : 'a', pensionYearlyA: own.pen, pensionYearlyB: own.pen, pensionStartAgeA: 60, pensionStartAgeB: 60, meltdownEnabled: true, meltdownStartAge: age, meltdownEndAge: age + 12, meltdownBracket: br });
    let open = own.rrsp * (two ? 2 : 1);
    for (const r of simulateFresh().rows.slice(0, 13)) {
const k = two ? 2 : 1, top = TOP[br] * k, other = r.ss + r.oasClawback + r.pension + r.rmd, room = Math.max(0, top - other), want = Math.min(room, open - r.rmd), m = r.meltdown || 0;
      open = r.traditional;
      if (Math.abs(m - want) > 1) odd.push([pr, two, br, r.age, Math.round(m), Math.round(want)]); else if (room === 0) over++; else if (want < room) empty++; else at++;
    }
  }
  console.log('meltdown years: as large as the bracket leaves room for', at, '| less, the RRSP used up', empty, '| none, other income fills the bracket', over, '| unexplained', odd.length, odd.slice(0, 5));
  }
  const cases = [], base = { bmonth: 1, sbmonth: 1, witb: 'N', witbspouse: 'N', taxyear: Y };
  // Canada Workers Benefit: pay only, adults without children, outside Quebec
  for (const pr of P) for (let k = 0; k < 10; k++) {
    const two = k % 2 === 1, a = U(3, 44) * 1000, b = two ? U(0, 20) * 1000 : 0, x = k % 5 === 4 ? U(1, 9) * 1000 : 0, ctx = set({ province: pr, singlePerson: !two });
    const ded = (w) => payrollItems(ctx, w, 0, 50).deduction || 0;
    benefitsFor(ctx, { singlePerson: !two, otherA: a - ded(a) + x, otherB: b - (two ? ded(b) : 0), earnedA: a, earnedB: b, ageA: 50, ageB: two ? 50 : null, year: 0 }, 0, 0);
    cases.push({ kind: 'cwb', pr, ours: BEN.cwb, v: { ...base, prov: pr.toUpperCase(), witb: 'Y', witbspouse: two ? 'Y' : 'N', single: two ? 'N' : 'Y', byear: 1977, sbyear: 1977, wageA: a, wageB: b, rrspA: x } });
  }
  // A large gain: the minimum tax. The tax with the gain less the tax without it, so that a province's basic amount drops out.
  const prof = (ctx, other) => ({ singlePerson: true, otherA: other, otherB: 0, dtcA: 0, dtcB: 0, penA: 0, penB: 0, ageA: 62, ageB: null, year: 0, oasA: 0, oasB: 0, earnedA: 0, earnedB: 0, dependents: [], medical: 0, fedCreditA: 0, fedCreditB: 0, provCreditA: 0, provCreditB: 0, provDedA: 0, provDedB: 0, amtCarryA: 0, amtCarryB: 0, amtCarryQA: 0, amtCarryQB: 0 });
  for (const pr of P) for (const gain of [0, 250000, 400000, 600000, 900000, 1500000]) for (const inc of [20000, 60000]) {
    const ctx = set({ province: pr, singlePerson: true });
    cases.push({ kind: 'amt', pr, gain, inc, ours: incomeTaxCA(ctx, prof(ctx, inc), gain, 0), v: { ...base, prov: pr.toUpperCase(), single: 'Y', byear: 1965, sbyear: 1965, rrspA: inc, gainA: gain } });
  }
  // The last return: one year, at 80; the tax the planner takes off at the end, against TaxTips' tax with the RRSP left and the gains less the tax without them.
  for (const pr of P) for (let k = 0; k < 6; k++) {
    const pen = U(0, 50) * 1000, cpp = U(3, 14) * 100, left = U(30, 900) * 1000, tx = U(0, 500) * 1000, ctx = set({ province: pr, singlePerson: true, incomeA: 0, ageA: 80, retireAgeA: 80, lifeExpectancyA: 80, spending: 0, inflation: 0, returnRate: 0, bondYears: 0, hysaRate: 0, dividendYield: 0, basisRatio: 40, taxable: tx, cash: 20000, cashReserve: 20000, tenure: 'own', homeValue: 400000, homeGrowth: 0, mortgage: 0, mortgagePrincipal: 0, maintenance: 0, healthcare: 0, medicalInflation: 0, withdrawalTiming: 'end', rrspA: left, tfsaA: 0, cppMonthlyA: cpp, cppStartAgeA: 65, cppBenefitBasisA: 'atStart', oasMonthlyA: k % 2 ? 800 : 0, oasStartAgeA: 65, oasBenefitBasisA: 'atStart', pensionCoverage: pen ? 'a' : 'none', pensionYearlyA: pen, pensionStartAgeA: 60 });
    const sim = simulateFresh(), r = sim.rows[sim.rows.length - 1], e = sim.estate, v0 = { ...base, prov: pr.toUpperCase(), single: 'Y', byear: 1947, sbyear: 1947, oasA: Math.round(r.grossIncome + r.oasClawback - pen - r.rmd - cpp * 12), cppA: cpp * 12, penA: Math.round(pen + r.rmd) };
    // The planner's last return leaves out the OAS paid back because of the RRSP and the gains. What it would add, for the comparison:
    const own = r.grossIncome, gainsLeft = e.taxable - e.taxableBasis, ret = (base, left, g, o) => personTaxCA(ctx, base + left, g, 0, 0, 80, 0, null, 0, o, -1, 0, 0, 0, 0, 0, 0, 0, -1),
      paidBack = v0.oasA ? ret(own + r.oasClawback, e.traditional, gainsLeft, v0.oasA) - ret(own + r.oasClawback, 0, 0, v0.oasA) - ret(own, e.traditional, gainsLeft, 0) + ret(own, 0, 0, 0) : 0;
    const probateBase = e.taxable + e.cash + e.homeEquity + e.otherAssets;
    cases.push({ kind: 'estate', pr, oas: k % 2 === 1, paidBack, ours: r.total - afterTaxEstate(ctx, sim), probateBase, gains: e.taxable - e.taxableBasis, left: e.traditional, v: { ...v0, rrspA: Math.round(e.traditional), gainA: Math.round(e.taxable - e.taxableBasis) }, v0 });
  }
  fs.writeFileSync('cases.json', JSON.stringify(cases)); console.log('cases for TaxTips', cases.length);
} else {
  const C = JSON.parse(fs.readFileSync('cases.json')), parts = fs.readdirSync('.').filter((f) => /^ttc_\d+\.json$/.test(f)).sort(), A = []; parts.forEach((f) => { for (const [i, r] of JSON.parse(fs.readFileSync(f))) A[i] = r; });
  const D = {}; const add = (k, d, c) => (D[k] ??= []).push([d, c]);
  C.forEach((c, i) => { if (c.kind === 'cwb') add('cwb', c.ours - A[i].cwb, { pr: c.pr, ours: c.ours, tt: A[i].cwb, ...c.v }); });
  const am = C.map((c, i) => ({ ...c, tt: A[i].tax, amt: A[i].amt })).filter((c) => c.kind === 'amt');
  for (const c of am) if (c.gain) { const z = am.find((q) => q.pr === c.pr && q.inc === c.inc && !q.gain); add('amt', c.ours - z.ours - (c.tt - z.tt), { pr: c.pr, gain: c.gain, inc: c.inc, amt: c.amt }); }
  // Probate, TaxTips' page (read 2027-01-02) through the provinces' schedules: see the report.
  const fee = { on: (x) => 15 * Math.ceil(Math.max(0, x - 5e4) / 1000), bc: (x) => (x <= 25000 ? 0 : 6 * Math.ceil((Math.min(x, 5e4) - 25000) / 1000) + 14 * Math.ceil(Math.max(0, x - 5e4) / 1000)), ab: (x) => (x <= 10000 ? 35 : x <= 25000 ? 135 : x <= 125000 ? 275 : x <= 250000 ? 400 : 525), sk: (x) => 7 * Math.ceil(x / 1000), mb: () => 0, nb: (x) => (x <= 20000 ? 200 : 200 + 5 * Math.ceil((Math.min(x, 1e5) - 20000) / 1000) + 15 * Math.ceil(Math.max(0, x - 1e5) / 1000)), ns: (x) => (x <= 1e5 ? 1002.65 : 1002.65 + 16.95 * Math.ceil((x - 1e5) / 1000)), pe: (x) => (x <= 1e5 ? 400 : 400 + 4 * Math.ceil((x - 1e5) / 1000)), nl: (x) => 60 + 6 * Math.ceil(Math.max(0, x - 1000) / 1000) };
  C.forEach((c, i) => { if (c.kind === 'estate') add(c.oas ? 'estate, with OAS' : 'estate, no OAS', c.ours - fee[c.pr](c.probateBase) - (A[i].tax - A[i].tax0), { pr: c.pr, left: Math.round(c.left), gains: Math.round(c.gains), ours: Math.round(c.ours - fee[c.pr](c.probateBase)), tt: Math.round(A[i].tax - A[i].tax0) }); });
  C.forEach((c, i) => { if (c.oas) add('estate, with the OAS paid back added', c.ours + c.paidBack - fee[c.pr](c.probateBase) - (A[i].tax - A[i].tax0), { pr: c.pr, left: Math.round(c.left), paidBack: c.paidBack }); });
  const far = (q) => am.filter((c) => { const z = am.find((q) => q.pr === c.pr && q.inc === c.inc && !q.gain); return c.gain && q(c.pr) && Math.abs(c.ours - z.ours - (c.tt - z.tt)) > 5; }).length;
  console.log('minimum tax: more than $5 apart outside BC and NL', far((p) => p !== 'bc' && p !== 'nl'), '| in BC', far((p) => p === 'bc'), '| in NL', far((p) => p === 'nl'));
  for (const [k, d] of Object.entries(D)) { d.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])); console.log(k, 'n', d.length, 'within $5', d.filter((x) => Math.abs(x[0]) <= 5).length, 'within $100', d.filter((x) => Math.abs(x[0]) <= 100).length); for (const x of d.filter((x) => Math.abs(x[0]) > 5).slice(0, 12)) console.log('  ', x[0].toFixed(0), JSON.stringify(x[1])); }
}
