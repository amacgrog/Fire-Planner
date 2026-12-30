// The historical backtest in words: a success percent that never reads better than the rate, the starting years that ran out, the verdict's history line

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

  // A plan the projection calls Short that at least half of history's starting years held up: the two disagree because history uses
  // what markets returned, so the history line says so and the status bar leaves its rate out.
  export function shortButHeldUp(word, rate) {
    return word === 'short' && rate >= 0.5;
  }

  // The verdict's history line and the text of the link after it. failed and total count the starting years, span is their first and
  // last ('1928–1968'), word is the verdict's, returnRate the plan's own yearly return in percent; onHome: the plan lasts only by spending the
  // home, which the starting years that held up may have done too.
  export function historyLine({ failed, total, span, word, returnRate, onHome = false }) {
    const rate = (total - failed) / total;
    const held = failed === 0 ? `all ${total}` : `${successPercent(rate)}% of ${total}`;
    const why = shortButHeldUp(word, rate) ? `. These runs use what markets actually returned, not the ${returnRate}% this plan assumes.` : '';
    return { text: `Held up in ${held} past starting years (${span})${onHome ? ', counting your home' : ''}${why}`, link: failed === 0 ? 'see them on the chart' : 'see the bad ones' };
  }

  // Whether somebody still works in the year Partner A is `age` (a run's rows carry A's age; `working` is either partner's).
  export function stillWorkingAt(rows, age) {
    return rows.some((r) => r.age === age && r.working);
  }
