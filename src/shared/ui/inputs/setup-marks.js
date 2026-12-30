// What the sidebar shows of a plan still being filled in: empty boxes, "Not set" sliders, and the "Needed" and "Not included" marks

import { assumptionKeys } from '../../core/inputs/assumption-keys.js';
import { answerNone, isOpenKey, isTracked, keysToGive, leftOutItems, neededItems } from '../../core/inputs/setup-record.js';
import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';
import { LEFT_OUT_ITEMS } from '../../core/inputs/setup-common-items.js';
import { state } from '../../core/store.js';
import { saveInputs } from '../plans/autosave.js';
import { answerHousehold, controlFor } from '../plans/setup-panel.js';
import { answerInput, dropOldAgeNotes } from './answer-input.js';
import { sectionOf } from './category-rail.js';
import { fieldName } from './field-edit.js';
import { syncSavingKinds } from './saving-kinds.js';
import { isTyping, noteText } from './field-note.js';
import { syncContributionControls } from './sync-contribution-controls.js';
import { moneyText } from '../../core/format/money-text.js';
import { FIELDS } from '#country/ui/seam-FIELDS';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  const TENURE_BUTTONS = ['ownBtn', 'rentBtn', 'buyLaterBtn'];
  // The keys the setup or its left-out lines ask for (a function: the tables are other modules').
  const setupKeys = () => [...SETUP_ITEMS, ...LEFT_OUT_ITEMS].flatMap((item) => (item.by === null ? item.keys : [...item.keys, item.by.key]));
  // Whether the marks were drawn: a plan without a record that follows one needs them taken off once.
  let drawn = false;

  const rowOf = (el) => el.closest('.field, .range-field') ?? el;
  const isRetireAge = (key) => /^retireAge/.test(key);
  const shownValue = (key) => FIELDS.find((f) => f.key === key).out(state[key]);
  // The slider's button ("Retire at 55", "None"): answers with the value it rests on.
  function keepAsIs(key) {
    if (!isOpenKey(state, key)) return;
    answerInput(`${fieldName(key)}: ${shownValue(key).replace(/^Age /, '')}`, [key], () => {});
    syncControls();
    syncContributionControls(); // a saving slider's figure is written there
    render();
    saveInputs();
  }
  function syncSlider(el, key, open) {
    const row = rowOf(el);
    row.classList.toggle('not-set', open);
    let keep = row.querySelector(':scope > .keep-btn');
    if (!open) {
      keep?.remove();
      if (el.getAttribute('aria-valuetext') === 'Not set') el.removeAttribute('aria-valuetext');
      return;
    }
    document.getElementById(key + 'Out').textContent = 'Not set';
    el.setAttribute('aria-valuetext', 'Not set');
    if (!keep) {
      keep = document.createElement('button');
      keep.type = 'button';
      keep.className = 'btn-card keep-btn';
      keep.addEventListener('click', () => {
        keepAsIs(key);
        el.focus({ preventScroll: true });
      });
      row.append(keep);
    }
    const value = shownValue(key);
    keep.textContent = isRetireAge(key) ? value.replace(/^Age /, 'Retire at ') : state[key] === 0 ? 'None' : value;
  }
  // A list (the state or province) starts on "Choose", an entry that goes once an answer is given.
  function syncSelect(el, open) {
    const choose = el.querySelector('option[value=""]');
    if (!open) {
      choose?.remove();
      return;
    }
    if (!choose) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'Choose';
      el.prepend(option);
    }
    el.value = '';
  }
  // The household question: two buttons in place of the checkbox until it is answered.
  function syncHousehold(open) {
    const row = rowOf(document.getElementById('singlePerson'));
    let choice = document.getElementById('householdChoice');
    if (!open) {
      if (choice) {
        const hadFocus = choice.contains(document.activeElement);
        choice.remove();
        row.hidden = false;
        if (hadFocus) document.getElementById('singlePerson').focus({ preventScroll: true });
      }
      return;
    }
    if (choice) return;
    choice = document.createElement('div');
    choice.id = 'householdChoice';
    choice.className = 'field setup-choice';
    choice.innerHTML =
      '<span class="setup-choice-name" id="householdChoiceName">Who is this plan for?</span><div class="choice" role="group" aria-labelledby="householdChoiceName"><button type="button" id="householdOneBtn">One person</button><button type="button" id="householdCoupleBtn">A couple</button></div>';
    choice.querySelector('#householdOneBtn').addEventListener('click', () => answerHousehold(true));
    choice.querySelector('#householdCoupleBtn').addEventListener('click', () => answerHousehold(false));
    row.before(choice);
    row.hidden = true;
  }
  // "No other loans" beside the list's Add button, until the question is answered or a loan is there (its × takes it off).
  function syncLoans() {
    const box = document.getElementById('loanFields');
    let none = document.getElementById('loansNoneBtn');
    if (!isOpenKey(state, 'loans') || state.loans.length > 0) return none?.remove();
    if (none) return;
    none = document.createElement('button');
    none.type = 'button';
    none.id = 'loansNoneBtn';
    none.className = 'btn-card';
    none.textContent = 'No other loans';
    none.addEventListener('click', () => {
      answerInput('Other loans: none', [], (s) => {
        answerNone(s, 'loans');
      });
      syncControls();
      render();
      saveInputs();
    });
    box.after(none);
  }

  // Written after every sync of the controls: a box not answered yet is empty, whatever placeholder the plan holds for it.
  export function syncSetup() {
    dropOldAgeNotes();
    syncSavingKinds();
    if (!isTracked(state) && !drawn) return;
    // An unanswered value the plan uses all the same (the rate of a later mortgage) is shown: it is listed as an assumption.
    const assumed = assumptionKeys(state);
    for (const key of setupKeys()) {
      const open = isOpenKey(state, key) && !assumed.includes(key),
        el = document.getElementById(key);
      if (key === 'singlePerson') syncHousehold(open);
      else if (key === 'loans') syncLoans();
      else if (key === 'tenure') {
        if (open)
          for (const id of TENURE_BUTTONS) {
            document.getElementById(id).classList.remove('active');
            document.getElementById(id).setAttribute('aria-checked', 'false');
          }
      } else if (!el) continue;
      else if (el.tagName === 'SELECT') syncSelect(el, open);
      else if (el.type === 'range') syncSlider(el, key, open);
      else if (open && !(el === document.activeElement && isTyping(el))) el.value = '';
    }
    // Rows that depend on whether one owns, rents or plans to buy wait for that answer.
    if (isOpenKey(state, 'tenure')) for (const id of ['homeValueFields', 'ownerFields', 'renterFieldsShared', 'buyLaterFields', 'homeMoveGroup']) {
      const group = document.getElementById(id);
      if (group) group.hidden = true; // the home moves are the US planner's
    }
  }

  function mark(row, text) {
    const old = row.querySelector(':scope .setup-mark');
    if (text === null) return old?.remove();
    if (old) {
      if (old.textContent !== text) old.textContent = text;
      return;
    }
    const badge = document.createElement('span');
    badge.className = 'setup-mark';
    badge.textContent = text;
    const label = row.matches('label') ? row : row.querySelector('label, .setup-choice-name') ?? row;
    const after = label.querySelector('small');
    if (after) after.before(badge);
    else label.append(badge);
  }
  // An original mortgage below what is still owed was typed, yet is still needed: both its boxes say why.
  function noteLowOriginal() {
    const low = !isOpenKey(state, 'mortgagePrincipal') && neededItems(state).some((item) => item.id === 'mortgagePrincipal');
    for (const id of ['mortgagePrincipal', 'wizardMortgagePrincipal']) {
      const el = document.getElementById(id);
      if (low) noteText(el, `It can't be less than the ${moneyText(state.mortgage)} still owed.`);
      else if ('lowNote' in el.dataset) noteText(el, '');
      el.toggleAttribute('data-low-note', low);
    }
  }
  // The phone's Edit inputs tiles: how many answers each section still needs ("4 needed"), each answer under the section Enter goes to.
  // Nothing until the household question is answered, which raises the total. The tile's aria-label stays the section's name (it is read
  // in many places), so the count is its description.
  function countTiles(items) {
    const counts = new Map();
    if (!isOpenKey(state, 'singlePerson'))
      for (const item of items) {
        const section = sectionOf(controlFor(keysToGive(state, item)[0]));
        counts.set(section, (counts.get(section) ?? 0) + 1);
      }
    for (const tile of document.querySelectorAll('#categoryRail button[data-cat]')) {
      const n = counts.get(tile.dataset.cat),
        id = `tileCount-${tile.dataset.cat}`;
      let el = document.getElementById(id);
      if (n === undefined) {
        el?.remove();
        tile.removeAttribute('aria-describedby');
        continue;
      }
      if (!el) {
        el = document.createElement('span');
        el.id = id;
        el.className = 'tile-count';
        tile.append(el);
        tile.setAttribute('aria-describedby', id);
      }
      el.textContent = `${n} needed`;
    }
  }
  // Part of render(), once the group lines are written: which boxes are needed or left out, and how many in each group.
  export function renderSetupMarks() {
    if (!isTracked(state) && !drawn) return;
    drawn = isTracked(state);
    noteLowOriginal();
    syncLoans(); // a row added or taken off draws no control again
    const needed = neededItems(state);
    countTiles(needed);
    const wanted = new Map(),
      groups = new Map();
    const want = (items, text) => {
      for (const item of items)
        for (const key of text === 'Needed' ? keysToGive(state, item) : [item.keys[0]]) {
          const el = controlFor(key);
          if (!el) continue;
          wanted.set(markRow(el), text);
          if (text !== 'Needed') continue;
          const state0 = el.closest('#categoryFields > details.group')?.querySelector(':scope > summary .group-state');
          if (state0) groups.set(state0, (groups.get(state0) ?? new Set()).add(item.id));
        }
    };
    want(leftOutItems(state), 'Not included');
    want(needed, 'Needed');
    for (const old of document.querySelectorAll('#categoryFields .setup-mark')) if (!wanted.has(old.closest('[data-setup-marked]'))) {
      old.closest('[data-setup-marked]')?.removeAttribute('data-setup-marked');
      old.remove();
    }
    for (const [row, text] of wanted) {
      row.setAttribute('data-setup-marked', '');
      mark(row, text);
    }
    for (const line of document.querySelectorAll('#categoryFields .group-state.needs-answers')) {
      line.classList.remove('needs-answers');
      // A group with a summary of its own has just had it written again (renderGroupSummaries).
      if (/^\d+ needed$/.test(line.textContent)) line.textContent = '';
    }
    for (const [line, ids] of groups) {
      line.textContent = `${ids.size} needed`;
      line.classList.add('needs-answers');
    }
  }
  // Where a control's mark goes: its field row, or for the button groups and the loans the box around them.
  function markRow(el) {
    return el.closest('.field, .range-field') ?? el.closest('.choice')?.parentElement ?? el.closest('details.group')?.querySelector(':scope > summary .group-title') ?? el;
  }

  export function wireSetupMarks() {
    for (const key of setupKeys()) {
      const el = document.getElementById(key);
      if (!el || el.type !== 'range') continue;
      // A click or a key press on the slider that leaves it where it rests is an answer too. The browser also sends the slider a click
      // when its label is clicked, so only a press that began on the slider counts.
      let pressed = false;
      el.addEventListener('pointerdown', () => { pressed = true; });
      el.addEventListener('click', () => {
        if (pressed) keepAsIs(key);
        pressed = false;
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') keepAsIs(key);
        else if (e.key === 'Home' || e.key === 'End' || e.key.startsWith('Arrow') || e.key.startsWith('Page')) {
          // A key that moves the slider answers through its `input`. One that cannot (it is at its end) answers with where it rests, unless
          // something else has moved it by then.
          const shown = state[key];
          setTimeout(() => { if (state[key] === shown) keepAsIs(key); }, 0);
        }
      });
    }
  }
