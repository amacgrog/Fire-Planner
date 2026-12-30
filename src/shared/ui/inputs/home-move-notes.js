// The home moves' part of a render: the rows' notes from the run on the page, and the boxes only a move needs

import { assignHomeMoveRows, sellsTodaysHome } from '../../core/inputs/home-move-fields.js';
import { state } from '../../core/store.js';
import { dynApplyVisibility } from './dynamic-lists.js';
import { syncRentBox } from './rent-box.js';

  // `rows`: the projection on the page, or null for a plan that still needs answers.
  export function renderHomeMoves(rows) {
    assignHomeMoveRows(rows);
    dynApplyVisibility('homeMoves');
    syncRentBox();
    const paid = document.getElementById('homePaidField');
    if (paid) paid.hidden = !sellsTodaysHome(state);
  }
