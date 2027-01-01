// What the shared estimate buttons (benefit-estimate-button.js) read about Canada's benefit: the CPP (in Quebec the QPP)

import { state } from '../../../shared/core/store.js';
import { cppStartFactor, qppStartFactor } from '../../core/income/cpp-oas.js';
import { cppEstimate, cppEstimateAnswer, cppStarted } from '../../core/inputs/cpp-estimate.js';
import { figuresFor } from '../../core/tax/year-tables.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';

// What lower pay or none in the later years (`after`: some pay is left) changes, at the first start age still open: the factors stored with the amount (cppEarlyA/B).
function earlyLine(s, p, after) {
  const at = Math.max(60, s['age' + p]),
    gain = at < 65 ? (s['cppEarly' + p]?.[at - 60] ?? 1) : 1,
    factor = (monthly) => (s.province === 'qc' ? qppStartFactor(at, monthly / figuresFor(CURRENT_YEAR).qpp.baseMax) : cppStartFactor(at)),
    monthly = s['cppMonthly' + p],
    usual = Math.round((1 - factor(monthly)) * 100),
    cut = Math.round((1 - gain * factor(monthly * gain)) * 100);
  return gain === 1 || cut >= usual ? '' : ` Because ${after ? 'later years pay less' : 'work stops early'}, CPP started at ${at} is about ${cut}% lower than this, not the usual ${usual}%.`;
}
export const BENEFIT_ESTIMATE = {
  item: 'cpp', // the setup item, and the amount's key: item + 'Monthly'
  name: 'CPP',
  ids: 'cppEstimate', // the sidebar's Btn and Note
  setupNote: 'wizardCppEstimateNote',
  estimate: (s, p, best) => cppEstimate(s, p, best),
  answer: (s, p, best) => cppEstimateAnswer(s, p, best),
  started: (s, p) => cppStarted(s, p),
  countedPay: (s, p) => s['income' + p],
  statement: () => (state.province === 'qc' ? 'the amount on your Retraite Québec statement' : 'the amount in your My Service Canada Account'),
  tooLittle: 'Too little work to estimate from.',
  more: (s, p, after) => earlyLine(s, p, after), // after the line of an estimate in use
  // Under an amount typed by hand: a statement's amount at 65 takes the work to go on (TaxTips, Boomer & Echo; no government page found that says it).
  typedNote: (s, p) => {
    const stop = s['retireAge' + p];
    // Not under an estimate whose pay or ages have moved since: it has the gains, and counted a stop.
    return s['cppEarly' + p] === null && s['cppMonthly' + p] > 0 && s['cppBenefitBasis' + p] === 'at65' && s['income' + p] > 0 && stop > s['age' + p] && stop < 60 && !cppStarted(s, p)
      ? `A statement's amount at 65 usually assumes work until then. Here work stops at ${Math.floor(stop)}, so the real amount may be lower.`
      : '';
  },
  // The age work in Canada began serves the estimate only, so its box shows while either button or the past pay boxes do. In the setup,
  // where every box starts blank and the step is kept short, it waits for an estimated amount: a 22 there would look like an answer.
  render: (p, offered) => {
    document.getElementById(`cppWorkAge${p}Field`).hidden = !offered;
    document.getElementById(`wizardCppWorkAge${p}Field`).hidden = !offered || !(state['cppEarly' + p] !== null || state.setupRecord?.typical.includes('cppMonthly' + p));
  },
};
