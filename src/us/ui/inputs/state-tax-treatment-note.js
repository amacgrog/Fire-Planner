// The note under the state selector describing how the state is taxed

import { state } from '../../../shared/core/store.js';
import { stateLabelOf } from '../../core/inputs/state-moves.js';
import { statesLivedIn } from '../../core/tax/resident-state.js';
import { STATE_RULES } from '../../core/tax/state-rules.js';

  // One paragraph per state lived in: with no move, the resident state's alone.
  export function stateTaxTreatmentNote() {
    return statesLivedIn(state)
      .map((x) => (x.age === null ? '' : `<br><br><b>From age ${x.age}:</b> `) + treatmentOf(x.code))
      .join('');
  }
  function treatmentOf(code) {
    const stateName = stateLabelOf(code).replace(/ — .*/, '');
    const gainText =
      'Brokerage withdrawals are represented only by their modeled long-term capital-gain portion; returned cost basis is not treated as income.';
    const rule = STATE_RULES[code];
    if (rule && rule.tax.kind === 'none')
      return `<b>${stateName} state-tax treatment.</b> ${rule.notes} ${gainText}`;
    if (!rule)
      return `<b>${stateName} state-tax treatment.</b> No individual state income tax is modeled. ${gainText}`;
    if (!rule.base.ordinary)
      return `<b>${stateName} state-tax treatment.</b> Wages, Social Security, pension income, and traditional withdrawals/RMDs are not subject to a state income tax in this model. The modeled long-term capital-gain portion of brokerage withdrawals is subject to Washington's capital-gains tax only above the modeled annual exemption. ${gainText}`;
    return `<b>${stateName} state-tax treatment.</b> ${rule.notes}`;
  }
