// The one way an input is answered, from the page or by a tool: the write, the setup record and the retirement ages in one edit

import { answerKeys, isOpenKey, isReady, isTracked, settleMovedAges } from '../../core/inputs/setup-record.js';
import { applyEdit } from '../../core/edits.js';
import { state } from '../../core/store.js';
import { answerOf, noteText } from './field-note.js';

  const RETIRE_AGES = ['retireAgeA', 'retireAgeB'];

  // The boxes that ask for a key: the sidebar's and the setup's.
  const boxesOf = (key) => [document.getElementById(key), document.querySelector(`[data-wizard-mirror="${key}"]`)].filter(Boolean);
  // load-time: an empty map; reads nothing
  // The notes below under a retirement age, with what the plan held when each was written.
  const ageNotes = new Map();
  const holds = (key) => `${state[key]} ${isOpenKey(state, key)}`;
  // Part of every sync of the controls: a note about a retirement age or a refused text whose answer has changed since (None, an undo, a new
  // plan) is taken off.
  export function dropOldNotes() {
    for (const note of document.querySelectorAll('.field-note[data-answer]')) if (answerOf(document.getElementById(note.dataset.for)) !== note.dataset.answer) note.remove();
    for (const [key, held] of ageNotes) {
      if (held === holds(key)) continue;
      ageNotes.delete(key);
      for (const el of boxesOf(key)) noteText(el, '');
    }
  }

  // Partner `key`'s retirement age was typed or dragged below their age now, so the clamp raised it: both its boxes say why.
  export function noteRaisedAge(key, given) {
    if (!RETIRE_AGES.includes(key) || isOpenKey(state, key) || !(given < state[key])) return;
    ageNotes.set(key, holds(key));
    for (const el of boxesOf(key)) noteText(el, `Already retired: the plan counts from the age now, ${state[key]}.`);
  }

  // What settleMovedAges() compares with, taken before an edit of `keys`.
  function agesBefore(keys) {
    const before = { ready: isReady(state) };
    for (const key of RETIRE_AGES) if (!keys.includes(key)) before[key] = state[key];
    return before;
  }

  // `fn(s)` writes the values and runs their hooks; `keys` are the state keys the person gave (others may be among them: only the setup's
  // count). Without a setup record this is applyEdit(). `restores`: the edit puts back what was there before a refused text, so a
  // retirement age that moves with it is going home, not being moved.
  export function answerInput(label, keys, fn, { restores = false, ...opts } = {}) {
    if (!isTracked(state)) {
      applyEdit(label, fn, opts);
      return;
    }
    const before = agesBefore(keys);
    let moved = [];
    applyEdit(label, (s) => {
      fn(s);
      answerKeys(s, keys);
      if (!restores) moved = settleMovedAges(s, before);
    }, opts);
    for (const key of moved) {
      ageNotes.set(key, holds(key));
      // Down: an age past 70 that was the age then. Up: it was before the age now.
      const down = state[key] < before[key];
      for (const el of boxesOf(key)) noteText(el, down ? (before.ready ? `Moved to ${state[key]}, the latest the planner takes at your age.` : `${before[key]} is later than the planner takes at your age, so this is asked again.`) : before.ready ? `Moved to ${state[key]}: it can't be before the age you gave.` : `${before[key]} is before the age you gave, so this is asked again.`);
    }
  }
