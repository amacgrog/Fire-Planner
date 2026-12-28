// The eleven households in this planner's US engine. node docs/validation/outside-check/whole-plans/ours.mjs [state] [out.json]
// SET=conversions-markets.json: the households with fixed Roth conversions and with real market years.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { conversionMap, householdInputs } from './inputs.mjs';
import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
// ALIGN=1: a temporary copy of the engine in which the part of a required withdrawal that is not spent also leaves at the start of the year
// (the planner treats it as December money; the outside tools do not). It proves what is left of a gap comes from that rule. src/ is not touched.
// (Up to V300 there was a rule 2, the growth missed by money that emptied an account; since V301 the engine charges it itself.)
const ALIGN = process.env.ALIGN ? { patches: [
  ['us/core/projection/run-projection.js', 'const surplusScale = flow > 0 ? Math.max(0, flow - rmd - inhDraw) / flow : 0;', 'const surplusScale = flow > 0 ? 1 : 0;'],
  ['us/core/projection/run-projection.js', 'spentShare = decMoney > 0 ? (decMoney - Math.min(decMoney, Math.max(0, flow))) / decMoney : 0;', 'spentShare = decMoney > 0 ? 1 : 0;'],
] } : {};
const E = await loadEngine(ALIGN), here = path.dirname(fileURLToPath(import.meta.url));
const { HIST } = await E.src('shared/core/projection/historical-data.js'),
  { simulateHistoricalWith } = await E.src('shared/core/projection/runs.js'),
  { newRunContext } = await E.src('shared/core/projection/run-context.js');
const { common: C, households } = JSON.parse(fs.readFileSync(path.join(here, process.env.SET || 'households.json'), 'utf8'));
if (process.env.DIV) C.div = +process.env.DIV; // DIV=0: the same plans without dividends
const st = (process.argv[2] || 'tx').toLowerCase(), extra = JSON.parse(process.env.EXTRA || '{}');
const out = {};
for (const h of households) {
  const inputs = E.inputsOf({ ...householdInputs(h, C, st), ...extra }),
    ctx = E.ctxOf(inputs, { overrides: { rothBracketByAge: null, withdrawalMixByAge: null, rothAmountByAge: conversionMap(h) } });
  const r = h.from ? simulateHistoricalWith(newRunContext({ ...ctx, taxFactors: [] }), (y) => HIST[h.from - HIST[0][0] + y]) : E.run(ctx);
  out[h.k] = { dep: r.depletedAge, rows: r.rows.map((x) => ({ year: 2026 + x.year, age: x.age, tax: x.tax, health: x.healthcare, ss: x.ss, pension: x.pension, wages: x.wages, rmd: x.rmd,
    wTrad: x.traditionalWithdrawn, wTax: x.taxableWithdrawn, wRoth: x.rothWithdrawn, housing: x.housing, spend: x.baseSpend, taxable: x.taxable, trad: x.traditional, roth: x.roth, cash: x.cash, total: x.taxable + x.traditional + x.roth + x.cash, magi: x.magiProxy, conv: x.conversionAmount, short: x.shortfall, pen: x.earlyPenalty })) };
}
fs.writeFileSync(process.argv[3] || 'ours.json', JSON.stringify(out));
for (const [k, o] of Object.entries(out)) console.log(k.padEnd(9), 'runs out', o.dep, 'years', o.rows.length, 'end', Math.round(o.rows.at(-1).total), 'tax 1st', Math.round(o.rows[0].tax), 'health', Math.round(o.rows[0].health));
