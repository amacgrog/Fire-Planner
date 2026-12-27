// The example household of "See an example": the landing page's, so the US has one example everywhere

import patch from '../../../../scripts/landing-example.json';
import { normalizeState } from '../inputs/normalize-state.js';

  // What the patch does not name comes from `defaults`, never from a blank plan's placeholders. It has no setup record: a finished plan.
  export function exampleHousehold() {
    return normalizeState(JSON.parse(JSON.stringify(patch)));
  }
