// The historical backtest in words: a success percent that never reads better than the rate, and the starting years that ran out

import { VERDICT_RULES } from '../analysis/spending-room.js';

  // The success rate as a whole percent, rounded down so a rate under a line never reads as the line (0.796 → 79) and a rate
  // under 1 never reads 100 (0.995 → 99). The 1e-9 keeps a float product like 0.29 * 100 (28.999999999999996) at 29.
  export function successPercent(rate) {
    return rate === 1 ? 100 : Math.min(99, Math.floor(rate * 100 + 1e-9));
  }

  // The colour class of a success-rate figure, on the verdict's own line so a tile never disagrees with the word: every run
  // lasts green, at or over the Comfortable line amber, under it red. One rule for the dashboard tile and both chart tiles.
  export function successTone(rate) {
    return rate === 1 ? 'positive' : rate < VERDICT_RULES.minHistSuccess ? 'negative' : 'warning';
  }

  // The starting years that ran out, as the phrase after "runs out in": the exact count, never rounded (failed > 0).
  export function failedYearsText(failed, total) {
    return failed === total
      ? `every one of the ${total} historical starting years with a full record`
      : `${failed} of the ${total} historical starting years with a full record`;
  }
