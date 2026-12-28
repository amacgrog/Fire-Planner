// Canada estimate-badge field sets and the MCP input schema derived from FIELDS, and this planner's plan start keys

import { state } from '../../../shared/core/store.js';
import { CANADA_PLAN_START_KEYS } from '../../../shared/core/inputs/plan-start-keys.js';

  // "Still estimated" badges + dashboard rollup + guided review nav. A field
  // is "counted" when it's personal (not a pure modeling assumption like
  // returnRate/inflation, which keep only the quiet `.is-default` dot
  // above), its gating feature (if any) is currently on, it's still at its
  // default value, and the person hasn't explicitly dismissed it. See the
  // "estimated field badges" note in CLAUDE.md for the full design.
  export const ESTIMATE_ALWAYS_IDS = [
    'ageA', 'ageB', 'retireAgeA', 'retireAgeB', 'incomeA', 'incomeB', 'matchA', 'matchB',
    'rrspPctA', 'rrspPctB', 'tfsaPctA', 'tfsaPctB', 'spending', 'taxable', 'basisRatio',
    'rrspA', 'rrspB', 'tfsaA', 'tfsaB', 'cash', 'cashReserve', 'homeValue', 'mortgagePrincipal', 'mortgage',
    'mortgageRate', 'mortgageYears', 'extraPrincipal', 'maintenance', 'propertyTax',
    'homeInsurance', 'rent', 'cppMonthlyA', 'cppStartAgeA', 'cppMonthlyB', 'cppStartAgeB',
    'oasMonthlyA', 'oasStartAgeA', 'oasMonthlyB', 'oasStartAgeB', 'pensionYearlyA',
    'pensionStartAgeA', 'pensionYearlyB', 'pensionStartAgeB', 'healthPremiumA', 'healthPremiumB',
    'healthcare', 'fhsa', 'fhsaPctA', 'fhsaPctB',
  ];
  export const ESTIMATE_GATED_GROUPS = [
    { ids: ['survivorDeathAge', 'survivorSpendingPct'], gate: (s = state) => !!s.survivorEnabled },
    { ids: ['cppLateSpouseMonthly'], gate: (s = state) => !!s.singlePerson && s.cppWidowed === true },
    { ids: ['lockedStartAgeA', 'lockedUnlockPctA'], gate: (s = state) => s.lockedA > 0 },
    { ids: ['lockedStartAgeB', 'lockedUnlockPctB'], gate: (s = state) => !s.singlePerson && s.lockedB > 0 },
    { ids: ['meltdownStartAge', 'meltdownEndAge'], gate: (s = state) => !!s.meltdownEnabled },
    { ids: ['ltcYearlyA', 'ltcAgeA', 'ltcYearlyB', 'ltcAgeB'], gate: (s = state) => !!s.ltcEnabled },
    {
      ids: ['buyAge', 'buyDownPct', 'buyClosingPct', 'buyTerm', 'buyExtraPrincipal'],
      gate: (s = state) => s.tenure === 'rentThenBuy',
    },
  ];
  export const mcpSchemaFor = (field) =>
    field.type === 'number'
      ? { type: 'number', ...(field.about === undefined ? {} : { description: field.about }) }
      : field.type === 'bool'
        ? { type: 'boolean' }
        : { type: 'string', enum: field.values };
  export const mcpAccepts = (field, v) =>
    field.type === 'number'
      ? Number.isFinite(v) && (field.min === undefined || v >= field.min) && (field.max === undefined || v <= field.max)
      : field.type === 'bool'
        ? typeof v === 'boolean'
        : field.values.includes(v);
  // load-time: names an imported frozen table; reads nothing a statement writes.
  // This planner's own plan start keys (cppOasWithheldA/B), beside the shared PLAN_START_KEYS: the hand-wired inputs module and the MCP
  // schema read them through the country seam.
  export const PLAN_START_COUNTRY_KEYS = CANADA_PLAN_START_KEYS;
