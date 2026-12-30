// The rent box: a renter's rent, or, while the housing goal is chosen, the rent an owner compares with

import { movesToRent } from '../../core/inputs/home-move-fields.js';
import { chosenGoals } from '../../core/inputs/guidance-scope.js';
import { state } from '../../core/store.js';

  // Whether the rent is only there to compare with: the plan of an owner never pays it.
  export const rentOnlyCompared = (s) => s.tenure === 'own' && chosenGoals(s).some((g) => g.key === 'house');

  export function syncRentBox() {
    const compared = rentOnlyCompared(state),
      label = document.querySelector('label[for="rent"]'),
      hint = label.querySelector('small');
    document.getElementById('renterFieldsShared').hidden = state.tenure === 'own' && !compared && !movesToRent(state);
    // An owner who will rent after a move needs only the rent's growth: the move has its own rent.
    label.closest('.field').hidden = state.tenure === 'own' && !compared;
    hint.dataset.renter ??= hint.textContent;
    label.firstChild.data = compared ? 'Monthly ' : 'Current monthly ';
    hint.textContent = compared ? "What you'd pay if you rented. Only compared: your plan doesn't pay it" : hint.dataset.renter;
    // The tip is about the money left after paying it.
    label.querySelector('.info-tip').hidden = compared;
  }
  // Only this box: the event also comes when a measuring job ends, and writing every control again would take what is being typed.
  export function wireRentBox() {
    document.addEventListener('guidance-change', syncRentBox);
  }
