// The whole plans of whole-plans.json in this planner's Canadian engine: TAX_YEAR=2026 node --conditions=canada whole-plans-ours.mjs [out.json]
// ALIGN=rrif,gis (or all): a temporary copy of the engine with some of our rules changed to Open Retire CA's, to show what a gap is made
// of. It is not how the planner runs, and src/ is not touched. ONLY=onEarly,qcLow runs some.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(here, '../../../..');
const RUN = 'canada/core/projection/run-projection.js', TAX = 'canada/core/tax/tax.js', BEN = 'canada/core/benefits/benefits.js', RULES = 'canada/core/tax/province-rules.js';
const LEVERS = {
  // the first RRIF minimum in the year of the 72nd birthday, at the factor of the age on 1 January (we: a year earlier)
  rrif: [['canada/core/income/year-stages.js', 'export function rrifMinPct(age) {', 'export function rrifMinPct(age) {\n    age -= 1;']],
  // GIS on a straight line from the maximum to the cut-off (their amounts), no Allowance for a partner of 60 to 64
  gis: [[BEN, 'return interpKnots(rules.gis.situations[situation], income / factor) * factor;',
    "const k = { single: [1123.17, 22800], spouseOas: [676.09, 30096], spouseNoOas: [1123.17, 54624], couplePensioner: [676.09, 42144] }[situation];\n    return k ? Math.max(0, k[0] * 12 * (1 - income / factor / k[1])) * factor : 0;"]],
  // no groceries benefit, no provincial credit for low incomes or for seniors
  benefits: [[BEN, 'BEN.total = BEN.gis +', 'BEN.cgeb = BEN.provSenior = BEN.provCredit = 0;\n    BEN.total = BEN.gis +']],
  // no provincial reduction for families with low incomes (New Brunswick, Nova Scotia and others), no Manitoba family tax benefit
  lowTax: [[TAX, 'const fb = indexed ? taxIndexFactor(ctx, yearIndex) : 1,\n      afi = netA + netB;', 'return 0;\n    const fb = indexed ? taxIndexFactor(ctx, yearIndex) : 1,\n      afi = netA + netB;'],
    [TAX, 'const fam = rule.familyBenefit;', 'const fam = null;']],
  // Saskatchewan without its extra amount at 65
  skSenior: [[RULES, 'threshold: 43927, rate: 0.15, supplement: 2569', 'threshold: 43927, rate: 0.15, supplement: 0']],
  // Manitoba's amounts and British Columbia's to 2030 rise with prices like the others
  frozen: [[RULES, 'bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: 2030', 'bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: null'],
    [RULES, 'bracketsIndexed: false, bpaIndexed: false, ageAmountIndexed: false', 'bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true']],
  // no CPP survivor's pension
  survivor: [['canada/core/income/cpp-oas.js', 'if (!(theirs > 0)) return paid;', 'return paid;']],
  // the unspent part of the RRIF minimum also leaves on 1 January, and a surplus earns nothing until the next year
  surplus: [[RUN, 'const surplusScale = flow > 0 ? Math.max(0, flow - rmd) / flow : 0,', 'const surplusScale = flow > 0 ? -globalThis.NOGROW : 0,'],
    [RUN, 'spentShare = rmd > 0 ? (rmd - Math.min(rmd, Math.max(0, flow))) / rmd : 0;', 'spentShare = rmd > 0 ? 1 : 0;']],
  // no Quebec drug-plan premium
  drug: [[TAX, 'const g = couple ? r.couple : r.single,', 'return 0;\n    const g = couple ? r.couple : r.single,']],
  // the Ontario health premium's bands and amounts stay at today's dollars
  premium: [[TAX, 'export function ontarioHealthPremium(taxableIncome, factor) {', 'export function ontarioHealthPremium(taxableIncome, factor) {\n    factor = 1;']],
  // the OAS paid back is not taken off the income that is taxed
  payback: [[TAX, 'taxableIncome -= recovery;', '']],
  // a year's spare money goes to the TFSA while there is room
  tfsa: [[RUN, 'cfToTaxable = SURPLUS_OUT.toTaxable;', `{
          const lone = isSurvivorPeriod && deceasedIsA, mine = lone ? 0 : room.tfsaA, theirs = singlePerson ? 0 : room.tfsaB, move = Math.min(SURPLUS_OUT.toTaxable, mine + theirs);
          if (move > 0) {
            const inA = move * mine / (mine + theirs);
            if (couple) tfsaShareA = shareAfter(tfsaShareA, bal.roth + bal.bondRoth, inA, move - inA);
            room.tfsaA -= inA; room.tfsaB -= move - inA; bal.taxable -= move; bal.taxableBasis -= move; bal.roth += move; SURPLUS_OUT.toTaxable -= move;
          }
        }
        cfToTaxable = SURPLUS_OUT.toTaxable;`]],
  // the meltdown leaves on 1 January and pays for the year first; what is left over is a surplus like any other
  melt: [[RUN, 'const flow = loanCash > 0 ? flowOwn + loanCash : flowOwn;', 'const flow = flowOwn + meltdownAmount;'],
    [RUN, 'applyRrspMeltdown(bal, meltdownAmount, meltToTfsa);', 'bal.traditional = Math.max(0, bal.traditional - meltdownAmount * (1 + stockReturn));'],
    [RUN, 'inA = Math.min(meltA, survivorB', 'inA = 0 * Math.min(meltA, survivorB'], [RUN, 'inB = Math.min(meltB, room.tfsaB);', 'inB = 0;']],
};
// Not a rule of theirs, so not in `all`: Ontario's brackets at 150,000 and 220,000 stay there, as in the CRA's tables of 2026 and 2027
const EXTRA = { on150: [[TAX, 'const cap = caps[i] * f;', 'const cap = caps[i] === 150000 || caps[i] === 220000 ? caps[i] : caps[i] * f;']] };
// each partner's own meltdown, for the other program (nothing in the year changes)
const SHOW = [[RUN, 'meltdown: meltdownAmount,', 'meltdown: meltdownAmount, meltA, meltB,']];
const picked = !process.env.ALIGN ? [] : process.env.ALIGN === 'all' ? Object.keys(LEVERS) : process.env.ALIGN.split(',');
process.env.TAX_YEAR ||= '2026';
const PIN = Date.UTC(+process.env.TAX_YEAR, 5, 15, 12), Real = Date;
globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(PIN); } static now() { return PIN; } };
globalThis.NOGROW = 0;
let src = path.join(ROOT, 'src');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fire-ca-'));
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(src, path.join(dir, 'src'), { recursive: true });
  src = path.join(dir, 'src');
  for (const [rel, from, to] of [...SHOW, ...picked.flatMap((k) => LEVERS[k] || EXTRA[k])]) {
    const f = path.join(src, rel), text = fs.readFileSync(f, 'utf8'), n = text.split(from).length - 1;
    if (n !== 1) throw new Error(`${rel} has ${n} copies of ${JSON.stringify(from)}, expected 1`);
    fs.writeFileSync(f, text.replace(from, () => to));
  }
}
const L = (r) => import(pathToFileURL(path.join(src, r)).href);
const { normalizeState } = await L('canada/core/inputs/normalize-state.js'), { variantContext } = await L('canada/core/projection/store-context.js'),
  { simulateWith } = await L('shared/core/projection/runs.js'), { defaults } = await L('canada/core/inputs/defaults.js');

