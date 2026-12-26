// Wiring for the bond reserve buy start buttons (before retirement / now), the sizing buttons (full expenses / net of benefits), and the clauses the method panel and the scenario Withdrawals tip gain from the buy start, the down-market setting, the glide and the cap

import { applyEdit } from '../../core/edits.js';
import { choiceEditLabel } from './field-edit.js';
import { saveInputs } from '../plans/autosave.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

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

  export function wireBondBuyButtons({ group = 'Retirement bonds', from = 'after retirement', capFrom = 'from retirement on' } = {}) {
    document.getElementById('bondSizeGrossBtn').addEventListener('click', () => setBondSizing('gross'));
    document.getElementById('bondSizeNetBtn').addEventListener('click', () => setBondSizing('net'));
    document.getElementById('bondBuyRetireBtn').addEventListener('click', () => setBondBuyStart('retire'));
    document.getElementById('bondBuyNowBtn').addEventListener('click', () => setBondBuyStart('now'));
    insertBondBuyMethodClause();
    insertScenarioDownMarketClause(group);
    insertMethodDownYearClause();
    insertHeldStatementClauses(group, from, capFrom);
  }

  // The shared method text (the methodAssumptions partial) gets a clause: "It is built in the years before retirement (or from now, if you choose) by moving ...".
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

  // The scenario card's Withdrawals tip (shared partial) gets a sentence on the down-market setting.
  function insertScenarioDownMarketClause(group) {
    const tip = document.querySelector('#marketScenarioCard .ms-label .info-tip');
    if (!tip || !tip.dataset.tip.includes('in a year stocks fall')) throw new Error('bond-buy-buttons: the scenario Withdrawals tip is missing');
    tip.dataset.tip += ` With "Spend bonds first when stocks are down" set (${group}), a down year is a market that far below its peak instead (judged on last year's close, so a crash's first year still draws stocks first).`;
  }

  // The shared methods note says "a down year is paid from cash and bonds first"; with the down-market setting it adds what a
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

  // The shared methods note says the reserve is "kept at that size" and that there is "no glide path"; the scenario Withdrawals tip
  // says the reserve is refilled in an up year. With the glide or the cap set those are no longer the whole story, so this adds
  // a hidden clause to each (render.js shows .bond-held-glide-clause while the glide is on, .bond-held-cap-clause while the cap is on).
  function insertHeldStatementClauses(group, from, capFrom) {
    const sized = [...document.querySelectorAll('li')].find((el) => el.textContent.startsWith('The bond reserve is sized'));
    if (!sized) throw new Error('bond-buy-buttons: the methods notes for .bond-held-glide-clause are missing');
    const add = (li, cls, text) => {
      const span = document.createElement('span');
      span.className = cls;
      span.hidden = true;
      span.textContent = text;
      li.append(span);
    };
    add(sized, 'bond-held-glide-clause', ` With a glide set, it is not kept at that size: ${from} it moves into stocks over the years you chose, until it reaches 0.`);
    add(sized, 'bond-held-cap-clause', ` With a cap set, it is held at no more than that share of your savings ${capFrom}.`);
    const tip = document.querySelector('#marketScenarioCard .ms-label .info-tip');
    if (!tip || !tip.dataset.tip.includes('the bond reserve is refilled')) throw new Error('bond-buy-buttons: the scenario Withdrawals tip is missing');
    tip.dataset.tip += ` With a glide set (${group}), the refill only goes up to the falling size of the glide, and anything above it moves into stocks, in down years too. With a cap set, the refill only goes up to the capped size.`;
  }
