// The plan a page starts from when this browser holds none, and Reset returns to

import { freshPlan } from '../../core/inputs/fresh-plan.js';
import { defaults } from '#country/core/seam-defaults';

  // The test-only switch (tests/helpers/example-start.js): the example couple with every input answered. Production never sets it.
  export function startPlan() {
    return globalThis.__testExampleStart === true ? JSON.parse(JSON.stringify(defaults)) : freshPlan();
  }
  // Nothing has been entered: the plan is still the one it started from. Such a plan is never saved.
  export function isUntouched(s) {
    const start = startPlan(),
      keys = new Set([...Object.keys(start), ...Object.keys(s)]);
    return [...keys].every((key) => JSON.stringify(start[key]) === JSON.stringify(s[key]));
  }
