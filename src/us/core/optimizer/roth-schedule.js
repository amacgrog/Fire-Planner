// US flat-bracket card's pick of a Roth conversion bracket, or of no conversions

import { pickBest } from '../../../shared/core/analysis/objectives.js';
import { notWorseThan } from './objectives.js';

  // The flat-bracket card's pick. results: [{ bracket, depletedAge, score }] (score: the after-tax end value, nominal); the
  // "No conversions" row has bracket null.
  // The rows that pass the guardrail against the current plan (all of them when none passes), then pickBest: the latest
  // depletion, the highest score with a $1 tie; among the tied, the current bracket, else the lowest converting bracket, and
  // the "No conversions" row when it is the one tied row (it beats every bracket in the pool) or when the bracket the tie-break
  // picks converts nothing in its run (converts: false; owner, 2026-12-10: since PR 1 the automatic plan can keep its own
  // conversions-off planning, so the current bracket's row is then not converting at all and the card suggests the box off).
  export function pickFlatBracket(results, selectedDepletedAge, currentBracket) {
    const pool = results.filter((r) => notWorseThan(selectedDepletedAge, r.depletedAge));
    return pickBest(pool.length ? pool : results, (tied) => {
      const brackets = tied.filter((r) => r.bracket != null);
      if (!brackets.length) return tied[0];
      const pick = brackets.find((r) => r.bracket === currentBracket) || brackets.reduce((a, b) => (b.bracket < a.bracket ? b : a));
      const none = tied.find((r) => r.bracket == null);
      return none && pick.converts === false ? none : pick;
    });
  }
