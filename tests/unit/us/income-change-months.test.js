// Income changes by month (US, Months PR 2): month-weighted base pay, the unemployment start month and spill, and the readers
// that stay yearly (the IRMAA work-stoppage test, the wage stream's coverage bit).
import { describe, it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 48;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const row = (o) => ({ name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 50, endAge: 120, ...o });
const helpers = async () => (await world()).load('shared/core/income/income-changes.js');

describe('income changes by month', () => {
  it('a tie of start ages goes to the later start month', async () => {
    const h = await helpers();
    const plain = row({ amount: 1 }),
      june = row({ amount: 2, startMonth: 6 });
    c.expect(h.activeIncomeChange({ incomeChanges: [plain, june] }, 'A', 51)).toBe(june);
    c.expect(h.activeIncomeChange({ incomeChanges: [june, plain] }, 'A', 51)).toBe(june);
  });

  it('base pay is weighted by the months of each pay', async () => {
    const h = await helpers();
    const inputs = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ amount: 60000, startAge: 41, startMonth: 4 })] };
    c.expect(h.basePayAt(inputs, 'A', 41)).toBe(75000);
    c.expect(h.basePayMonths(inputs, 'A', 41, 7)).toBe(30000);
    c.expect(h.basePayAt(inputs, 'A', 42)).toBe(60000);
    c.expect(h.basePayAt(inputs, 'A', 40)).toBe(120000);
    c.expect(h.basePayWhole(inputs, 'A', 41)).toBe(60000);
    c.expect(h.incomeChangeBoundary(inputs, 'A', 41)).toBe(true);
    c.expect(h.incomeChangeBoundary(inputs, 'A', 42)).toBe(false);
    c.expect(h.incomeChangeBoundary(inputs, 'B', 41)).toBe(false);
    c.expect(h.activeIncomeChangeInMonth(inputs, 'A', 41, 3)).toBe(null);
    c.expect(h.activeIncomeChangeInMonth(inputs, 'A', 41, 4)).toBe(inputs.incomeChanges[0]);
  });

  it('a change ending in a month', async () => {
    const h = await helpers();
    const inputs = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ amount: 60000, startAge: 41, startMonth: 4, endAge: 41, endMonth: 9 })] };
    c.expect(h.basePayAt(inputs, 'A', 41)).toBe(90000);
    c.expect(h.basePayAt(inputs, 'A', 42)).toBe(120000);
  });

  it('a same-year change ending before it starts has no effect', async () => {
    const h = await helpers();
    const inputs = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ amount: 0, startAge: 41, startMonth: 9, endAge: 41, endMonth: 4 })] };
    c.expect(h.activeIncomeChange(inputs, 'A', 41)).toBe(null);
    c.expect(h.basePayAt(inputs, 'A', 41)).toBe(120000);
  });

  it('a single-person plan reads every row as A', async () => {
    const h = await helpers();
    const inputs = { singlePerson: true, incomeA: 120000, incomeB: 0, incomeChanges: [row({ owner: 'B', amount: 60000, startAge: 41, startMonth: 4 })] };
    c.expect(h.incomeChangeBoundary(inputs, 'A', 41)).toBe(true);
    c.expect(h.basePayAt(inputs, 'A', 41)).toBe(75000);
  });
});

