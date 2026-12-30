// The housing goal (houseVariants, houseAnswerText): what a plan is compared with, only amounts somebody entered, and every sentence. The
// painted answer, its links and the rent box: test_guidance_answers.js and test_fresh_budget.js.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 59;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const HOME = { homeValue: 400000, propertyTax: 5000, homeInsurance: 1800, maintenance: 4000 };
const HOME_KEYS = Object.keys(HOME);

async function house() {
  const w = await world();
  const { houseVariants } = await w.load('shared/core/inputs/house-comparison.js');
  const { defaults } = await w.load(`${w.country}/core/inputs/defaults.js`);
  const { freshPlan } = await w.load('shared/core/inputs/fresh-plan.js');
  const { answerKeys, allOpenKeys } = await w.load('shared/core/inputs/setup-record.js');
  // A new plan with everything answered but `open`.
  const fresh = (values, open) => {
    const s = Object.assign(freshPlan(), values);
    answerKeys(s, allOpenKeys().filter((k) => !open.includes(k)));
    return s;
  };
  const old = (values) => Object.assign(structuredClone(defaults), values);
  const keys = (s) => { const r = houseVariants(s); return [r.variants.map((v) => v.key), r.missing]; };
  return { w, houseVariants, fresh, old, keys };
}

it('a renter: buying is compared once the home and its costs are entered', async () => {
  const { fresh, keys, houseVariants } = await house();
  const renter = { singlePerson: true, ageA: 35, tenure: 'rent', rent: 1500, buyAge: 50 };
  c.expect(keys(fresh(renter, HOME_KEYS))).toStrictEqual([[], 'buy']);
  c.expect(keys(fresh({ ...renter, ...HOME }, []))).toStrictEqual([['buy'], null]);
  // any one of the four still open
  for (const key of HOME_KEYS) c.expect(keys(fresh({ ...renter, ...HOME }, [key]))).toStrictEqual([[], 'buy']);
  // no property tax is an answer; a home worth nothing is not one
  c.expect(keys(fresh({ ...renter, ...HOME, propertyTax: 0 }, []))).toStrictEqual([['buy'], null]);
  c.expect(keys(fresh({ ...renter, ...HOME, homeValue: 0 }, []))).toStrictEqual([[], 'buy']);
  // the rate is assumed for a later home, so an open one does not stop it
  c.expect(keys(fresh({ ...renter, ...HOME }, ['mortgageRate']))).toStrictEqual([['buy'], null]);
  // it really buys the home, never by just owning one; an age already past is now
  const at = (values) => houseVariants(fresh({ ...renter, ...HOME, ...values }, [])).variants[0].patch;
  c.expect(at({})).toStrictEqual({ tenure: 'rentThenBuy', buyAge: 50 });
  c.expect(at({ ageA: 58 })).toStrictEqual({ tenure: 'rentThenBuy', buyAge: 58 });
});

it('an owner: renting is compared once a rent is entered, and is a sale', async () => {
  const { fresh, keys, houseVariants } = await house();
  const owner = { singlePerson: true, tenure: 'own', ...HOME, mortgagePrincipal: 300000, mortgage: 250000, extraPrincipal: 0, taxable: 100000, basisRatio: 50 };
  c.expect(keys(fresh(owner, ['rent']))).toStrictEqual([['payoff'], 'rent']);
  c.expect(keys(fresh({ ...owner, rent: 0 }, []))).toStrictEqual([['payoff'], 'rent']);
  c.expect(keys(fresh({ ...owner, mortgage: 0 }, ['rent']))).toStrictEqual([[], 'rent']);
  const of = (values) => houseVariants(fresh({ ...owner, rent: 2000, ...values }, []));
  // 400,000 less 250,000 joins 100,000 of which half is basis: 200,000 of 250,000
  c.expect(of({})).toStrictEqual({ variants: [{ key: 'rent', patch: { tenure: 'rent', taxable: 250000, basisRatio: 80 } }, { key: 'payoff', patch: { extraPrincipal: 500 } }], missing: null });
  c.expect(of({ extraPrincipal: 300 }).variants[1]).toStrictEqual({ key: 'payoff', patch: { extraPrincipal: 0 } });
  // owing more than it is worth: nothing left, and nothing to pay; no savings before it: all of it basis
  c.expect(of({ mortgage: 450000, mortgagePrincipal: 460000 }).variants[0].patch).toStrictEqual({ tenure: 'rent', taxable: 100000, basisRatio: 50 });
  c.expect(of({ mortgage: 400000, mortgagePrincipal: 400000, taxable: 0 }).variants[0].patch).toStrictEqual({ tenure: 'rent', taxable: 0, basisRatio: 50 });
  c.expect(of({ taxable: 0 }).variants[0].patch).toStrictEqual({ tenure: 'rent', taxable: 150000, basisRatio: 100 });
});

