// The note above the results after a plan file or an earlier save was opened: what happened, and what could not be read

import { moneyText } from '../../core/format/money-text.js';
import { FIELDS } from '#country/ui/seam-FIELDS';
import { fieldName } from '../inputs/field-edit.js';
import { syncPanelMaxHeight } from '../layout/layout-metrics.js';

  // The changes normalizeState reported, one short line each.
  function problemLines(problems) {
    return problems.map(({ key, was, now }) => {
      if (key === 'pooled') return `Retirement balances (${was.map(moneyText).join(' and ')}): saved before accounts were separate. They are now $0: enter each account under Assets.`;
      const field = FIELDS.find((f) => f.key === key),
        name = field ? fieldName(key) : key,
        money = document.getElementById(key)?.classList.contains('money'),
        show = (v) => (typeof v !== 'number' ? (v === null || v === '' ? 'nothing' : `"${String(typeof v === 'object' ? 'data' : v).slice(0, 30)}"`) : money ? moneyText(v) : String(v));
      return `${name}: the file had ${show(was)}, now ${show(now)}.`;
    });
  }
  // Shows (or replaces) the note; `action` { label, run } adds a button. Every text is set as text, since names come from a file.
  export function showPlanNote(text, { problems = [], action = null, tone = '' } = {}) {
    hidePlanNote();
    const note = document.createElement('div');
    note.id = 'planNote';
    note.className = `callout plan-note${tone ? ` plan-note-${tone}` : ''}`;
    note.setAttribute('role', 'status');
    const head = document.createElement('b');
    head.textContent = text;
    note.append(head);
    if (problems.length) {
      const list = document.createElement('ul');
      const lines = problemLines(problems);
      for (const line of [...lines.slice(0, 6), ...(lines.length > 6 ? [`and ${lines.length - 6} more.`] : [])]) {
        const li = document.createElement('li');
        li.textContent = line;
        list.append(li);
      }
      note.append(list);
    }
    if (action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'link-btn';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        hidePlanNote();
        action.run();
      });
      note.append(' ', button);
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'plan-note-close';
    close.setAttribute('aria-label', 'Close this note');
    close.textContent = '✕';
    close.addEventListener('click', hidePlanNote);
    note.append(close);
    document.getElementById('firstRunBanner').insertAdjacentElement('beforebegin', note);
    syncPanelMaxHeight();
  }
  export function hidePlanNote() {
    if (!document.getElementById('planNote')) return;
    document.getElementById('planNote').remove();
    syncPanelMaxHeight();
  }
