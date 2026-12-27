// The example household of "See an example": the default couple with the home costs its defaults leave out

import { defaults } from '../../core/inputs/defaults.js';
import { normalizeState } from '../../core/inputs/normalize-state.js';

  // Statistics Canada, Survey of Household Spending 2023, table 11-10-0225, owners with a mortgage: property and school taxes $3,518,
  // homeowners' insurance $1,595, repairs and maintenance $1,667. No setup record: a finished plan.
  // Every default is named: a plan without the newer keys loads as the older planner that saved it.
  export function exampleHousehold() {
    return normalizeState({ ...JSON.parse(JSON.stringify(defaults)), propertyTax: 3500, homeInsurance: 1600, maintenance: 1700 });
  }
