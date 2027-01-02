// The panel that stands in for the results while the plan still needs answers: the welcome, then the list of what is missing

import { loanMissing } from '../../core/income/spending-and-loans.js';
import { answerEstimate, answerNone, answerTypical, answerUsualAge, estimateFor, isOpenKey, itemName, keysToGive, leftOutItems, neededItems, nothingAnswered, pensionLeftOutFor, typicalAmount, usualAgeFor } from '../../core/inputs/setup-record.js';
import { shownKey } from '../../core/inputs/saving-kind.js';
import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';
import { defaults } from '#country/core/seam-defaults';
import { moneyText } from '../../core/format/money-text.js';
import { state } from '../../core/store.js';
import { answerInput } from '../inputs/answer-input.js';
import { revealField } from '../inputs/reveal-field.js';
import { syncContributionControls } from '../inputs/sync-contribution-controls.js';
import { phoneScreen, setMobileView, showPhoneScreen } from '../layout/mobile-view.js';
import { paintPlanStatusBar } from '../results/plan-status-bar.js';
import { cancelDeferredRender, clearStale } from '../results/render-scheduler.js';
import { continueWizard } from '../wizard.js';
import { saveInputs } from './autosave.js';
import { clearResults } from './clear-results.js';
import { answersToGo, notReadyText, planReady } from './plan-ready.js';
import { hidePlanNote, showPlanNote } from './plan-note.js';
import { renderScenarioList } from './scenarios.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  const $ = (id) => document.getElementById(id);
  // Whether the page last drew an unfinished plan. The render that brings the results back must be a full one (comesReady).
  let unfinished = false;
  // The count the scenario card was last drawn with.
  let countShown = '';
  // What the last refusal was about, so its note keeps the right count and goes with the last answer.
  let refusedFor = '';
  export const comesReady = () => unfinished && planReady();

  // Called by each country's render() after the sidebar's part. True: the plan needs answers, the panel shows and there is nothing to work
  // out. False: the results may be drawn (the panel is gone).
  export function gateResults() {
    const panel = $('setupPanel'),
      content = document.querySelector('.content');
    if (planReady()) {
      if (!unfinished) return false;
      unfinished = false;
      if (refusalNote()) hidePlanNote();
      const hadFocus = panel.contains(document.activeElement);
      content.classList.remove('plan-unfinished');
      panel.hidden = true;
      lockResultButtons(false);
      renderScenarioList();
      if (hadFocus) {
        const verdict = $('planVerdict');
        if (!verdict.hasAttribute('tabindex')) verdict.setAttribute('tabindex', '-1');
        verdict.focus({ preventScroll: true });
        verdict.scrollIntoView({ block: 'nearest' });
      }
      return false;
    }
    cancelDeferredRender();
    clearStale();
    if (!unfinished) {
      unfinished = true;
      content.classList.add('plan-unfinished');
      panel.hidden = false;
      clearResults();
      lockResultButtons(true);
      countShown = '';
      // Explore and a card's screen have nothing to show.
      if (phoneScreen === 'explore' || phoneScreen === 'card') showPhoneScreen('dashboard', { push: false });
    }
    paintPanel(panel);
    if (countShown !== answersToGo()) {
      countShown = answersToGo();
      renderScenarioList();
      const note = refusalNote();
      if (note) note.querySelector('b').textContent = notReadyText(refusedFor);
    }
    paintPlanStatusBar(answersToGo());
    return true;
  }

  // Print, Export and the phone's Explore stay reachable by keyboard and say why they do nothing (refuseUnfinished).
  function lockResultButtons(locked) {
    for (const id of ['printReportBtn', 'exportCsvBtn', 'exploreBtn']) {
      const btn = $(id);
      if (locked) btn.setAttribute('aria-disabled', 'true');
      else btn.removeAttribute('aria-disabled');
      btn.title = locked ? 'There are no results yet: your plan needs a few more answers' : '';
    }
  }
  const refusalNote = () => document.querySelector('#planNote[data-refusal]');
  // Says why, for a control whose results do not exist yet. True when it did.
  export function refuseUnfinished(what) {
    if (planReady()) return false;
    showPlanNote(notReadyText(what), { action: { label: 'Show what is missing', run: openSetupPanel } });
    refusedFor = what;
    document.getElementById('planNote').dataset.refusal = '';
    return true;
  }

  // Shows the panel from anywhere: the status bar, a link to a card.
  export function openSetupPanel() {
    setMobileView('dashboard');
    $('setupPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('setupPanelTitle').focus({ preventScroll: true });
  }

  // The control that takes a key's answer in the sidebar.
  export function controlFor(key) {
    if (key === 'singlePerson') return $('householdOneBtn') ?? $('singlePerson');
    if (key === 'tenure') return $('ownBtn');
    if (key === 'pensionCoverage') return $(state.singlePerson ? 'pensionYearlyA' : 'pensionNoneBtn');
    if (key === 'loans') {
      // The first amount a loan already there still needs, else the Add button.
      const i = state.loans.findIndex((_, k) => loanMissing(state, k) !== null),
        box = i < 0 ? null : document.querySelector(`#loanFields [data-dyn-i="${i}"][data-dyn-k="${loanMissing(state, i)}"]`);
      return box ?? document.querySelector('#loanFields [data-dyn-add]') ?? $('loanFields');
    }
    return $(shownKey(state, key));
  }
  // An answer given by a button: one edit, then everything redrawn.
  export function answerBy(label, write) {
    let done = false;
    answerInput(label, [], (s) => {
      done = write(s);
    });
    if (done === false) return;
    syncControls();
    syncContributionControls();
    render();
    saveInputs();
  }
  export const giveNone = (item) => answerBy(`${itemName(state, item)}: none`, (s) => answerNone(s, item.id));

  // The setup's "None in the ones left blank": one edit for all of them.
  export const answerNoneAll = (items) => answerBy('The rest: none', (s) => items.map((item) => answerNone(s, item.id)).some(Boolean));

  function button(text, name, run, row) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-card';
    btn.textContent = text;
    btn.setAttribute('aria-label', name);
    btn.addEventListener('click', () => {
      // The focus goes to the row that takes this one's place.
      const index = row === null ? -1 : [...document.querySelectorAll('#setupPanel .setup-row')].indexOf(row);
      run();
      if (index < 0 || $('setupPanel').hidden || row.isConnected) return;
      const rows = document.querySelectorAll('#setupPanel .setup-row');
      (rows[Math.min(index, rows.length - 1)]?.querySelector('button') ?? $('setupPanelTitle')).focus();
    });
    return btn;
  }

  // With a loan in the list there is no None: it would delete the row (its × does that, and frees an asset that names it).
  // The answers a button can give for an item: None, Use typical, and OAS's full amount. An amount already there offers none of them.
  export function quickAnswers(item, { always = false } = {}) {
    const name = itemName(state, item),
      amount = item.keys[0],
      list = [];
    if (item.id === 'loans' && state.loans.length > 0) return list;
    if (!always && item.none !== null && !isOpenKey(state, Object.keys(item.none)[0])) return list;
    const other = item.id === 'pension' ? pensionLeftOutFor(state) : null;
    if (item.none !== null) list.push({ label: other === null ? 'None' : `None for Partner ${other}`, name: `None: ${name}`, run: () => giveNone(item) });
    const typical = typicalAmount(state, item);
    if (typical !== null)
      list.push({ label: `Use typical: ${moneyText(typical)}`, name: `Use typical for ${name}: ${moneyText(typical)} a year`, run: () => answerBy(`${name}: typical, ${moneyText(typical)}`, (s) => answerTypical(s, item.id)) });
    const estimate = estimateFor(state, item);
    if (estimate !== null)
      list.push({ label: `Rough estimate: ${moneyText(estimate.amount)}`, name: `Use a rough estimate for ${name}: ${moneyText(estimate.amount)} a month`, run: () => answerBy(`${name}: a rough estimate, ${moneyText(estimate.amount)}`, (s) => answerEstimate(s, item.id)) });
    if (/^oasMonthly/.test(amount))
      list.push({ label: `Full amount: ${moneyText(defaults[amount])}`, name: `Full amount for ${name}: ${moneyText(defaults[amount])} a month`, run: () => answerFull(amount, defaults[amount], name) });
    return list;
  }
  // The usual start age for a benefit that lacks only that, or null.
  export function usualAgeAnswer(item) {
    const age = usualAgeFor(state, item),
      name = itemName(state, item);
    return age === null ? null : { label: `Use ${age}`, why: item.usualAge.why, name: `Use ${age} (${item.usualAge.why}) as the start age for ${name}`, run: () => answerBy(`${name}: start age ${age}`, (s) => answerUsualAge(s, item.id)) };
  }
  export const typicalText = (item) => (item.id === 'healthcare' ? `Typical: the average for ${state.singlePerson ? 'one person' : 'two people'} aged 60, before any subsidy` : 'Typical: Part B, a drug plan and a supplement');

  function neededRow(item) {
    const li = document.createElement('li'),
      name = itemName(state, item),
      give = keysToGive(state, item),
      text = document.createElement('span'),
      buttons = document.createElement('span');
    li.className = 'setup-row';
    li.dataset.item = item.id;
    text.className = 'setup-row-name';
    buttons.className = 'setup-row-buttons';
    // Part of the item is there: the row asks for the rest.
    const rest = give.length < item.keys.length && give[0].includes('StartAge') ? `${name}: the age it starts` : name;
    text.textContent = rest;
    if (item.id === 'mortgagePrincipal' && !isOpenKey(state, 'mortgagePrincipal')) text.append(small(`It can't be less than the ${moneyText(state.mortgage)} still owed`));
    if (item.id === 'loans' && state.loans.length > 0) text.append(small('A loan you added still needs its amounts'));
    if (item.id === 'household') {
      for (const [label, value] of [['One person', true], ['A couple', false]])
        buttons.append(button(label, label, () => answerHousehold(value), li));
    } else {
      buttons.append(button('Enter', `Enter ${rest}`, () => revealField(controlFor(keysToGive(state, item)[0])), null));
      for (const { label, name: full, run } of quickAnswers(item)) buttons.append(button(label, full, run, li));
      const usual = usualAgeAnswer(item);
      if (usual !== null) {
        buttons.append(button(usual.label, usual.name, usual.run, li));
        text.append(small(`${usual.label.slice(4)} is ${usual.why}`));
      }
      if (typicalAmount(state, item) !== null) text.append(small(typicalText(item)));
      if (isOpenKey(state, item.keys[0]) && estimateFor(state, item) !== null) text.append(small("The estimate takes a career at about today's pay"));
    }
    li.append(text, buttons);
    return li;
  }
  function small(text) {
    const el = document.createElement('small');
    el.textContent = text;
    return el;
  }
  // What a couple's pension cover was when the plan was made one person's: switched back untouched, it stays as it was.
  let coupleHad = null;
  export function answerHousehold(single) {
    answerInput(single ? 'One person' : 'A couple', ['singlePerson'], (s) => {
      // One person's pension is paid whatever the coverage says; a couple's only when it names the partner.
      const has = `${s.pensionCoverage} ${s.pensionYearlyA}`;
      if (single && !s.singlePerson) coupleHad = has;
      if (!single && s.singlePerson && s.pensionYearlyA > 0 && has !== coupleHad) s.pensionCoverage = { none: 'a', b: 'both' }[s.pensionCoverage] ?? s.pensionCoverage;
      s.singlePerson = single;
    });
    syncControls();
    syncContributionControls();
    render();
    saveInputs();
  }
  function answerFull(key, amount, name) {
    answerInput(`${name}: the full amount`, [key], (s) => {
      s[key] = amount;
    });
    syncControls();
    render();
    saveInputs();
  }
  // The rows of the income left out, for the panel and the line by the verdict.
  export function leftOutRow(item) {
    const li = document.createElement('li'),
      name = itemName(state, item),
      text = document.createElement('span'),
      buttons = document.createElement('span');
    li.className = 'setup-row';
    li.dataset.item = item.id;
    text.className = 'setup-row-name';
    text.textContent = name;
    buttons.className = 'setup-row-buttons';
    buttons.append(button('Add', `Add ${name}`, () => revealField(controlFor(item.keys[0])), null), button('None', `None: ${name}`, () => giveNone(item), li));
    li.append(text, buttons);
    return li;
  }

  // Any render() can land while a button of the panel is pressed: leaving a typed box for it, the input panel's column coming to rest. The
  // browser makes no click when the button under the press is replaced or moves away, so the list waits for the press to end.
  const PRESS_END_MS = 300; // a tap's click comes a moment after the finger is up
  let pressing = false,
    paintWaits = false,
    pressTimer = null;
  function endPress() {
    clearTimeout(pressTimer);
    pressing = false;
    if (paintWaits && unfinished) paintPanel($('setupPanel'));
    paintWaits = false;
  }
  function wirePress(panel) {
    panel.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('button')) return;
      clearTimeout(pressTimer);
      pressing = true;
    });
    // The button's own listener runs next, and draws the list for its answer.
    panel.addEventListener('click', () => { pressing = false; }, true);
    document.addEventListener('click', endPress);
    document.addEventListener('pointercancel', endPress);
    // A press that ended off its button makes no click on it.
    document.addEventListener('pointerup', () => {
      clearTimeout(pressTimer);
      if (pressing) pressTimer = setTimeout(endPress, PRESS_END_MS);
    });
  }
  // Makes the children of `box` read as `next`, and leaves each one that already does in place, so a button keeps the focus. Both are in the
  // setup's order. The buttons kept read the plan when they are pressed, never what they were drawn with.
  function updateChildren(box, next) {
    let at = box.firstElementChild;
    for (const node of next) {
      const group = node.dataset.group;
      let same = at;
      while (same && !same.isEqualNode(node) && !(group !== undefined && same.dataset.group === group)) same = same.nextElementSibling;
      if (!same) {
        box.insertBefore(node, at);
        continue;
      }
      while (at !== same) {
        const gone = at;
        at = at.nextElementSibling;
        gone.remove();
      }
      if (!same.isEqualNode(node)) updateChildren(same, [...node.children]);
      at = same.nextElementSibling;
    }
    while (at) {
      const gone = at;
      at = at.nextElementSibling;
      gone.remove();
    }
  }

  function paintPanel(panel) {
    if (pressing) {
      paintWaits = true;
      return;
    }
    paintWaits = false;
    const needed = neededItems(state),
      welcome = nothingAnswered(state),
      title = welcome ? 'Will your money last as long as you do?' : `Your plan needs ${needed.length} more ${needed.length === 1 ? 'answer' : 'answers'}`;
    if ($('setupPanelTitle').textContent !== title) $('setupPanelTitle').textContent = title;
    $('setupPanelText').textContent = welcome
      ? 'Answer a few questions about your money and this page shows how long it lasts, and what would change that. It takes about ten minutes, and rough figures are fine. You can also fill in the boxes yourself, in any order.'
      : 'Your results show here once these are in. Rough figures are fine.';
    panel.dataset.view = welcome ? 'welcome' : 'list';
    $('setupWelcome').hidden = !welcome;
    $('setupList').hidden = welcome;
    if (welcome) return;
    // The groups with nothing left, in the setup's order.
    const open = new Set(needed.map((item) => item.group)),
      done = [...new Set(SETUP_ITEMS.map((item) => item.group))].filter((group) => !open.has(group));
    $('setupFinished').textContent = done.length ? `Done: ${done.join(', ')}.` : '';
    updateChildren(
      $('setupRows'),
      [...open].flatMap((group) => {
        const head = document.createElement('h3'),
          list = document.createElement('ul');
        head.textContent = group;
        list.className = 'setup-rows';
        list.dataset.group = group;
        list.append(...needed.filter((item) => item.group === group).map(neededRow));
        return [head, list];
      }),
    );
    const left = leftOutItems(state);
    $('setupLeftOut').hidden = left.length === 0;
    updateChildren($('setupLeftRows'), left.map(leftOutRow));
  }

  export function wireSetupPanel() {
    wirePress($('setupPanel'));
    // What was checked, in the verdict's own words: its sentence and its link (the nodes, since the phone hides the verdict's element).
    $('setupChecked').replaceChildren(...document.querySelector('#planVerdictChecked .checked-full').cloneNode(true).childNodes);
    $('setupChecked').querySelector('a').id = 'setupCheckedLink';
    // The note about Explore belongs to the phone's dashboard; every screen but it shows the plan note on top.
    document.addEventListener('phone-screen-change', () => { if (refusalNote()) hidePlanNote(); });
    $('setupStartBtn').addEventListener('click', () => $('wizardBtn').click());
    $('setupContinueBtn').addEventListener('click', () => continueWizard(keysToGive(state, neededItems(state)[0])[0]));
    $('setupImportBtn').addEventListener('click', () => $('importScenarioInput').click());
  }
