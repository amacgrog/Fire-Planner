// The outside check of Canadian income tax and payroll contributions: the worked examples the Canada Revenue Agency prints in its 2026
// payroll guides (T4032, January 2026, Section A, "Step-by-step calculation of tax deductions"; the Ontario, Alberta and Nova Scotia
// guides, t4032-on-1-26e.pdf, t4032-ab-1-26e.pdf and t4032-ns-1-26e.pdf on canada.ca, read 2026-12-26). Every figure below is copied from the guide.
// British Columbia is left out: its January guide uses 5.06% on the first bracket, and the province's rate for 2026 is 5.6%.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(21);
});
const near = (actual, expected, tol, label) => {
  c.tick();
  expect.soft(Math.abs(actual - expected) <= tol, `${label}: the guide says ${expected}, the planner ${actual}`).toBe(true);
};

// $1,300 a week with $80 to an RRSP (line 6 taxable 62,798.84); $1,600 a week (79,872.00). CPP and EI credit amounts, and each province's own
// total. Ontario's includes its health premium (600 and 750).
const EXAMPLES = [
  { taxable: 62798.84, cpp: 3173.04, ei: 1101.88, federal: 5957.85, on: 3264.26, ab: 2892.37, ns: 6067.98 },
  { taxable: 79872, cpp: 3519.45, ei: 1123.07, federal: 9406.39, on: 4957.9, ns: 8881.76 },
];

it("income tax matches the guide's yearly totals ", async () => {
  const w = await world();
  const { personTaxCA } = await w.load('canada/core/tax/tax.js');
  const { PROV_TAX } = await w.load('canada/core/tax/rules.js');
  for (const province of ['on', 'ab', 'ns']) {
    await w.setState({ province });
    const ctx = await w.ctx();
    for (const e of EXAMPLES) {
      if (e[province] === undefined) continue;
      const total = personTaxCA(ctx, e.taxable, 0, 0, 0, 40, 0, null, 0, 0, -1, 0, 0, e.cpp + e.ei + 1501, e.cpp + e.ei),
        federal = PROV_TAX.fed;
      // The guide rounds each line to the cent, and Ontario's and Nova Scotia's constants to the dollar.
      near(federal, e.federal, 0.02, `${province} ${e.taxable} federal`);
      near(total - federal, e[province], province === 'ab' ? 0.02 : 0.5, `${province} ${e.taxable} provincial`);
    }
  }
});

it("Alberta's second example, with the supplemental credit", async () => {
  const w = await world();
  const { personTaxCA } = await w.load('canada/core/tax/tax.js');
  const { PROV_TAX } = await w.load('canada/core/tax/rules.js');
  await w.setState({ province: 'ab' });
  const e = EXAMPLES[1];
  // The employee claims 60,000 of provincial amounts: 37,231 above the 22,769 basic amount. Credits over 61,200 are worth 10%.
  const total = personTaxCA(await w.ctx(), e.taxable, 0, 0, 0, 40, 0, null, 0, 0, -1, 0, 0, e.cpp + e.ei + 1501, e.cpp + e.ei + 37231);
  near(PROV_TAX.fed, e.federal, 0.02, 'federal');
  near(total - PROV_TAX.fed, 1522.95, 0.02, 'provincial');
});

it('the contributions match', async () => {
  const w = await world();
  const { payrollItems } = await w.load('canada/core/tax/tax.js');
  await w.setState({ province: 'on' });
  const ctx = await w.ctx();
  // A week's 73.35 and 21.19 over 52 weeks: the guide rounds each week, so a year can differ by 26 cents a line. The first example's
  // additional contribution is 12.33 a week.
  const low = { ...payrollItems(ctx, 1300 * 52, 0, 40) };
  near(low.cash, (73.35 + 21.19) * 52, 0.52, 'CPP and EI on 67,600');
  near(low.deduction, 12.33 * 52, 0.26, 'the additional CPP on 67,600');
  near(low.provCredit, 3173.04 + 1101.88, 0.52, 'the credit amounts on 67,600');
  // At the maximum: 4,230.45 of CPP (3,519.45 of it a credit) and 1,123.07 of EI; the second ceiling, 85,000, adds 416.
  const top = { ...payrollItems(ctx, 90000, 0, 40) };
  near(top.cash, 4230.45 + 1123.07 + 416, 0.01, 'the maximum contributions');
  near(top.provCredit, 3519.45 + 1123.07, 0.01, 'the maximum credit amounts');
  near(top.fedCredit, 3519.45 + 1123.07 + 1501, 0.01, 'the federal credit amounts');
});

it("each bracket table gives the guide's constants", async () => {
  // Tax before credits is rate x income less the constant (charts 1 and 2 of each guide).
  const w = await world();
  const { federalTaxCA } = await w.load('canada/core/tax/tax.js');
  await w.setState({ province: 'on' });
  const ctx = await w.ctx();
  const CHART = [[117045, 0.205, 3804], [181440, 0.26, 10241], [258482, 0.29, 15685]];
  for (const [income, rate, k] of CHART) {
    const bpa = income <= 181440 ? 16452 : 14829;
    near(federalTaxCA(ctx, income, 0), income * rate - k - 0.14 * bpa, 0.6, `federal at ${income}`);
  }
});