it('rent then buy compares with renting throughout, which it has already', async () => {
  const { fresh, houseVariants } = await house();
  c.expect(houseVariants(fresh({ singlePerson: true, tenure: 'rentThenBuy', rent: 1500, ...HOME }, []))).toStrictEqual({ variants: [{ key: 'rent', patch: { tenure: 'rent' } }], missing: null });
});

it("a plan from before the setup record: the old example's value is not an entry until changed or confirmed", async () => {
  const { old, keys } = await house();
  c.expect(keys(old({ tenure: 'own' }))).toStrictEqual([['payoff'], 'rentExample']);
  c.expect(keys(old({ tenure: 'own', rent: 0 }))).toStrictEqual([['payoff'], 'rent']);
  c.expect(keys(old({ tenure: 'own', rent: 2600 }))).toStrictEqual([['rent', 'payoff'], null]);
  c.expect(keys(old({ tenure: 'own', dismissedEstimates: ['rent'] }))).toStrictEqual([['rent', 'payoff'], null]);
  c.expect(keys(old({ tenure: 'rent' }))).toStrictEqual([[], 'buyExample']);
  // the age is part of it
  c.expect(keys(old({ tenure: 'rent', ...HOME }))).toStrictEqual([[], 'buyExample']);
  c.expect(keys(old({ tenure: 'rent', ...HOME, buyAge: 44 }))).toStrictEqual([['buy'], null]);
  c.expect(keys(old({ tenure: 'rent', ...HOME, dismissedEstimates: ['buyAge'] }))).toStrictEqual([['buy'], null]);
});

it('the engine: a purchase the savings do not cover, and one after the plan ends', async () => {
  const { w } = await house();
  const { purchaseProblem } = await w.load('shared/core/inputs/house-comparison.js');
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const of = async (values) => {
    const s = await w.setState({ singlePerson: true, ageA: 35, retireAgeA: 60, lifeExpectancyA: 90, incomeA: 95000, spending: 34000, tenure: 'rentThenBuy', rent: 2300, buyAge: 36, buyDownPct: 20, buyCash: false,
      taxable: 0, cash: 20000, ...(w.country === 'us' ? { stateTax: 'tx', trad401kA: 0, tradIraA: 0, roth401kA: 0, rothIraA: 0 } : { province: 'on', rrspA: 0, tfsaA: 0 }), ...HOME, ...values });
    return purchaseProblem(simulateWith(await w.ctx()).rows, s);
  };
  // 20% of 400,000 is 80,000 before closing costs
  c.expect(await of({})).toBe('short');
  c.expect(await of({ cash: 300000 })).toBe(null);
  c.expect(await of({ cash: 300000, buyCash: true })).toBe('short');
  // at the age now, or one already past
  c.expect([await of({ buyAge: 35 }), await of({ buyAge: 30, cash: 300000 })]).toStrictEqual(['short', null]);
  c.expect(await of({ buyAge: 99, cash: 300000 })).toBe('never');
});

it('the engine: a mortgage left from an earlier "Own" is not part of buying', async () => {
  const { w, houseVariants } = await house();
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const end = async (mortgage) => {
    const s = await w.setState({ singlePerson: true, ageA: 35, retireAgeA: 60, incomeA: 90000, spending: 30000, tenure: 'rent', rent: 1500, taxable: 200000, buyAge: 40, mortgagePrincipal: 300000, mortgage, ...HOME });
    await w.setState({ ...s, ...houseVariants(s).variants[0].patch });
    return simulateWith(await w.ctx()).rows.at(-1).investable;
  };
  const without = await end(0);
  c.expect(await end(250000)).toBe(without);
});

