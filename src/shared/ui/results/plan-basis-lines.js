// The two lines under a new plan's verdict: the income left out for now, and the assumptions its owner was not asked about

import { assumptionKeys } from '../../core/inputs/assumption-keys.js';
import { itemName, leftOutItems } from '../../core/inputs/setup-record.js';
import { state } from '../../core/store.js';
import { fieldName, fieldValueText } from '../inputs/field-edit.js';
import { revealField } from '../inputs/reveal-field.js';
import { controlFor, giveNone } from '../plans/setup-panel.js';
import { LEFT_OUT_NOTE } from '#country/ui/seam-LEFT_OUT_NOTE';
import { FIELDS } from '#country/ui/seam-FIELDS';

  // The names of what is left out, for a sentence: "pensions, employer match", or "Partner B's pension".
  export function leftOutText() {
    const names = [...new Set(leftOutItems(state).map((item) => (item.id === 'pension' ? itemName(state, item) : item.label)))];
    return names.map((name) => (name.startsWith('Partner') ? name : name[0].toLowerCase() + name.slice(1))).join(', ');
  }
  // What the country adds, when pensions are among them (they decide the benefits that depend on income).
  export const leftOutNote = () => (leftOutItems(state).some((item) => item.id === 'pension') ? LEFT_OUT_NOTE : '');
  function linkButton(text, name, run) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'link-btn';
    btn.textContent = text;
    btn.setAttribute('aria-label', name);
    btn.addEventListener('click', run);
    return btn;
  }
  function paintLeftOut() {
    const box = document.getElementById('planVerdictLeft'),
      items = leftOutItems(state),
      shown = items.map((item) => itemName(state, item)).join('|');
    box.hidden = items.length === 0;
    if (box.dataset.shown === shown) return;
    const hadFocus = box.contains(document.activeElement);
    box.dataset.shown = shown;
    const list = document.createElement('ul');
    for (const item of items) {
      const li = document.createElement('li'),
        name = itemName(state, item);
      li.append(
        `${name}: `,
        linkButton('Add', `Add ${name}`, () => revealField(controlFor(item.keys[0]))),
        ' · ',
        linkButton('None', `None: ${name}`, () => giveNone(item)),
      );
      list.append(li);
    }
    box.replaceChildren(items.length ? `Left out for now: ${leftOutText()}. Leaving out income makes these results look worse than they are.${leftOutNote()}` : '', ...(items.length ? [list] : []));
    if (hadFocus) (box.querySelector('button') ?? document.querySelector('#planVerdictAssumptions summary')).focus({ preventScroll: true });
  }
  const BASIS = { atClaim: 'the amount at the start age', at65: 'the amount at 65', pia: 'the amount at full retirement age' };
  const BENEFIT = { ss: 'Social Security', cpp: 'CPP', oas: 'OAS' };
  // One assumption's words; the choices, and names that say little outside their place in the sidebar, are written out.
  function assumptionText(key) {
    const who = state.singlePerson ? '' : `, Partner ${key.slice(-1)}`,
      choice = key.match(/^(ss|cpp|oas)BenefitBasis|^(k401|ira)Type/);
    if (choice?.[1]) return [`${BENEFIT[choice[1]]} you entered${who}`, BASIS[state[key]]];
    if (choice?.[2]) return [`New ${choice[2] === 'ira' ? 'IRA' : '401(k)'} saving${who}`, state[key] === 'roth' ? 'Roth' : 'traditional'];
    if (/^lifeExpectancy/.test(key)) return [`Plan through${who}`, `age ${state[key]}`];
    if (key === 'buyCash') return ['Paying for the new home', state.buyCash ? 'in cash' : 'with a mortgage'];
    if (key === 'buyTerm') return ['New mortgage', `${state.buyTerm} years`];
    if (key === 'filingStatus') return ['Filing status', state.filingStatus === 'mfj' ? 'married filing jointly' : 'two single filers'];
    if (key === 'healthcareMode') return ['Health insurance before 65', 'the average price for your state and age'];
    if (key === 'acaEnabled') return ['ACA subsidy', 'not counted'];
    if (/^rothIraBasis/.test(key) && state[key] === 0) return [fieldName(key), 'half the balance'];
    const field = FIELDS.find((f) => f.key === key),
      value = fieldValueText(field, state[key]),
      percent = /^\d/.test(value) && !/[%$]/.test(value) && /Rate$|Return$|Yield$|Growth$|inflation$|Inflation$|Pct$|^inflation$|^basisRatio$/.test(key);
    return [fieldName(key).replace(/,?\s*%$/, ''), percent ? `${value}%` : /Years$/.test(key) ? `${value} years` : value];
  }
  // The control of a choice made with buttons, or the field itself.
  function controlOf(key) {
    const type = key.match(/^(k401|ira)Type([AB])$/);
    if (type) return document.getElementById(`${type[1]}TraditionalBtn${type[2]}`);
    return document.getElementById({ filingStatus: 'mfjBtn', buyCash: 'buyMortgageBtn' }[key] ?? key);
  }
  // How the home pays once the savings are gone (takeHomeEquity), for a household that owns one or will: a rule, so it has no field to change.
  const HOME_RULE = "If your savings run out: the plan spends your home's value, less the mortgage, a year at a time. It counts no selling costs, tax, loan interest or rent.";
  function paintAssumptions() {
    const box = document.getElementById('planVerdictAssumptions'),
      keys = assumptionKeys(state),
      rows = keys.map((key) => [key, ...assumptionText(key)]),
      homeRule = keys.length > 0 && state.tenure !== 'rent',
      shown = JSON.stringify([rows, homeRule]);
    box.hidden = rows.length === 0;
    if (box.dataset.shown === shown) return;
    box.dataset.shown = shown;
    box.querySelector('ul').replaceChildren(
      ...rows.map(([key, name, value]) => {
        const li = document.createElement('li');
        li.append(`${name}: `, linkButton(value, `Change ${name}, now ${value}`, () => revealField(controlOf(key))));
        return li;
      }),
    );
    if (homeRule) {
      const li = document.createElement('li');
      li.textContent = HOME_RULE;
      box.querySelector('ul').append(li);
    }
  }
  // An unfinished plan keeps neither line.
  export function wireBasisLines() {
    document.addEventListener('plan-unfinished', () => {
      for (const id of ['planVerdictLeft', 'planVerdictAssumptions']) {
        const box = document.getElementById(id);
        box.hidden = true;
        delete box.dataset.shown;
        (box.querySelector(':scope > summary + ul') ?? box).replaceChildren();
      }
    });
  }
  // Part of a full or light render of a finished plan. Both lines are hidden on a plan from before the setup record.
  export function paintBasisLines() {
    paintLeftOut();
    paintAssumptions();
  }
