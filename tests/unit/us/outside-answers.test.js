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

// State tax, per state: the fewest of its 24 households within $100, and the largest gap allowed.
const LIMITS = {
  2026: {
    al: [14, 836], ar: [19, 295], az: [24, 1], ca: [24, 49], co: [21, 1474], ct: [24, 1], dc: [21, 1388], de: [24, 1], ga: [24, 1], hi: [7, 889],
    ia: [24, 37], id: [13, 519], il: [21, 195], ks: [24, 79], ky: [24, 1], la: [24, 3], ma: [21, 200], me: [24, 8], mi: [24, 1], mn: [19, 406],
    mo: [17, 335], ms: [18, 5880], mt: [24, 17], nc: [24, 1], nd: [24, 1], ne: [24, 16], nj: [17, 1514], nm: [24, 1], ny: [24, 2], oh: [14, 389],
    ok: [24, 0], or: [23, 251], pa: [24, 1], ri: [18, 1971], sc: [21, 351], ut: [24, 36], va: [13, 350], vt: [0, 620], wi: [12, 517], wv: [23, 115],
  },
  2027: {
    al: [14, 860], ar: [20, 116], az: [24, 1], ca: [24, 49], co: [12, 1353], ct: [24, 1], dc: [21, 1388], de: [24, 1], ga: [24, 1], hi: [9, 475],
    ia: [24, 16], id: [13, 519], il: [21, 195], ks: [24, 79], ky: [24, 1], la: [24, 3], ma: [21, 200], me: [24, 39], mi: [24, 14], mn: [19, 323],
    mo: [17, 340], ms: [18, 5513], mt: [24, 42], nc: [24, 1], nd: [24, 8], ne: [24, 14], nj: [17, 1516], nm: [24, 1], ny: [24, 1], oh: [14, 389],
    ok: [24, 0], or: [23, 248], pa: [24, 1], ri: [18, 2042], sc: [21, 351], ut: [24, 49], va: [13, 350], vt: [3, 431], wi: [12, 533], wv: [23, 115],
  },
};
// Where the planner keeps 2026's state amounts for 2027 because the state has not published new ones, PolicyEngine's own forecast is held at 2026
// too (stateHeldPE), so that the comparison is of the rules, not of a forecast.
const KEEPS_2026 = ['ca', 'dc', 'il', 'la', 'ne', 'oh', 'sc'];