it('every sentence', async () => {
  const w = await world();
  const { houseAnswerText: t } = await w.load('shared/core/format/answer-text.js');
  const own = { tenure: 'own', extraPrincipal: 0, rent: 2000 };
  const LITTLE = 'makes little difference (under $500 a year).';
  c.expect(t(own, [{ key: 'rent', delta: 3000 }])).toBe('Selling the home and renting at $2,000 a month would leave about $3K a year more room than owning, before selling costs and tax.');
  c.expect(t(own, [{ key: 'rent', delta: -3200 }])).toBe('Owning leaves about $3K a year more room than selling the home and renting at $2,000 a month, before selling costs and tax.');
  c.expect(t(own, [{ key: 'rent', delta: 400 }])).toBe(`Owning, or selling the home and renting at $2,000 a month, ${LITTLE}`);
  c.expect(t(own, [{ key: 'payoff', delta: 1500 }])).toBe('Paying an extra $500 a month on the mortgage would add about $1.5K a year of room.');
  c.expect(t(own, [{ key: 'payoff', delta: -1500 }])).toBe('Paying an extra $500 a month on the mortgage would cost about $1.5K a year of room.');
  c.expect(t(own, [{ key: 'payoff', delta: 200 }])).toBe(`An extra mortgage payment ${LITTLE}`);
  const extra = { ...own, extraPrincipal: 300 };
  c.expect(t(extra, [{ key: 'payoff', delta: 1500 }])).toBe('Your extra $300 a month on the mortgage costs about $1.5K a year of room against investing it.');
  c.expect(t(extra, [{ key: 'payoff', delta: -1500 }])).toBe('Your extra $300 a month on the mortgage adds about $1.5K a year of room against investing it.');
  const RENT = 'To compare with renting, enter what you would pay in rent.',
    BUY = "To compare with buying, choose Rent → Buy in Housing and enter the home's price and costs. That changes your plan; Undo brings it back.";
  c.expect(t(own, [], 'rent')).toBe(RENT);
  c.expect(t(own, [{ key: 'payoff', delta: 1500 }], 'rent')).toBe(`Paying an extra $500 a month on the mortgage would add about $1.5K a year of room. ${RENT}`);
  const rent = { tenure: 'rent', homeValue: 400000, buyAge: 50, ageA: 35, buyCash: false, buyDownPct: 20, mortgageRate: 5.5 };
  c.expect(t(rent, [], 'buy')).toBe(BUY);
  c.expect(t(rent, [{ key: 'buy', delta: 2000 }])).toBe('Buying the $400K home at 50, with 20% down and a 5.5% loan, would leave about $2K a year more room than renting.');
  c.expect(t(rent, [{ key: 'buy', delta: -2000 }])).toBe('Renting leaves about $2K a year more room than buying the $400K home at 50, with 20% down and a 5.5% loan.');
  c.expect(t(rent, [{ key: 'buy', delta: 100 }])).toBe(`Buying the $400K home at 50, with 20% down and a 5.5% loan, or renting ${LITTLE}`);
  c.expect(t({ ...rent, ageA: 58, buyCash: true }, [{ key: 'buy', delta: -2000 }])).toBe('Renting leaves about $2K a year more room than buying the $400K home now, in cash.');
  c.expect(t({ ...rent, buyDownPct: 100 }, [{ key: 'buy', delta: 2000 }])).toBe('Buying the $400K home at 50, in cash, would leave about $2K a year more room than renting.');
  c.expect(t({ ...rent, buyExtraPrincipal: 300 }, [{ key: 'buy', delta: 2000 }])).toBe('Buying the $400K home at 50, with 20% down, a 5.5% loan and $300 a month extra on it, would leave about $2K a year more room than renting.');
  c.expect(t(rent, [{ key: 'buy', problem: 'short' }])).toBe("Your savings wouldn't cover the down payment and closing costs of the $400K home at 50, so buying can't be compared with renting.");
  c.expect(t({ ...rent, ageA: 58, buyCash: true }, [{ key: 'buy', problem: 'short' }])).toBe("Your savings wouldn't cover the price and closing costs of the $400K home now, so buying can't be compared with renting.");
  c.expect(t({ ...rent, buyAge: 99 }, [{ key: 'buy', problem: 'never' }])).toBe('The plan ends before you would buy the home at 99, so there is nothing to compare.');
  c.expect(t(own, [], 'rentExample')).toBe("To compare with renting, change the rent, which is still the old example's, or press ✓ beside it if it is right.");
  c.expect(t(rent, [], 'buyExample')).toBe('To compare with buying, choose Rent → Buy in Housing. Its home still has values from the old example: change them, or press ✓ beside those that are right. Undo brings your plan back.');
  const rtb = { ...rent, tenure: 'rentThenBuy' };
  c.expect(t(rtb, [{ key: 'rent', delta: 6000 }])).toBe('Renting throughout would leave about $6K a year more room than buying at 50.');
  c.expect(t(rtb, [{ key: 'rent', delta: -6000 }])).toBe('Buying at 50 leaves about $6K a year more room than renting throughout.');
  c.expect(t(rtb, [{ key: 'rent', delta: 0 }])).toBe(`Buying at 50 or renting throughout ${LITTLE}`);
});
