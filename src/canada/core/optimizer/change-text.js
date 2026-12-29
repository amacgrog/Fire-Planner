// What a found plan or start ages change for a household, in words: how long the money lasts, the home, the estate and the spending

import { money } from '../../../shared/core/format/numbers.js';

  const lastsTo = (age) => (age === null ? 'the end of the plan' : `age ${age}`);
  const late = (age) => (age === null ? Infinity : age);

  // "leaves about $5,000 more after-tax estate, but spends about $900 less over the plan (today's dollars)": every change from `now` to `best`
  // (two measures, measureInputs), the improvements first; `estate` is the estate's change in today's dollars (planGain). '' when nothing changes by more than a dollar.
  export function changeText(best, now, estate) {
    const good = [],
      bad = [],
      spend = best.spend - now.spend;
    const add = (better, text) => (better ? good : bad).push(text);
    if (Math.abs(estate) > 1) add(estate > 0, `leaves about ${money(Math.abs(estate))} ${estate > 0 ? 'more' : 'less'} after-tax estate`);
    if (best.depletedAge !== now.depletedAge) add(late(best.depletedAge) > late(now.depletedAge), `makes the money last to ${lastsTo(best.depletedAge)} instead of ${lastsTo(now.depletedAge)}`);
    if (best.homeDrawAge !== now.homeDrawAge) {
      const at = (age) => (age === null ? 'never' : `at ${age}`);
      add(late(best.homeDrawAge) > late(now.homeDrawAge), `first draws on home equity ${at(best.homeDrawAge)} instead of ${at(now.homeDrawAge)}`);
    }
    if (Math.abs(spend) > 1) add(spend > 0, `spends about ${money(Math.abs(spend))} ${spend > 0 ? 'more' : 'less'} over the plan`);
    const text = [good.join(', and '), bad.join(', and ')].filter((t) => t !== '').join(', but ');
    return Math.abs(estate) > 1 || Math.abs(spend) > 1 ? `${text} (today's dollars)` : text;
  }
