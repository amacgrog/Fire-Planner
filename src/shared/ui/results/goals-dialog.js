// The goals pop-up: the goal chips in a modal, opened by "Goals ✎" on the phone (and by Explore's Goals tile)

import { quietContent } from '../layout/card-layout.js';
import { onPhoneChange } from '../layout/phone-only.js';

  // The one chip box (#guidanceGoals) moves into the pop-up while it is open and back to the top of #guidanceCard on close: one
  // set of chips, one painter (guidance.js paintChips), one listener (on the box, so it moves with it). The opener gets the
  // focus back on close.
  let opener = null;

  function isOpen() {
    return document.getElementById('goalsOverlay').classList.contains('open');
  }
  // The pop-up's displayed, enabled buttons (the chips and ×), in DOM order: the focus trap's stops.
  function stops() {
    return [...document.getElementById('goalsDialog').querySelectorAll('button')].filter((b) => !b.disabled && b.getClientRects().length > 0);
  }

  // Opens the pop-up (nothing when it is open): the chip box moves in, the focus goes to the first enabled chip, or to × when
  // every chip is locked (a market scenario or a move preview). Explore's Goals tile calls it too.
  export function openGoalsDialog(from = document.activeElement) {
    if (isOpen()) return;
    opener = from instanceof HTMLElement ? from : null;
    quietContent();
    document.getElementById('goalsDialogBody').append(document.getElementById('guidanceGoals'));
    document.getElementById('goalsOverlay').classList.add('open');
    const chip = stops().find((b) => b.classList.contains('guidance-chip'));
    (chip || document.getElementById('goalsCloseBtn')).focus();
  }

  // Closes the pop-up (nothing when it is closed): the chip box goes back as the card's first child, the focus to the opener,
  // then `goals-dialog-close` on document.
  export function closeGoalsDialog() {
    if (!isOpen()) return;
    quietContent();
    document.getElementById('guidanceCard').prepend(document.getElementById('guidanceGoals'));
    document.getElementById('goalsOverlay').classList.remove('open');
    const back = opener;
    opener = null;
    back?.focus({ preventScroll: true });
    // Explore (explore.js) repaints its tiles' lines: the Goals tile's count follows the chips picked in the pop-up.
    document.dispatchEvent(new CustomEvent('goals-dialog-close'));
  }

  export function wireGoalsDialog() {
    const btn = document.getElementById('goalsEditBtn');
    btn.addEventListener('click', () => openGoalsDialog(btn));
    document.getElementById('goalsCloseBtn').addEventListener('click', () => closeGoalsDialog());
    const overlay = document.getElementById('goalsOverlay');
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeGoalsDialog();
    });
    document.addEventListener('keydown', (e) => {
      if (!isOpen()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeGoalsDialog();
        return;
      }
      if (e.key !== 'Tab') return;
      e.preventDefault();
      const list = stops();
      if (list.length === 0) return;
      const i = list.indexOf(document.activeElement);
      const next = i < 0 ? (e.shiftKey ? list.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + list.length) % list.length;
      list[next].focus();
    });
    // Above 820 px the chips are in the card again.
    onPhoneChange((phone) => {
      if (!phone) closeGoalsDialog();
    });
  }
