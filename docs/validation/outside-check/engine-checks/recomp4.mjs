// Formulas the earlier recomp scripts left out, each written again from the rule as the help states it: the Social Security estimate, Solo 401(k),
// HSA, home moves, the size of a Roth conversion, building the bond reserve, the Roth IRA income limit, the growth of a first part-year. The last argument, a folder, gets tc4.json for tcx4.py.
import fs from 'node:fs';
import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
import { rng } from './gen.mjs';
const Y0 = +(process.env.TAX_YEAR || 2026);
ensureUsConditions();
const E = await loadEngine({ taxYear: Y0 }),
  { runProjection } = await E.src('us/core/projection/run-projection.js'),
  { standardYearSource } = await E.src('shared/core/projection/year-sources.js'),
  { STANDARD_MODE } = await E.src('us/core/projection/year-modes.js'),
  { retirementContributions } = await E.src('us/core/income/contributions.js'),
  { ssEstimate } = await E.src('us/core/inputs/ss-estimate.js');
// Published amounts, typed here and not read from the planner: SSA (bend points, wage base), IRS (limits, brackets, standard deduction).
const K = {
  2026: { bend: [1286, 7749], wb: 184500, defer: 24500, c50: 8000, c60: 11250, all: 72000, comp: 360000, hsa: [4400, 8750], std: [16100, 32200], aged: [2050, 1650], top: { 12: [50400, 100800], 22: [105700, 211400], 24: [201775, 403550] } },
  2027: { bend: [1340, 8077], wb: 192300, defer: 25500, c50: 8500, c60: 11750, all: 75000, comp: 375000, hsa: [4500, 9000], std: [16600, 33200], aged: [2100, 1700], top: { 12: [52025, 104050], 22: [109125, 218250], 24: [208325, 416650] } },
}[Y0];
const B = { stateTax: 'tx', tenure: 'rent', rent: 0, bondYears: 0, cliffGuardEnabled: false, medicareYearly: 0, healthcare: 0, healthPremiumA: 0, healthPremiumB: 0, singlePerson: true, ageA: 60, ageB: 60, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, spending: 0, taxable: 0, tradIraA: 0, tradIraB: 0, trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0, roth401kA: 0, roth401kB: 0, cash: 0, cashReserve: 0, ssMonthlyA: 0, ssMonthlyB: 0, pensionCoverage: 'none', inflation: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0, incomeGrowth: 0, withdrawalTiming: 'end', rothConvEnabled: false, survivorEnabled: false, acaEnabled: false, ltcEnabled: false, medicalInflation: 0, tradIraBasisPctA: 0, tradIraBasisPctB: 0, basisRatio: 100, ruleOf55A: false, ruleOf55B: false, rothIraBasisA: 0, rothIraBasisB: 0, k401PctA: 0, k401PctB: 0, iraPctA: 0, iraPctB: 0, catchupPctA: 0, catchupPctB: 0, matchA: 0, matchB: 0, profitSharingPctA: 0, profitSharingPctB: 0 };
const run = (p) => { const i = E.inputsOf({ ...B, ...p }), ctx = E.ctxOf(i), s = runProjection(ctx, { mode: STANDARD_MODE, source: standardYearSource(i), retireAgeA: i.retireAgeA, retireAgeB: i.retireAgeB }); s.i = i; return s; };
const S = {}; let sec = '';
const ck = (n, got, exp, tol = 0.02) => { S[sec] ??= { n: 0, bad: 0, ex: [] }; const s = S[sec]; s.n++; if (!(Math.abs(got - exp) <= tol + 1e-9 * Math.abs(exp))) { s.bad++; if (s.ex.length < 5) s.ex.push(`${n}: planner ${got} expected ${exp}`); } };
const R = rng(77123), I = (a, b) => a + Math.floor(R() * (b - a + 1)), C = (a) => a[I(0, a.length - 1)], tc = [];

