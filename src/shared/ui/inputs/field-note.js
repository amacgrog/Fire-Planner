// The note under a typed box whose text was not used, and the check the boxes' listeners share

import { isOpenKey } from '../../core/inputs/setup-record.js';
import { typedProblem } from '../../core/inputs/field-limits.js';
import { savingOf } from '../../core/inputs/saving-kind.js';
import { state } from '../../core/store.js';

  export const NOT_A_NUMBER = 'takes a number';
  // Whether what was typed has no number in it: words or signs in a dollar box (marked before they are wiped, money-format.js) or in a number box.
  export const lettersIn = (el) => el.hasAttribute('data-letters') || el.validity.badInput;
  // What the plan holds for the question a box asks, as text, or null for a list row's box, which has no key of its own.
  // (A plan-start amount is absent from the state until it is set: that is its answer too.)
  export function answerOf(el) {
    const key = el.dataset.wizardMirror ?? el.id;
    if ('dynK' in el.dataset) return null;
    const by = savingOf(key);
    return JSON.stringify([state[key], isOpenKey(state, by?.main ?? key), by && [state[by.main], state[by.mode]], /^pensionYearly/.test(key) && state.pensionCoverage]);
  }

  // Shows the note under `el`, or removes it when `problem` is ''. `keptText` null: the box was never answered, so nothing is in use.
  export function noteFor(el, problem, keptText) {
    noteText(el, !problem ? '' : keptText === null ? `This box ${problem}.` : `This box ${problem}. Still using ${keptText}.`, problem !== '');
  }
  // Shows `text` under `el`, or removes its note when `text` is ''. `refused`: it is about a typed text that was not used,
  // and goes when the answer changes (dropOldNotes, answer-input.js).
  export function noteText(el, text, refused = false) {
    let note = el.parentNode.querySelector(`:scope > .field-note[data-for="${el.id}"]`);
    if (!text) {
      note?.remove();
      return;
    }
    if (!note) {
      note = document.createElement('small');
      note.className = 'field-note';
      note.dataset.for = el.id;
      note.setAttribute('role', 'status');
      el.insertAdjacentElement('afterend', note);
    }
    note.textContent = text;
    note.toggleAttribute('data-refused', refused);
    const answer = refused ? answerOf(el) : null;
    if (answer === null) delete note.dataset.answer;
    else note.dataset.answer = answer;
  }

  // Shows another box's note under `el` (null: none).
  export function copyNote(el, note) {
    el.parentNode.querySelector(`:scope > .field-note[data-for="${el.id}"]`)?.remove();
    if (!note) return;
    const copy = note.cloneNode(true);
    copy.dataset.for = el.id;
    el.insertAdjacentElement('afterend', copy);
  }

  // load-time: an empty map; reads nothing
  // Tracks one box's typing. `held(el, limit, current)` is called on every `input`: it says whether the text cannot be used, and gives the
  // value to go back to, the one before this edit began (a half-typed "36" on the way to "360" must not stay). `settle(el, show)` is
  // called on `change` / `blur`: a refused text is replaced by `show()`, with the note saying so; `show()` null (a box not answered yet)
  // leaves it empty, and an emptied one says nothing.
  // `more`: the setup record, the retirement ages and the way each contribution is set before this edit, which a refused text goes back to
  // as well: a box answered and emptied again in one go was not answered.
  const edits = new WeakMap();
  export const isTyping = (el) => edits.has(el);
  export function held(el, limit, current, more = null) {
    if (!edits.has(el)) {
      edits.set(el, { before: current, problem: '', more: more && JSON.parse(JSON.stringify(more)) });
      noteFor(el, '');
    }
    const edit = edits.get(el);
    edit.letters = lettersIn(el);
    edit.problem = edit.letters ? NOT_A_NUMBER : typedProblem(limit, el.value, { money: el.classList.contains('money') });
    edit.typed = String(el.value).trim(); // the box can be rewritten before it is left
    // An emptied dollar box is 0 on a finished plan; one that was open when this edit began is open again.
    const reopened = edit.more !== null && edit.typed === '' && edit.more.setupRecord !== undefined && isOpenKey(edit.more, el.id);
    return edit.problem || reopened ? { before: edit.before, more: edit.more } : null;
  }
  export function settle(el, show) {
    const edit = edits.get(el);
    edits.delete(el);
    el.removeAttribute('data-letters');
    if (!edit || !edit.problem) return;
    const typed = edit.typed,
      kept = show();
    if (kept === null) {
      el.value = '';
      noteFor(el, edit.letters ? edit.problem : typed ? `${edit.problem} (you typed ${typed})` : '', null);
      return;
    }
    el.value = kept;
    const problem = typed && !edit.letters && !el.classList.contains('money') ? `${edit.problem} (you typed ${typed})` : edit.problem;
    noteFor(el, problem, el.value);
  }
