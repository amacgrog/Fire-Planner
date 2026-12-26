// Canada CPP and OAS benefit-cut what-if: the input rules and its text

  // A plain stress test. Unlike US Social Security there is no projected shortfall to offer as a preset.
  // The percent, 0 to 100 (a non-number is 0), on the object passed (normalizeState's, or the store's from the field hook).
  export function clampBenefitCutPct(s) {
    s.benefitCutPct = Math.min(100, Math.max(0, Number(s.benefitCutPct) || 0));
  }
  // The start year follows the rate what-if's rule (fedRateYear, src/shared/core/inputs/fed-rate-change.js).
  // "20% from 2035", or null while the percent is 0.
  export function benefitCutText(s) {
    return s.benefitCutPct > 0 ? `${s.benefitCutPct}% from ${s.benefitCutYear}` : null;
  }
