// Wiring for the bond reserve buy start buttons (before retirement / now), the sizing buttons (full expenses / net of benefits), the method panel's US-only clauses (bond buy and down year) and the scenario Withdrawals tip's down-market sentence

import { applyEdit } from '../../../shared/core/edits.js';
import { choiceEditLabel } from '../../../shared/ui/inputs/field-edit.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import { render } from '../results/render.js';
import { syncControls } from './sync-controls.js';

  function setBondBuyStart(value) {
    applyEdit(choiceEditLabel('Start buying the bonds', 'bondBuyStart', { retire: 'bondBuyRetireBtn', now: 'bondBuyNowBtn' }), (s) => {
      s.bondBuyStart = value;
    });
    syncControls();
    render();
    saveInputs();
  }

  function setBondSizing(value) {
    applyEdit(choiceEditLabel('Size the bonds on', 'bondSizing', { gross: 'bondSizeGrossBtn', net: 'bondSizeNetBtn' }), (s) => {
      s.bondSizing = value;
    });
    syncControls();
    render();
    saveInputs();
  }

  export function wireBondBuyButtons() {
    document.getElementById('bondSizeGrossBtn').addEventListener('click', () => setBondSizing('gross'));
    document.getElementById('bondSizeNetBtn').addEventListener('click', () => setBondSizing('net'));
    document.getElementById('bondBuyRetireBtn').addEventListener('click', () => setBondBuyStart('retire'));
    document.getElementById('bondBuyNowBtn').addEventListener('click', () => setBondBuyStart('now'));
    insertBondBuyMethodClause();
    insertScenarioDownMarketClause();
    insertMethodDownYearClause();
  }

  // The shared method text (the methodAssumptions partial) gets a clause that only the US planner offers, inserted here so
  // Canada's page never has it: "It is built in the years before retirement (or from now, if you choose) by moving ...".
  function insertBondBuyMethodClause() {
    const anchor = 'built in the years before retirement',
      li = [...document.querySelectorAll('li')].find((el) => el.textContent.includes(anchor) && el.textContent.startsWith('The bond reserve is sized'));
    const text = li && [...li.childNodes].find((n) => n.nodeType === 3 && n.data.includes(anchor));
    if (!text) throw new Error('bond-buy-buttons: the method text for #bondBuyMethodClause is missing');
    const span = document.createElement('span');
    span.id = 'bondBuyMethodClause';
    span.textContent = ' (or from now, if you choose)';
    li.insertBefore(span, text.splitText(text.data.indexOf(anchor) + anchor.length));
  }

  // The scenario card's Withdrawals tip (shared partial) gets a sentence that only the US planner has, since only the US has the
  // down-market setting; set here so Canada's page never has it.
  function insertScenarioDownMarketClause() {
    const tip = document.querySelector('#marketScenarioCard .ms-label .info-tip');
    if (!tip || !tip.dataset.tip.includes('in a year stocks fall')) throw new Error('bond-buy-buttons: the scenario Withdrawals tip is missing');
    tip.dataset.tip += ' With "Spend bonds first when stocks are down" set (Retirement bonds), a down year is a market that far below its peak instead (judged on last year\'s close, so a crash\'s first year still draws stocks first).';
  }

  // The shared methods note says "a down year is paid from cash and bonds first"; with the down-market setting the US adds what a
  // down year then is (hidden unless the setting is on; render.js shows it beside the history note's clause).
  function insertMethodDownYearClause() {
    const li = [...document.querySelectorAll('li')].find((el) => el.textContent.startsWith('Taxes and withdrawals follow your balances'));
    if (!li) throw new Error('bond-buy-buttons: the methods note for .bond-drawdown-clause is missing');
    const span = document.createElement('span');
    span.className = 'bond-drawdown-clause';
    span.hidden = true;
    span.textContent = ' With your setting for spending bonds first, a down year is one that follows stocks ending, after inflation, more than that share below their peak since the plan began.';
    li.append(span);
  }
