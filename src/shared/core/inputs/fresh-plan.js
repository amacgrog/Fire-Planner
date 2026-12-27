// The plan a first visit starts from: the defaults with nothing answered and a placeholder for every item

import { defaults } from '#country/core/seam-defaults';
import { LEFT_OUT_ITEMS } from './setup-common-items.js';
import { allOpenKeys } from './setup-record.js';

// Unanswered keys that keep their default as the placeholder: the choices, the ages of an event, and the loan's rate and length.
const KEPT = /^(singlePerson|stateTax|province|tenure|buyAge|mortgageRate|mortgageYears|retireAge[AB]|(ss|cpp|oas)StartAge[AB])$/;
// The lowest age: a load lifts a retirement age to the age, so a higher one would change a retirement age typed first.
const AGE = 18;

// Every key holds a real value, never a blank: a load turns a blank into the example's number.
export function freshPlan() {
  const s = JSON.parse(JSON.stringify(defaults)),
    open = allOpenKeys();
  for (const key of open) {
    if (KEPT.test(key)) continue;
    s[key] = key === 'loans' ? [] : /^age[AB]$/.test(key) ? AGE : 0;
  }
  s.setupRecord = { open, skipped: LEFT_OUT_ITEMS.map((item) => item.id), typical: [] };
  return s;
}
