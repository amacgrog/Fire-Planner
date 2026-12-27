// The line under the HSA fields: contributions over the 2026 limit, or never made

import { state } from '../../../shared/core/store.js';
import { hsaNoteText } from '../../core/inputs/hsa-inputs.js';

  export function renderHsaNote(rows) {
    const el = document.getElementById('hsaNote'),
      text = hsaNoteText(state, rows);
    el.textContent = text;
    el.hidden = text === '';
  }
