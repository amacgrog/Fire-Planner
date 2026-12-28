// Frozen answers of programs written by other people (tests/fixtures/outside-answers/, made by docs/validation/outside-check/freeze.py),
// so a change of the engine cannot silently break a claim of the register (docs/validation/README.md). The outside figures are not
// this planner's: never "update" them from an engine run. A count may rise; if a correction lowers one, read the cases, and
// change the floor here and the register's row in the same commit.
import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { conversionMap, householdInputs } from '../../../docs/validation/outside-check/whole-plans/inputs.mjs';

const c = makeCounter();
const json = (rel) => JSON.parse(readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8'));
const answers = (name) => json(`tests/fixtures/outside-answers/${name}`);
const rowsOf = (name) => {
  const { columns, rows } = answers(name);
  return rows.map((r) => Object.fromEntries(columns.map((k, i) => [k, r[i]])));
};
const count = (list, f) => list.filter(f).length;
// The bond settings before bond reserve Step 6, as tests/helpers/engine-node.mjs spreads them under the scripts' households.
const NO_BONDS = { bondYears: 0, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 };

describe('outside answers', () => {
  it('federal tax: 1,224 households within $1 of both outside programs; state tax: no state further from PolicyEngine', async () => {
    const w = await world();
    const { taxFor } = await w.load('us/core/tax/federal-tax.js');
    const { stateIncomeTax, SOURCES_JOINT, SOURCES_SINGLE } = await w.load('us/core/tax/state-tax.js');
    const contexts = new Map();
    const contextOf = async (st, single) => {
      const key = st + single;
      if (!contexts.has(key)) {
        await w.setState({ stateTax: st, singlePerson: single });
        contexts.set(key, await w.ctx());
      }
      return contexts.get(key);
    };
    const NO_TAX = ['ak', 'fl', 'nv', 'nh', 'sd', 'tn', 'tx', 'wa', 'wy'],
      LEFT_OUT = [...NO_TAX, 'md', 'in'],
      off = [],
      state = [];
    const households = rowsOf('tax-2026.json');
    for (const h of households) {
      const joint = h.joint === 1,
        filing = joint ? 'mfj' : 'single';
      const p = { singlePerson: !joint, filing, otherA: h.wageA + h.pensionA, otherB: h.wageB, wageA: h.wageA, wageB: h.wageB, pensionA: h.pensionA, pensionB: 0,
        rmdA: 0, rmdB: 0, ssA: h.ssA, ssB: h.ssB, ageA: h.ageA, ageB: h.ageB, year: 0, invOrd: h.int, invQual: h.qdiv, ownerShareA: 1, age: h.ageA };
      const federal = taxFor(await contextOf('tx', !joint), { ...p }, h.gain, h.trad);
      if (!(Math.abs(federal - h.federalPE) <= 1 && Math.abs(federal - h.federalTC) <= 1)) off.push({ ...h, federal });
      if (LEFT_OUT.includes(h.st)) continue;
      const ctx = await contextOf(h.st, !joint);
      taxFor(ctx, { ...p }, h.gain, h.trad); // fills the state's sources, read right after it
      state.push({ st: h.st, gap: Math.abs(stateIncomeTax(ctx, joint ? SOURCES_JOINT : SOURCES_SINGLE, filing, 0) - h.statePE) });
    }
    c.expect(households.length).toBe(1224);
    c.expect(off).toStrictEqual([]);
    c.expect(state.length).toBe(960);
    c.expect(count(state, (s) => s.gap <= 5)).toBeGreaterThanOrEqual(654);
    c.expect(count(state, (s) => s.gap <= 100)).toBeGreaterThanOrEqual(767);
    c.expect(count(state, (s) => s.gap <= 500)).toBeGreaterThanOrEqual(893);
    // Every one of these states' 24 households is within $100.
    const close = ['az', 'ca', 'ct', 'ia', 'ks', 'la', 'mi', 'mt', 'nc', 'nd', 'ne', 'nm', 'ny', 'ok', 'pa', 'ut'];
    for (const st of close) c.expect(count(state, (s) => s.st === st && s.gap <= 100), st).toBe(24);
  });

  it('federal tax, wider: 3,466 of 3,480 households within $1 of one of the two programs', async () => {
    const w = await world();
    const T = await w.load('us/core/tax/federal-tax.js');
    const ctx = {};
    for (const single of [true, false]) {
      await w.setState({ stateTax: 'tx', singlePerson: single, inflation: 0 });
      ctx[single] = await w.ctx();
    }
    const households = rowsOf('federal-wide-2026.json');
    const near = count(households, (h) => {
      const single = !(h.st === 'mfj' || h.st === 'two'),
        x = ctx[single],
        a = { tax: 0, half: 0, ne: 0 },
        b = { ...a },
        filing = h.st === 'two' ? 'single' : h.st;
      T.selfEmploymentTax(x, h.seA, h.wageA, 0, a);
      T.selfEmploymentTax(x, h.seB, h.wageB, 0, b);
      const nA = h.seA - a.half,
        nB = h.seB - b.half;
      const pay = T.payrollTax(x, { wageA: h.wageA, wageB: h.wageB, healthPremiumA: 0, healthPremiumB: 0, filing, year: 0, seTaxA: a.tax, seTaxB: b.tax, seNeA: a.ne, seNeB: b.ne });
      const p = { singlePerson: single, filing, otherA: h.wageA + h.pensionA + nA, otherB: h.wageB + h.pensionB + nB, wageA: h.wageA, wageB: h.wageB, pensionA: h.pensionA, pensionB: h.pensionB,
        rmdA: 0, rmdB: 0, ssA: h.ssA, ssB: h.ssB, ageA: h.ageA, ageB: h.ageB || null, year: 0, invOrd: h.int, invQual: h.qdiv, ownerShareA: single ? 1 : 0.5,
        propertyTax: h.ptax, mortgageInterest: h.mort, medicalExpense: h.med, seOn: h.seA + h.seB > 0, seNetA: nA, seNetB: nB, seEarnedA: nA, seEarnedB: nB,
        sePlanNetA: nA, sePlanNetB: nB, seHealthA: 0, seHealthB: 0, dependents: h.kids.map((age) => ({ age, qualifyingChild: true })) };
      // Social Security and Medicare tax on wages, by hand (2026 wage base 184,500), leaves the Additional Medicare tax in `pay`.
      const fica = [h.wageA, h.wageB].reduce((s, wage) => s + Math.min(wage, 184500) * 0.062 + wage * 0.0145, 0);
      const total = T.taxFor(x, p, h.gain, h.trad) + pay - fica;
      return Math.min(Math.abs(total - h.totalPE), Math.abs(total - h.totalTC)) <= 1;
    });
    c.expect(households.length).toBe(3480);
    c.expect(near).toBeGreaterThanOrEqual(3466);
  });

  it('health insurance credit: 1,460 of 1,632 households within $25 of PolicyEngine', async () => {
    const w = await world();
    const { acaNetCost } = await w.load('us/core/healthcare/aca.js');
    const contexts = new Map(),
      households = rowsOf('aca-2026.json');
    let near = 0;
    for (const h of households) {
      const key = h.st + h.cpl;
      if (!contexts.has(key)) {
        await w.setState({ stateTax: h.st, singlePerson: !h.cpl, acaEnabled: true });
        contexts.set(key, await w.ctx());
      }
      if (Math.abs(acaNetCost(contexts.get(key), h.magi, 1 + h.cpl + h.kids, h.prem, 0) - h.costPE) <= 25) near++;
    }
    c.expect(households.length).toBe(1632);
    c.expect(near).toBeGreaterThanOrEqual(1460);
  });

  it('whole plans: the end balance stays as close to Owl as the register says', async () => {
    const w = await world();
    const { HIST } = await w.load('shared/core/projection/historical-data.js');
    const { simulateHistoricalWith, simulateWith } = await w.load('shared/core/projection/runs.js');
    const { ends } = answers('plans-owl.json');
    // The largest gap allowed, in percent of Owl's end balance (trad150: which account pays as the traditional one empties).
    const LIMIT = { trad60: 0.8, trad150: 3.3, both1966: 0.9 };
    for (const [file, owl] of Object.entries(ends)) {
      const { common, households } = json(`docs/validation/outside-check/whole-plans/${file}`);
      for (const h of households.filter((x) => x.k in owl)) {
        await w.setState({ ...NO_BONDS, ...householdInputs(h, common, 'tx') });
        const ctx = await w.ctx({ taxFactors: [] });
        ctx.overrides = { rothBracketByAge: null, withdrawalMixByAge: null, rothAmountByAge: conversionMap(h) };
        const run = h.from ? simulateHistoricalWith(ctx, (y) => HIST[h.from - HIST[0][0] + y]) : simulateWith(ctx);
        const last = run.rows.at(-1),
          gap = 100 * ((last.taxable + last.traditional + last.roth + last.cash) / owl[h.k] - 1);
        c.expect(run.depletedAge ?? null, h.k).toBe(null);
        c.expect(Math.abs(gap) <= (LIMIT[h.k] ?? 0.5), `${h.k}: ${gap.toFixed(2)}% from Owl`).toBe(true);
      }
    }
  });

  afterAll(({}, suite) => {
    if (suite.tasks.some((t) => t.mode === 'skip')) return;
    expect(c.total).toBe(60);
  });
});
