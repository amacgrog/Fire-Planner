// HSA and medical care inputs outside the engine: today's balance, the over-the-limit check and the printed report's rows

import { hsaContributions } from '../accounts/hsa.js';
import { money } from '../../../shared/core/format/numbers.js';
import { itemLabel } from '../../../shared/core/inputs/list-titles.js';

  // Today's HSA money in the plan: both partners' balances (Partner A's alone in single mode), 0 while the box is off.
  export function hsaToday(inputs) {
    return inputs.hsaEnabled ? inputs.hsaBalanceA + (inputs.singlePerson ? 0 : inputs.hsaBalanceB) : 0;
  }
  // Partner p's employer contribution as the plan reads it: none for a self-employed partner (the box is hidden then).
  const employerOf = (inputs, p) => (inputs['incomeKind' + p] === 'self' || (p === 'B' && inputs.singlePerson) ? 0 : inputs['hsaEmployer' + p]);
  // What the entered yearly contributions come to and how much of it the limits of the year table `T` let in (hsaContributions, the engine's own
  // rule, for a whole year in which each partner may contribute): { entered, allowed }.
  export function hsaEntered(inputs, T) {
    const couple = !inputs.singlePerson,
      both = { ...inputs, hsaContribB: couple ? inputs.hsaContribB : 0, hsaEmployerA: employerOf(inputs, 'A'), hsaEmployerB: employerOf(inputs, 'B') },
      out = hsaContributions({
        inputs: both, limits: T.hsa, limitFactor: 1, share: 1, okA: true, okB: couple, payRoomA: Infinity, payRoomB: Infinity, age: inputs.ageA, ageB: inputs.ageB,
        joint: couple && inputs.filingStatus === 'mfj',
      }, { ownA: 0, ownB: 0, employerA: 0, employerB: 0 });
    return {
      entered: both.hsaContribA + both.hsaContribB + both.hsaEmployerA + both.hsaEmployerB,
      allowed: out.ownA + out.ownB + out.employerA + out.employerB,
    };
  }
  // The line under the HSA fields: money over the limit, or contributions a plan never makes; '' when neither.
  export function hsaNoteText(inputs, rows, T) {
    if (!inputs.hsaEnabled) return '';
    const { entered, allowed } = hsaEntered(inputs, T);
    if (!(entered > 0)) return '';
    if (!rows.some((r) => r.hsaContrib + r.hsaEmployer > 0)) return 'No contributions go in: they need pay from a main job, and stop with Medicare.';
    return entered - allowed >= 1 ? `Over the ${T.year} limit: ${money(allowed)} of the ${money(entered)} a year goes in.` : '';
  }
  // The printed report's assumption rows: the medical care figure, each change. hsaReportRows: the HSA's contributions and settings.
  export function medicalReportRows(inputs) {
    const rows = [];
    if (inputs.medicalCare > 0) rows.push(['Medical care costs', `${money(inputs.medicalCare)} a year`]);
    inputs.medicalChanges.forEach((c, i) => rows.push([`Medical care: ${itemLabel('medicalChanges', c, i)}`, `${money(c.amount)} a year, age ${c.startAge} to ${c.endAge}`]));
    return rows;
  }
  export function hsaReportRows(inputs, T) {
    if (!inputs.hsaEnabled) return [];
    const own = inputs.hsaContribA + (inputs.singlePerson ? 0 : inputs.hsaContribB),
      employer = employerOf(inputs, 'A') + employerOf(inputs, 'B'),
      limit = inputs.hsaCoverage === 'family' ? T.hsa.family : T.hsa.self;
    return [
      ['HSA contributions', `${money(own)} a year, and ${money(employer)} from employers (${T.year} limit ${money(limit)}, more from 55)`],
      ['HSA pays medical costs', inputs.hsaUse === 'retired' ? 'Once retired' : 'As they come up'],
    ];
  }