sec = 'Social Security estimate';
for (let t = 0; t < 4000; t++) {
  const age = I(25, 66), ret = I(age + 1, 72), self = R() < 0.3, pay = C([I(5, 300) * 1000, K.wb, 60000]), best = R() < 0.35 && age > 35 ? { pay: I(10, 300) * 1000, to: I(33, age) } : null;
  const s = E.inputsOf({ ...B, ageA: age, retireAgeA: ret, incomeA: pay, incomeKindA: self ? 'self' : 'wages' }), e = ssEstimate(s, 'A', best);
  const own = Math.min(pay * (self ? 0.9235 : 1), K.wb), yrs = [];
  for (let a = 22; a < (best ? best.to : ret); a++) yrs.push(best ? Math.min(best.pay, K.wb) : own);
  if (best) for (let a = best.to; a < Math.min(ret, 70); a++) yrs.push(own);
  if (yrs.length < 10) { ck('no estimate under ten years', e === null ? 1 : 0, 1); continue; }
  yrs.sort((a, b) => b - a);
  const aime = Math.floor(yrs.slice(0, 35).reduce((a, b) => a + b, 0) / 420), [b1, b2] = K.bend,
    pia = Math.floor(10 * (aime <= b1 ? 0.9 * aime : aime <= b2 ? 0.9 * b1 + 0.32 * (aime - b1) : 0.9 * b1 + 0.32 * (b2 - b1) + 0.15 * (aime - b2)) + 1e-6) / 10;
  ck(`age${age} ret${ret} pay${pay} ${self} ${JSON.stringify(best)}`, e.monthly, Math.round(pia / 50) * 50);
}

// Publication 560: pay that counts C = profit less half the self-employment tax; the employer part is r / (1 + r) of it; deferral, catch-up and employer part at most C.
sec = 'Solo 401(k), one business';
for (let t = 0; t < 4000; t++) {
  const se = C([I(1, 40), I(20, 200), I(150, 700)]) * 1000, age = C([40, 49, 50, 59, 60, 63, 64, 70]), r = C([0, 5, 10, 20, 25]) / 100, d = I(0, 100) / 100, c = I(0, 100) / 100;
  const ne = 0.9235 * se, half = (0.124 * Math.min(ne, K.wb) + 0.029 * ne) / 2, pay = se - half;
  const got = retirementContributions(E.ctxOf(E.inputsOf({ ...B, ageA: age, k401TypeA: 'traditional', k401PctA: d * 100, catchupPctA: c * 100, profitSharingPctA: r * 100 })), { wageA: 0, wageB: 0, age, ageB: null, singlePerson: true, limitFactor: 1, seA: se, seMainA: se, halfA: half });
  const def = Math.min(K.defer, pay) * d, cu = Math.min(age >= 60 && age <= 63 ? K.c60 : age >= 50 ? K.c50 : 0, pay - def) * c,
    er = Math.max(0, Math.min(Math.min((pay * r) / (1 + r), r * K.comp), Math.min(K.all, pay - (pay * r) / (1 + r)) - def));
  ck(`se${se} a${age} r${r} d${d} c${c}`, got.soloPlanCutA, def + cu + er, 0.05);
}

