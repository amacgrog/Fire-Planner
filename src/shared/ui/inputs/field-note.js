// The note under a typed box whose text was not used, and the check the boxes' listeners share

import { typedProblem } from '../../core/inputs/field-limits.js';

  // Shows the note under `el`, or removes it when `problem` is ''.
  export function noteFor(el, problem, keptText) {
    let note = el.parentNode.querySelector(`:scope > .field-note[data-for="${el.id}"]`);
    if (!problem) {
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
    note.textContent = `This box ${problem}. Still using ${keptText}.`;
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
  // called on `change` / `blur`: a refused text is replaced by `show()`, with the note saying so.
  const edits = new WeakMap();
  export function held(el, limit, current) {
    if (!edits.has(el)) {
      edits.set(el, { before: current, problem: '' });
      noteFor(el, '');
    }
    const edit = edits.get(el);
    edit.problem = typedProblem(limit, el.value, { money: el.classList.contains('money') });
    edit.typed = String(el.value).trim(); // the box can be rewritten before it is left
    return edit.problem ? { before: edit.before } : null;
  }
  export function settle(el, show) {
    const edit = edits.get(el);
    edits.delete(el);
    if (!edit || !edit.problem) return;
    const typed = edit.typed;
    el.value = show();
    const problem = typed && !el.classList.contains('money') ? `${edit.problem} (you typed ${typed})` : edit.problem;
    noteFor(el, problem, el.value);
  }
