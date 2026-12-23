// The US figures the page's text quotes ([[token]] values), from the plan's year tables

import { fillYearText } from '../../../shared/ui/inputs/fill-year-text.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { money } from '../../../shared/core/format/numbers.js';
import { figuresFor } from '../../core/tax/year-tables.js';
import { saltFigures } from '../../core/tax/federal-rules.js';

  export function wireYearText() {
    const T = figuresFor(CURRENT_YEAR),
      salt = saltFigures(T.year);
    fillYearText({
      taxYear: String(T.year),
      stdJoint: money(T.stdDeduction.mfj),
      stdSingle: money(T.stdDeduction.single),
      extraJoint: money(T.stdExtra65.mfj),
      extraSingle: money(T.stdExtra65.single),
      saltCap: money(salt.cap),
      saltStart: money(salt.start),
      compensationLimit: money(T.limits.compensation),
      annualAdditions: money(T.limits.annualAdditions),
      rothCatchUpWages: '$' + T.limits.rothCatchUpWages / 1000 + 'k',
    });
  }
