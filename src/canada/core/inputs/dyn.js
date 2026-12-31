// DYN: the Canada add-as-you-go list specs (loans, income, expenses, other assets, income changes)

import { defaults } from './defaults.js';
import { assetLoanNote, incomeChangesSpec, otherAssetsSpec } from '../../../shared/core/inputs/asset-rows.js';
import { homeMovesSpec } from '../../../shared/core/inputs/home-move-fields.js';
import { remapAssetLoans, unlinkAssetLoan } from '../../../shared/core/inputs/life-event-lists.js';
import { state } from '../../../shared/core/store.js';
import { DYN_GROWTH_FIELDS, DYN_ROW_MONTHS_NOTE, dynRowMonthField, DYN_LOAN_TYPE_FIELD, DYN_LOAN_START_FIELD, DYN_LOAN_MONTH_FIELD, DYN_LOAN_STARTED_NOTE, DYN_LOAN_PAYOFF_NOTE, DYN_REVOLVING_FIELDS, isFixedTermLoan, loanStartsLater, namedByAsset } from '../../../shared/core/inputs/dyn-fields.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { figuresFor } from '../tax/year-tables.js';
import { LOAN_TERM_LIMIT } from '../../../shared/core/inputs/field-limits.js';
import { LIST_ROW_TITLES } from '../../../shared/core/inputs/list-titles.js';

  // EI regular benefits (canada.ca "EI regular benefits: How much you could receive", read 2026-12-26): 55% of average insurable
  // weekly earnings, up to a yearly maximum (`eiWeekly`, year-tables.js), for 14 to 45 weeks.
  const eiWeekly = (p) => Math.min(figuresFor(CURRENT_YEAR).eiWeekly, Math.round((state['income' + p] * 0.55) / 52));
  // load-time: builds the list specs and calls DYN_GROWTH_FIELDS, otherAssetsSpec, homeMovesSpec and incomeChangesSpec (functions of modules outside any cycle), spreading the loan field groups and DYN_LOAN_TYPE_FIELD and naming DYN_LOAN_MONTH_FIELD and DYN_LOAN_PAYOFF_NOTE (literals of a module outside any cycle) and eiWeekly (an arrow above); defaults and state are read only inside arrows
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
      // An other asset can name a row (its Paid with): removing a row keeps the links valid, and the assets' options follow.
      linked: ['otherAssets'],
      onRemove: (i, s) => remapAssetLoans(s.otherAssets, i),
      fresh: () => ({ name: '', principal: 0, balance: 0, rate: 0, term: 0, extra: 0, type: 'amortized', minPct: 2, minFloor: 25, payment: 0 }),
      fields: [
        { key: 'name', kind: 'text', label: 'Loan name', placeholder: 'e.g. Car loan' },
        {
          ...DYN_LOAN_TYPE_FIELD,
          // An asset cannot name a card or a line of credit: retyping a named row unlinks it (the asset pays cash).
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
        {
          // A loan a bought asset names borrows its principal and never reads its balance, unless the principal or the term is 0.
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
    otherAssets: otherAssetsSpec({
      tip: "Property or a vehicle you own or plan to buy, held until a sale age or kept. Its value grows with inflation plus its growth, less its depreciation, and counts in net assets apart from your investments: it never pays for spending before it is sold, and it is not in \"investments last through\" or the success rate. Buying takes the price from savings that year (a one-time expense, left out of the guardrails and the bond reserve), less what a linked loan borrows (its original principal, in today's dollars); the loan's payments come after. The carrying cost is spending from the purchase (its month, if set) until the sale (its month, if set; else the year before the sale age), rising with inflation. At a sale, half of a property's gain over what was paid is income on the owner's return that year, and it counts toward the OAS recovery tax and the income-tested benefits. The rest of the sale comes back as cash, after paying off a linked loan; if the loan is larger, the difference comes from savings. A vehicle's sale is not taxed. A kept asset's loan runs its term. A partner's death moves the asset to the survivor at its cost, with no tax then; the after-tax estate counts a kept property's gain as realized at the last death, and its value for probate. With survivor modeling, every loan is paid off in the death year. A property's buying costs are paid with the price and count in what was paid; its selling costs come off the sale, and off the gain. Rent from it goes in Additional income. Not modeled: recaptured depreciation on a rental, naming a cottage your principal residence (use Housing for your main home), selling early to cover a shortfall.",
      ownerTip: "Whose return the gain is on (a joint one: half on each). After a death it is all the survivor's, at the original cost.",
    }),
    homeMoves: homeMovesSpec({
      term: 25,
      sellHint: 'Agents, sales tax on their fee, legal fees',
      closingHint: 'Land transfer tax, legal fees, inspection',
      tip: "On the move, the home you live in is sold: its value in the plan then, or your price, less the selling costs, what you still owe and any of its value the plan already spent. The new home's down payment and closing costs come out of that, and what is left goes into your non-registered account; if it isn't enough, the rest is a one-time expense that year. The new home's costs replace the old ones and grow at the same rates as today's. The gain is not taxed: the principal residence exemption covers a home you lived in all along. Not counted: moving costs and repairs (add a one-time expense), mortgage insurance under 20% down, a penalty for ending a mortgage early, and the tax on a home sold less than a year after buying it. To keep the old home, add the new one under Other assets instead.",
    }),
    incomeSources: {
      key: 'incomeSources',
      container: 'incomeSourceFields',
      prefix: 'incSrc',
      noun: 'income stream',
      rowTitle: LIST_ROW_TITLES.incomeSources,
      addLabel: '+ Add an income stream',
      note: 'Recurring income over an age window.',
      tip: 'e.g. part-time work, rental income or support payments. Choose who receives it and whether it is employment income. Add as many streams as you need; remove one with the × on its row.',
      fresh: () => ({ name: '', amount: 0, startAge: 65, endAge: 75, followGrowth: true, growth: defaults.incomeGrowth, owner: 'A', kind: 'other' }),
      fields: [
        { key: 'name', kind: 'text', label: 'Stream name', placeholder: 'e.g. Consulting' },
        { key: 'owner', kind: 'select', label: 'Owner', options: [['A', 'Partner A'], ['B', 'Partner B']], showIf: () => !state.singlePerson },
        {
          key: 'kind', kind: 'select', label: 'Kind', options: [['other', 'Not from work'], ['wages', 'Employment'], ['self', 'Self-employment']],
          tip: "Employment: pay from an employer. It pays CPP (or QPP) and EI premiums on top of the owner's salary, counts as employment income for the credits, and stops in the owner's death year. No RRSP, TFSA or FHSA contribution is made from it, but it opens RRSP room. Self-employment: enter the net income, after business expenses; it pays both halves of CPP (or QPP) and no EI. Not from work (rent, support payments, an annuity): taxed as ordinary income with no CPP or EI; it continues to the survivor.",
        },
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
      ],
    },
    oneTimeIncome: {
      key: 'oneTimeIncome',
      container: 'oneTimeIncomeFields',
      prefix: 'oneTime',
      noun: 'lump sum',
      rowTitle: LIST_ROW_TITLES.oneTimeIncome,
      addLabel: '+ Add a one-time income',
      note: 'Lump sums received at a specific age, each with its own tax treatment.',
      tip: "Tax-free lumps (an inheritance, life insurance, a gift, the sale of your home) are added to cash. Taxable lumps are income of the year received and pay their own tax first. Amounts are in today's dollars and adjusted for inflation to that year unless you check 'Fixed amount'.",
      fresh: () => ({ name: '', amount: 0, age: 65, flat: false, kind: 'free', owner: 'A', gainPct: 100 }),
      fields: [
        { key: 'name', kind: 'text', label: 'Income name', placeholder: 'e.g. Inheritance' },
        { key: 'amount', kind: 'money', label: 'Lump sum amount', short: "Today's dollars unless fixed below", step: 1000 },
        {
          key: 'kind', kind: 'select', label: 'Tax treatment',
          options: [['free', 'Tax-free'], ['wages', 'Employment (bonus, vacation pay)'], ['ordinary', 'Other taxable income'], ['gain', 'Capital gain']],
          tip: "Employment: a bonus or unused vacation pay, taxed on the owner's return with CPP (or QPP) and EI premiums on top of their salary. Other taxable income: taxed in full with no CPP or EI, such as severance (a retiring allowance) or a taxable benefit payout. Capital gain: the sale of a business, a rental or other property; half of the gain is income (the 50% inclusion rate) and the rest of the amount comes back tax-free. Not modeled: the lifetime capital gains exemption for a qualified small business or farm (enter that part as tax-free), recaptured depreciation on a rental, and moving a retiring allowance into an RRSP.",
        },
        { key: 'owner', kind: 'select', label: 'Owner', options: [['A', 'Partner A'], ['B', 'Partner B']], showIf: (it) => !state.singlePerson && it.kind !== 'free' },
        {
          key: 'gainPct', kind: 'num', label: 'Gain share of the amount, %', min: 0, max: 100, step: 1, showIf: (it) => it.kind === 'gain',
          tip: 'The sale price less the adjusted cost base (what was paid plus improvements), as a share of the amount; the rest comes back tax-free. The planner halves the gain itself.',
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
    incomeChanges: incomeChangesSpec({
      tip: "e.g. a promotion, a job loss or a gap between jobs. While a change is active, its pay replaces that partner's income above and keeps growing at the annual income growth rate. CPP and EI premiums, RRSP, TFSA and FHSA contributions and the match follow it. A change at $0 keeps the health premium (unpaid leave). Tick Unemployed for no job: no pay, no contributions and no employer health plan, so the private health insurance cost applies unless the other partner still has a job. EI benefits (weekly amount × weeks, in today's dollars, growing with inflation) are paid from its start month, at 52 weeks a year, up to the row's end month if it has one; weeks past December are paid the next year (a change that started before last year pays none). Months move pay only: the health premium follows whole ages. EI benefits are taxed as ordinary income with no CPP or EI premiums and make no RRSP room; the repayment of benefits at a high income is not modeled. When two of a partner's changes overlap, the one that started later wins. After a change ends, pay returns to the income above. Pay and benefits still end at the retirement age. Add as many as you need; remove one with the × on its row.",
      unemployedTip: 'No job in these years: no pay, no contributions and no employer health plan. EI benefits are paid from the start month.',
      benefitLabel: 'Weekly EI benefit',
      benefitShort: '55% of insurable pay, at most [[eiWeekly]] in [[taxYear]]',
      weeklyBenefit: eiWeekly,
      maxWeeks: 45, // the longest EI regular benefits run (canada.ca, read 2026-12-26)
    }),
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
