// DYN: the US add-as-you-go list specs (loans, income, expenses, other assets) and the asset rows' status, loan options and notes

import { assetBuyMonth, assetBuyYear, assetSaleYear, assetSellMonth } from '../../../shared/core/income/other-assets.js';
import { assetNamingLoan } from '../../../shared/core/income/spending-and-loans.js';
import { DYN_GROWTH_FIELDS, DYN_ROW_MONTHS_NOTE, dynRowMonthField, dynMonthField, monthName, DYN_LOAN_TYPE_FIELD, DYN_LOAN_START_FIELD, DYN_LOAN_MONTH_FIELD, DYN_LOAN_STARTED_NOTE, DYN_LOAN_PAYOFF_NOTE, DYN_REVOLVING_FIELDS, isFixedTermLoan, loanStartsLater, namedByAsset } from '../../../shared/core/inputs/dyn-fields.js';
import { LOAN_TERM_LIMIT } from '../../../shared/core/inputs/field-limits.js';
import { LIST_ROW_TITLES, itemLabel } from '../../../shared/core/inputs/list-titles.js';
import { planLastAge } from '../../../shared/core/inputs/plan-last-age.js';
import { state } from '../../../shared/core/store.js';
import { defaults } from './defaults.js';
import { remapAssetLoans, unlinkAssetLoan } from './list-rules.js';

  // An income change's defaults for partner p ('A' | 'B'): it starts next year (the partner's age + 1), and its weekly benefit is
  // about half the partner's weekly pay, capped at $600 (0 for a self-employed partner). Read when a row is added, when its owner
  // changes, and when its start-age box is cleared.
  function incomeChangeDefaults(p) {
    return {
      benefitWeekly: state['incomeKind' + p] === 'self' ? 0 : Math.min(600, Math.round(state['income' + p] / 104)),
      startAge: state['age' + p] + 1,
    };
  }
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
  // PR 8: the asset row's note, the first that applies: a sale age that sells the year after the purchase (a warning), what a linked
  // loan does, or where to add a loan when there is none to pick.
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
    if (Number(item.price) > 0 && assetLoanOptions(item, inputs.otherAssets.indexOf(item), inputs).length === 1)
      return { text: 'To borrow for it, add a fixed-term loan under Other loans first.', warn: false };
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
  // load-time: builds the list specs and calls DYN_GROWTH_FIELDS (a function of a module outside any cycle), spreading the loan field groups and DYN_LOAN_TYPE_FIELD and naming DYN_LOAN_MONTH_FIELD and DYN_LOAN_PAYOFF_NOTE (literals of the same module); defaults, state, ASSET_TYPE_DEFAULTS and the asset helpers are read only inside arrows
  export const DYN = {
    loans: {
      key: 'loans',
      container: 'loanFields',
      prefix: 'loan',
      noun: 'loan',
      rowTitle: LIST_ROW_TITLES.loans,
      addLabel: '+ Add a loan',
      note: 'Car loans, personal loans, credit cards and lines of credit — separate from your mortgage.',
      tip: "Each loan's payment and remaining balance are included in the projection. A card's balance is paid down month by month at the payment you choose or the minimum, whichever is larger. A fixed-term loan can start at a later age: its money arrives as cash that year. Add as many as you have; remove one with the × on its row.",
      // PR 8: an other asset can name a row (its Paid with): removing a row keeps the links valid, and the assets' options follow.
      linked: ['otherAssets'],
      onRemove: (i, s) => remapAssetLoans(s.otherAssets, i),
      fresh: () => ({ name: '', principal: 0, balance: 0, rate: 0, term: 0, extra: 0, type: 'amortized', minPct: 2, minFloor: 25, payment: 0 }),
      fields: [
        { key: 'name', kind: 'text', label: 'Loan name', placeholder: 'e.g. Car loan' },
        {
          ...DYN_LOAN_TYPE_FIELD,
          // PR 8: an asset cannot name a card or a line of credit: retyping a named row unlinks it (the asset pays cash).
          onSet: (it, prev, s) => {
            if (it.type === 'revolving') unlinkAssetLoan(s.otherAssets, s.loans.indexOf(it));
            return false;
          },
        },
        DYN_LOAN_START_FIELD,
        DYN_LOAN_MONTH_FIELD,
        { key: 'assetLoanNote', kind: 'note', text: (it) => assetLoanNote(it) },
        {
          key: 'principal',
          kind: 'money',
          label: 'Original principal',
          short: 'Amount originally borrowed',
          tip: "The amount originally borrowed, before any payments. Used with the loan term below to work out the actual fixed payment — it's not recalculated from the remaining balance, so extra principal you've already paid doesn't inflate the payment. For a loan that starts later, the amount you will borrow, in today's dollars.",
          step: 1000,
          showIf: isFixedTermLoan,
        },
        // PR 8: a loan a bought asset names borrows its principal and never reads its balance, unless the principal or the term is 0
        // (it then borrows nothing, and a death this year reads the balance): the box hides only while both are above 0.
        {
          key: 'balance', kind: 'money', label: 'Remaining balance', step: 1000,
          showIf: (it) => {
            if (loanStartsLater(it)) return false;
            const a = namedByAsset(it);
            return !(a !== null && !a.owned && Number(it.principal) > 0 && Number(it.term) > 0);
          },
        },
        DYN_LOAN_STARTED_NOTE,
        {
          key: 'rate',
          kind: 'num',
          label: 'Interest rate',
          short: "Yearly %; a card's APR",
          tip: "The yearly interest rate, in percent; for a card or credit line, its APR (enter the rate you will pay after any promotional rate ends). Interest is charged monthly at a twelfth of it. One rate for the whole projection: a rate that changes over time is not modeled.",
          min: 0,
          max: 40,
          step: 0.01,
        },
        {
          key: 'term',
          kind: 'num',
          label: 'Loan term (years)',
          short: 'Original term, not years remaining',
          tip: "The loan's original term — not how many years you have left. If you've paid extra, the model works out the real remaining time from your current balance.",
          min: 0,
          max: 50,
          limit: LOAN_TERM_LIMIT,
          step: 1,
          showIf: isFixedTermLoan,
        },
        { key: 'extra', kind: 'money', label: 'Extra monthly principal', step: 50, showIf: isFixedTermLoan },
        DYN_LOAN_PAYOFF_NOTE,
        ...DYN_REVOLVING_FIELDS,
      ],
    },
    otherAssets: {
      key: 'otherAssets',
      container: 'otherAssetsFields',
      prefix: 'asset',
      noun: 'asset',
      rowTitle: LIST_ROW_TITLES.otherAssets,
      addLabel: '+ Add an asset',
      note: 'A second home, land, a car or a boat: bought and sold on your schedule, or kept.',
      tip: "Property or a vehicle you own or plan to buy, held until a sale age or kept. Its value grows with inflation plus its growth, less its depreciation, and counts in net assets apart from your investments: it never pays for spending before it is sold, and it is not in \"investments last through\" or the success rate. A kept asset counts in the end value at its value, untaxed. Buying takes the price from savings that year (a one-time expense, left out of the guardrails and the bond reserve), less what a linked loan borrows (its original principal, in today's dollars); the loan's payments come after. The carrying cost is spending from the purchase (its month, if set) until the sale (its month, if set; else the year before the sale age), rising with inflation. At a sale, a property's gain over what was paid is a long-term capital gain on the owner's return that year: it pays its own federal and state tax, the 3.8% net investment income tax, and counts toward the ACA and IRMAA income. The rest of the sale (up to what was paid) comes back as cash, after paying off a linked loan; if the loan is larger, the difference comes from savings. A vehicle's sale is not taxed. A kept asset's loan runs its term. With survivor modeling, every loan is paid off in the death year, and the basis of the dead partner's share steps up to its value then. Enter selling costs by lowering the growth or the price; rent from it goes in Additional income. Not modeled: depreciation recapture on a rental, the home-sale exclusion (this is never your main home: use Housing for it), selling early to cover a shortfall.",
      clampTyped: true,
      // A loan row's notes and boxes read the asset that names it.
      linked: ['loans'],
      rowStatus: (it) => assetRowStatus(it),
      // The normalizer's defaults, except the buy age: next year.
      fresh: () => ({ name: '', type: 'property', owned: false, buyAge: state.ageA + 1, price: 0, paid: 0, growth: 0.5, depreciation: 0, carry: 0, sell: 'keep', loan: -1, owner: 'joint', priceBasis: 'market' }),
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
          short: (it) => (it.owned ? "In today's dollars" : "In today's dollars, including buying costs"),
        },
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
        {
          key: 'owner', kind: 'select', label: 'Owner', options: [['joint', 'Joint'], ['A', 'Partner A'], ['B', 'Partner B']],
          tip: "Whose return the gain is on (a joint one: half on each). At a death, the basis of the dead partner's share steps up to its value then, and a later gain is on the survivor's return.",
          showIf: (it) => !state.singlePerson && it.type === 'property',
        },
        { key: 'loan', kind: 'select', numeric: true, label: 'Paid with', options: (it, i) => assetLoanOptions(it, i) },
        { key: 'assetNote', kind: 'note', text: (it) => assetNote(it) },
      ],
    },
    incomeSources: {
      key: 'incomeSources',
      container: 'incomeSourceFields',
      prefix: 'incSrc',
      noun: 'income stream',
      rowTitle: LIST_ROW_TITLES.incomeSources,
      addLabel: '+ Add an income stream',
      note: 'Recurring income over an age window.',
      tip: 'e.g. rental income, a pension not modeled above, or alimony. Choose who receives it and whether it is W-2 wages. Add as many streams as you need; remove one with the × on its row.',
      fresh: () => ({
        name: '',
        amount: 0, startAge: 65, endAge: 75, followGrowth: true, growth: defaults.incomeGrowth,
        owner: 'A', kind: 'other', contribute: false, deferralType: 'traditional',
        deferralPct: 0, matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, healthPremium: 0,
      }),
      fields: [
        { key: 'name', kind: 'text', label: 'Stream name', placeholder: 'e.g. Consulting' },
        { key: 'owner', kind: 'select', label: 'Owner', options: [['A', 'Partner A'], ['B', 'Partner B']], showIf: () => !state.singlePerson },
        {
          key: 'kind', kind: 'select', label: 'Kind', options: [['other', 'Not earned'], ['wages', 'W-2 wages'], ['self', 'Self-employment']],
          tip: "W-2 wages: pay from an employer. It pays Social Security and Medicare tax (sharing the owner's wage base with their salary), counts as earned income for the child tax credit, is taxed on the owner's return, and can fund the owner's 401(k) and IRA (tick Contribute to retirement accounts). It does not change the main job's contributions; with a health premium entered, this job is the owner's health coverage (no marketplace, and Medicare waits until it ends). It stops in the owner's death year. Self-employment: business profit; it pays self-employment tax, can fund the owner's Solo 401(k) (shared with a self-employed main income) and IRA, and stops in the owner's death year. Not earned (rent, an annuity, alimony): no payroll tax; it continues to the survivor.",
        },
        { key: 'healthPremium', kind: 'money', label: 'Health premium', short: "Yearly; this job's plan", step: 100, showIf: (it) => it.kind === 'wages', tip: "What you pay for this job's health plan each year, before tax. Above zero means this job covers its owner (and the other partner, if the owner's employer-plan box is checked): no marketplace while it runs." },
        {
          key: 'amount',
          kind: 'money',
          label: 'Annual amount',
          short: "In today's dollars",
          tip: "Entered in today's dollars and grown from today at the rate chosen below, so a stream that starts years from now begins higher than the number you enter.",
          step: 1000,
        },
        { key: 'startAge', kind: 'num', int: true, intHow: 'up', label: 'Starts at age', short: "Owner's age", min: 18, max: 100, step: 1 },
        dynRowMonthField('start', "In the start age's year"),
        { key: 'endAge', kind: 'num', int: true, intHow: 'down', label: 'Ends at age', short: "Owner's age; last year received", min: 18, max: 100, step: 1 },
        dynRowMonthField('end', 'Last month received'),
        DYN_ROW_MONTHS_NOTE,
        ...DYN_GROWTH_FIELDS('income'),
        { key: 'contribute', kind: 'check', label: 'Contribute to retirement accounts', short: "From this job's pay", showIf: (it) => it.kind === 'wages' || it.kind === 'self' },
        { key: 'deferralType', kind: 'select', label: '401(k) type', options: [['traditional', 'Traditional'], ['roth', 'Roth']], showIf: (it) => (it.kind === 'wages' || it.kind === 'self') && it.contribute },
        {
          key: 'deferralPct', kind: 'num', label: '401(k) contribution', short: 'Share of the deferral room left, %', min: 0, max: 100, step: 1, showIf: (it) => (it.kind === 'wages' || it.kind === 'self') && it.contribute,
          tip: "100% fills the yearly 401(k) deferral limit (and the age-50 catch-up) that this person has left after their main job's contribution, up to this job's pay. The limit is per person across all jobs; the main salary is filled first.",
        },
        {
          key: 'matchPct', kind: 'num', label: 'Employer match', short: "% of this job's pay", min: 0, max: 100, step: 0.1, showIf: (it) => it.kind === 'wages' && it.contribute,
          tip: "Added to the owner's traditional 401(k). It uses this employer's own annual limit ($72,000 in 2026, never more than this job's pay, less the deferral); only pay up to the compensation limit ($360,000 in 2026) counts.",
        },
        {
          key: 'profitSharingPct', kind: 'num', label: 'Profit sharing', short: 'Plan rate, %', min: 0, max: 25, step: 0.5, showIf: (it) => it.kind === 'self' && it.contribute,
          tip: "Your Solo 401(k) plan's rate (0-25%). The contribution is this business's profit less half the self-employment tax, times rate / (1 + rate): 25% gives 20%. Shares one yearly limit with every other self-employment of this person.",
        },
        {
          key: 'afterTaxPct', kind: 'num', label: 'After-tax (mega backdoor) Roth', short: "Share of this employer's room left, %", min: 0, max: 100, step: 1, showIf: (it) => (it.kind === 'wages' || it.kind === 'self') && it.contribute,
          tip: "Share of the room left under this employer's annual limit after the deferral and the match, and never more than this job's pay less the deferral and catch-up. Goes to the owner's Roth 401(k).",
        },
        {
          key: 'personalPct', kind: 'num', label: 'IRA contribution', short: 'Share of the IRA room left, %', min: 0, max: 100, step: 1, showIf: (it) => (it.kind === 'wages' || it.kind === 'self') && it.contribute,
          tip: "100% fills the IRA limit this person has left after their main job's IRA contribution, up to their total pay. Traditional or Roth follows the IRA type chosen above.",
        },
      ],
    },
    oneTimeIncome: {
      key: 'oneTimeIncome',
      container: 'oneTimeIncomeFields',
      prefix: 'oneTime',
      noun: 'lump sum',
      rowTitle: LIST_ROW_TITLES.oneTimeIncome,
      addLabel: '+ Add a one-time income',
      note: 'Lump sums and inherited accounts received at a specific age, each with its own tax treatment.',
      tip: "Tax-free lumps (an inheritance of cash, investments or a house, whose basis steps up to the value at death; life insurance; a gift received; a home-sale gain within the $250,000 / $500,000 exclusion ($500,000 also for a surviving spouse selling within two years); a sale at cost) are added to cash. Taxable lumps are income of the year received and pay their own tax first. Amounts are in today's dollars and adjusted for inflation to that year unless you check 'Fixed amount'. An inherited IRA or 401(k) is not a lump: pick it under Tax treatment and it becomes an account that grows and is drawn on the legal schedule.",
      fresh: () => ({ name: '', amount: 0, age: 65, flat: false, kind: 'free', owner: 'A', gainPct: 100, activeBusiness: false }),
      fields: [
        { key: 'name', kind: 'text', label: 'Income name', placeholder: 'e.g. Inheritance' },
        { key: 'amount', kind: 'money', label: 'Lump sum amount', short: "Today's dollars unless fixed below", step: 1000 },
        {
          key: 'kind', kind: 'select', label: 'Tax treatment',
          options: [['free', 'Tax-free'], ['wages', 'Wages (severance, bonus)'], ['ordinary', 'Ordinary income, no payroll tax'], ['gain', 'Long-term capital gain'], ['inheritedTrad', 'Inherited traditional IRA / 401(k)'], ['inheritedRoth', 'Inherited Roth IRA / 401(k)']],
          tip: "Wages: severance or a bonus; taxed on the owner's return with Social Security and Medicare tax (sharing the owner's wage base with their salary); counts as earned income for the child tax credit; no 401(k) or IRA contribution is made from it. Ordinary income, no payroll tax: nonqualified deferred compensation (its payroll tax was normally paid when it vested) or similar compensation; a taxable prize or award (not from an employer: an employer's award is wages); not a pension or annuity payout (not modeled). Long-term capital gain: the sale of a business, a rental or other property held over a year; only the gain share is taxed, at long-term rates; the state taxes it as it taxes investment gains, with no rule for real estate or a business (Washington's capital gains tax excludes real estate, but the planner charges it); a part taxed as ordinary income (depreciation recapture, inventory) can be entered as a separate ordinary lump, an approximation (a rental's depreciation is taxed at up to 25%, plus the NIIT). If the owner has died (in that year or earlier), wages and ordinary income are taxed to the survivor without payroll tax, and a gain is tax-free (the basis of an asset the owner held alone steps up at death). Every taxable kind raises the year's income for the ACA premium credit and, two years on, IRMAA. Inherited traditional IRA / 401(k): an account inherited from someone other than your partner (a parent, usually). It grows at the plan's stock return and is drawn evenly over the 10 years after the year of death (1/10 of the balance, then 1/9, ... the rest in year 10), never less than the yearly required distribution on the owner's life expectancy (which only matters for an owner in their 80s, or in a steep market fall), taxed as ordinary income on the owner's return, with no 10% penalty at any age. A past account's balance is not in the Funded % tile. If the household runs short, it is drawn earlier (after your own penalty-free money, before money that would owe the 10% early-withdrawal penalty and before home equity). Inherited Roth IRA / 401(k): tax-free, left to grow and paid out in the 10th year. Both: enter the balance in the year received; a past year is allowed (enter today's balance; the draws cover the years left). An account inherited from a death before 2020 is drawn at the yearly required minimum over your life expectancy, with no 10-year deadline (the rules of that time). A 401(k) is assumed moved to an inherited IRA. Not modeled: the longer payout open to a spouse, a minor child of the decedent, a disabled or chronically ill heir or one not more than 10 years younger than the decedent; a plan that pays out faster. State tax: see the note under the state selector.",
        },
        { key: 'owner', kind: 'select', label: 'Owner', options: [['A', 'Partner A'], ['B', 'Partner B']], showIf: (it) => !state.singlePerson && (it.kind === 'wages' || it.kind === 'ordinary' || it.kind === 'gain' || it.kind === 'inheritedTrad' || it.kind === 'inheritedRoth') },
        {
          key: 'gainPct', kind: 'num', label: 'Gain share of the amount, %', min: 0, max: 100, step: 1, showIf: (it) => it.kind === 'gain',
          tip: 'The sale price less the basis (what was paid plus improvements, less depreciation), as a share of the amount; the rest comes back tax-free.',
        },
        {
          key: 'activeBusiness', kind: 'check', label: 'Active business (no NIIT)', showIf: (it) => it.kind === 'gain',
          tip: 'Tick for the sale of a business you actively run, as a sole proprietor or through a partnership or S corporation (not C-corporation stock): the 3.8% net investment income tax does not apply to that gain. Leave it unticked for a rental, a passive investment or other property; the gain still counts as income for the tax\'s threshold, the ACA and IRMAA.',
        },
        { key: 'age', kind: 'num', int: true, label: 'Received at Partner A age', min: 18, max: 100, step: 1 },
        {
          key: 'flat',
          kind: 'check',
          label: 'Fixed amount (no inflation)',
          short: 'Exact dollars at that age',
          tip: "Checked: the amount is the exact dollars received at that age — it is not inflated from today. Unchecked: the amount is in today's dollars and is adjusted for inflation to the year it is received.",
        },
      ],
    },
    extraExpenses: {
      key: 'extraExpenses',
      container: 'extraExpenseFields',
      prefix: 'extraExp',
      noun: 'expense',
      rowTitle: LIST_ROW_TITLES.extraExpenses,
      addLabel: '+ Add an expense',
      note: 'Recurring costs on top of household spending, over an age window.',
      tip: "e.g. travel in early retirement, tuition, or support for a family member. Paid after tax on top of the household spending above. Unlike household spending, it isn't reduced by the survivor spending percentage or by guardrails. Add as many as you need; remove one with the × on its row.",
      fresh: () => ({ name: '', amount: 0, startAge: 65, endAge: 75, followGrowth: true, growth: defaults.inflation }),
      fields: [
        { key: 'name', kind: 'text', label: 'Expense name', placeholder: 'e.g. Travel' },
        {
          key: 'amount',
          kind: 'money',
          label: 'Annual amount',
          short: "In today's dollars, after tax",
          tip: "Entered in today's dollars and grown from today at the rate chosen below, so an expense that starts years from now begins higher than the number you enter.",
          step: 500,
        },
        { key: 'startAge', kind: 'num', int: true, intHow: 'up', label: 'Starts at Partner A age', min: 18, max: 100, step: 1 },
        { key: 'endAge', kind: 'num', int: true, intHow: 'down', label: 'Ends at Partner A age', short: 'Last age it applies', min: 18, max: 100, step: 1 },
        ...DYN_GROWTH_FIELDS('expense'),
      ],
    },
    spendingTiers: {
      key: 'spendingTiers',
      container: 'spendingTierFields',
      prefix: 'tier',
      noun: 'spending change',
      rowTitle: LIST_ROW_TITLES.spendingTiers,
      addLabel: '+ Add a spending change',
      note: 'Age-based changes to household spending.',
      tip: "e.g. mortgage payoff, an empty nest, or slowing down in your 80s. While a change is active it replaces the household spending figure above. When two overlap, the one that started later wins; after a change ends, spending returns to the figure above (or an earlier change that is still active). Add as many as you need; remove one with the × on its row.",
      fresh: () => ({ name: '', amount: 60000, startAge: 65, endAge: 110, followGrowth: true, growth: defaults.inflation }),
      fields: [
        { key: 'name', kind: 'text', label: 'Change name', placeholder: 'e.g. Early years' },
        {
          key: 'amount',
          kind: 'money',
          label: 'New annual household spending',
          short: "In today's dollars",
          tip: "Entered in today's dollars and grown from today at the rate chosen below, so a change that starts years from now begins higher than the number you enter. Replaces — not adds to — the household spending figure.",
          step: 1000,
        },
        { key: 'startAge', kind: 'num', int: true, intHow: 'up', label: 'Starts at Partner A age', min: 18, max: 120, step: 1 },
        { key: 'endAge', kind: 'num', int: true, intHow: 'down', label: 'Ends at Partner A age', short: 'Last age it applies', min: 18, max: 120, step: 1 },
        ...DYN_GROWTH_FIELDS('expense'),
      ],
    },
    incomeChanges: {
      key: 'incomeChanges',
      container: 'incomeChangeFields',
      prefix: 'incChg',
      noun: 'income change',
      rowTitle: LIST_ROW_TITLES.incomeChanges,
      addLabel: '+ Add an income change',
      note: 'Age-based changes to pay: a raise, a job loss, a gap between jobs.',
      tip: "e.g. a promotion, a job loss or a gap between jobs. While a change is active, its pay replaces that partner's income above and keeps growing at the annual income growth rate. Payroll tax, 401(k) and IRA contributions and the match follow it. A change at $0 keeps the employer health plan (unpaid leave). Tick Unemployed for no job: no pay, no contributions and no employer health plan (for the partner it covered too), so the marketplace applies (Medicare from 65) unless an income stream's plan covers them, or the other partner's employer plan, if it covers them. Unemployment benefits (weekly amount × weeks, in today's dollars, growing with inflation) are paid from its start month, at 52 weeks a year, up to the row's end month if it has one; weeks past December are paid the next year (a change that started before last year pays none). Months move pay only: the employer health plan follows whole ages. They are taxed as ordinary federal income with no payroll tax, count toward the ACA and IRMAA income, and are taxed by your state (some states, such as California, New Jersey and Pennsylvania, do not tax them; the planner does not yet model that). When two of a partner's changes overlap, the one that started later wins. After a change ends, pay returns to the income above. Pay and benefits still end at the retirement age. Add as many as you need; remove one with the × on its row.",
      // A new row starts next year (Partner A's age + 1) with a benefit of about half of Partner A's weekly pay, capped at $600
      // (0 when self-employed): incomeChangeDefaults.
      fresh: () => ({ name: '', owner: 'A', unemployed: false, amount: 0, ...incomeChangeDefaults('A'), weeks: 26, endAge: 120 }),
      fields: [
        { key: 'name', kind: 'text', label: 'Change name', placeholder: 'e.g. Sabbatical' },
        {
          key: 'owner', kind: 'select', label: 'Owner', options: [['A', 'Partner A'], ['B', 'Partner B']], showIf: () => !state.singlePerson,
          // A switch of owner moves the start age and the benefit to the new owner's defaults, each only while it still holds the
          // previous owner's default (a value the user typed stays). True: the list is redrawn.
          onSet: (it, prev) => {
            const was = incomeChangeDefaults(prev === 'B' ? 'B' : 'A'),
              now = incomeChangeDefaults(it.owner === 'B' ? 'B' : 'A');
            let moved = false;
            if (it.startAge === was.startAge && now.startAge !== was.startAge) { it.startAge = now.startAge; moved = true; }
            if (it.benefitWeekly === was.benefitWeekly && now.benefitWeekly !== was.benefitWeekly) { it.benefitWeekly = now.benefitWeekly; moved = true; }
            return moved;
          },
        },
        { key: 'unemployed', kind: 'check', label: 'Unemployed', tip: 'No job in these years: no pay, no contributions and no employer health plan. Unemployment benefits are paid from the start month.' },
        { key: 'amount', kind: 'money', label: 'New yearly pay', short: "In today's dollars", step: 1000, showIf: (it) => !it.unemployed },
        { key: 'benefitWeekly', kind: 'money', label: 'Weekly unemployment benefit', short: "Today's dollars; check your state's estimate", step: 10, showIf: (it) => it.unemployed },
        { key: 'weeks', kind: 'num', int: true, label: 'Weeks of benefits', short: 'Paid from the start month', min: 0, max: 52, step: 1, showIf: (it) => it.unemployed },
        // blankTo: a cleared box reads as the owner's next age (a new row's start), not 0, which would make the row active from birth.
        { key: 'startAge', kind: 'num', int: true, blankTo: (it) => incomeChangeDefaults(!state.singlePerson && it.owner === 'B' ? 'B' : 'A').startAge, label: "Starts at the partner's age", short: 'First age it applies', min: 18, max: 120, step: 1 },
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
    },
    lumpExpenses: {
      key: 'lumpExpenses',
      container: 'lumpExpenseFields',
      prefix: 'lumpExp',
      noun: 'one-time expense',
      rowTitle: LIST_ROW_TITLES.lumpExpenses,
      addLabel: '+ Add a one-time expense',
      note: 'Big, lumpy costs — optionally repeating.',
      tip: 'e.g. a roof, a car, a wedding, or a new car every ten years. Paid in the year it occurs from your portfolio, like any other expense. It is left out of the guardrails withdrawal-rate check and the bond-reserve sizing, so one large purchase does not distort either.',
      fresh: () => ({ name: '', amount: 0, age: 65, repeatEvery: 0, untilAge: 85, flat: false, followGrowth: true, growth: defaults.inflation }),
      fields: [
        { key: 'name', kind: 'text', label: 'One-time expense name', placeholder: 'e.g. New roof' },
        {
          key: 'amount',
          kind: 'money',
          label: 'Amount',
          short: "Today's dollars unless fixed below",
          tip: "Entered in today's dollars and grown from today at the rate chosen below, so a purchase years away costs more in future dollars than the number you enter. Check 'Fixed amount' to use the exact dollars instead.",
          step: 1000,
        },
        { key: 'age', kind: 'num', int: true, label: 'Occurs at Partner A age', short: 'First (or only) occurrence', min: 18, max: 100, step: 1 },
        {
          key: 'repeatEvery',
          kind: 'num',
          label: 'Repeats every (years)',
          short: '0 = one time only',
          tip: "Leave at 0 for a single expense. Enter a number to have it recur — e.g. 10 for a new car every ten years — from the age above through the 'Repeat until' age.",
          min: 0,
          max: 50,
          step: 1,
          int: true,
        },
        {
          key: 'untilAge', int: true, intHow: 'down',
          kind: 'num',
          label: 'Repeat until Partner A age',
          short: 'Last age it can occur',
          min: 18,
          max: 120,
          step: 1,
          showIf: (it) => Number(it.repeatEvery) > 0,
        },
        {
          key: 'flat',
          kind: 'check',
          label: 'Fixed amount (no inflation)',
          short: 'Exact dollars at that age',
          tip: "Checked: the amount is the exact dollars paid at that age (every occurrence, if it repeats) — it is not inflated or grown from today. Unchecked: the amount is in today's dollars and grows at the rate below.",
        },
        ...DYN_GROWTH_FIELDS('expense'),
      ],
    },
  };