sec = 'HSA: contributions, payments, balance';
for (let t = 0; t < 400; t++) {
  const two = R() < 0.5, aA = I(45, 70), aB = I(45, 70), rA = aA + I(0, 8), rB = aB + I(0, 8), inf = I(0, 4) / 100, ret = I(0, 7) / 100, fam = R() < 0.6, use = C(['now', 'retired']),
    v = { hA: I(0, 80) * 1000, hB: I(0, 40) * 1000, cA: I(0, 9) * 1000, cB: I(0, 6) * 1000, eA: I(0, 3) * 500, eB: I(0, 3) * 500 }, care = I(0, 15) * 1000, med = I(0, 3) / 100;
  const s = run({ singlePerson: !two, filingStatus: two ? 'mfj' : 'single', ageA: aA, ageB: aB, retireAgeA: rA, retireAgeB: rB, incomeA: 120000, incomeB: two ? 90000 : 0, spending: 50000, taxable: 3e6, inflation: inf * 100, returnRate: ret * 100, medicalInflation: med * 100, medicalCare: care, hsaEnabled: true, hsaBalanceA: v.hA, hsaBalanceB: v.hB, hsaContribA: v.cA, hsaContribB: v.cB, hsaEmployerA: v.eA, hsaEmployerB: v.eB, hsaCoverage: fam ? 'family' : 'self', hsaUse: use, lifeExpectancyA: 90, lifeExpectancyB: 90 });
  let a = v.hA, b = two ? v.hB : 0;
  s.rows.slice(0, 20).forEach((r, y) => {
    const f = (1 + inf) ** y, ageA = aA + y, ageB = aB + y, wA = ageA < rA && ageA < 200, wB = two && ageB < rB, okA = wA, okB = wB,
      base = K.hsa[fam ? 1 : 0] * f, xA = ageA >= 55 ? 1000 : 0, xB = ageB >= 55 ? 1000 : 0;
    let eA = okA ? v.eA * f : 0, eB = okB ? v.eB * f : 0, oA = okA ? v.cA * f : 0, oB = okB ? v.cB * f : 0;
    // amounts over a person's own extra from 55 share the base limit: employers first, the own money cut in proportion
    const nE = [Math.max(0, eA - xA), Math.max(0, eB - xB)], nO = [Math.min(oA, Math.max(0, eA + oA - xA)), Math.min(oB, Math.max(0, eB + oB - xB))];
    if (two && fam) { const k = Math.min(1, Math.max(0, base - nE[0] - nE[1]) / (nO[0] + nO[1] || 1)); oA -= nO[0] * (1 - k); oB -= nO[1] * (1 - k); }
    else { oA -= Math.max(0, nO[0] - Math.max(0, base - nE[0])); oB -= Math.max(0, nO[1] - Math.max(0, base - nE[1])); }
    const pays = use === 'now' || (!wA && !wB), capA = a * (1 + ret) + oA + eA, capB = b * (1 + ret) + oB + eB,
      pay = pays ? Math.min(capA + capB, care * f * (1 + med) ** y) : 0;
    ck(`t${t} y${y} contributed`, r.hsaContrib + r.hsaEmployer, oA + oB + eA + eB, 0.05);
    ck(`t${t} y${y} paid`, r.hsaPaid, pay, 0.05);
    const end = capA + capB - pay; ck(`t${t} y${y} balance`, r.hsaBalance, end, 0.5);
    a = capA + capB > 0 ? (capA * end) / (capA + capB) : 0; b = end - a;
    if (y === 0 && wA && (!two || wB) && t < 250) tc.push({ kind: 'hsa', joint: two, ageA, ageB, wageA: 120000 - oA, wageB: two ? 90000 - oB : 0, gain: 0, trad: 0, ss: 0, scale: 1, gscale: 1, planner: r.tax });
  });
}

