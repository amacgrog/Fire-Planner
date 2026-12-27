// The one way an input is answered, from the page or by a tool: the write, the setup record and the retirement ages in one edit

import { answerKeys, isReady, isTracked, settleMovedAges } from '../../core/inputs/setup-record.js';
import { applyEdit } from '../../core/edits.js';
import { state } from '../../core/store.js';
import { noteText } from './field-note.js';

  const RETIRE_AGES = ['retireAgeA', 'retireAgeB'];

  // What settleMovedAges() compares with, taken before an edit of `keys`.
  function agesBefore(keys) {
    const before = { ready: isReady(state) };
    for (const key of RETIRE_AGES) if (!keys.includes(key)) before[key] = state[key];
    return before;
  }

  // `fn(s)` writes the values and runs their hooks; `keys` are the state keys the person gave (others may be among them: only the setup's
  // count). Without a setup record this is applyEdit().
  export function answerInput(label, keys, fn, opts) {
    if (!isTracked(state)) {
      applyEdit(label, fn, opts);
      return;
    }
    const before = agesBefore(keys);
    let moved = [];
    applyEdit(label, (s) => {
      fn(s);
      answerKeys(s, keys);
      moved = settleMovedAges(s, before);
    }, opts);
    for (const key of moved) {
      const el = document.getElementById(key);
      if (el) noteText(el, before.ready ? `Moved to ${state[key]}: it can't be before the age you gave.` : `${before[key]} is before the age you gave, so this is asked again.`);
    }
  }
