// What the shared estimate buttons (benefit-estimate-button.js) read about the US benefit: Social Security

import { SELF_COUNTED, ssEstimate, ssEstimateAnswer } from '../../core/inputs/ss-estimate.js';

export const BENEFIT_ESTIMATE = {
  item: 'ss', // the setup item, and the amount's key: item + 'Monthly'
  name: 'Social Security',
  ids: 'ssEstimate', // the sidebar's Btn and Note
  setupNote: 'wizardSsEstimateNote',
  estimate: (s, p, best) => ssEstimate(s, p, best),
  answer: (s, p, best) => ssEstimateAnswer(s, p, best),
  started: (s, p) => s['ssCollecting' + p] === true,
  countedPay: (s, p) => s['income' + p] * (s['incomeKind' + p] === 'self' ? SELF_COUNTED : 1),
  statement: () => 'the amount on your statement',
  tooLittle: 'Too little work: a benefit takes ten years, counted here from 22.',
  more: () => '', // after the line of an estimate in use
  typedNote: () => '', // under an amount typed by hand
  render: () => {},
};
