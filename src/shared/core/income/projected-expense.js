// makeProjectedExpense: builds the per-year household expense reader

import { baseSpendingNominal, itemGrowthFactor } from './spending-and-loans.js';
import { medicalGrowth } from '../projection/year-factors.js';
import { medicalCareAt } from './medical-care.js';
import { assetCarry } from './other-assets.js';
import { retireePremium } from '#country/core/seam-retireePremium';
import { housingForYear } from '#country/core/seam-housingForYear';

  // Projected total living expense for a future year in nominal dollars at the plan's
  // assumed inflation: spending + healthcare + LTC + medical care (US) + shelter + recurring extra expenses
  // + the Loans list's scheduled payments. Sizes the bond ladder and bridge build and
  // feeds the FI / FIRE tiles. It counts the loans' payments (a recurring cost the
  // reserve must cover) and leaves out a future home's purchase cash (a one-off the
  // kept reserve's reserveSpend also leaves out; the buy-year mortgage payment stays).
  // Months PR 1: year 0 is always a whole year here (a stub year 0's FI number equals the no-month run's): the housing reads
  // the whole-year switch (housingForYear's seventh argument) and the loans their fullYear0.
  export function makeProjectedExpense(ctx, { infl, wageGrowth, schedule, futureBuy, loans, homes = null, singlePerson, retireAgeA, retireAgeB }) {
    const buyNoCash = futureBuy === null ? null : { ...futureBuy, purchaseCash: 0 };
    // PR 7: the other assets' carrying costs (US; Canada's inputs have no list), never a purchase or a payoff
    const assets = Array.isArray(ctx.inputs.otherAssets) && ctx.inputs.otherAssets.length > 0 ? ctx.inputs.otherAssets : null;
    return (year) => {
      const factor = Math.pow(1 + infl, year);
      // The 6th argument differs: US (share = 1), Canada (fhsa = 0); undefined is the default of both. The 7th is fullYear in both.
      const shelter = housingForYear(ctx, year, factor, schedule, buyNoCash, undefined, true, undefined, homes).housing;
      const ageA = ctx.inputs.ageA + year,
        ageB = ctx.inputs.ageB + year;
      const healthcare = singlePerson
        ? (ageA >= retireAgeA ? retireePremium(ctx, ageA, year, true) : 0) * factor * medicalGrowth(ctx, year)
        : (ageA >= retireAgeA ? retireePremium(ctx, ageA, year, false) : 0) * factor * medicalGrowth(ctx, year) +
          (ageB >= retireAgeB ? retireePremium(ctx, ageB, year, false) : 0) * factor * medicalGrowth(ctx, year);
      const ltc = ctx.inputs.ltcEnabled
        ? (ageA >= ctx.inputs.ltcAgeA ? ctx.inputs.ltcYearlyA : 0) * factor * medicalGrowth(ctx, year) +
          (!singlePerson && ageB >= ctx.inputs.ltcAgeB ? ctx.inputs.ltcYearlyB : 0) * factor * medicalGrowth(ctx, year)
        : 0;
      const extraRecurring = ctx.inputs.extraExpenses
        .filter((e) => ageA >= e.startAge && ageA <= e.endAge)
        .reduce(
          (sum, e) => sum + e.amount * itemGrowthFactor(e, year, 'expense', factor, Math.pow(1 + wageGrowth, year)),
          0,
        );
      const beforeCare = baseSpendingNominal(ctx, ageA, year, factor, factor) + healthcare + ltc + shelter + extraRecurring + loans.reduce((sum, l) => sum + ((year === 0 ? l.fullYear0 : l.payments[year]) || 0), 0);
      // Medical care the household pays itself, appended only when there is some (US; Canada's inputs have none).
      const care = medicalCareAt(ctx.inputs, ageA);
      const total = care > 0 ? beforeCare + care * factor * medicalGrowth(ctx, year) : beforeCare;
      if (assets === null) return total;
      let withCarry = total;
      // Months PR 3: `from` stays 1, the whole year (year 0 is a whole year here), with the raw buy month
      for (let i = 0; i < assets.length; i++) withCarry += assetCarry(assets[i], ctx.inputs.ageA, year, factor);
      return withCarry;
    };
  }
