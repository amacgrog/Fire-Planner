// US widowed survivor inputs: the start-age select and the check lines (SS claiming optimizer PR 2)

import { money } from '../../../shared/core/format/numbers.js';
import { state } from '../../../shared/core/store.js';
import { applyEdit } from '../../../shared/core/edits.js';
import { fieldEditLabel } from '../../../shared/ui/inputs/field-edit.js';
import { saveInputs } from '../../../shared/ui/plans/autosave.js';
import {
  fraText,
  ssCoupleSurvivorStart,
  ssSurvivorFactor,
  ssSurvivorFraMonths,
  ssSurvivorQuoteRead,
  ssSurvivorStartResolved,
  widowedSurvivorYearly,
} from '../../core/income/social-security.js';
import { storeContext } from '../../core/projection/store-context.js';
import { render } from '../results/render.js';
import { pctText } from './ss-basis-notes.js';

  // The select's first option is "at the survivor full retirement age" (the stored null); the others are 60 to 70. Its label
  // names that age, and the whole year it is paid from when the age is not a whole year (66 and 4 months is paid from 67).
  export function syncSsSurvivorStart() {
    const el = document.getElementById('ssSurvivorStartAge'),
      sfra = ssSurvivorFraMonths(storeContext({ withPlan: false }).taxYear - state.ageA),
      from = Math.ceil(sfra / 12);
    el.options[0].textContent = `At full retirement age (${fraText(sfra / 12)}${from * 12 === sfra ? '' : '; paid from ' + from})`;
    el.value = state.ssSurvivorStartAge === null ? '' : String(state.ssSurvivorStartAge);
    document.getElementById('ssSurvivorCoupleStartAge').value = state.ssSurvivorCoupleStartAge === null ? '' : String(state.ssSurvivorCoupleStartAge);
  }
  // Wired by hand: the shared choice listener would write Number('') = 0 for the first option.
  export function wireSsSurvivorInputs() {
    for (const id of ['ssSurvivorStartAge', 'ssSurvivorCoupleStartAge']) {
      const el = document.getElementById(id),
        label = fieldEditLabel({
          key: id,
          out: (v) => {
            const want = v === null || v === undefined ? '' : String(v),
              opt = Array.from(el.options).find((o) => o.value === want);
            return opt ? opt.textContent.trim() : want;
          },
        });
      el.addEventListener('change', (e) => {
        const value = e.target.value === '' ? null : Number(e.target.value);
        applyEdit(label, (s) => {
          s[id] = value;
        });
        render();
        saveInputs();
      });
    }
  }
  // The two lines under the widowed group, '' unless a widowed single person: when the survivor benefit is paid from and what it
  // pays a month in today's dollars (the engine's own figure, widowedSurvivorYearly), and how the earlier quote reads.
  function notesFor(ctx) {
    const inputs = ctx.inputs;
    if (!inputs.singlePerson || inputs.ssWidowed !== true) return ['', ''];
    const F = inputs.ssSurvivorMonthlyFra,
      Q = inputs.ssSurvivorQuoteMonthly,
      age = inputs.ageA,
      sfra = ssSurvivorFraMonths(ctx.taxYear - age),
      from = Math.ceil(sfra / 12),
      x = ssSurvivorStartResolved(ctx),
      yearly = widowedSurvivorYearly(ctx),
      code = ssSurvivorQuoteRead(ctx),
      collecting = inputs.ssSurvivorCollecting === true && x <= age;
    if (!(F > 0)) return ['', ''];
    const capped = code === 2 && yearly === F * 12 ? ', capped by the widow’s limit' : '',
      tail = `${money(yearly / 12)} a month, ${pctText(yearly / (F * 12))} of your amount at full retirement age (${fraText(sfra / 12)})${capped}`,
      note = x > age ? `Starts at ${x}: ${tail}` : collecting ? `Collecting since ${x}: ${tail}` : x === age ? `Paid from ${x}: ${tail}` : `Claims now, at ${age}: ${tail}`;
    const a = Math.min(from, Math.max(60, inputs.ssSurvivorQuoteAge)),
      a0 = Math.min(from, Math.max(a, age));
    let check;
    if (code === 0)
      check = collecting
        ? `This pays ${money(yearly / 12)} a month now: compare it with your check.`
        : `At ${a0} this is ${money(F * ssSurvivorFactor(sfra, a0))} a month: compare it with SSA's quote.`;
    else if (code === 1) check = 'Your two quotes agree: no widow’s limit.';
    else if (code === 2) check = `Your quotes show a widow’s limit: the survivor benefit is at most ${money(F)} a month.`;
    else check = `The two quotes disagree (${money(Q)} at ${a} would be ${money(Q / ssSurvivorFactor(sfra, a))} at full retirement age): the planner uses your full-retirement-age quote.`;
    return [note, check];
  }
  // The line under the couple's survivor start select: what the survivor benefit pays from when, or why the rule is not used.
  function coupleNoteFor(ctx) {
    const r = ssCoupleSurvivorStart(ctx);
    if (r === null) return '';
    const inputs = ctx.inputs,
      d = inputs.survivorPartner === 'B' ? 'B' : 'A',
      s = d === 'A' ? 'B' : 'A';
    if (r.reason === 'atClaim') return `Not used: Partner ${d}'s amount is entered as paid at its start age.`;
    if (r.reason === 'unmarried') return 'Not used: no survivor benefit without a marriage at the death.';
    if (r.reason === 'none') return `Not used: Partner ${d} has no Social Security amount entered.`;
    if (r.reason === 'past') return `Not used: Partner ${s} is past full retirement age at the death, so the survivor benefit is not reduced.`;
    const capped = r.capped ? `, capped at ${pctText(r.capPct)} of Partner ${d}'s amount because Partner ${d} claimed early` : '';
    return `Starts at ${r.x}: ${money(r.monthly)} a month, ${pctText(r.pct)} of the full survivor amount${capped}.${r.ownHigher ? ` (Partner ${s}'s own benefit is higher, so it is paid instead.)` : ''}`;
  }
  export function renderSsSurvivorNotes() {
    const ctx = storeContext({ withPlan: false }),
      [note, check] = notesFor(ctx);
    document.getElementById('ssSurvivorCoupleNote').textContent = coupleNoteFor(ctx);
    document.getElementById('ssSurvivorNote').textContent = note;
    document.getElementById('ssSurvivorCheck').textContent = check;
  }