sec = 'home moves';
for (let t = 0; t < 2500; t++) {
  const two = R() < 0.5, age = I(56, 62), hv = I(200, 1500) * 1000, g = I(0, 6) / 100, inf = I(0, 4) / 100, paid = I(50, 900) * 1000, mort = R() < 0.5 ? I(20, 180) * 1000 : 0, when = I(1, 9), sc = I(0, 10), buy = R() < 0.7, cash = R() < 0.4, price = I(100, 900) * 1000, budget = R() < 0.5, dn = I(5, 60), cl = I(0, 5), entered = R() < 0.3 ? I(200, 900) * 1000 : null,
    again = buy && R() < 0.5 ? when + I(1, 4) : null;
  const row = { age: age + when, sellPrice: entered, sellCostPct: sc, then: buy ? 'buy' : 'rent', price, priceBasis: budget ? 'budget' : 'market', cash, downPct: dn, rate: 6, term: 30, closingPct: cl, propertyTax: 0, insurance: 0, maintenance: 0, rent: 1000 };
  const s = run({ singlePerson: !two, filingStatus: two ? 'mfj' : 'single', ageA: age, ageB: age, retireAgeA: age, retireAgeB: age, lifeExpectancyA: age + 20, lifeExpectancyB: age + 20, tenure: 'own', homeValue: hv, homePaid: paid, homeGrowth: g * 100, inflation: inf * 100, mortgage: mort, mortgagePrincipal: mort, mortgageRate: 6, mortgageYears: 30, extraPrincipal: 0, maintenance: 0, propertyTax: 0, homeInsurance: 0, cash: 9e6, cashReserve: 9e6, spending: 0, homeMoves: [row, ...(again ? [{ ...row, age: age + again, sellPrice: null, then: 'rent' }] : [])] });
  const rate = 0.005, n = 360, p = mort * (rate * (1 + rate) ** n) / ((1 + rate) ** n - 1), owedAt = (L, m) => L * (1 + rate) ** m - (L ? ((L * (rate * (1 + rate) ** n)) / ((1 + rate) ** n - 1)) * (((1 + rate) ** m - 1) / rate) : 0);
  const gi = (1 + g) ** when, sold = entered ? entered * gi : hv * gi, owed = owedAt(mort, 12 * when), left = sold * (1 - sc / 100) - owed, pr = buy ? price * (budget ? (1 + inf) ** when : gi) : 0, down = cash ? pr : (pr * dn) / 100, into = left - down - (pr * cl) / 100,
    gain = Math.max(0, sold * (1 - sc / 100) - paid), m = s.rows[when].homeMove;
  ck(`t${t} sold`, m.sold, sold, 0.5); ck(`t${t} owed`, m.owed, owed, 1); ck(`t${t} into savings`, m.net, into, 1.5); ck(`t${t} gain`, m.gain, gain, 0.5);
  const txd = Math.max(0, gain - (two ? 5e5 : 25e4)); ck(`t${t} taxed`, m.taxable, txd, 0.5);
  ck(`t${t} equity after a year`, s.rows[when].homeEquity, pr * (1 + g) - owedAt(pr - down, 12), 2);
  if (again) { const v2 = pr * (1 + g) ** (again - when), c2 = pr * (1 + cl / 100), q = s.rows[again].homeMove, g2 = Math.max(0, v2 * (1 - sc / 100) - c2); ck(`t${t} second sale taxed`, q.taxable, again - when >= 2 ? Math.max(0, g2 - (two ? 5e5 : 25e4)) : g2, 1); }
  // Tax-Calculator gets no mortgage interest and always the first year's law, whose senior deduction ends after 2028: leave those years out.
  if (inf === 0 && txd > 0 && (!buy || cash) && (age + when < 65 || Y0 + when <= 2028)) tc.push({ kind: 'home', joint: two, ageA: age + when, ageB: age + when, wageA: 0, wageB: 0, gain: txd, trad: 0, ss: 0, scale: 1, gscale: 1, planner: s.rows[when].tax });
}

// No inflation, so every year has the first year's brackets: AGI of Tax-Calculator less the standard deduction must reach the bracket's top.
for (let t = 0; t < 250; t++) {
  const two = R() < 0.5, age = I(60, 70), ss = R() < 0.6 ? I(5, 35) * 100 : 0, ssB = two && ss ? I(5, 25) * 100 : 0, pen = R() < 0.4 ? I(5, 50) * 1000 : 0, br = C([12, 22, 24]);
  const s = run({ singlePerson: !two, filingStatus: two ? 'mfj' : 'single', ageA: age, ageB: age, retireAgeA: age, retireAgeB: age, lifeExpectancyA: age + 12, lifeExpectancyB: age + 12, tradIraA: 3e6, cash: 2e6, cashReserve: 0, taxable: 3e5, spending: I(20, 120) * 1000, ssMonthlyA: ss, ssStartAgeA: 62, ssMonthlyB: ssB, ssStartAgeB: 62, ssBenefitBasisA: 'atClaim', ssBenefitBasisB: 'atClaim', pensionCoverage: pen ? 'a' : 'none', pensionYearlyA: pen, pensionStartAgeA: 60, rothConvEnabled: true, rothConvStartAge: age, rothConvEndAge: age + 10, rothConvBracket: br });
  s.rows.forEach((r, y) => {
    if (age + y > 72 || y > 10) return;
    tc.push({ kind: 'fill', joint: two, ageA: age + y, ageB: age + y, wageA: 0, wageB: 0, gain: 0, trad: r.conversionAmount + r.traditionalWithdrawn + r.rmd + r.pension, ss: r.ss, scale: 1, gscale: 1, planner: r.tax, conv: r.conversionAmount, top: K.top[br][two ? 1 : 0], std: two ? K.std[1] + (age + y >= 65 ? 2 * K.aged[1] : 0) : K.std[0] + (age + y >= 65 ? K.aged[0] : 0), near65: age + y >= 63, law: age + y < 65 || Y0 + y <= 2028, y, t, left: r.traditional });
  });
}

