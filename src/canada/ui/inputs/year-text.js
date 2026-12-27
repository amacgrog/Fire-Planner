// The Canadian figures the page's text quotes ([[token]] values), from the plan's year tables

import { fillYearText } from '../../../shared/ui/inputs/fill-year-text.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { money } from '../../../shared/core/format/numbers.js';
import { figuresFor } from '../../core/tax/year-tables.js';

  export function wireYearText() {
    const T = figuresFor(CURRENT_YEAR);
    fillYearText({
      taxYear: String(T.year),
      rrspLimit: money(T.rrsp),
      tfsaLimit: money(T.tfsa),
      eiWeekly: money(T.eiWeekly),
      lifSmall: money(T.ympe / 2),
      oasThreshold: money(T.oasRecoveryThreshold),
    });
  }
