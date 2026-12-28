// Fresh start PR 2: for invented households in each country, answering only the setup gives the same verdict word as the plan with
// everything entered. The full plan also holds what the setup never asks (its own returns, a cost basis, a cash reserve, a paycheck
// premium, home cost growth), or the check would prove nothing.
import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const ONE = { singlePerson: true };
const OWN = { tenure: 'own', homeValue: 480000, mortgage: 210000, mortgagePrincipal: 320000, mortgageRate: 4.5, mortgageYears: 25, propertyTax: 5200, homeInsurance: 1900, maintenance: 4200 };
const EXTRA = { healthPremiumA: 40, basisRatio: 70, cashReserve: 20000, returnRate: 6.8, bondReturn: 3.8, incomeGrowth: 2.8, homeGrowth: 2.8, propertyTaxGrowth: 2.8 };
const HOUSEHOLDS = {
  'one person who rents': { ...ONE, ageA: 34, retireAgeA: 60, incomeA: 95000, spending: 34000, tenure: 'rent', rent: 1500, saved: 90000, share: 100 },
  'one person who saves too little': { ...ONE, ageA: 50, retireAgeA: 57, incomeA: 80000, spending: 55000, tenure: 'rent', rent: 1700, saved: 150000, share: 20 },
  'a couple with a mortgage': { ageA: 44, ageB: 42, retireAgeA: 60, retireAgeB: 60, incomeA: 120000, incomeB: 90000, spending: 62000, ...OWN, saved: 450000, share: 80 },
  'rent then buy': { ageA: 36, ageB: 35, retireAgeA: 61, retireAgeB: 61, incomeA: 110000, incomeB: 95000, spending: 56000, tenure: 'rentThenBuy', rent: 2100, buyAge: 41, homeValue: 450000, propertyTax: 5000, homeInsurance: 1700, maintenance: 4000, saved: 220000, share: 70 },
  'a couple already retired': { ageA: 67, ageB: 66, retireAgeA: 67, retireAgeB: 66, incomeA: 0, incomeB: 0, spending: 58000, ...OWN, mortgage: 0, saved: 1300000, share: 0 },
};

// The one that differs, kept as it is. Its margin is $4,400 a year on $34,000 of spending, just over the 10% that makes a plan Comfortable;
// its own pay growth (2.8% against the assumed 3%) alone brings that to $3,400.
const DIFFERS = { 'canada: one person who rents': ['comfortable', 'tight'] };

function valuesOf({ saved, share, ...h }, us) {
  const accounts = us
    ? { trad401kA: saved * 0.6, rothIraA: saved * 0.1, taxable: saved * 0.25, cash: saved * 0.05, k401PctA: share, k401PctB: share, iraPctA: 0, iraPctB: 0, stateTax: 'pa' }
    : { rrspA: saved * 0.6, tfsaA: saved * 0.1, taxable: saved * 0.25, cash: saved * 0.05, rrspPctA: share, rrspPctB: share, tfsaPctA: 0, tfsaPctB: 0, province: 'on' };
  const later = us
    ? { ssMonthlyA: 2400, ssStartAgeA: 67, ssMonthlyB: 1900, ssStartAgeB: 67, healthcare: h.singlePerson ? 16000 : 32000, medicareYearly: h.singlePerson ? 5000 : 10000 }
    : { cppMonthlyA: 1000, cppStartAgeA: 65, cppMonthlyB: 800, cppStartAgeB: 65, oasMonthlyA: 740, oasStartAgeA: 65, oasMonthlyB: 740, oasStartAgeB: 65, healthcare: 1500 };
  return { ...h, ...accounts, ...later };
}

describe('the setup alone gives the verdict of the full plan', () => {
  for (const [name, household] of Object.entries(HOUSEHOLDS))
    it(name, async () => {
      const w = await world();
      const us = w.country === 'us';
      const { defaults } = await w.load(`${w.country}/core/inputs/defaults.js`);
      const { SETUP_ITEMS } = await w.load(`${w.country}/core/inputs/setup-items.js`);
      const { freshPlan } = await w.load('shared/core/inputs/fresh-plan.js');
      const rec = await w.load('shared/core/inputs/setup-record.js');
      const { projectionVerdict } = await w.load('shared/core/analysis/projection-verdict.js');
      const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
      const values = valuesOf(household, us);
      const asked = new Set([...SETUP_ITEMS.flatMap((item) => item.keys), ...SETUP_ITEMS.map((item) => item.follow).filter(Boolean)]);
      const wordOf = async (plan) => {
        const base = await w.setState(plan);
        return projectionVerdict(base, stateContextFor()).word;
      };
      // Every key typed is one the setup asks, and none is misspelled.
      expect(Object.keys(values).filter((k) => !asked.has(k) || !(k in defaults))).toStrictEqual([]);
      expect(Object.keys(EXTRA).filter((k) => asked.has(k) || !(k in defaults))).toStrictEqual([]);
      const setupOnly = Object.assign(freshPlan(), values);
      rec.answerKeys(setupOnly, rec.allOpenKeys());
      const full = { ...freshPlan(), ...values, ...EXTRA };
      delete full.setupRecord;
      const words = [await wordOf(setupOnly), await wordOf(full)];
      expect(words).toStrictEqual(DIFFERS[`${w.country}: ${name}`] ?? [words[1], words[1]]);
    });
});
