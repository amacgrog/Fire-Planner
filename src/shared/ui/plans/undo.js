// The undo toast, the topbar Undo control with its history menu and redo, and the undo / redo shortcuts

import { logScale } from '../../core/chart-prefs.js';
import { mode, state } from '../../core/store.js';
import { entryBefore, history, onHistoryChange, redo, redoList, undoThrough, undoTo } from '../../core/edits.js';
import { saveInputs } from './autosave.js';
import { hidePlanNote } from './plan-note.js';
import { setMode } from '../charts/chart-view-mode.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { renderDynList } from '../inputs/dynamic-lists.js';
import { isPanelDocked, openSection, sectionLabel, sectionOf, showAll } from '../inputs/category-rail.js';
import { phoneScreen } from '../layout/mobile-view.js';
import { DYN } from '#country/core/seam-DYN';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  let undoToastId = null; // the id of the entry the toast announced
  let undoToastTimer = null;
  // The toast's second sentence, "Changed in Strategy. " (or "" for none): the sections of the fields the entry changed, when
  // there are one or two of them and none is on screen. A changed field is a top-level state key whose JSON differs from the
  // entry's `before`; its element is the one with the key as its id, or a list's container. A key with no such element is
  // skipped (storedPlan, which is all the plan optimizer's plain Apply writes, and a field drawn as a button group), so
  // those changes add no sentence: an accepted limit. Nothing while every section is displayed (a search query; the tests'
  // show-all global).
  function changedSectionsText(id) {
    if (showAll) return '';
    const before = entryBefore(id);
    if (!before) return '';
    const sections = [];
    for (const key of new Set([...Object.keys(before), ...Object.keys(state)])) {
      if (JSON.stringify(before[key]) === JSON.stringify(state[key])) continue;
      const section = sectionOf(document.getElementById(Object.hasOwn(DYN, key) ? DYN[key].container : key));
      if (section && !sections.includes(section)) sections.push(section);
    }
    if (sections.length === 0 || sections.length > 2) return '';
    // On screen: the open section, in the docked panel above 820 px or on the phone's section screen.
    const showing = isPanelDocked() || phoneScreen === 'section' ? openSection : null;
    if (sections.includes(showing)) return '';
    return `Changed in ${sections.map(sectionLabel).join(' and ')}. `;
  }
  function showUndoToast(id, label) {
    const toast = document.getElementById('undoToast');
    const text = document.getElementById('undoToastText');
    if (!toast || !text) return;
    undoToastId = id;
    text.textContent = `${label}. ${changedSectionsText(id)}`;
    toast.hidden = false;
    clearTimeout(undoToastTimer);
    undoToastTimer = setTimeout(() => hideUndoToast(), 10000);
  }
  export function hideUndoToast() {
    const toast = document.getElementById('undoToast');
    if (toast) toast.hidden = true;
    clearTimeout(undoToastTimer);
    undoToastId = null;
  }
  // Redraws the page after the edit module put back an earlier state (the toast's Undo; the topbar's menu). The lists are redrawn
  // first, forced: an unforced redraw skips a list with the focus in it and an unchanged row count, which would leave its boxes
  // showing the undone values (Ctrl+Z on a focused row checkbox, an undo right after a Tab into the next box).
  export function afterRestore() {
    // "Opened ... from your file" is no longer true once an undo changes the plan.
    hidePlanNote();
    // A redraw drops the focus from a box inside a list: remember it, and give it back to the rebuilt box.
    const active = document.activeElement;
    const focusId =
      active && active.id && Object.values(DYN).some((spec) => document.getElementById(spec.container)?.contains(active)) ? active.id : null;
    Object.keys(DYN).forEach((n) => renderDynList(n, true));
    if (focusId) document.getElementById(focusId)?.focus();
    document.getElementById('logScaleToggle').checked = logScale;
    syncControls();
    syncContributionControls();
    setMode(mode);
    render();
    saveInputs();
  }
  // How long ago an entry was recorded, as the menu shows it.
  function agoText(time, now) {
    const s = Math.max(0, (now - time) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    return `${Math.floor(s / 3600)} h ago`;
  }
  // The undo and redo paths (the button, the shortcuts): the page redraws only when the edit module put back a state.
  function undoNewest() {
    if (modalOpen()) return;
    if (undoTo(0)) afterRestore();
  }
  function redoNext() {
    if (modalOpen()) return;
    if (redo(1)) afterRestore();
  }
  // One menu row: the label as the button's first text node, then the time.
  function menuRow(label, time, now, attr, value) {
    const li = document.createElement('li'),
      btn = document.createElement('button'),
      ago = document.createElement('span');
    li.setAttribute('role', 'none');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.setAttribute(attr, String(value));
    btn.textContent = label;
    ago.className = 'undo-time';
    ago.textContent = agoText(time, now);
    btn.appendChild(ago);
    li.appendChild(btn);
    return li;
  }
  function closeUndoPanel() {
    const panel = document.getElementById('undoPanel');
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.getElementById('undoMenuBtn').setAttribute('aria-expanded', 'false');
  }
  // Draws the button, the menu button and both lists from the edit module's history (on every history event and on open).
  function drawUndoControl() {
    const btn = document.getElementById('undoBtn');
    if (!btn) return;
    const menuBtn = document.getElementById('undoMenuBtn'),
      past = history(),
      next = redoList(),
      now = Date.now();
    btn.disabled = past.length === 0;
    btn.title = past.length ? `Undo: ${past[0].label}` : 'Nothing to undo';
    menuBtn.disabled = past.length === 0 && next.length === 0;
    document.getElementById('undoList').replaceChildren(...past.map((e) => menuRow(e.label, e.time, now, 'data-undo-id', e.id)));
    document.getElementById('redoList').replaceChildren(...next.map((e, i) => menuRow(e.label, e.time, now, 'data-redo-index', i)));
    document.getElementById('redoSection').hidden = next.length === 0;
    if (menuBtn.disabled) closeUndoPanel();
  }
  // A modal dialog is showing (the wizard, the cash-flow dialog): the page behind it is not the user's to undo.
  function modalOpen() {
    return [...document.querySelectorAll('[aria-modal="true"]')].some((el) => el.getClientRects().length > 0);
  }
  // A key typed here edits text, so Ctrl+Z belongs to the field (a slider, checkbox or radio keeps the focus after a drag or a
  // click and does not count).
  const TEXT_INPUT_TYPES = ['text', 'number', 'search', 'email', 'tel', 'url', 'password', 'date', 'month'];
  function editsText(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable || el.closest('[contenteditable]')) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag !== 'INPUT') return false;
    const type = (el.getAttribute('type') || '').toLowerCase();
    return type === '' || TEXT_INPUT_TYPES.includes(type);
  }
  // Ctrl+Z / Cmd+Z undo; Ctrl+Y, Ctrl+Shift+Z and Cmd+Shift+Z redo; not in a text field, while a dialog is open, or for a key another handler took.
  function onUndoKey(e) {
    if (e.defaultPrevented || e.isComposing) return;
    if (!(e.ctrlKey || e.metaKey) || e.altKey || typeof e.key !== 'string') return;
    const k = e.key.toLowerCase(),
      isUndo = k === 'z' && !e.shiftKey,
      isRedo = (k === 'y' && e.ctrlKey && !e.shiftKey) || (k === 'z' && e.shiftKey);
    if (!isUndo && !isRedo) return;
    if (editsText(e.target)) return;
    if (modalOpen()) return;
    if (!(isUndo ? undoTo(0) : redo(1))) return;
    e.preventDefault();
    afterRestore();
  }
  // load-time: looks up a static element; reads nothing a statement writes.
  const undoToastBtnEl = document.getElementById('undoToastBtn');
  export function wireUndoButton() {
    // A toasting entry shows the toast; any other newer entry (its Undo would also undo that one), an undo, and a stash or
    // restore of the history (a preview mode) hide it. An extended "Other changes" entry keeps its id, but it never toasts, so
    // it is never the toast's entry. Every event redraws the topbar control.
    onHistoryChange((ev) => {
      if (ev.kind === 'record' && ev.toast) showUndoToast(ev.id, ev.label);
      else if (ev.kind === 'record' ? ev.id !== undoToastId : ev.kind === 'undo' || ev.kind === 'clear' || ev.kind === 'restore') {
        hideUndoToast();
      }
      drawUndoControl();
    });
    if (undoToastBtnEl) {
      undoToastBtnEl.addEventListener('click', () => {
        if (modalOpen()) return; // the toast floats above the wizard: its Undo would end the wizard's group early
        const id = undoToastId;
        hideUndoToast();
        if (id === null || !undoThrough(id)) return;
        afterRestore();
      });
    }
    const dd = document.getElementById('undoDd');
    if (dd) {
      const menuBtn = document.getElementById('undoMenuBtn'),
        panel = document.getElementById('undoPanel');
      document.getElementById('undoBtn').addEventListener('click', undoNewest);
      menuBtn.addEventListener('click', () => {
        if (modalOpen()) return; // the wizard's group must not end early (a keyboard user can Tab past it)
        if (!panel.hidden) {
          closeUndoPanel();
          return;
        }
        drawUndoControl();
        if (menuBtn.disabled) return;
        // Where the panel sits on a narrow screen (fixed, below the control).
        panel.style.setProperty('--undo-panel-top', `${Math.round(menuBtn.getBoundingClientRect().bottom + 6)}px`);
        panel.hidden = false;
        menuBtn.setAttribute('aria-expanded', 'true');
      });
      panel.addEventListener('click', (e) => {
        const row = e.target.closest('button');
        if (!row || modalOpen()) return;
        const hadFocus = panel.contains(document.activeElement);
        closeUndoPanel();
        if (row.hasAttribute('data-undo-id')) {
          if (undoThrough(Number(row.getAttribute('data-undo-id')))) afterRestore();
        } else if (row.hasAttribute('data-redo-index')) {
          if (redo(Number(row.getAttribute('data-redo-index')) + 1)) afterRestore();
        }
        if (hadFocus) menuBtn.focus();
      });
      document.addEventListener('click', (e) => {
        if (!dd.contains(e.target)) closeUndoPanel();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const hadFocus = panel.contains(document.activeElement);
        closeUndoPanel();
        if (hadFocus) menuBtn.focus();
      });
      drawUndoControl();
    }
    document.addEventListener('keydown', onUndoKey);
  }
