// The best earning years: their pay and the age they ended, two boxes for a rough public pension estimate (Social Security, CPP) of somebody who used to earn more

import { BENEFIT_ESTIMATE } from '#country/ui/seam-BENEFIT_ESTIMATE';
import { moneyText, parseMoney } from '../../core/format/money-text.js';
import { ownName } from '../../core/format/partner-text.js';
import { answerEstimate, isOpenKey, isTracked } from '../../core/inputs/setup-record.js';
import { state } from '../../core/store.js';
import { exampleVisit } from '../plans/example-snapshot.js';
import { answerBy } from '../plans/setup-panel.js';
import { attachMoneyPreview } from './money-format.js';

  // What was typed, as text. It serves the button only: not in the plan, not stored, and no projection reads it. Plain text in the page,
  // so a reload empties the boxes and keeps the amount. A pay of null is untouched: for somebody retired the box shows the pay in the plan.
  // `wrote`: the amounts the button gave: a plan from before the setup record does not hold where its amount came from, and an undo brings one back.
  const blank = () => ({ pay: null, to: '', wrote: [] });
  let typed = { A: { pay: null, to: '', wrote: [] }, B: { pay: null, to: '', wrote: [] } };
  // The person's own, while they look at the example plan.
  let own = null;
  // Whether the boxes were the only way to an estimate at the last render: they open when that becomes so, and are folded otherwise.
  const alone = { A: false, B: false };
  const HINT = 'Used for this estimate only, and not saved.';
  const hosts = (p) => document.querySelectorAll(`[data-best-years="${p}"]`);

  const amountKey = (p) => BENEFIT_ESTIMATE.item + 'Monthly' + p;
  // Whether the plan holds all an answer writes: a rounded amount alone can come from two careers.
  export const holdsAnswer = (e) => Object.entries(e.set).every(([key, v]) => JSON.stringify(state[key]) === JSON.stringify(v));
  const isMarked = (p) => isTracked(state) && state.setupRecord.typical.includes(amountKey(p));
  const retiredWithPay = (p) => state['income' + p] > 0 && state['retireAge' + p] <= state['age' + p];
  const textOf = (p) => ({ pay: typed[p].pay ?? (retiredWithPay(p) ? moneyText(Math.round(BENEFIT_ESTIMATE.countedPay(state, p))) : ''), to: typed[p].to });
  function forget(p) {
    typed[p] = blank();
  }
  // Offered once the age and the pay are answered (with pay, the retirement age too), to somebody not collecting yet, while there is no
  // amount or only an estimated one.
  function offered(p) {
    const key = amountKey(p),
      waiting = isOpenKey(state, key) || isMarked(p) || (!isTracked(state) && (state[key] === 0 || typed[p].wrote.includes(state[key]) || state[key] === BENEFIT_ESTIMATE.estimate(state, p)?.monthly)),
      answered = !isOpenKey(state, 'age' + p) && !isOpenKey(state, 'income' + p) && !(state['income' + p] > 0 && isOpenKey(state, 'retireAge' + p));
    return waiting && answered && !BENEFIT_ESTIMATE.started(state, p);
  }
  function bestOf(p) {
    const { pay, to } = textOf(p);
    return pay.trim() === '' || to.trim() === '' ? null : { pay: parseMoney(pay), to: Number(to) };
  }
  function answerOf(p) {
    const best = bestOf(p);
    return best === null ? null : BENEFIT_ESTIMATE.answer(state, p, best);
  }
  // The line under the boxes: what the amount in the plan rests on, or why there is no button.
  function lineFor(p, e) {
    if (e !== null && holdsAnswer(e) && !isOpenKey(state, amountKey(p))) {
      const best = bestOf(p),
        { from, to, after } = BENEFIT_ESTIMATE.estimate(state, p, best);
      return `Assumes about ${moneyText(best.pay)} a year from ${from} to ${to}${after ? ', then the pay in the plan' : ''}.${BENEFIT_ESTIMATE.more(state, p)}`;
    }
    if (e === null && typed[p].to.trim() !== '') {
      if (Number(typed[p].to) > state['age' + p]) return `Those years can't end after the age now, ${state['age' + p]}.`;
      if (parseMoney(textOf(p).pay) > 0) return BENEFIT_ESTIMATE.tooLittle;
    }
    return isMarked(p) ? `A rough estimate. Use ${BENEFIT_ESTIMATE.statement()} when you can.` : HINT;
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
      if (e !== null) btn.textContent = `Use this estimate: ${moneyText(e.amount)}`;
      // Not while the age is being typed: "6" on the way to "60" is no mistake.
      const typing = host.contains(document.activeElement) && document.activeElement.matches('input') && e === null;
      // The line keeps the room of its longest text (styles.css), so leaving a box moves no button below from under a press.
      const now = typing ? HINT : text;
      if (line.textContent !== now) line.textContent = now;
    }
  }
  // Part of render(). Whether the line under the other button has nothing to add: the boxes are the only way, or gave the amount.
  export function renderBestYears(p) {
    if ((exampleVisit !== null) !== (own !== null)) [typed, own] = own === null ? [{ A: blank(), B: blank() }, typed] : [own, null];
    const show = offered(p),
      only = show && BENEFIT_ESTIMATE.estimate(state, p) === null;
    if (isOpenKey(state, 'income' + p)) forget(p);
    for (const host of hosts(p)) {
      host.hidden = !show;
      if (only !== alone[p]) host.open = only || typed[p].to !== '';
      host.setAttribute('aria-label', ownName(`Partner ${p} ${BENEFIT_ESTIMATE.name}: the best earning years`, state.singlePerson));
    }
    BENEFIT_ESTIMATE.render(p, show);
    alone[p] = only;
    paint(p);
    return only || (show && typed[p].wrote.includes(state[amountKey(p)]));
  }
  function box(p, key, text, note = '') {
    const wrap = document.createElement('label'),
      label = document.createElement('span'),
      input = document.createElement('input');
    input.type = key === 'pay' ? 'text' : 'number';
    input.dataset.last = key;
    input.autocomplete = 'off';
    if (key === 'pay') input.className = 'money';
    else Object.assign(input, { min: '18', max: '100', step: '1' });
    label.textContent = text;
    if (note !== '') label.append(Object.assign(document.createElement('small'), { textContent: note }));
    wrap.append(label, input);
    if (key === 'pay') attachMoneyPreview(input);
    input.addEventListener('input', () => {
      typed[p][key] = input.value;
      paint(p);
    });
    for (const type of ['change', 'blur']) input.addEventListener(type, () => setTimeout(() => paint(p)));
    return wrap;
  }
  export function wireBestYears() {
    // Another plan is about somebody else.
    document.addEventListener('plan-loaded', () => ['A', 'B'].forEach(forget));
    for (const p of ['A', 'B'])
      for (const host of hosts(p)) {
        const intro = document.createElement('summary'),
          btn = document.createElement('button'),
          line = document.createElement('small');
        intro.textContent = p === 'A' ? 'Did you earn more in the past?' : 'Did Partner B earn more in the past?';
        btn.type = 'button';
        btn.className = 'btn-card';
        btn.addEventListener('click', () => {
          const e = answerOf(p);
          if (e === null) return;
          typed[p].wrote.push(e.amount);
          answerBy(ownName(`Partner ${p} ${BENEFIT_ESTIMATE.name}: a rough estimate`, state.singlePerson), (s) => answerEstimate(s, BENEFIT_ESTIMATE.item + p, e));
        });
        line.className = 'range-note';
        line.setAttribute('role', 'status');
        host.append(intro, box(p, 'pay', `Typical yearly pay in ${p === 'A' ? 'your' : 'their'} best earning years`, "In today's dollars"), box(p, 'to', 'Age those years ended'), btn, line);
      }
  }
