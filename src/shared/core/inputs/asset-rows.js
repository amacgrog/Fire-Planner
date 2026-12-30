// Other asset and income change rows: the asset's status, loan options and notes, and the two list specs both planners share

import { assetBuyMonth, assetBuyYear, assetSaleYear, assetSellMonth } from '../income/other-assets.js';
import { assetNamingLoan } from '../income/spending-and-loans.js';
import { DYN_ROW_MONTHS_NOTE, dynRowMonthField, dynMonthField, monthName } from './dyn-fields.js';
import { LIST_NAME_MAX, LIST_ROW_TITLES, itemLabel } from './list-titles.js';
import { LIST_MAX } from './lists.js';
import { planLastAge } from './plan-last-age.js';
import { money } from '../format/numbers.js';
import { state } from '../store.js';

  // PR 8: an asset row's sale age as the run has it, or null when it is kept: a sale age typed at or before the buy age (today's age
  // for an owned row) sells the year after (assetSaleYear's max), and a sale past the plan's last age never comes (a keep).
  function assetSaleAge(item, inputs) {
    const y = assetSaleYear(item, inputs.ageA);
    if (y === Infinity) return null;
    const age = inputs.ageA + y;
    return age > planLastAge(inputs) ? null : age;
  }
  // When a bought asset is bought, for the notes: 'this year' (a past or present buy age) or 'at age N'; with a buy month, 'this
  // April' or 'in April, at age N'.
  function assetBoughtWhen(item, inputs) {
    const b = assetBuyYear(item, inputs.ageA),
      m = assetBuyMonth(item);
    if (m > 1) return b === 0 ? `this ${monthName(m)}` : `in ${monthName(m)}, at age ${inputs.ageA + b}`;
    return b === 0 ? 'this year' : `at age ${inputs.ageA + b}`;
  }
  // The sale's month for the notes: ' in July' with a sell month, else ''.
  function assetSoldIn(item) {
    const m = assetSellMonth(item);
    return m > 1 ? ` in ${monthName(m)}` : '';
  }
  // PR 8: the asset row's status in its header (and the print report): 'Kept' or 'Sold at N', the run's sale age.
  export function assetRowStatus(item, inputs = state) {
    const age = assetSaleAge(item, inputs);
    if (age === null) return 'Kept';
    const m = assetSellMonth(item);
    return m > 1 ? `Sold at ${age} (${monthName(m)})` : `Sold at ${age}`;
  }
  // PR 8: the asset's "Paid with" options: cash, then each fixed-term loan row that no other asset names. The row's own link is
  // always listed. Values are strings (the select stores them as numbers: `numeric`).
  export function assetLoanOptions(item, i, inputs = state) {
    const assets = inputs.otherAssets,
      k = typeof i === 'number' ? i : assets.indexOf(item),
      out = [['-1', 'Cash from savings']];
    inputs.loans.forEach((l, j) => {
      if (item.loan !== j && (l.type === 'revolving' || assets.some((a, m) => m !== k && a.loan === j))) return;
      out.push([String(j), 'Loan: ' + itemLabel('loans', l, j)]);
    });
    return out;
  }
  // PR 8: the asset row's note, the first that applies: a sale age that sells the year after the purchase (a warning), or what a
  // linked loan does.
  export function assetNote(item, inputs = state) {
    const ageA = inputs.ageA,
      saleAge = assetSaleAge(item, inputs);
    if (saleAge !== null && typeof item.sell === 'number' && Math.round(item.sell - ageA) <= assetBuyYear(item, ageA))
      return { text: item.owned ? `Sold next year (age ${saleAge}).` : `Sold the year after it is bought (age ${saleAge}).`, warn: true };
    const loan = item.loan >= 0 ? inputs.loans[item.loan] : undefined;
    if (loan !== undefined) {
      if (item.owned) return { text: saleAge === null ? 'The loan runs its term.' : "The loan's balance is paid from the sale.", warn: false };
      return {
        text: `The loan starts when it is bought (${assetBoughtWhen(item, inputs)}) and borrows its original principal (today's dollars, rising with inflation). ${saleAge === null ? 'It runs its term.' : `What is still owed at the sale${assetSoldIn(item)} is paid from the sale.`}`,
        warn: false,
      };
    }
    return { text: '', warn: false };
  }
  // PR 8: a loan row's note when an asset names it: what starts and ends it, or a warning while a bought asset's loan has no amount
  // or term (it then borrows nothing), or while an owned asset's loan has no balance (it runs from its balance).
  export function assetLoanNote(loan, inputs = state) {
    const j = inputs.loans.indexOf(loan),
      a = j < 0 ? null : assetNamingLoan(inputs, j);
    if (a === null) return { text: '', warn: false };
    const label = itemLabel('otherAssets', a, inputs.otherAssets.indexOf(a)),
      end = assetSaleAge(a, inputs) === null ? 'runs its term' : `ends when it is sold${assetSoldIn(a)}`;
    if (a.owned && !(Number(loan.balance) > 0)) return { text: 'Enter its remaining balance: the loan runs from it.', warn: true };
    if (a.owned) return { text: `Tied to ${label}, owned now: it ${end}.`, warn: false };
    if (!(Number(loan.principal) > 0 && Number(loan.term) > 0))
      return { text: `Enter the amount to borrow and the term: it starts when ${label} is bought.`, warn: true };
    return { text: `Pays for ${label}: it starts when the asset is bought (${assetBoughtWhen(a, inputs)}) and ${end}.`, warn: false };
  }
  // The asset type's default growth and depreciation (the normalizer's).
  const ASSET_TYPE_DEFAULTS = { property: { growth: 0.5, depreciation: 0 }, vehicle: { growth: 0, depreciation: 15 } };
  // When a bought asset is bought, for the report: 'bought this year', 'bought at 61', or with a buy month 'bought this April' / 'bought in April at 61'.
  function assetBoughtText(a) {
    const m = assetBuyMonth(a);
    if (assetBuyYear(a, state.ageA) === 0) return m > 1 ? 'bought this ' + monthName(m) : 'bought this year';
    return m > 1 ? `bought in ${monthName(m)} at ${a.buyAge}` : 'bought at ' + a.buyAge;
  }
  // PR 8: one key-assumption row per other asset: its kind, when it is held from, its price, its status (the row header's) and
  // the loan that pays for it.
  export function otherAssetReportRows() {
    return state.otherAssets.map((a, i) => {
      const loan = a.loan >= 0 ? state.loans[a.loan] : undefined;
      return [
        `Other asset: ${itemLabel('otherAssets', a, i)}`,
        `${a.type === 'vehicle' ? 'Vehicle' : 'Property'}, ${a.owned ? 'owned, worth ' + money(a.price) + ' today' : assetBoughtText(a) + ' for ' + money(a.price) + " (today's dollars)"}, ${assetRowStatus(a)}${loan === undefined ? '' : ', with ' + itemLabel('loans', loan, a.loan)}`,
      ];
    });
  }
  // The button under "Paid with": adds a fixed-term loan for the asset, linked to it, or shows the one it has. A bought asset's loan starts at
  // 80% of the price; an owned one's amounts are the owner's to enter.
  const ASSET_LOAN_ACTION = {
    key: 'loanAction',
    kind: 'action',
    label: (it) => (it.loan >= 0 ? 'Go to its loan' : it.type === 'vehicle' ? '+ Add a loan for it' : '+ Add a mortgage for it'),
    showIf: (it) => it.loan >= 0 || state.loans.length < LIST_MAX,
    // The edit it makes first, or null when the loan is there already.
    edit: (it) => (it.loan >= 0 ? null : (row, s) => {
      s.loans.push({
        name: row.name === '' ? '' : `${row.name} loan`.slice(0, LIST_NAME_MAX), principal: row.owned ? 0 : Math.round(row.price * 0.8), balance: 0, rate: s.mortgageRate, term: row.type === 'vehicle' ? 5 : 30,
        extra: 0, type: 'amortized', minPct: 2, minFloor: 25, payment: 0,
      });
      row.loan = s.loans.length - 1;
    }),
    keys: ['otherAssets', 'loans'],
    target: (it) => `loan${it.loan}Principal`,
  };
  // The other assets' list spec. `tip` and `ownerTip` are the country's copy (how a gain is taxed, what a death does to the basis).
  export function otherAssetsSpec({ tip, ownerTip }) {
    return {
      key: 'otherAssets',
      container: 'otherAssetsFields',
      prefix: 'asset',
      noun: 'asset',
      rowTitle: LIST_ROW_TITLES.otherAssets,
      addLabel: '+ Add an asset',
      note: 'A second home, land, a car or a boat: bought and sold on your schedule, or kept.',
      tip,
      clampTyped: true,
      // A loan row's notes and boxes read the asset that names it.
      linked: ['loans'],
      rowStatus: (it) => assetRowStatus(it),
      // The normalizer's defaults, except the buy age (next year) and the costs of a sale and a purchase (the home moves' own; a saved row without them has none).
      fresh: () => ({ name: '', type: 'property', owned: false, buyAge: state.ageA + 1, price: 0, paid: 0, growth: 0.5, depreciation: 0, carry: 0, sell: 'keep', loan: -1, owner: 'joint', priceBasis: 'market', buyCostPct: 3, sellCostPct: 7 }),
      fields: [
        { key: 'name', kind: 'text', label: 'Asset name', placeholder: 'e.g. Lake house' },
        {
          key: 'type', kind: 'select', label: 'Type', options: [['property', 'Property'], ['vehicle', 'Vehicle']],
          // Growth and depreciation move to the new type's defaults, each only while it still holds the old type's (a value the user
          // typed stays). The owner is kept (hidden for a vehicle). True: the list is redrawn.
          onSet: (it, prev) => {
            const was = ASSET_TYPE_DEFAULTS[prev === 'vehicle' ? 'vehicle' : 'property'],
              now = ASSET_TYPE_DEFAULTS[it.type === 'vehicle' ? 'vehicle' : 'property'];
            let moved = false;
            for (const k of ['growth', 'depreciation'])
              if (it[k] === was[k] && now[k] !== was[k]) { it[k] = now[k]; moved = true; }
            return moved;
          },
        },
        // True: the price's label and descriptor follow.
        { key: 'owned', kind: 'check', label: 'I own it now', short: 'Already owned: enter its value today', onSet: () => true },
        { key: 'buyAge', kind: 'num', int: true, label: 'Buy at Partner A age', min: 0, max: 120, step: 1, showIf: (it) => !it.owned, blankTo: () => state.ageA + 1 },
        {
          ...dynMonthField('buyMonth', 'Buy month', "In the buy age's year"),
          tip: "The month of the purchase in the buy age's year. The carrying cost and a linked loan's payments start then; the price is the year's.",
          showIf: (it) => !it.owned,
        },
        {
          key: 'price', kind: 'money', step: 1000,
          label: (it) => (it.owned ? 'Value today' : 'Price'),
          short: (it) => (it.owned || it.type === 'property' ? "In today's dollars" : "In today's dollars, including buying costs"),
        },
        { key: 'buyCostPct', kind: 'num', label: 'Buying costs (%)', short: 'Closing costs, on top of the price', min: 0, max: 100, step: 0.5, showIf: (it) => !it.owned && it.type === 'property' },
        { key: 'paid', kind: 'money', label: 'What you paid', short: "Plus improvements: the gain's basis", step: 1000, showIf: (it) => it.owned && it.type === 'property' },
        {
          key: 'priceBasis', kind: 'select', label: 'Price when I buy', options: [['market', 'Follows prices'], ['budget', 'Stays in my budget']],
          tip: "Follows prices: you buy what you entered whatever it costs then, so a growth above inflation raises the price you pay. Stays in my budget: the price grows with inflation only, so you spend the same budget in today's dollars. Either way, once you own it, its value grows at its growth less its depreciation.",
          showIf: (it) => !it.owned && Number(it.growth) !== 0,
        },
        { key: 'growth', kind: 'num', label: 'Growth above inflation, %/yr', short: 'Its price trend beyond inflation', min: -20, max: 20, step: 0.1 },
        { key: 'depreciation', kind: 'num', label: 'Depreciation, %/yr', short: 'Loss of value from wear and age', min: 0, max: 50, step: 0.5 },
        { key: 'carry', kind: 'money', label: 'Yearly carrying cost', short: "Today's dollars: taxes, insurance, upkeep", step: 100 },
        // blankTo 'keep': an empty box keeps the asset (and a kept row's box shows empty).
        { key: 'sell', kind: 'num', int: true, label: 'Sell at Partner A age', short: 'Blank: keep it', placeholder: 'Keep', blankTo: 'keep', min: 0, max: 120, step: 1 },
        {
          ...dynMonthField('sellMonth', 'Sell month', "In the sell age's year"),
          tip: "The month of the sale in the sale age's year. The carrying cost and a linked loan's payments run until then; the loan's balance is paid from the sale. The sale's value and tax are the year's.",
          showIf: (it) => typeof it.sell === 'number',
        },
        { key: 'sellCostPct', kind: 'num', label: 'Selling costs (%)', short: 'Agents, transfer tax and fees', min: 0, max: 100, step: 0.5, showIf: (it) => typeof it.sell === 'number' && it.type === 'property' },
        {
          key: 'owner', kind: 'select', label: 'Owner', options: [['joint', 'Joint'], ['A', 'Partner A'], ['B', 'Partner B']],
          tip: ownerTip,
          showIf: (it) => !state.singlePerson && it.type === 'property',
        },
        { key: 'loan', kind: 'select', numeric: true, label: 'Paid with', options: (it, i) => assetLoanOptions(it, i) },
        ASSET_LOAN_ACTION,
        { key: 'assetNote', kind: 'note', text: (it) => assetNote(it) },
      ],
    };
  }
  // The income changes' list spec. `weeklyBenefit(p)` is the country's estimate of partner p's weekly unemployment benefit (read when
  // a row is added, when its owner changes, and when its start-age box is cleared); the rest is the country's copy.
  export function incomeChangesSpec({ tip, unemployedTip, benefitLabel, benefitShort, weeklyBenefit, maxWeeks = 52 }) {
    // a change starts next year (the partner's age + 1)
    const defaultsFor = (p) => ({ benefitWeekly: weeklyBenefit(p), startAge: state['age' + p] + 1 });
    return {
      key: 'incomeChanges',
      container: 'incomeChangeFields',
      prefix: 'incChg',
      noun: 'income change',
      rowTitle: LIST_ROW_TITLES.incomeChanges,
      addLabel: '+ Add an income change',
      note: 'Age-based changes to pay: a raise, a job loss, a gap between jobs.',
      tip,
      // A new row starts next year (Partner A's age + 1) with the country's estimate of Partner A's weekly benefit: defaultsFor.
      fresh: () => ({ name: '', owner: 'A', unemployed: false, amount: 0, ...defaultsFor('A'), weeks: 26, endAge: 120 }),
      fields: [
        { key: 'name', kind: 'text', label: 'Change name', placeholder: 'e.g. Sabbatical' },
        {
          key: 'owner', kind: 'select', label: 'Owner', options: [['A', 'Partner A'], ['B', 'Partner B']], showIf: () => !state.singlePerson,
          // A switch of owner moves the start age and the benefit to the new owner's defaults, each only while it still holds the
          // previous owner's default (a value the user typed stays). True: the list is redrawn.
          onSet: (it, prev) => {
            const was = defaultsFor(prev === 'B' ? 'B' : 'A'),
              now = defaultsFor(it.owner === 'B' ? 'B' : 'A');
            let moved = false;
            if (it.startAge === was.startAge && now.startAge !== was.startAge) { it.startAge = now.startAge; moved = true; }
            if (it.benefitWeekly === was.benefitWeekly && now.benefitWeekly !== was.benefitWeekly) { it.benefitWeekly = now.benefitWeekly; moved = true; }
            return moved;
          },
        },
        { key: 'unemployed', kind: 'check', label: 'Unemployed', tip: unemployedTip },
        { key: 'amount', kind: 'money', label: 'New yearly pay', short: "In today's dollars", step: 1000, showIf: (it) => !it.unemployed },
        { key: 'benefitWeekly', kind: 'money', label: benefitLabel, short: benefitShort, step: 10, showIf: (it) => it.unemployed },
        { key: 'weeks', kind: 'num', int: true, label: 'Weeks of benefits', short: 'Paid from the start month', min: 0, max: maxWeeks, clamp: true, step: 1, showIf: (it) => it.unemployed },
        // blankTo: a cleared box reads as the owner's next age (a new row's start), not 0, which would make the row active from birth.
        { key: 'startAge', kind: 'num', int: true, blankTo: (it) => defaultsFor(!state.singlePerson && it.owner === 'B' ? 'B' : 'A').startAge, label: "Starts at the partner's age", short: 'First age it applies', min: 18, max: 120, step: 1 },
        dynRowMonthField('start', "In the start age's year"),
        // blankTo: a cleared box means open-ended (120), the same as the normalizer reads it.
        { key: 'endAge', kind: 'num', int: true, blankTo: 120, label: "Ends at the partner's age", short: 'Last age it applies', min: 18, max: 120, step: 1 },
        dynRowMonthField('end', 'Last month it applies'),
        DYN_ROW_MONTHS_NOTE,
        {
          key: 'retireNote',
          kind: 'note',
          text: (it) => {
            const p = state.singlePerson ? 'A' : it.owner === 'B' ? 'B' : 'A',
              r = state['retireAge' + p],
              who = state.singlePerson ? 'your retirement age' : `Partner ${p}'s retirement age`;
            return it.startAge >= r ? { text: `Starts at or after ${who} (${r}): no effect.`, warn: true } : { text: '', warn: false };
          },
        },
      ],
    };
  }