for (let t = 0; t < 400; t++) {
  const two = R() < 0.5, age = I(60, 75), pct = C([-50, -33, -10, 7, 10, 15, 25, 50]), from = Y0 + I(0, 4), gains = R() < 0.5, trad = I(20, 400) * 1000;
  const s = run({ singlePerson: !two, filingStatus: two ? 'mfj' : 'single', ageA: age, ageB: age, retireAgeA: age, retireAgeB: age, lifeExpectancyA: age + 6, lifeExpectancyB: age + 6, cash: 5e6, cashReserve: 5e6, pensionCoverage: 'a', pensionYearlyA: trad, pensionStartAgeA: 60, fedRateChangePct: pct, fedRateChangeYear: from, fedRateChangeGains: gains, oneTimeIncome: [{ amount: I(0, 600) * 1000, age: age + 2, flat: true, kind: 'gain', owner: 'A', gainPct: 100 }] });
  for (const y of [0, 2, 4]) { if (age + y >= 65 && Y0 + y > 2028) continue;  const on = Y0 + y >= from; tc.push({ kind: 'rate', joint: two, ageA: age + y, ageB: age + y, wageA: 0, wageB: 0, gain: y === 2 ? s.i.oneTimeIncome[0].amount : 0, trad, ss: 0, scale: on ? 1 + pct / 100 : 1, gscale: on && gains ? 1 + pct / 100 : 1, planner: s.rows[y].tax }); }
}