describe('unemployment by month', () => {
  it('the start month and the spill', async () => {
    const h = await helpers();
    const at = (o, age, m) => h.unemploymentBenefitAt({ incomeA: 120000, incomeB: 0, incomeChanges: [row({ unemployed: true, weeks: 52, benefitWeekly: 1024, startAge: 41, ...o })] }, 'A', age, m);
    c.expect(at({ startMonth: 4 }, 41)).toBe(39936);
    c.expect(at({ startMonth: 4 }, 42)).toBe(13312);
    c.expect(at({ startMonth: 4 }, 41, 7)).toBe(26624);
    c.expect(at({ startMonth: 7 }, 41)).toBe(26624);
    c.expect(at({ startMonth: 7 }, 42, 4)).toBe(13312);
    c.expect(at({ startMonth: 7 }, 42, 0)).toBe(26624);
    c.expect(at({ startMonth: 4 }, 43)).toBe(0);
    c.expect(at({ startMonth: 4 }, 40)).toBe(0);
  });

  it('the weeks are capped at the row\'s own months', async () => {
    const h = await helpers();
    // March through May (3 months): 52/12 x 3 = 13 weeks of the 26, all paid in the start year, nothing spilled.
    const inputs = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ unemployed: true, weeks: 26, benefitWeekly: 1000, startAge: 51, startMonth: 3, endAge: 51, endMonth: 5 })] };
    c.expect(h.unemploymentBenefitAt(inputs, 'A', 51)).toBe(13000);
    c.expect(h.unemploymentBenefitAt(inputs, 'A', 52)).toBe(0);
    // A plan start in June: the 13 weeks all fall before it.
    c.expect(h.unemploymentBenefitAt(inputs, 'A', 51, 6)).toBe(0);
    // A row spanning a year end: July through February (8 months, 34.67 weeks of the 52): July to December (26 weeks) in the start year, the rest spills.
    const span = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ unemployed: true, weeks: 52, benefitWeekly: 1000, startAge: 51, startMonth: 7, endAge: 52, endMonth: 2 })] };
    c.expect(h.unemploymentBenefitAt(span, 'A', 51)).toBe(26000);
    // July through March (9 months): 52/12 x 9 = 39 weeks; 26 in the start year, 13 spill (uncapped, the spill would be 26).
    const span9 = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ unemployed: true, weeks: 52, benefitWeekly: 1000, startAge: 51, startMonth: 7, endAge: 52, endMonth: 3 })] };
    c.expect(h.unemploymentBenefitAt(span9, 'A', 51)).toBe(26000);
    c.expect(h.unemploymentBenefitAt(span9, 'A', 52)).toBe(13000);
  });

  it('without months: today\'s values', async () => {
    const h = await helpers();
    const inputs = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ unemployed: true, weeks: 52, benefitWeekly: 1024, startAge: 41 })] };
    c.expect(h.unemploymentBenefitAt(inputs, 'A', 41)).toBe(53248);
    c.expect(h.unemploymentBenefitAt(inputs, 'A', 42)).toBe(0);
    // A same-age job row listed first wins the tie and the benefit pays none (today's rule).
    const tie = { incomeA: 120000, incomeB: 0, incomeChanges: [row({ amount: 1, startAge: 41 }), inputs.incomeChanges[0]] };
    c.expect(h.unemploymentBenefitAt(tie, 'A', 41)).toBe(0);
  });

  it('a benefit then a job in the same year', async () => {
    const h = await helpers();
    const inputs = {
      incomeA: 120000,
      incomeB: 0,
      incomeChanges: [row({ unemployed: true, weeks: 26, benefitWeekly: 1024, startAge: 41, startMonth: 4 }), row({ amount: 60000, startAge: 41, startMonth: 9 })],
    };
    c.expect(h.unemploymentBenefitAt(inputs, 'A', 41)).toBe(26624);
    c.expect(h.unemploymentBenefitAt(inputs, 'A', 42)).toBe(0);
    c.expect(h.basePayAt(inputs, 'A', 41)).toBe(50000);
  });
});

describe('the readers that stay yearly', () => {
  it('IRMAA: the work-stoppage test reads the whole-year pay', async () => {
    const h = await helpers();
    const unemp = row({ unemployed: true, startAge: 41, startMonth: 4 });
    const inputs = { incomeA: 120000, incomeB: 0, retireAgeA: 42, incomeChanges: [unemp] };
    c.expect(h.basePayWhole(inputs, 'A', 41)).toBe(0);
    c.expect(h.basePayAt(inputs, 'A', 41)).toBe(30000);

    // The same at ages where the event could be kept (65 or over by E+1): last working year 63.
    const w = await world();
    const { irmaaAppealTable } = await w.load('us/core/healthcare/irmaa.js');
    const S = { singlePerson: true, ageA: 60, retireAgeA: 64, lifeExpectancyA: 90, incomeA: 120000, incomeSources: [] };
    const args = { singlePerson: true, retireAgeA: 64, retireAgeB: 0, deathYear: Infinity, deceasedIsA: false, deceasedIsB: false, projectionYears: 30 };
    const table = async (patch) => {
      await w.setState({ ...S, ...patch });
      return irmaaAppealTable(await w.ctx(), args);
    };
    c.expect((await table({})).eventA[4]).toBe(2);
    c.expect(await table({ incomeChanges: [row({ unemployed: true, startAge: 63, startMonth: 4 })] })).toBe(null);
    c.expect(await table({ incomeChanges: [row({ unemployed: true, startAge: 63 })] })).toBe(null);
    // A stream event: a wage stream ending at 63 (E = 4); a same-year one ending before it starts has none.
    const wages = { kind: 'wages', owner: 'A', amount: 50000, startAge: 63, endAge: 63 };
    c.expect((await table({ incomeA: 0, incomeSources: [wages] })).eventA[4]).toBe(1);
    c.expect(await table({ incomeA: 0, incomeSources: [{ ...wages, startMonth: 9, endMonth: 4 }] })).toBe(null);
  });

  it('streamCoverBits: a same-year wage row ending before it starts covers nobody', async () => {
    const w = await world();
    const { streamCoverBits } = await w.load('shared/core/income/streams-and-lumps.js');
    const yc = { ageA: 41, ageB: null, deadA: false, deadB: false, single: true };
    const s = { kind: 'wages', owner: 'A', healthPremium: 500, startAge: 41, endAge: 41 };
    c.expect(streamCoverBits([s], yc)).toBe(1);
    c.expect(streamCoverBits([{ ...s, startMonth: 9, endMonth: 4 }], yc)).toBe(0);
    c.expect(streamCoverBits([{ ...s, startMonth: 4, endMonth: 9 }], yc)).toBe(1);
  });
});