export function inputsOf(h, C) {
  const A = h.A, B = h.B, one = !B, d = h.death;
  return normalizeState({ ...defaults,
    singlePerson: one, province: h.prov, ageA: A.age, retireAgeA: A.age, lifeExpectancyA: h.to, ageB: one ? A.age : B.age, retireAgeB: one ? A.age : B.age, lifeExpectancyB: one ? h.to : h.to - A.age + B.age,
    incomeA: 0, incomeB: 0, spending: h.spend, healthcare: 0, medicalInflation: 0, cash: 0, cashReserve: 0, bondYears: 0, withdrawalTiming: 'start',
    tenure: 'own', homeValue: 0, mortgage: 0, mortgagePrincipal: 0, maintenance: 0, propertyTax: 0, homeInsurance: 0, rent: 0,
    returnRate: C.ret, bondReturn: C.ret, hysaRate: 0, inflation: C.infl, dividendYield: C.div, qualifiedDivPct: 100,
    taxable: h.nonreg || 0, basisRatio: h.basis || 100, rrspA: A.rrsp, tfsaA: A.tfsa, rrspB: one ? 0 : B.rrsp, tfsaB: one ? 0 : B.tfsa,
    lockedA: A.locked || 0, lockedStartAgeA: A.lifAt || 65, lockedLawA: A.law || h.prov,
    cppMonthlyA: A.cpp, cppStartAgeA: A.cppAt, oasMonthlyA: C.oas, oasStartAgeA: A.oasAt, cppMonthlyB: one ? 0 : B.cpp, cppStartAgeB: one ? 65 : B.cppAt, oasMonthlyB: C.oas, oasStartAgeB: one ? 65 : B.oasAt,
    pensionCoverage: A.pension ? 'a' : 'none', pensionYearlyA: A.pension || 0, pensionStartAgeA: A.age, pensionSurvivorPctA: A.pensionSurvivor || 0, pensionSplitEnabled: !one,
    ...(d ? { survivorEnabled: true, survivorPartner: d.who, survivorDeathAge: d.last + 1, survivorSpendingPct: d.spendPct } : {}),
    ...(h.melt ? { meltdownEnabled: true, meltdownStartAge: h.melt.from, meltdownEndAge: h.melt.to, meltdownBracket: h.melt.bracket } : {}),
  });
}
const { common: C, households } = JSON.parse(fs.readFileSync(process.env.SET || path.join(here, 'whole-plans.json'), 'utf8')), only = process.env.ONLY?.split(','), out = {};
for (const h of households.filter((x) => !only || only.includes(x.k))) {
  const inputs = inputsOf(h, C), r = simulateWith(variantContext(inputs, inputs));
  out[h.k] = { dep: r.depletedAge, rows: r.rows.map((x) => ({ year: C.year + x.year, age: x.age, spend: x.baseSpend, tax: x.tax + x.oasClawback, claw: x.oasClawback, state: x.ss + x.oasClawback, gis: x.benefitGis + x.benefitAllowance,
    other: x.benefits - x.benefitGis - x.benefitAllowance, pension: x.pension, wReg: x.traditionalWithdrawn + x.meltdown, min: x.rmd, wNon: x.taxableWithdrawn, wTfsa: x.rothWithdrawn, melt: x.meltdown, meltA: x.meltA, meltB: x.meltB, lif: x.lifPaid || 0, short: x.shortfall,
    reg: x.traditional, non: x.taxable + x.cash, tfsa: x.roth, total: x.investable })) };
}
fs.writeFileSync(process.argv[2] || 'ours_ca.json', JSON.stringify(out));
for (const [k, o] of Object.entries(out)) console.log(k.padEnd(10), 'runs out', o.dep, 'years', o.rows.length, 'end', Math.round(o.rows.at(-1).total), 'first tax', Math.round(o.rows[0].tax));
