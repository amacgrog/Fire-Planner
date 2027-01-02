// What the US marketplace charges one adult before any credit, by state and age, and the yearly premium before 65 a plan counts on

import { pct } from '../../../shared/core/format/numbers.js';
import { medicalGrowth } from '../../../shared/core/projection/year-factors.js';
import { stopsWorkingAge } from '../../../shared/core/projection/retirement-row.js';
import { stateCodeAt } from '../tax/resident-state.js';
import { figures } from '../tax/year-tables.js';

  // The shares of a 21-year-old's price a marketplace plan charges at 21 to 64 (index: age - 21; 64 stands for every older age too). CMS,
  // State Specific Age Curve Variations (May 31, 2017), read 2027-01-02. Alabama, Minnesota, Mississippi and Oregon differ from
  // the federal curve only under 21, and New Jersey's is for small groups. New York and Vermont do not price by age (CMS, Market
  // Rating Reforms): two adults pay twice one adult's price.
  const FEDERAL_CURVE = [
    1, 1, 1, 1, 1.004, 1.024, 1.048, 1.087, 1.119, 1.135, 1.159,
    1.183, 1.198, 1.214, 1.222, 1.23, 1.238, 1.246, 1.262, 1.278, 1.302, 1.325,
    1.357, 1.397, 1.444, 1.5, 1.563, 1.635, 1.706, 1.786, 1.865, 1.952, 2.04,
    2.135, 2.23, 2.333, 2.437, 2.548, 2.603, 2.714, 2.81, 2.873, 2.952, 3,
  ];
  const STATE_CURVES = {
    dc: [
      0.727, 0.727, 0.727, 0.727, 0.727, 0.727, 0.727, 0.744, 0.76, 0.779, 0.799,
      0.817, 0.836, 0.856, 0.876, 0.896, 0.916, 0.927, 0.938, 0.975, 1.013, 1.053,
      1.094, 1.137, 1.181, 1.227, 1.275, 1.325, 1.377, 1.431, 1.487, 1.545, 1.605,
      1.668, 1.733, 1.801, 1.871, 1.944, 2.02, 2.099, 2.181, 2.181, 2.181, 2.181,
    ],
    ma: [
      1.183, 1.183, 1.183, 1.183, 1.183, 1.183, 1.22, 1.25, 1.275, 1.287, 1.305,
      1.323, 1.334, 1.346, 1.352, 1.358, 1.363, 1.369, 1.381, 1.393, 1.41, 1.427,
      1.45, 1.478, 1.511, 1.55, 1.593, 1.641, 1.688, 1.741, 1.792, 1.847, 1.902,
      1.961, 2.019, 2.08, 2.142, 2.206, 2.28, 2.365, 2.365, 2.365, 2.365, 2.365,
    ],
    ut: [
      1, 1.05, 1.113, 1.191, 1.298, 1.363, 1.39, 1.39, 1.39, 1.39, 1.39,
      1.39, 1.39, 1.39, 1.39, 1.39, 1.404, 1.425, 1.45, 1.479, 1.516, 1.562,
      1.616, 1.681, 1.748, 1.818, 1.891, 1.966, 2.045, 2.127, 2.212, 2.3, 2.392,
      2.488, 2.588, 2.691, 2.799, 2.911, 3, 3, 3, 3, 3, 3,
    ],
    ny: null,
    vt: null,
  };
  const FIRST_AGE = 21,
    LAST_AGE = 64;
  // The price at `age` over the price at 40 in the state `code`.
  export function ageFactor(code, age) {
    const own = STATE_CURVES[code];
    if (own === null) return 1;
    const curve = own === undefined ? FEDERAL_CURVE : own;
    return curve[Math.min(LAST_AGE, Math.max(FIRST_AGE, Math.floor(age))) - FIRST_AGE] / curve[40 - FIRST_AGE];
  }
  // One adult's average benchmark silver premium for a year, before any credit, in the plan's first-year dollars: the state lived in
  // that year, at the age reached in it.
  export function statePremium(ctx, age, yearIndex) {
    const code = stateCodeAt(ctx.inputs, yearIndex),
      prices = figures(ctx).premium40;
    return (prices[code] || prices.us) * 12 * ageFactor(code, age);
  }
  // One partner's yearly premium before 65 in the plan's first-year dollars: the typed amount (half of it for each of a couple), or
  // the estimate. Every reader of the premium goes through this: under 'state' the typed amount is kept only for switching back.
  export function premiumBase(ctx, age, yearIndex, singlePerson) {
    if (ctx.inputs.healthcareMode === 'state') return statePremium(ctx, age, yearIndex);
    return singlePerson ? ctx.inputs.healthcare : ctx.inputs.healthcare / 2;
  }
  // The same for the projected expense (the FI number, the bond and bridge sizing), which has no Medicare line of its own: the typed
  // premium goes on past 65 as its stand-in; the estimate gives way to that partner's part of the Medicare cost.
  export function retireePremium(ctx, age, yearIndex, singlePerson) {
    if (ctx.inputs.healthcareMode === 'state' && age >= 65) return singlePerson ? ctx.inputs.medicareYearly : ctx.inputs.medicareYearly / 2;
    return premiumBase(ctx, age, yearIndex, singlePerson);
  }
  // The year's premiums of the partners on the marketplace, before any credit, at the year's prices (`price`), for the row (display only).
  export function premiumBeforeCredit(ctx, eligibleA, eligibleB, age, ageB, yearIndex, singlePerson, price) {
    return (eligibleA ? premiumBase(ctx, age, yearIndex, singlePerson) * price : 0) + (eligibleB ? premiumBase(ctx, ageB, yearIndex, singlePerson) * price : 0);
  }
  // How much more (or less) than this year insurance costs in year `yearIndex + k`, at this year's prices: the partners without employer
  // cover now, each at their age then. `paid` is the share of the full premium the year pays; the Medicare cost from 65 has no credit.
  // 0 for a typed premium, which does not follow age.
  export function premiumDrift(ctx, coveredA, coveredB, ageA, ageB, yearIndex, k, singlePerson, price, paid) {
    if (ctx.inputs.healthcareMode !== 'state') return 0;
    const drift = (age) => (retireePremium(ctx, age + k, yearIndex + k, singlePerson) * (age + k >= 65 ? 1 : paid) - premiumBase(ctx, age, yearIndex, singlePerson) * paid) * price;
    return (coveredA ? drift(ageA) : 0) + (coveredB ? drift(ageB) : 0);
  }
  // For a nest egg sized on year `yearIndex` (nominal, that year's prices): what the insurance of the partners retired by then costs
  // above their Medicare part, in that year (`inYear`) and summed over every year until each is 65, dies in the plan, or the plan ends (`total`). Those costs end, so the
  // nest egg counts them once and its multiple covers the Medicare part only. null for a typed premium, which goes on for life.
  export function earlyPremium(ctx, yearIndex) {
    const inputs = ctx.inputs;
    if (inputs.healthcareMode !== 'state') return null;
    const single = inputs.singlePerson,
      price = Math.pow(1 + pct(inputs.inflation), yearIndex) * medicalGrowth(ctx, yearIndex),
      medicare = single ? inputs.medicareYearly : inputs.medicareYearly / 2;
    const lastYear = single ? inputs.lifeExpectancyA - inputs.ageA : Math.max(inputs.lifeExpectancyA - inputs.ageA, inputs.lifeExpectancyB - inputs.ageB);
    let inYear = 0,
      total = 0;
    const add = (who) => {
      const age = inputs['age' + who] + yearIndex,
        dies = !single && inputs.survivorEnabled && inputs.survivorPartner === who ? inputs.survivorDeathAge : Infinity;
      if (age < stopsWorkingAge(inputs, who)) return;
      for (let k = 0; age + k < 65; k++) {
        const above = (premiumBase(ctx, age + k, yearIndex + k, single) - medicare) * price;
        if (k === 0) inYear += above;
        if (age + k < dies && yearIndex + k <= lastYear) total += above;
      }
    };
    add('A');
    if (!single) add('B');
    return { inYear, total };
  }
