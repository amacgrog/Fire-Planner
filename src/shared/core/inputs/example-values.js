// Which of the example household's values are still in the plan, in the words of the line under the verdict

import { defaults } from '#country/core/seam-defaults';

  // The numbers a verdict rests on, by the words the line uses. An id one country lacks is never read there. The ages people retire
  // at and Canada's OAS (the full standard amount) are left out: the example's value is a normal answer for them.
  export const EXAMPLE_GROUPS = [
    { label: 'ages', ids: ['ageA', 'ageB'] },
    { label: 'pay', ids: ['incomeA', 'incomeB'] },
    { label: 'spending', ids: ['spending'] },
    { label: 'savings', ids: ['taxable', 'cash', 'trad401kA', 'trad401kB', 'rothIraA', 'rothIraB', 'rrspA', 'rrspB', 'tfsaA', 'tfsaB'] },
    { label: 'state', ids: ['stateTax'] },
    { label: 'province', ids: ['province'] },
    { label: 'home costs', ids: ['homeValue', 'mortgage', 'propertyTax', 'homeInsurance', 'maintenance'] },
    { label: 'rent', ids: ['rent'] },
    { label: 'Social Security', ids: ['ssMonthlyA', 'ssMonthlyB'] },
    { label: 'CPP', ids: ['cppMonthlyA', 'cppMonthlyB'] },
    { label: 'health costs', ids: ['healthcare', 'medicareYearly'] },
  ];
  // An untouched 0 is an answer ("none") for every amount but these two: a home always has them.
  const ZERO_IS_EXAMPLE = ['propertyTax', 'homeInsurance'];

  // Whether `id` still holds the example's value and nobody has said it is right.
  export function isExampleValue(s, id) {
    return id in defaults && s[id] === defaults[id] && (defaults[id] !== 0 || ZERO_IS_EXAMPLE.includes(id)) && !s.dismissedEstimates.includes(id);
  }
  // The groups with such a value left, each { label, ids } with only those ids. `applies(id)`: whether the plan reads the input now.
  export function exampleLeft(s, applies) {
    return EXAMPLE_GROUPS.map((g) => ({ label: g.label, ids: g.ids.filter((id) => isExampleValue(s, id) && applies(id)) })).filter((g) => g.ids.length);
  }
