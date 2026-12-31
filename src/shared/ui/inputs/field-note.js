// The note under a typed box whose text was not used, and the check the boxes' listeners share

import { isOpenKey } from '../../core/inputs/setup-record.js';
import { typedProblem } from '../../core/inputs/field-limits.js';

  // Shows the note under `el`, or removes it when `problem` is ''. `keptText` null: the box was never answered, so nothing is in use.
  export function noteFor(el, problem, keptText) {
    noteText(el, !problem ? '' : keptText === null ? `This box ${problem}.` : `This box ${problem}. Still using ${keptText}.`, problem !== '');
  }
  // Shows `text` under `el`, or removes its note when `text` is ''. `refused`: it is about a typed text that was not used.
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
    edit.problem = typedProblem(limit, el.value, { money: el.classList.contains('money') });
    edit.typed = String(el.value).trim(); // the box can be rewritten before it is left
    // An emptied dollar box is 0 on a finished plan; one that was open when this edit began is open again.
    const reopened = edit.more !== null && edit.typed === '' && edit.more.setupRecord !== undefined && isOpenKey(edit.more, el.id);
    return edit.problem || reopened ? { before: edit.before, more: edit.more } : null;
  }
  export function settle(el, show) {
    const edit = edits.get(el);
    edits.delete(el);
    if (!edit || !edit.problem) return;
    const typed = edit.typed,
      kept = show();
    if (kept === null) {
      el.value = '';
      noteFor(el, typed ? `${edit.problem} (you typed ${typed})` : '', null);
      return;
    }
    el.value = kept;
    const problem = typed && !el.classList.contains('money') ? `${edit.problem} (you typed ${typed})` : edit.problem;
    noteFor(el, problem, el.value);
  }
