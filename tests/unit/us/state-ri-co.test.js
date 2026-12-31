// Rhode Island and Colorado at high incomes: the deductions they take back.
//
// Rhode Island (Advisories 2025-22 and 2026-24, arithmetic of the 2025 worksheets): the standard deduction and every exemption lose a fifth for each
// $7,450 (2027: $7,700), or part of it, of Rhode Island income over $261,000 ($269,550). Colorado (Individual Income Tax Guide, December 2026): with
// federal income over $300,000 at most $1,000 of the federal deduction, $2,000 joint, from 2026, not indexed.
//
// The real rows, worked by hand. RI 2026: 3.75% to 82,050, 4.75% to 186,450, 5.99% above, so 8,035.875 + 5.99% over 186,450; 11,200 / 22,400 / 16,800
// and 5,250 a person. RI 2027: 8,299.125 + 5.99% over 192,550; 11,550 and 5,400. CO 2026: 4.4%, federal deduction 16,100 / 32,200, 2,050 more at 65.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { withRuleRow } from '../helpers/rules.js';

const NEW_COUNT = 31;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const near = (a, b, label) => {
  c.tick();
  expect.soft(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};

// (sources, filing, yearIndex) => the state's tax in a plan that starts in `startYear`.
async function state(code, { startYear = 2026, inflation = 0 } = {}) {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  await w.setState({ stateTax: code, inflation });
  w.setTaxYear(startYear);
  const now = await w.ctxBuilder();
  return (sources, filing = 'single', yearIndex = 0) =>
    stateIncomeTax(now(), Object.assign({ wages: 0, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [50] }, sources), filing, yearIndex);
}
const kid = { age: 10, qualifyingChild: true };

it('Rhode Island 2026: a fifth less for each $7,450, or part of it, over $261,000', async () => {
  const tax = await state('ri');
  near(tax({ wages: 261000 }), 11516.065, 'at the start: whole, taxable 244,550');
  near(tax({ wages: 261001 }), 11713.1959, 'a dollar over: 80% of 16,450, taxable 247,841');
  near(tax({ wages: 268450 }), 12159.391, 'one whole step: still 80%');
  near(tax({ wages: 268451 }), 12356.5219, 'into the second: 60%, taxable 258,581');
  near(tax({ wages: 290800 }), 14089.369, 'the end of the range: 20%, taxable 287,510');
  near(tax({ wages: 290801 }), 14286.4999, 'over it: nothing left');
});

it('Rhode Island 2026: the same range for every filing status, and the dependents’ exemptions shrink too', async () => {
  const tax = await state('ri');
  near(tax({ wages: 270000, ages: [50, 50] }, 'mfj'), 11858.094, 'joint: 60% of 32,900, taxable 250,260');
  near(tax({ wages: 270000 }, 'hoh'), 12248.043, 'head of household: 60% of 22,050, taxable 256,770');
  near(tax({ wages: 270000, ages: [50, 50], dependents: [kid, kid] }, 'mfj'), 11480.724, 'joint, two children: 60% of 43,400, taxable 243,960');
});

it('Rhode Island: the test reads the state’s own income, after its subtractions', async () => {
  // In the real row the subtractions end long before $261,000, so a copy of it without their income limit.
  const w = await world();
  const { STATE_RULES } = await w.load('us/core/tax/state-rules.js');
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  const row = structuredClone(STATE_RULES.ri);
  row.base.socialSecurity.tiers[0].agiLimit = null;
  const st = await w.setState({ inflation: 0 });
  w.setTaxYear(2026);
  st.stateTax = 'zz';
  const ctx = await w.ctx();
  const s = { wages: 255000, pension: 0, retirement: 0, gains: 0, taxableSS: 20000, taxableSSA: 20000, ssBenefits: 24000, ssBenefitsA: 24000, ages: [70] };
  withRuleRow(STATE_RULES, 'zz', row, () => {
    near(stateIncomeTax(ctx, s, 'single', 0), 11156.665, 'federal income 275,000, state income 255,000: whole, taxable 238,550');
  });
});

it('Rhode Island from 2027: $7,700 over $269,550, rising with prices', async () => {
  // A world at a time: a newer one makes the older one stale.
  let tax;
  for (const [options, y, plan] of [[{ startYear: 2027 }, 0, 'a plan from 2027'], [{ inflation: 3 }, 1, 'a plan from 2026']]) {
    tax = await state('ri', options);
    near(tax({ wages: 269550 }, 'single', y), 11896.12, plan + ': at the start, taxable 252,600');
    near(tax({ wages: 277251 }, 'single', y), 12763.5319, plan + ': 60% of 16,950, taxable 267,081');
    near(tax({ wages: 300350 }, 'single', y), 14553.284, plan + ': 20%, taxable 296,960');
    near(tax({ wages: 300351 }, 'single', y), 14756.4049, plan + ': nothing left');
  }
  // Just inside the first step: a width that did not rise with prices would leave 60%.
  near(tax({ wages: 277249 * 1.03 }, 'single', 2), 12937.1616, '2028: the step is wider too, 80% left');
  near(tax({ wages: 277251 * 1.03 }, 'single', 2), 13146.4379, '2028: every amount 3% up');
});

it('Colorado 2026: at most $1,000 of the federal deduction, $2,000 joint, with federal income over $300,000', async () => {
  const tax = await state('co');
  near(tax({ wages: 300000 }), 12491.6, 'at $300,000: the whole 16,100');
  near(tax({ wages: 300001 }), 13156.044, 'a dollar over: 1,000');
  near(tax({ wages: 300000, ages: [50, 50] }, 'mfj'), 11783.2, 'joint, at $300,000: 32,200');
  near(tax({ wages: 300001, ages: [50, 50] }, 'mfj'), 13112.044, 'joint, over: 2,000');
  near(tax({ wages: 300001 }, 'hoh'), 13156.044, 'head of household: a single filer');
  near(tax({ wages: 300000, ages: [70] }), 12401.4, 'at 70: 18,150');
  near(tax({ wages: 300001, ages: [70] }), 13156.044, 'at 70, over: the amount at 65 goes too');
  near(tax({ wages: 200000, gains: 100001 }), 13156.044, 'gains count toward the $300,000');
  // Federal income 310,000, though 24,000 of the pension is free: 286,000 - 1,000.
  near(tax({ pension: 310000, pensionA: 310000, ages: [66] }), 12540, 'the pension the state leaves out counts too');
});

it('Colorado later: the same limit under the brackets of 2027, and no rise with prices', async () => {
  const t27 = await state('co', { startYear: 2027 });
  near(t27({ wages: 400000 }), 17231, '2027: 399,000 on the new brackets, 4,075 + 4.4% over 100,000');
  const t26 = await state('co', { inflation: 3 });
  near(t26({ wages: 300001 }, 'single', 2), 12831.044, '2028: still $300,000 and $1,000');
});
