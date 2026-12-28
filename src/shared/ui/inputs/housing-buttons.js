// Wiring for the housing tenure buttons

import { applyEdit } from '../../core/edits.js';
import { answerInput } from './answer-input.js';
import { choiceEditLabel } from './field-edit.js';
import { saveInputs } from '../plans/autosave.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  function setTenure(tenure) {
    answerInput(choiceEditLabel('Housing', 'tenure', { own: 'ownBtn', rent: 'rentBtn', rentThenBuy: 'buyLaterBtn' }), ['tenure'], (s) => {
      s.tenure = tenure;
    });
    syncControls();
    render();
    saveInputs();
  }
  function setBuyPriceBasis(value) {
    applyEdit(choiceEditLabel('Home price basis', 'buyPriceBasis', { market: 'buyMarketBtn', budget: 'buyBudgetBtn' }), (s) => {
      s.buyPriceBasis = value;
    });
    syncControls();
    render();
    saveInputs();
  }
  function setBuyCash(value) {
    applyEdit(choiceEditLabel('Home purchase', 'buyCash', { false: 'buyMortgageBtn', true: 'buyCashBtn' }), (s) => {
      s.buyCash = value;
    });
    syncControls();
    render();
    saveInputs();
  }
  export function wireHousingButtons() {
    document.getElementById('buyMarketBtn').addEventListener('click', () => setBuyPriceBasis('market'));
    document.getElementById('buyBudgetBtn').addEventListener('click', () => setBuyPriceBasis('budget'));
    document.getElementById('ownBtn').addEventListener('click', () => setTenure('own'));
    document.getElementById('rentBtn').addEventListener('click', () => setTenure('rent'));
    document.getElementById('buyLaterBtn').addEventListener('click', () => setTenure('rentThenBuy'));
    document.getElementById('buyMortgageBtn').addEventListener('click', () => setBuyCash(false));
    document.getElementById('buyCashBtn').addEventListener('click', () => setBuyCash(true));
  }
