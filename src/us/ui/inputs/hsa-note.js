// The line under the HSA fields: contributions over the year's limit, or never made

import { state } from '../../../shared/core/store.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { figuresFor } from '../../core/tax/year-tables.js';
import { hsaNoteText } from '../../core/inputs/hsa-inputs.js';

  export function renderHsaNote(rows) {
    const el = document.getElementById('hsaNote'),
      text = hsaNoteText(state, rows, figuresFor(CURRENT_YEAR));
    el.textContent = text;
    el.hidden = text === '';
  }
