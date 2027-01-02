// What a new plan rests on that its owner was not asked: the assumptions listed under the verdict, and the inputs marked "Estimated"

import { defaults } from '#country/core/seam-defaults';
import { ESTIMATE_GATED_GROUPS } from '#country/core/seam-ESTIMATE_GATED_GROUPS';
import { movesToRent } from './home-move-fields.js';
import { shownKey } from './saving-kind.js';
import { allOpenKeys, isOpenKey, isTracked } from './setup-record.js';

const couple = (s) => !s.singlePerson;
const homeowner = (s) => s.tenure !== 'rent';
const renter = (s) => s.tenure !== 'own' || movesToRent(s);
const buying = (s) => s.tenure === 'rentThenBuy';
const under65 = (s) => s.ageA < 65 || (couple(s) && s.ageB < 65);
const always = () => true;
const saves = (s, key) => s[shownKey(s, key)] > 0;

// load-time: a table of keys and this file's own functions
// In the order they are listed. A key the country lacks is skipped. Every key has a control in the sidebar (tests/field_registry.js holds
// that every default does) and none is a must-answer key, but for the mortgage rate: asked of an owner who owes, and assumed for a home bought later until
// it is given.
const ASSUMPTIONS = [
  ['returnRate', always],
  ['bondReturn', always],
  ['hysaRate', always],
  ['inflation', always],
  ['medicalInflation', always],
  ['incomeGrowth', always],
  ['homeGrowth', homeowner],
  ['propertyTaxGrowth', homeowner],
  ['homeInsuranceGrowth', homeowner],
  ['rentGrowth', renter],
  ['buyCash', buying],
  ['buyDownPct', (s) => buying(s) && !s.buyCash],
  ['buyClosingPct', buying],
  ['mortgageRate', (s) => buying(s) && !s.buyCash && isOpenKey(s, 'mortgageRate')],
  ['buyTerm', (s) => buying(s) && !s.buyCash],
  ['lifeExpectancyA', always],
  ['lifeExpectancyB', couple],
  ['bondYears', always],
  ['cashReserve', always],
  ['basisRatio', (s) => s.taxable > 0],
  ['rothIraBasisA', (s) => s.rothIraA > 0],
  ['rothIraBasisB', (s) => couple(s) && s.rothIraB > 0],
  ['roth401kBasisPctA', (s) => s.roth401kA > 0],
  ['roth401kBasisPctB', (s) => couple(s) && s.roth401kB > 0],
  ['dividendYield', (s) => s.taxable > 0],
  ['k401TypeA', (s) => saves(s, 'k401PctA')],
  ['k401TypeB', (s) => couple(s) && saves(s, 'k401PctB')],
  ['iraTypeA', (s) => saves(s, 'iraPctA')],
  ['iraTypeB', (s) => couple(s) && saves(s, 'iraPctB')],
  ['ssBenefitBasisA', (s) => s.ssMonthlyA > 0],
  ['ssBenefitBasisB', (s) => couple(s) && s.ssMonthlyB > 0],
  ['cppBenefitBasisA', (s) => s.cppMonthlyA > 0],
  ['cppBenefitBasisB', (s) => couple(s) && s.cppMonthlyB > 0],
  ['oasBenefitBasisA', (s) => s.oasMonthlyA > 0],
  ['oasBenefitBasisB', (s) => couple(s) && s.oasMonthlyB > 0],
  ['filingStatus', couple],
  ['healthcareMode', (s) => s.healthcareMode === 'state' && under65(s)],
  ['acaEnabled', (s) => !s.acaEnabled && under65(s)],
];

// The amounts that came with a feature the person turned on, while they still hold the example's value and nobody has confirmed them.
// An added pension counts as one: its start age is not asked. The purchase terms are assumptions, listed above, and not among them.
function featureKeys(s) {
  const asked = allOpenKeys();
  const pays = { a: ['A'], b: ['B'], both: ['A', 'B'] }[s.pensionCoverage] || [];
  const pension = (p) => ({ ids: ['pensionStartAge' + p], gate: () => pays.includes(p) && s['pensionYearly' + p] > 0 && (p === 'A' || couple(s)) });
  return [...ESTIMATE_GATED_GROUPS.filter((g) => !g.ids.some((id) => asked.includes(id))), pension('A'), pension('B')]
    .filter((g) => g.gate(s))
    .flatMap((g) => g.ids)
    .filter((id) => s[id] === defaults[id] && !s.dismissedEstimates.includes(id) && !(s.singlePerson && id.endsWith('B') && id.slice(0, -1) + 'A' in defaults));
}

// Both read a plan with a setup record; [] for an old plan, which keeps its own cues.
export function assumptionKeys(s) {
  if (!isTracked(s)) return [];
  return [...ASSUMPTIONS.filter(([key, applies]) => key in defaults && applies(s)).map(([key]) => key), ...featureKeys(s)];
}
export function freshEstimateIds(s) {
  if (!isTracked(s)) return [];
  return [...s.setupRecord.typical.filter((key) => !s.dismissedEstimates.includes(key) && !ESTIMATE_GATED_GROUPS.some((g) => g.ids.includes(key) && !g.gate(s))), ...featureKeys(s)];
}
