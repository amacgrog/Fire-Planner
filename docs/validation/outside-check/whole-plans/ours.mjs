// The eleven households in this planner's US engine. node docs/validation/outside-check/whole-plans/ours.mjs [state] [out.json]
// SET=conversions-markets.json: the households with fixed Roth conversions and with real market years.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { conversionMap, householdInputs } from './inputs.mjs';
import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
// ALIGN: a temporary copy of the engine with some of our rules changed to Owl's, to show what a gap is made of. It is not how the planner
// runs, and src/ is not touched. ALIGN=1 is `surplus` alone; ALIGN=january,gains picks several; ALIGN=all takes every one.
// (Up to V300 there was a rule 2, the growth missed by money that emptied an account; since V301 the engine charges it itself.)
const RUN = 'us/core/projection/run-projection.js', BAL = 'us/core/projection/balances.js', DRAW = 'shared/core/withdrawals/draws.js', RULES = 'us/core/tax/state-rules.js';
const NY27 = "fromYear: 2027,\n          tax: {\n            kind: 'graduated',\n            columns: {\n              single: [\n                [0, 0.038], [8500,";
const cost = (b, k) => [`bal.${b}Basis = Math.min(bal.${b}, bal.${b}Basis${k});`, `bal.${b}Basis = bal.${b} > 0 ? bal.${b}Basis${k} : 0;`];
const LEVERS = {
  // the part of a required withdrawal that is not spent also leaves (and is reinvested) at the start of the year, not in December
  surplus: [[RUN, 'const surplusScale = flow > 0 ? Math.max(0, flow - rmd - inhDraw) / flow : 0;', 'const surplusScale = flow > 0 ? 1 : 0;'],
    [RUN, 'spentShare = decMoney > 0 ? (decMoney - Math.min(decMoney, Math.max(0, flow))) / decMoney : 0;', 'spentShare = decMoney > 0 ? 1 : 0;']],
  // a Roth conversion happens on 1 January: the converted money grows that year in the Roth (we convert in December)
  january: [[RUN, 'applyRothConversion(bal, rothAccts, accts, convGross, year,', 'applyRothConversion(bal, rothAccts, accts, Math.min(bal.traditional, convGross * (1 + stockReturn)), year,']],
  // the taxed share of a brokerage sale is measured before the year's growth and dividends (finding 4 of 2026-12-25-veracity-checks.md)
  gains: [[BAL, 'bal.taxable *= 1 + stockReturn;', 'globalThis.ALIGN_YEAR = { g: 1 + stockReturn, div: inv.divTotal }; bal.taxable *= 1 + stockReturn;'],
    [DRAW, 'const d = drawTaxable(wd.ctx, bal[bucket], bal[basisKey], amount, wd.profile, wd.taxableGainGross, wd.traditionalGross);\n    bal[bucket] -= d.taken;\n    bal[basisKey] -= d.basisTaken;\n    wd.taxableGainGross',
      `const y = bucket === 'taxable' ? globalThis.ALIGN_YEAR : { g: 1, div: 0 };
    const d = drawTaxable(wd.ctx, bal[bucket], Math.min(bal[bucket], Math.max(0, bal[basisKey] - y.div) * y.g), amount, wd.profile, wd.taxableGainGross, wd.traditionalGross);\n    bal[bucket] -= d.taken;\n    bal[basisKey] -= d.basisTaken;\n    wd.taxableGainGross`]],
  // the survivor files single from the first year alone (we file that year, the year of the death, jointly)
  death: [['us/core/tax/federal-tax.js', "year === deathYear ? 'mfj' : ", '']],
  // Owl's state rules: North Carolina stays at 3.99%; New York keeps its 2026 rates; New York without the recapture of the lower
  // brackets; Arizona taxes all of a gain and has no exemption at 65
  nc: [[RULES, "{ fromYear: 2027, tax: { kind: 'flat', rate: 0.0349 } },", '']],
  nyRates: [[RULES, NY27, NY27.replace('2027', '2999')]],
  nyRecapture: [[RULES, 'agiStart: 107650,\n          phaseWidth', 'agiStart: 1e12,\n          phaseWidth'], [RULES, 'agiStart: 107650,\n              phaseWidth', 'agiStart: 1e12,\n              phaseWidth']],
  az: [[RULES, 'gainsIncluded: 0.75, gainsRate: null, gainsOnly: true', 'gainsIncluded: 1, gainsRate: null, gainsOnly: true'], [RULES, "{ kind: 'perSenior', age: 65, amount: 2100, phaseOut: null }", "{ kind: 'none' }"]],
  // the cost basis of the brokerage account stays what was paid when the market value falls under it. The engine lowers it to the market
  // value for good (balances.js, timing-loss.js), so gains after a recovery are taxed too high: an error of ours, found with this check
  basis: [[BAL, ...cost('taxable', ' + inv.divTotal')], [BAL, ...cost('bondTaxable', ' + inv.bondInterest')], [BAL, ...cost('taxable', '')], [BAL, ...cost('bondTaxable', '')],
  ['shared/core/withdrawals/timing-loss.js', ...cost('taxable', '')], ['shared/core/withdrawals/timing-loss.js', ...cost('bondTaxable', '')], [RUN, ...cost('taxable', '')],
  [DRAW, 'gain: taken * gainRatio, basisTaken: taken * basisRatio };', 'gain: taken * gainRatio, basisTaken: (taken * basis) / pool };']],
  // no work requirement: at or under the state's Medicaid line there is nothing to pay (we charge the full premium from 2027)
  medicaid: [['us/core/healthcare/medicaid-rules.js', 'workRequirement: { fromYear: 2027,', 'workRequirement: { fromYear: 2999,']],
};
// Not Owl's rule, so not in `all`: North Carolina's later cuts, which our table leaves out (S.L. 2026-41: 3.24% from 2030, 2.99% from 2033).
const EXTRA_LEVERS = { ncLaw: [[RULES, "{ fromYear: 2027, tax: { kind: 'flat', rate: 0.0349 } },", "{ fromYear: 2027, tax: { kind: 'flat', rate: 0.0349 } }, { fromYear: 2030, tax: { kind: 'flat', rate: 0.0324 } }, { fromYear: 2033, tax: { kind: 'flat', rate: 0.0299 } },"]] };
const picked = !process.env.ALIGN ? [] : process.env.ALIGN === '1' ? ['surplus'] : process.env.ALIGN === 'all' ? Object.keys(LEVERS) : process.env.ALIGN.split(',');
const ALIGN = picked.length ? { patches: picked.flatMap((k) => LEVERS[k] || EXTRA_LEVERS[k]) } : {};
const E = await loadEngine(ALIGN), here = path.dirname(fileURLToPath(import.meta.url));
const { HIST } = await E.src('shared/core/projection/historical-data.js'),
  { simulateHistoricalWith } = await E.src('shared/core/projection/runs.js'),
  { newRunContext } = await E.src('shared/core/projection/run-context.js');
