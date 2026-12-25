// The eleven households in this planner's US engine. node docs/validation/outside-check/whole-plans/ours.mjs [state] [out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
// ALIGN=1: a temporary copy of the engine in which the part of a required withdrawal that is not spent also leaves at the start of the year
// (the planner treats it as December money; the outside tools do not). It proves what is left of a gap comes from that rule. src/ is not touched.
// (Up to V299 there was a rule 2, the growth missed by money that emptied an account; since V300 the engine charges it itself.)
const ALIGN = process.env.ALIGN ? { patches: [
  ['us/core/projection/run-projection.js', 'const surplusScale = flow > 0 ? Math.max(0, flow - rmd - inhDraw) / flow : 0;', 'const surplusScale = flow > 0 ? 1 : 0;'],
  ['us/core/projection/run-projection.js', 'spentShare = decMoney > 0 ? (decMoney - Math.min(decMoney, Math.max(0, flow))) / decMoney : 0;', 'spentShare = decMoney > 0 ? 1 : 0;'],
] } : {};
const E = await loadEngine(ALIGN), here = path.dirname(fileURLToPath(import.meta.url));
const { common: C, households } = JSON.parse(fs.readFileSync(path.join(here, 'households.json'), 'utf8'));
if (process.env.DIV) C.div = +process.env.DIV; // DIV=0: the same plans without dividends
const st = (process.argv[2] || 'tx').toLowerCase(), extra = JSON.parse(process.env.EXTRA || '{}');
const out = {};
for (const h of households) {
  const two = h.ages.length === 2, m = h.mortgage;
  const p = {
    stateTax: st, singlePerson: !two, filingStatus: two ? 'mfj' : 'single', ageA: h.ages[0], retireAgeA: h.retire[0], lifeExpectancyA: h.deathA ? h.ages[0] + h.end[1] - h.ages[1] : h.end[0],
    ...(two && { ageB: h.ages[1], retireAgeB: h.retire[1], lifeExpectancyB: h.end[1] }),
    incomeA: h.wages[0], incomeB: h.wages[1] || 0, incomeGrowth: C.infl, spending: h.spend, taxable: h.taxable, basisRatio: h.basisPct,
    trad401kA: h.deferral[0] ? h.trad[0] : 0, trad401kB: h.deferral[1] ? h.trad[1] : 0, tradIraA: h.deferral[0] ? 0 : h.trad[0], tradIraB: h.deferral[1] ? 0 : h.trad[1] || 0,
    rothIraA: h.roth[0], rothIraB: h.roth[1] || 0, rothIraBasisA: h.roth[0] || 1, rothIraBasisB: h.roth[1] || 1, roth401kA: 0, roth401kB: 0, cash: 0, cashReserve: 0, bondYears: 0,
    // deferrals grow with pay here: the percent of the 2026 limit that gives the 2026 dollars (24,500; catch-up set to zero)
    k401PctA: (100 * h.deferral[0]) / 24500, k401PctB: (100 * (h.deferral[1] || 0)) / 24500, catchupPctA: 0, catchupPctB: 0, iraPctA: 0, iraPctB: 0,
    returnRate: C.ret, bondReturn: C.ret, hysaRate: C.ret, inflation: C.infl, medicalInflation: 0, dividendYield: C.div, qualifiedDivPct: 100, withdrawalTiming: 'start',
    ssMonthlyA: h.pia[0], ssStartAgeA: h.claim[0], ssBenefitBasisA: 'pia', ssMonthlyB: h.pia[1] || 0, ssStartAgeB: h.claim[1] || 67, ssBenefitBasisB: 'pia',
    pensionCoverage: h.pension ? 'a' : 'none', pensionYearlyA: h.pension, pensionStartAgeA: h.pensionAge,
    healthcare: h.aca, acaEnabled: h.aca > 0, healthPremiumA: 0, healthPremiumB: 0, medicareYearly: C.partB * h.ages.length, irmaaPriorKnown: true, irmaaMagiPrior1: 0, irmaaMagiPrior2: 0,
    cliffGuardEnabled: false, rothConvEnabled: false,
    ...(m ? { tenure: 'own', homeValue: h.home, homeGrowth: C.infl, mortgagePrincipal: m.bal, mortgage: m.bal, mortgageRate: m.rate, mortgageYears: m.years, maintenance: 0, propertyTax: 0, homeInsurance: 0 } : { tenure: 'rent', rent: 0 }),
    ...(h.deathA && { survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: h.deathA + 1, survivorSpendingPct: h.survivorPct }), ...extra,
  };
  const r = E.run(E.ctxOf(E.inputsOf(p)));
  out[h.k] = { dep: r.depletedAge, rows: r.rows.map((x) => ({ year: 2026 + x.year, age: x.age, tax: x.tax, health: x.healthcare, ss: x.ss, pension: x.pension, wages: x.wages, rmd: x.rmd,
    wTrad: x.traditionalWithdrawn, wTax: x.taxableWithdrawn, wRoth: x.rothWithdrawn, housing: x.housing, spend: x.baseSpend, taxable: x.taxable, trad: x.traditional, roth: x.roth, cash: x.cash, total: x.taxable + x.traditional + x.roth + x.cash, magi: x.magiProxy, short: x.shortfall, pen: x.earlyPenalty })) };
}
fs.writeFileSync(process.argv[3] || 'ours.json', JSON.stringify(out));
for (const [k, o] of Object.entries(out)) console.log(k.padEnd(9), 'runs out', o.dep, 'years', o.rows.length, 'end', Math.round(o.rows.at(-1).total), 'tax 1st', Math.round(o.rows[0].tax), 'health', Math.round(o.rows[0].health));
