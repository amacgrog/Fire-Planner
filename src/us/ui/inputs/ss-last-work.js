// The main job's last pay and the age it ended: two boxes for a rough Social Security estimate of somebody whose main job is over

import { answerEstimate, isOpenKey, isTracked } from '../../../shared/core/inputs/setup-record.js';
import { moneyText, parseMoney } from '../../../shared/core/format/money-text.js';
import { ownName } from '../../../shared/core/format/partner-text.js';
import { state } from '../../../shared/core/store.js';
import { answerBy } from '../../../shared/ui/plans/setup-panel.js';
import { attachMoneyPreview } from '../../../shared/ui/inputs/money-format.js';
import { ssEstimateAnswer } from '../../core/inputs/ss-estimate.js';

  // What was typed, as text. It serves the button only: not in the plan, not stored, and no projection reads it. Plain text in the page,
  // so a reload empties the boxes and keeps the amount. A pay of null is untouched: the box shows the pay in the plan, if there is one.
  const typed = { A: { pay: null, to: '' }, B: { pay: null, to: '' } };
  // The amount the button wrote last: a plan from before the setup record does not hold where its amount came from.
  const wrote = { A: null, B: null };
  const HINT = 'Used for this estimate only, and not saved.';
  const hosts = (p) => document.querySelectorAll(`[data-last-work="${p}"]`);

  const isMarked = (p) => isTracked(state) && state.setupRecord.typical.includes('ssMonthly' + p);
  // No main pay, or a retirement age that is reached. Other work (an income stream) does not matter: somebody retired can still work.
  const mainJobOver = (p) =>
    !isOpenKey(state, 'income' + p) && (!(state['income' + p] > 0) || (!isOpenKey(state, 'retireAge' + p) && state['retireAge' + p] <= state['age' + p]));
  const textOf = (p) => ({ pay: typed[p].pay ?? (state['income' + p] > 0 ? moneyText(state['income' + p]) : ''), to: typed[p].to });
  function forget(p) {
    typed[p] = { pay: null, to: '' };
    wrote[p] = null;
  }
  // Offered to somebody whose age is known, with the main job over and not collecting yet, while there is no amount or only an estimated one.
  function offered(p) {
    const key = 'ssMonthly' + p,
      waiting = isOpenKey(state, key) || isMarked(p) || (!isTracked(state) && (state[key] === 0 || state[key] === wrote[p]));
    return waiting && mainJobOver(p) && !isOpenKey(state, 'age' + p) && state['ssCollecting' + p] !== true;
  }
  function answerOf(p) {
    const { pay, to } = textOf(p);
    return pay.trim() === '' || to.trim() === '' ? null : ssEstimateAnswer(state, p, { pay: parseMoney(pay), to: Number(to) });
  }
  // The line under the boxes: what the amount in the plan rests on, or why there is no button.
  function lineFor(p, e) {
    if (e !== null && state['ssMonthly' + p] === e.amount && state['ssBenefitBasis' + p] === 'pia' && !isOpenKey(state, 'ssMonthly' + p))
      return `Assumes work from 22 to ${Math.floor(Number(typed[p].to))} at about that pay.`;
    if (e === null && typed[p].to.trim() !== '') {
      if (Number(typed[p].to) > state['age' + p]) return `The main job can't have ended after the age now, ${state['age' + p]}.`;
      if (parseMoney(textOf(p).pay) > 0) return 'Too little work: a benefit takes ten years, counted here from 22.';
    }
    return isMarked(p) ? 'A rough estimate. Use the amount on your statement when you can.' : HINT;
  }
  function paint(p) {
    const e = answerOf(p),
      shown = textOf(p),
      text = lineFor(p, e);
    for (const host of hosts(p)) {
      const btn = host.querySelector('button'),
        line = host.querySelector('.range-note');
      for (const box of host.querySelectorAll('input')) if (box !== document.activeElement && box.value !== shown[box.dataset.last]) box.value = shown[box.dataset.last];
      btn.hidden = e === null;
      if (e !== null) btn.textContent = `Use a rough estimate: ${moneyText(e.amount)}`;
      // Not while the age is being typed: "6" on the way to "60" is no mistake.
      const typing = host.contains(document.activeElement) && document.activeElement.matches('input') && e === null;
      // The line keeps the room of its longest text (styles.css), so leaving a box moves no button below from under a press.
      const now = typing ? HINT : text;
      if (line.textContent !== now) line.textContent = now;
    }
  }
  // Part of render(): whether the boxes show for partner `p`.
  export function renderLastWork(p) {
    const show = offered(p);
    // A main job in the plan, or a new plan: what was typed for somebody retired is no longer about them.
    if (!mainJobOver(p)) forget(p);
    for (const host of hosts(p)) {
      host.hidden = !show;
      host.setAttribute('aria-label', ownName(`Partner ${p} Social Security: a rough estimate`, state.singlePerson));
    }
    paint(p);
    return show;
  }
  function box(p, key, label) {
    const wrap = document.createElement('label'),
      input = document.createElement('input');
    input.type = key === 'pay' ? 'text' : 'number';
    input.dataset.last = key;
    input.autocomplete = 'off';
    if (key === 'pay') input.className = 'money';
    else Object.assign(input, { min: '18', max: '100', step: '1' });
    wrap.append(label, input);
    if (key === 'pay') attachMoneyPreview(input);
    input.addEventListener('input', () => {
      typed[p][key] = input.value;
      paint(p);
    });
    for (const type of ['change', 'blur']) input.addEventListener(type, () => setTimeout(() => paint(p)));
    return wrap;
  }
  export function wireLastWork() {
    // Another plan is about somebody else.
    document.addEventListener('plan-loaded', () => ['A', 'B'].forEach(forget));
    for (const p of ['A', 'B'])
      for (const host of hosts(p)) {
        const intro = document.createElement('p'),
          btn = document.createElement('button'),
          line = document.createElement('small');
        intro.textContent = 'Main job over? Two answers give a rough estimate.';
        btn.type = 'button';
        btn.className = 'btn-card';
        btn.addEventListener('click', () => {
          const e = answerOf(p);
          if (e === null) return;
          wrote[p] = e.amount;
          answerBy(ownName(`Partner ${p} Social Security: a rough estimate`, state.singlePerson), (s) => answerEstimate(s, 'ss' + p, e));
        });
        line.className = 'range-note';
        line.setAttribute('role', 'status');
        host.setAttribute('role', 'group');
        host.append(intro, box(p, 'pay', "Last yearly pay, in today's dollars"), box(p, 'to', 'Age that job ended'), btn, line);
      }
  }