describe('outside answers', () => {
  it.each([
    [2026, 692, 812, 922],
    [2027, 646, 809, 934],
  ])('%i federal tax: 1,224 households within $1 of both outside programs; state tax: no state drifts from PolicyEngine', async (year, within5, within100, within500) => {
    const w = await world();
    w.setTaxYear(year);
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
    const households = rowsOf(`tax-${year}.json`);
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
      state.push({ st: h.st, gap: Math.abs(stateIncomeTax(ctx, joint ? SOURCES_JOINT : SOURCES_SINGLE, filing, 0) - (year === 2027 && KEEPS_2026.includes(h.st) ? h.stateHeldPE : h.statePE)) });
    }
    c.expect(households.length).toBe(1224);
    c.expect(off).toStrictEqual([]);
    c.expect(state.length).toBe(960);
    c.expect(count(state, (s) => s.gap <= 5)).toBeGreaterThanOrEqual(within5);
    c.expect(count(state, (s) => s.gap <= 100)).toBeGreaterThanOrEqual(within100);
    c.expect(count(state, (s) => s.gap <= 500)).toBeGreaterThanOrEqual(within500);
    for (const [st, [near, worst]] of Object.entries(LIMITS[year])) {
      const gaps = state.filter((s) => s.st === st).map((s) => s.gap);
      c.expect(count(gaps, (g) => g <= 100), st).toBeGreaterThanOrEqual(near);
      c.expect(Math.max(...gaps) <= worst, `${st}: largest gap`).toBe(true);
    }
  });

  it.each([
    [2026, 3466, 184500],
    [2027, 3465, 192300],
  ])('%i federal tax, wider: %i of 3,480 households within $1 of one of the two programs', async (year, floor, wageBase) => {
    const w = await world();
    w.setTaxYear(year);
    const T = await w.load('us/core/tax/federal-tax.js');
    const ctx = {};
    for (const single of [true, false]) {
      await w.setState({ stateTax: 'tx', singlePerson: single, inflation: 0 });
      ctx[single] = await w.ctx();
    }
    const households = rowsOf(`federal-wide-${year}.json`);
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
      // Social Security and Medicare tax on wages, by hand on the year's wage base, leaves the Additional Medicare tax in `pay`.
      const fica = [h.wageA, h.wageB].reduce((s, wage) => s + Math.min(wage, wageBase) * 0.062 + wage * 0.0145, 0);
      const total = T.taxFor(x, p, h.gain, h.trad) + pay - fica;
      return Math.min(Math.abs(total - h.totalPE), Math.abs(total - h.totalTC)) <= 1;
    });
    c.expect(households.length).toBe(3480);
    c.expect(near).toBeGreaterThanOrEqual(floor);
  });

  it.each([
    [2026, 1632, 1533],
    [2027, 1278, 1222],
  ])('%i health insurance credit: %i households, %i within $25 of PolicyEngine', async (year, compared, floor) => {
    const w = await world();
    w.setTaxYear(year);
    const { acaNetCost } = await w.load('us/core/healthcare/aca.js');
    const contexts = new Map(),
      all = rowsOf(`aca-${year}.json`);
    c.expect(all.length).toBe(1632);
    // 2027: left out are the 354 households with an adult on Medicaid there, none of which agrees. The planner charges 304 of them the full premium: a
    // known error (it assumes no retired adult meets the Medicaid work rule, but income of $580 a month meets it, 42 CFR 435.552(f)). The other 50 are
    // just above its Medicaid line. Correct the planner, then compare them here too (docs/validation/README.md, to-do 15).
    const households = all.filter((h) => !(h.medicaidAdultsPE > 0));
    let near = 0;
    for (const h of households) {
      const key = h.st + h.cpl;
      if (!contexts.has(key)) {
        await w.setState({ stateTax: h.st, singlePerson: !h.cpl, acaEnabled: true });
        contexts.set(key, await w.ctx());
      }
      if (Math.abs(acaNetCost(contexts.get(key), h.magi, 1 + h.cpl + h.kids, h.prem, 0) - h.costPE) <= 25) near++;
    }
    c.expect(households.length).toBe(compared);
    c.expect(near).toBeGreaterThanOrEqual(floor);
  });

  it('whole plans: the end balance keeps its distance from Owl', async () => {
    const w = await world();
    const { HIST } = await w.load('shared/core/projection/historical-data.js');
    const { simulateHistoricalWith, simulateWith } = await w.load('shared/core/projection/runs.js');
    const { ends, lastAge } = answers('plans-owl.json');
    // The gap allowed, in percent of Owl's end balance: today's, give or take 0.1. What the larger ones come from is in the register.
    const GAP = { single: -0.08, couple: -0.04, early: -0.23, trad: -0.3, roth: -0.01, broker: -0.45, pension: -0.17, stagger: 0.35, home: -0.03, survivor: -0.15,
      trad60: -0.71, trad150: -3.23, early25: -0.27, from1929: -0.27, from1966: 0.26, from1982: -0.24, both1966: -0.81,
      // harder.json (2026-12-29): several complications at once; the causes are in docs/validation/2026-12-29-harder-whole-plans.md
      // (the three of North Carolina: Owl stays at 3.99%, the law goes down to 2.99%, which V334 follows)
      nyConv: -0.93, ncConv: 0.33, paDeath: 0.24, ncDeath: 0.57, txEarlyDeath: 0.25, azEarly: -0.02, pa1929: 0.39, ny1966: -0.22, ncPension: 2.33, azMix: -0.57,
      nyAll: -1.18 };
    const runOf = async (h, common) => {
      await w.setState({ ...NO_BONDS, ...householdInputs(h, common, (h.state || 'tx').toLowerCase()) });
      const ctx = await w.ctx({ taxFactors: [] });
      ctx.overrides = { rothBracketByAge: null, withdrawalMixByAge: null, rothAmountByAge: conversionMap(h) };
      return h.from ? simulateHistoricalWith(ctx, (y) => HIST[h.from - HIST[0][0] + y]) : simulateWith(ctx);
    };
    for (const [file, owl] of Object.entries(ends)) {
      const { common, households } = json(`docs/validation/outside-check/whole-plans/${file}`);
      for (const h of households.filter((x) => x.k in owl)) {
        const run = await runOf(h, common);
        const last = run.rows.at(-1),
          gap = 100 * ((last.taxable + last.traditional + last.roth + last.cash) / owl[h.k] - 1);
        c.expect(run.depletedAge ?? null, h.k).toBe(null);
        c.expect(Math.abs(gap - GAP[h.k]) <= 0.1, `${h.k}: ${gap.toFixed(2)}% from Owl`).toBe(true);
      }
      // A plan that runs out does so in the year after the last one Owl can pay for (the last person's age; ours counts in Partner A's).
      for (const h of households.filter((x) => x.k in lastAge)) {
        const run = await runOf(h, common);
        c.expect(run.depletedAge + h.ages.at(-1) - h.ages[0], h.k).toBe(lastAge[h.k] + 1); // paOut misses that year by only $451: a small change of the engine may move it a year; then update this and the report
      }
    }
  });

  afterAll(({}, suite) => {
    if (suite.tasks.some((t) => t.mode === 'skip')) return;
    expect(c.total).toBe(240);
  });
});