sec = 'building the bond reserve before retirement';
for (let t = 0; t < 400; t++) {
  const age = I(35, 55), wait = I(1, 15), n = C([1, 2, 3, 4, 5, 2.5]), inf = I(0, 4) / 100, sp = I(30, 120) * 1000, br = I(0, 4) / 100, rr = I(0, 8) / 100, tradPct = I(0, 100) / 100, now = R() < 0.4, over = now || R() < 0.3 ? I(1, 12) : 0;
  const s = run({ ageA: age, retireAgeA: age + wait, lifeExpectancyA: 90, incomeA: 150000, spending: sp, inflation: inf * 100, returnRate: rr * 100, bondReturn: br * 100, tradIraA: 3e6, rothIraA: 3e6, bondYears: n, bondSizing: 'gross', bondCapPct: 0, bondGlideYears: 0, bondTradPct: tradPct * 100, bondBuyStart: now ? 'now' : 'retire', bondBuyYears: over });
  let goal = 0; for (let k = 0; k < Math.ceil(n); k++) goal += sp * (1 + inf) ** (wait + k) * Math.min(1, n - k);
  // from a date before retirement: equal steps over the reserve's own length, or the years chosen; from now: equal steps at the prices of the window's end
  const len = Math.min(wait, over || Math.ceil(n)), first = now ? 0 : Math.max(0, wait - (over || Math.ceil(n))), steps = now ? len : wait - first, g = now ? goal / (1 + inf) ** (wait - len) : goal;
  let held = 0;
  for (let y = 0; y < wait; y++) { held *= 1 + br; const k = y - first + 1; if (k >= 1 && k <= steps) held = Math.max(held, (g * k) / steps); if (now && y === wait - 1) held = Math.max(held, goal); ck(`t${t} wait${wait} n${n} now${now} over${over} y${y}`, s.rows[y].bonds, held, 1); }
}
// IRC 408A(c)(3): the limit shrinks over $15,000 (single) or $10,000 (joint) above the start, the amount lost rounded down to $10, at least $200 until the end.
sec = 'Roth IRA income limit, half of the cases inside the range';
for (let t = 0; t < 3000; t++) {
  const two = R() < 0.6, [s0, s1] = { 2026: [153000, 242000], 2027: [158000, 250000] }[Y0], lo = two ? s1 : s0, wide = two ? 10000 : 15000, inside = R() < 0.5, magi = inside ? I(lo + 1, lo + wide - 1) : I(40000, lo + 90000), a = two ? I(20000, magi - 20000) : magi,
    aA = I(30, 63), aB = I(30, 63), inf = C([0, 0, 2, 3]) / 100;
  const s = run({ singlePerson: !two, filingStatus: two ? 'mfj' : 'single', ageA: aA, ageB: aB, retireAgeA: aA + 3, retireAgeB: aB + 3, incomeA: a, incomeB: two ? magi - a : 0, incomeGrowth: inf * 100, inflation: inf * 100, iraTypeA: 'roth', iraTypeB: 'roth', iraPctA: 100, iraPctB: 100, k401PctA: 0, k401PctB: 0, catchupPctA: 0, catchupPctB: 0, matchA: 0, matchB: 0, profitSharingPctA: 0, profitSharingPctB: 0, cash: 1e6, cashReserve: 1e6, spending: 20000 });
  const room = (age) => { const lim = 7500 + (age >= 50 ? 1100 : 0); return magi <= lo ? lim : magi >= lo + wide ? 0 : Math.min(lim, Math.max(200, lim - Math.floor((lim * (magi - lo)) / wide / 10 + 1e-9) * 10)); };
  ck(`two${two} magi${magi} ages${aA},${aB}`, s.rows[0].contribRoth, room(aA) + (two ? room(aB) : 0), 0.5);
}

sec = 'first part-year: growth';
for (let t = 0; t < 300; t++) {
  const m = I(2, 12), share = (13 - m) / 12, r = I(0, 90) / 10, g = I(0, 60) / 10, b = I(50, 900) * 1000, h = I(100, 900) * 1000, inc = I(30, 400) * 1000, before = I(0, 200) * 1000;
  const s = run({ planStartMonth: m, preStartIncomeA: before, preStartKindA: 'wages', preStartWithheldA: true, ageA: 50, retireAgeA: 60, incomeA: inc, k401PctA: 0, iraPctA: 0, catchupPctA: 0, matchA: 0, profitSharingPctA: 0, rothIraA: b, returnRate: r, tenure: 'own', homeValue: h, homeGrowth: g, mortgage: 0, mortgagePrincipal: 0, propertyTax: 0, maintenance: 0, homeInsurance: 0 }), q = s.rows[0];
  ck(`m${m} savings`, q.roth, b * (1 + r / 100) ** share, 1); ck(`m${m} home`, q.homeEquity, h * (1 + g / 100) ** share, 1); ck(`m${m} savings a year later`, s.rows[1].roth, b * (1 + r / 100) ** (share + 1), 1);
  // The return is on the plan's pay and the pay entered for the months before it.
  if (t < 150) tc.push({ kind: 'stub', joint: false, ageA: 50, ageB: 50, wageA: inc * share + before, wageB: 0, gain: 0, trad: 0, ss: 0, scale: 1, gscale: 1, planner: q.tax });
}
if (process.argv[2]) fs.writeFileSync(`${process.argv[2]}/tc4.json`, JSON.stringify(tc));
console.log('years for Tax-Calculator (tcx4.py)', tc.length);
for (const [k, v] of Object.entries(S)) console.log(k, `n=${v.n} bad=${v.bad} ` + v.ex.join(' | '));