const { common: C, households } = JSON.parse(fs.readFileSync(path.join(here, process.env.SET || 'households.json'), 'utf8'));
if (process.env.DIV) C.div = +process.env.DIV; // DIV=0: the same plans without dividends
const st = (process.argv[2] || 'tx').toLowerCase(), extra = JSON.parse(process.env.EXTRA || '{}');
const out = {};
for (const h of households) {
  const inputs = E.inputsOf({ ...householdInputs(h, C, (h.state || st).toLowerCase()), ...extra }),
    ctx = E.ctxOf(inputs, { overrides: { rothBracketByAge: null, withdrawalMixByAge: null, rothAmountByAge: conversionMap(h) } });
  const r = h.from ? simulateHistoricalWith(newRunContext({ ...ctx, taxFactors: [] }), (y) => HIST[h.from - HIST[0][0] + y]) : E.run(ctx);
  out[h.k] = { dep: r.depletedAge, rows: r.rows.map((x) => ({ year: 2026 + x.year, age: x.age, tax: x.tax, health: x.healthcare, ss: x.ss, pension: x.pension, wages: x.wages, rmd: x.rmd,
    wTrad: x.traditionalWithdrawn, wTax: x.taxableWithdrawn, wRoth: x.rothWithdrawn, housing: x.housing, spend: x.baseSpend, taxable: x.taxable, trad: x.traditional, roth: x.roth, cash: x.cash, total: x.taxable + x.traditional + x.roth + x.cash, magi: x.magiProxy, conv: x.conversionAmount, short: x.shortfall, pen: x.earlyPenalty })) };
}
fs.writeFileSync(process.argv[3] || 'ours.json', JSON.stringify(out));
for (const [k, o] of Object.entries(out)) console.log(k.padEnd(9), 'runs out', o.dep, 'years', o.rows.length, 'end', Math.round(o.rows.at(-1).total), 'tax 1st', Math.round(o.rows[0].tax), 'health', Math.round(o.rows[0].health));
