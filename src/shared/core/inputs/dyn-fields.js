// Field-spec HTML builders and growth fields for the add-as-you-go lists

import { escapeHtml, money } from '../format/numbers.js';
import { yearText } from '../format/year-text.js';
import { monthYear } from '../format/stub-label.js';
import { revolvingSchedule, loanStartYear, loanStartYearOf, assetNamingLoan, loanMissing, loanPayoffFor, projectionLastYear } from '../income/spending-and-loans.js';
import { assetSellMonth } from '../income/other-assets.js';
import { planStartMonthOf, rowEndMonth, rowStartMonth } from '../income/year-share.js';
import { state } from '../store.js';
import { CURRENT_YEAR } from './current-year.js';
import { LIST_NAME_MAX } from './list-titles.js';
import { storeContext } from '#country/core/seam-storeContext';

  // ---- "Add another" lists: loans, recurring income, one-time income, ----------
  // ---- recurring expenses, one-time expenses --------------------------------
  // Each list is a plain array on `state` (starts empty) rendered by one shared
  // builder: rows of fields, an "×" per row, and a "+ Add" button. Field specs
  // below drive the markup, the parsing, and which fields show/hide. Event
  // handling is delegated on each list's container (attached once, below), so
  // rebuilding a list's innerHTML never needs to re-wire listeners.
  export function dynTipBtn(tip) {
    return `<button type="button" class="info-tip" aria-label="More info" aria-expanded="false" data-tip="${escapeHtml(yearText(tip))}">i</button>`;
  }
  // Last word + the ⓘ button share a no-wrap span so the button can never wrap
  // onto a line of its own (see "Field descriptors and info bubbles" in CLAUDE.md).
  function dynLabel(text, tip) {
    if (!tip) return escapeHtml(text);
    const m = text.match(/^(.*?)(\S+)$/);
    return `${m ? escapeHtml(m[1]) : ''}<span class="info-nw">${escapeHtml(m ? m[2] : text)}${dynTipBtn(tip)}</span>`;
  }
  export const DYN_GROWTH_FIELDS = (kind) => [
    {
      key: 'followGrowth',
      kind: 'check',
      showIf: (it) => !it.flat,
      label: kind === 'income' ? 'Grows with income growth' : 'Grows with inflation',
      short: kind === 'income' ? 'Uses your annual income growth rate' : 'Uses your inflation rate',
      tip:
        kind === 'income'
          ? 'Checked: this stream rises each year at the Annual income growth rate in the Income section. Unchecked: you set its own yearly growth rate instead — for example 0% for a fixed amount, or a rent-increase rate for rental income.'
          : 'Checked: this expense rises each year with the Inflation rate in Market assumptions (actual historical inflation in the historical backtest). Unchecked: you set its own yearly growth rate instead — for example 0% for a fixed payment, or a higher rate for something like tuition.',
    },
    {
      key: 'growth',
      kind: 'num',
      label: 'Annual growth (%)',
      short: kind === 'income' ? "This stream's own yearly rate" : "This expense's own yearly rate",
      min: -10,
      max: 20,
      step: 0.1,
      showIf: (it) => !it.flat && !it.followGrowth,
    },
  ];
  // Loan rows (feedback B3): the type select, and the fields and note of a revolving row (a credit card or a line of credit).
  // Shared by both planners' loan specs, so the tips cannot drift. A fixed-term field's showIf is `it.type !== 'revolving'`,
  // since a raw row may carry no type.
  export const DYN_LOAN_TYPE_FIELD = {
    key: 'type',
    kind: 'select',
    label: 'Type',
    options: [['amortized', 'Fixed-term loan'], ['revolving', 'Credit card or line of credit']],
    tip: "A fixed-term loan (car, student, personal) has a set payment from its original amount and term. A credit card or line of credit has no term: each month you pay the larger of the payment you choose and the card's minimum.",
  };
  export const isFixedTermLoan = (it) => it.type !== 'revolving';
  // PR 6: a fixed-term loan's start age (Partner A's; blank: running now). While it is in the future the remaining balance is not
  // read (the loan starts at its principal), so its box hides; a note asks for the principal and term while either is missing, and
  // for the remaining balance once a start age has passed with none entered.
  // PR 8: a row of the plan's loans starts as the engine starts it (loanStartYearOf: a loan an other asset names starts with the
  // asset); a row not in the list (a test's raw row) by its own start age.
  export const loanStartsLater = (it) => {
    const i = state.loans.indexOf(it);
    return (i >= 0 ? loanStartYearOf(state, i) : loanStartYear(it, state.ageA)) > 0;
  };
  // PR 8: the other asset that names this loan row, or null (a row not in the list, and every Canada row: no otherAssets).
  export const namedByAsset = (it) => {
    const i = state.loans.indexOf(it);
    return i < 0 ? null : assetNamingLoan(state, i);
  };
  export const DYN_LOAN_START_FIELD = {
    key: 'startAge',
    kind: 'num',
    int: true,
    blank: true,
    placeholder: 'Now',
    label: 'Starts at age',
    short: "Partner A's age; blank if already running",
    tip: "For a loan you will take out later (a car, a boat, a renovation): the age it starts, Partner A's. It then borrows its original principal, in today's dollars (it rises with inflation to that year), and pays it off over its term from that year. The borrowed money arrives as cash that year, so enter what it pays for as a one-time expense. Leave it blank for a loan you already have. A loan due to start in or after a partner's death year (survivor modeling) never starts.",
    min: 0,
    max: 120,
    step: 1,
    // A loan an asset names starts with the asset (its own start age is not read).
    showIf: (it) => it.type !== 'revolving' && namedByAsset(it) === null,
  };
  export const DYN_LOAN_STARTED_NOTE = {
    key: 'startNote',
    kind: 'note',
    // A loan that starts later borrows its original principal over its term, so without both it borrows nothing.
    text: (it) => {
      if (typeof it.startAge !== 'number') return { text: '', warn: false };
      if (loanStartsLater(it))
        return Number(it.principal) > 0 && Number(it.term) > 0
          ? { text: '', warn: false }
          : { text: 'Enter the amount to borrow and the term: a loan that starts later borrows its original principal.', warn: true };
      return Number(it.balance) > 0 ? { text: '', warn: false } : { text: 'This loan has started: enter its remaining balance.', warn: true };
    },
    showIf: (it) => it.type !== 'revolving' && namedByAsset(it) === null,
  };
  export const DYN_REVOLVING_FIELDS = [
    {
      key: 'minPct',
      kind: 'num',
      label: 'Minimum payment, %',
      short: 'Of the balance each month; often 1-3%',
      tip: "Your card's minimum payment, as a percent of the month's balance (after that month's interest). Many cards charge 1% of the balance plus the month's interest, close to 3% at a 22% APR: enter the total. A minimum below the interest never pays the card down.",
      min: 0,
      max: 100,
      step: 0.1,
      showIf: (it) => it.type === 'revolving',
    },
    { key: 'minFloor', kind: 'money', label: 'Minimum floor', short: 'The minimum is at least this, e.g. $25', step: 5, showIf: (it) => it.type === 'revolving' },
    {
      key: 'payment',
      kind: 'money',
      label: 'Monthly payment you choose',
      short: 'Whole dollars; 0 pays the minimum only',
      tip: "Each month you pay the larger of this amount and the card's minimum, never more than the balance; 0 pays the minimum only, the slowest and most costly way to clear it. The amount stays fixed in dollars (it does not rise with inflation). New charges are not modeled: count what you put on the card each month in Annual household spending, and enter here only the balance you carry.",
      step: 25,
      showIf: (it) => it.type === 'revolving',
    },
    { key: 'payoffNote', kind: 'note', text: (it) => revolvingLoanNote(it), showIf: (it) => it.type === 'revolving' },
  ];
  // A new plan still asks about its loans, and row i is one of them.
  const askedFor = (i) => i >= 0 && !!state.setupRecord?.open.includes('loans');
  // Months PR 3: a fixed-term loan row's payoff line, from the schedule the projection runs (loanPayoffFor): the month of its last
  // payment, a sale that pays it off (in the asset's sell month when it has one), or still owed at the end of the projection;
  // '' with nothing to pay and for a row not in the list (a test's raw row). Partner A's age and the calendar year CURRENT_YEAR + the year index. Refreshed by every render.
  export function loanPayoffNote(item) {
    const i = state.loans.indexOf(item);
    if (i < 0 || item.type === 'revolving') return { text: '', warn: false };
    if (Number(item.balance) > 0 && !loanStartsLater(item) && !(Number(item.term) > 0))
      return { text: 'Enter the loan term: without it, no payment is counted.', warn: true };
    if (askedFor(i) && loanMissing(state, i) === 'balance' && typeof item.startAge !== 'number')
      return { text: "Enter the remaining balance and the loan term: until then this loan isn't in the plan.", warn: true };
    const p = loanPayoffFor(storeContext({ withPlan: false }), i);
    if (p === null) return { text: '', warn: false };
    if (p.sale) {
      // Asset months (PR 3): the asset's sell month, when it has one
      const sm = assetSellMonth(assetNamingLoan(state, i)),
        when = sm > 1 ? monthYear(CURRENT_YEAR + p.year, sm) : CURRENT_YEAR + p.year;
      return { text: `Paid off at the asset's sale in ${when} (age ${state.ageA + p.year})`, warn: false };
    }
    if (p.year === null) return { text: 'Still owed at the end of the projection', warn: false };
    return { text: `Paid off ${monthYear(CURRENT_YEAR + p.year, p.month)} (age ${state.ageA + p.year})`, warn: false };
  }
  export const DYN_LOAN_PAYOFF_NOTE = { key: 'loanPayoffNote', kind: 'note', text: (it) => loanPayoffNote(it), showIf: (it) => isFixedTermLoan(it) };
  // The revolving row's note: when it is paid off and the interest it costs, or a warning when the first payment does not
  // cover the month's interest (the balance then never falls). { text: '' } with no balance. 100 years of months, cheap.
  // The warning's figures to the cent, so a payment just under the interest never reads as the same whole dollars.
  const cents = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // A row with no minimum and no payment says it is read as a 1% minimum (feedback B5) before the rest.
  export function revolvingLoanNote(item) {
    const r = revolvingSchedule(item, 1200);
    if (r.firstInterest === null)
      return askedFor(state.loans.indexOf(item)) ? { text: "Enter the remaining balance: until then this debt isn't in the plan.", warn: true } : { text: '', warn: false };
    const note = revolvingNoteText(r);
    return r.floored ? { ...note, text: `With no minimum and no payment, this is read as a 1% minimum. ${note.text}` } : note;
  }
  function revolvingNoteText(r) {
    if (r.firstPayment <= r.firstInterest)
      return {
        text: `The first payment (${cents(r.firstPayment)}) does not cover the month's interest (${cents(r.firstInterest)}), so the balance ${r.firstInterest > 0 ? 'grows' : 'never falls'}. Raise the payment or the minimum.`,
        warn: true,
      };
    if (r.payoffMonth === null) return { text: 'Not paid off in 100 years at this payment.', warn: false };
    const years = Math.floor(r.payoffMonth / 12),
      months = r.payoffMonth % 12,
      plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`,
      span = [years ? plural(years, 'year') : '', months ? plural(months, 'month') : ''].filter(Boolean).join(' ');
    // Months PR 3: the date, the payoffMonth-th month from the plan start month (January without one), Partner A's age then;
    // no date for a payoff after the projection's last year (projectionLastYear).
    const m = planStartMonthOf(state),
      idx = r.payoffMonth - 1 + (m === 0 ? 0 : m - 1),
      year = Math.floor(idx / 12);
    if (year > projectionLastYear(state)) return { text: `Paid off in ${span}, with ${money(r.totalInterest)} in interest.`, warn: false };
    return {
      text: `Paid off in ${span} (${monthYear(CURRENT_YEAR + year, (idx % 12) + 1)}, age ${state.ageA + year}), with ${money(r.totalInterest)} in interest.`,
      warn: false,
    };
  }
  // The optional start / end month selects of a row with a start and an end age (income streams, US income changes). An absent key
  // is the blank option: January for the start, December for the end (the whole year); only 2..12 and 1..11 are ever stored.
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  export function dynRowMonthField(which, short) {
    const start = which === 'start',
      options = MONTH_NAMES.map((n, k) => [String(k + 1), n]);
    if (start) options[0][0] = '';
    else options[11][0] = '';
    return { key: start ? 'startMonth' : 'endMonth', kind: 'select', numeric: true, blank: true, label: start ? 'Start month' : 'End month', short, options };
  }
  // Asset months (PR 3): a month select for any key whose blank option is January (an asset's buy and sell months), in the same
  // option list as the rows' month selects.
  export function dynMonthField(key, label, short) {
    const options = MONTH_NAMES.map((n, k) => [String(k + 1), n]);
    options[0][0] = '';
    return { key, kind: 'select', numeric: true, blank: true, label, short, options };
  }
  // The name of month m (1..12): monthName(4) is 'April'.
  export function monthName(m) {
    return MONTH_NAMES[m - 1];
  }
  // load-time: calls dynRowMonthField (a function of this module), which reads only MONTH_NAMES, a literal declared above; the
  // showIf arrow reads the store only when called.
  // Months PR 3: a later fixed-term loan's start month (the calendar month of the start age's year; blank is January, the whole
  // year). Shown only where the schedule reads it: a fixed-term row with a future start age that no asset names.
  export const DYN_LOAN_MONTH_FIELD = {
    ...dynRowMonthField('start', "In the start age's year"),
    showIf: (it) => it.type !== 'revolving' && namedByAsset(it) === null && loanStartsLater(it),
  };
  // The warning for a row that starts and ends in one year with the end month before the start month: it is never active.
  export const DYN_ROW_MONTHS_NOTE = {
    key: 'monthsNote',
    kind: 'note',
    text: (it) =>
      Math.ceil(it.startAge) === Math.floor(it.endAge) && rowEndMonth(it) < rowStartMonth(it)
        ? { text: 'Ends before it starts: no effect.', warn: true }
        : { text: '', warn: false },
  };
  // A select's <option>s. `options` may be a function (item, i) => [[value, label], ...] (opt-in); a value is compared as a string.
  export function dynOptionsHtml(f, item, i) {
    const list = typeof f.options === 'function' ? f.options(item, i) : f.options;
    return list
      .map(([v, l]) => `<option value="${escapeHtml(v)}"${String(item[f.key] ?? '') === String(v) ? ' selected' : ''}>${escapeHtml(l)}</option>`)
      .join('');
  }
  export function dynFieldHtml(spec, f, item, i) {
    const id = `${spec.prefix}${i}${f.key[0].toUpperCase()}${f.key.slice(1)}`,
      // `label` and `short` may be a function of the row (opt-in), read at draw time.
      labelText = typeof f.label === 'function' ? f.label(item) : f.label,
      shortText = yearText(typeof f.short === 'function' ? f.short(item) : f.short),
      small = shortText ? `<small>${escapeHtml(shortText)}</small>` : '',
      wrapAttrs = `class="field" data-dyn-wrap="${f.key}"${f.showIf && !f.showIf(item) ? ' hidden' : ''}`;
    if (f.kind === 'check') {
      return `<div ${wrapAttrs}><label for="${id}"><input id="${id}" type="checkbox" data-dyn-i="${i}" data-dyn-k="${f.key}" ${item[f.key] ? 'checked' : ''}> ${dynLabel(labelText, f.tip)}${small}</label></div>`;
    }
    if (f.kind === 'select') {
      const opts = dynOptionsHtml(f, item, i);
      return `<div ${wrapAttrs}><label for="${id}">${dynLabel(labelText, f.tip)}${small}</label><select id="${id}" data-dyn-i="${i}" data-dyn-k="${f.key}">${opts}</select></div>`;
    }
    if (f.kind === 'note') {
      // A computed line, not a field (no input, so the edit handlers never match it; not a .field, so field search skips it).
      const note = f.text(item);
      return `<p class="dyn-note${note.warn ? ' warn' : ''}" data-dyn-wrap="${f.key}" data-dyn-i="${i}" data-dyn-k="${f.key}"${(f.showIf && !f.showIf(item)) || !note.text ? ' hidden' : ''}>${escapeHtml(note.text)}</p>`;
    }
    if (f.kind === 'action') {
      // A button that changes a linked list and shows it (its click: dynamic-list-editing.js); not a .field, as a note.
      return `<p class="dyn-action" data-dyn-wrap="${f.key}"${f.showIf && !f.showIf(item) ? ' hidden' : ''}><button type="button" class="btn-card" data-dyn-action data-dyn-i="${i}" data-dyn-k="${f.key}">${escapeHtml(labelText)}</button></p>`;
    }
    if (f.kind === 'text') {
      const ph = f.placeholder ? ` placeholder="${escapeHtml(f.placeholder)}"` : '';
      return `<div ${wrapAttrs}><label for="${id}">${dynLabel(labelText, f.tip)}${small}</label><input id="${id}" type="text" maxlength="${LIST_NAME_MAX}" autocomplete="off"${ph} value="${escapeHtml(item[f.key] || '')}" data-dyn-i="${i}" data-dyn-k="${f.key}"></div>`;
    }
    const money = f.kind === 'money' ? ' class="money"' : '',
      bounds = `${f.min !== undefined ? ` min="${f.min}"` : ' min="0"'}${f.max !== undefined ? ` max="${f.max}"` : ''} step="${f.step || 1}"`,
      // Under `blank` or `blankTo` (opt-in), a non-number value shows an empty box, with an optional placeholder.
      value = (f.blank || f.blankTo !== undefined) && typeof item[f.key] !== 'number' ? '' : Number(item[f.key]) || 0,
      placeholder = f.placeholder ? ` placeholder="${escapeHtml(f.placeholder)}"` : '';
    return `<div ${wrapAttrs}><label for="${id}">${dynLabel(labelText, f.tip)}${small}</label><input id="${id}" type="number"${money}${bounds}${placeholder} value="${value}" data-dyn-i="${i}" data-dyn-k="${f.key}"></div>`;
  }
  // The row header: the row's title, then ' · ' and its name when it has one.
  export function listRowLabel(spec, item, i) {
    const name = item && typeof item.name === 'string' ? item.name.trim() : '';
    const head = name !== '' ? `${spec.rowTitle(i, item)} · ${name}` : spec.rowTitle(i, item);
    return spec.rowStatus ? `${head} · ${spec.rowStatus(item)}` : head;
  }
  export const isDomWired = (field) => field.type !== 'number' && !field.manual;
