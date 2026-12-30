// The US bond reserve settings before Step 6 (bond reserve Step 6): the four keys whose defaults Step 6 changed, at their old values.
// A test household recorded or picked at them pins them (spread first, `{ ...PRE_STEP6_BOND, ...own }`, so a household's own value
// wins). The same literals as src/us/core/inputs/bond-defaults-migration.js's PRE_STEP6_BOND, written out: tests never import src/.
// CommonJS so both the Playwright scripts (require) and the Vitest helpers (createRequire) can load it.
const PRE_STEP6_BOND = Object.freeze({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 });
// Canada's four before V196 (src/canada/core/inputs/bond-defaults-migration.js), for its households in the same way.
const OLD_BOND_CA = Object.freeze({ bondYears: 5, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 });

module.exports = { PRE_STEP6_BOND, OLD_BOND_CA };
