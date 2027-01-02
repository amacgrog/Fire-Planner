// US estimate-badge field sets and the MCP input schema derived from FIELDS, and this planner's plan start keys

import { state } from '../../../shared/core/store.js';
import { US_PLAN_START_KEYS } from '../../../shared/core/inputs/plan-start-keys.js';

  // "Still estimated" badges + dashboard rollup + guided review nav. A field
  // is "counted" when it's personal (not a pure modeling assumption like
  // returnRate/inflation, which keep only the quiet `.is-default` dot
  // above), its gating feature (if any) is currently on, it's still at its
  // default value, and the person hasn't explicitly dismissed it. See the
  // "estimated field badges" note in CLAUDE.md for the full design.
  export const ESTIMATE_ALWAYS_IDS = [
    'ageA', 'ageB', 'retireAgeA', 'retireAgeB', 'incomeA', 'incomeB', 'matchA', 'matchB', 'profitSharingPctA', 'profitSharingPctB',
    'k401PctA', 'k401PctB', 'iraPctA', 'iraPctB', 'spending', 'taxable', 'basisRatio',
    'trad401kA', 'trad401kB', 'tradIraA', 'tradIraB', 'roth401kA', 'roth401kB', 'rothIraA', 'rothIraB',
    'cash', 'cashReserve', 'homeValue', 'mortgagePrincipal', 'mortgage',
    'mortgageRate', 'mortgageYears', 'extraPrincipal', 'maintenance', 'propertyTax',
    'homeInsurance', 'rent', 'ssMonthlyA', 'ssStartAgeA', 'ssMonthlyB', 'ssStartAgeB',
    'pensionYearlyA', 'pensionStartAgeA', 'pensionYearlyB', 'pensionStartAgeB', 'healthPremiumA',
    'healthPremiumB', 'medicareYearly',
  ];
  export const ESTIMATE_GATED_GROUPS = [
    { ids: ['megaPctA', 'megaPctB'], gate: (s = state) => !!s.megaBackdoor },
    { ids: ['survivorDeathAge', 'survivorSpendingPct'], gate: (s = state) => !!s.survivorEnabled },
    // SS claiming optimizer PR 2: the survivor benefit counts as an estimate only for a widowed single person.
    { ids: ['ssSurvivorMonthlyFra'], gate: (s = state) => !!s.singlePerson && s.ssWidowed === true },
    { ids: ['rothConvStartAge', 'rothConvEndAge'], gate: (s = state) => !!s.rothConvEnabled },
    { ids: ['heirsTaxPct'], gate: (s = state) => !!s.heirsEnabled },
    // The typed premium is not read while it is estimated by state and age.
    { ids: ['healthcare'], gate: (s = state) => s.healthcareMode !== 'state' },
    { ids: ['ltcYearlyA', 'ltcAgeA', 'ltcYearlyB', 'ltcAgeB'], gate: (s = state) => !!s.ltcEnabled },
    { ids: ['hsaBalanceA', 'hsaBalanceB'], gate: (s = state) => !!s.hsaEnabled },
    {
      ids: ['buyAge', 'buyDownPct', 'buyClosingPct', 'buyTerm', 'buyExtraPrincipal'],
      gate: (s = state) => s.tenure === 'rentThenBuy',
    },
    // marriageAgeA only matters (and is only shown — see #marriageAgeField)
    // while the "start single, then file MFJ" transition is enabled.
    { ids: ['marriageAgeA'], gate: (s = state) => !!s.marryLater },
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
  // This planner's own plan start keys (ssWithheldA/B), beside the shared PLAN_START_KEYS: the hand-wired inputs module and the MCP
  // schema read them through the country seam.
  export const PLAN_START_COUNTRY_KEYS = US_PLAN_START_KEYS;
