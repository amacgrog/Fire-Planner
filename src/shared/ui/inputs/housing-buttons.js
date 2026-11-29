// Wiring for the housing tenure buttons

import { state } from '../../core/store.js';
import { saveInputs } from '../plans/autosave.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  function setTenure(tenure) {
    state.tenure = tenure;
    syncControls();
    render();
    saveInputs();
  }
  function setBuyPriceBasis(value) {
    state.buyPriceBasis = value;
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
    document.getElementById('buyMortgageBtn').addEventListener('click', () => {
      state.buyCash = false;
      syncControls();
      render();
      saveInputs();
    });
    document.getElementById('buyCashBtn').addEventListener('click', () => {
      state.buyCash = true;
      syncControls();
      render();
      saveInputs();
    });
  }
