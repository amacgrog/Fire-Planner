// Whether the note offering an old save the new bond reserve defaults is pending (bond reserve Step 6), kept in this browser

import { storage, storageKey } from '../../../shared/ui/plans/storage.js';

  // load-time: joins an imported constant and a literal; reads nothing a statement or another function writes.
  const FLAG_KEY = storageKey + '.bondDefaultsOffer';
  // load-time: reads this browser's stored flag once (null storage in Node: false); reads nothing a statement or another function writes.
  // Set by normalizeState on a plan load that lacked a bond reserve key (normalize-state.js), cleared by the note
  // (bond-defaults-note.js). Persisted so the offer survives a reload made before choosing: start-up autosaves a complete save
  // at once, so the second load lacks nothing. Every storage call is in a `try`: normalizeState runs inside loadSavedState's
  // `try`, where a throw would drop the user's plan.
  export let bondOfferPending = (() => {
    try {
      return storage?.getItem(FLAG_KEY) === '1';
    } catch {
      return false;
    }
  })();
  export function assignBondOfferPending(on) {
    bondOfferPending = !!on;
    try {
      if (bondOfferPending) storage?.setItem(FLAG_KEY, '1');
      else storage?.removeItem(FLAG_KEY);
    } catch {}
  }
