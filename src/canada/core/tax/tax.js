// Canada federal, provincial and payroll tax, pension splitting and taxFor

import { countKids, benefitsFor } from '../benefits/benefits.js';
import { AGE_AMOUNT_REDUCTION, FEDERAL_ELIGIBLE_DTC, PENSION_INCOME_AMOUNT, CPP_ENHANCED_RATE, CPP_END_AGE, QPP_END_AGE, PAY, QC_WORKERS_DEDUCTION_RATE, FED_CREDIT_RATE, FED_RATES, RRIF_PENSION_AGE, OAS_RECOVERY, PROV_TAX, RAMQ_CAP } from './rules.js';
import { figures } from './year-tables.js';
import { AMT_CREDIT_SHARE, AMT_OUT, AMT_PROVINCE_RATE, AMT_RATE, DIVIDEND_GROSS_UP_SHARE, QC_AMT_RATE } from './amt.js';
import { extraDrawA, taxedForA, taxedForB } from '../accounts/partner-accounts.js';
import { currentProvince } from './province-rules.js';
import { taxIndexFactor } from '../../../shared/core/projection/year-factors.js';

  // Same loop as progressiveTax, with the caps scaled by `f` in place of a scaled copy.
  // `fixedFrom`: caps from this amount up stay in dollars (Ontario's top two); a cap raised with prices stops at it.
  function scaledProgressiveTax(income, caps, rates, f, fixedFrom = Infinity) {
    let tax = 0,
      prev = 0;
    for (let i = 0; i < caps.length; i++) {
      const cap = caps[i] >= fixedFrom ? caps[i] : Math.min(caps[i] * f, fixedFrom);
      tax += Math.min(Math.max(0, income - prev), cap - prev) * rates[i];
      prev = cap;
      if (income <= cap) break;
    }
    return tax;
  }
  // Its steps and amounts are fixed in dollars: Taxation Act, 2007, s. 24, which s. 23 (what is indexed) leaves out (ontario.ca, read 2026-12-29).
  export function ontarioHealthPremium(taxableIncome) {
    const i = Math.max(0, taxableIncome);
    if (i <= 20000) return 0;
    if (i <= 25000) return (i - 20000) * 0.06;
    if (i <= 36000) return 300;
    if (i <= 38500) return 300 + (i - 36000) * 0.06;
    if (i <= 48000) return 450;
    if (i <= 48600) return 450 + (i - 48000) * 0.25;
    if (i <= 72000) return 600;
    if (i <= 72600) return 600 + (i - 72000) * 0.25;
    if (i <= 200000) return 750;
    if (i <= 200600) return 750 + (i - 200000) * 0.25;
    return 900;
  }
  // RRSP meltdown ladder — withdraws from RRSP each year in the chosen
  // window, solving for the gross withdrawal that fills that person's
  // taxable income up to the top of the selected federal bracket. Net
  // proceeds are assumed moved to TFSA (sufficient TFSA room is assumed,
  // consistent with this planner's simplified-limits approach elsewhere).
  // Unlike a US Roth conversion, no bisection is needed: CPP/OAS are fully
  // taxable with no nonlinear provisional-income step, so income is linear
  // in the withdrawal amount.
  export function federalBracketCeilingCA(ctx, pctTarget) {
    const caps = figures(ctx).fedCaps,
      i = pctTarget === 14 ? 0 : pctTarget === 20.5 ? 1 : pctTarget === 26 ? 2 : 3; // 29, and 33 (no top: the 29% one)
    return caps[i];
  }
  // The federal rate what-if (fedRateChangePct, shared with the US planner): every federal bracket rate, and with it the credit rate
  // (which the law ties to the lowest bracket's), times 1 + percent / 100 from January of fedRateChangeYear on. Exactly 1 while off.
  // Half of a gain is ordinary income, so gains follow. The minimum tax's rate is scaled too (personTaxCA),
  // or a cut would raise it. Not scaled: the dividend credit, the OAS recovery.
  function fedRateScale(ctx, yearIndex) {
    const p = ctx.inputs.fedRateChangePct;
    return p && ctx.taxYear + Math.floor(yearIndex) >= ctx.inputs.fedRateChangeYear ? (100 + p) / 100 : 1;
  }
  export function federalTaxCA(ctx, income, yearIndex, extraCreditBase = 0, claimMinus = -1) {
    const factor = taxIndexFactor(ctx, yearIndex);
    const T = figures(ctx),
      phaseStart = T.bpaPhaseStart * factor,
      phaseEnd = T.bpaPhaseEnd * factor,
      bpa =
        T.bpaMin * factor +
        T.bpaEnhanced *
          factor *
          (income <= phaseStart ? 1 : income >= phaseEnd ? 0 : (phaseEnd - income) / (phaseEnd - phaseStart));
    const scale = fedRateScale(ctx, yearIndex),
      credits = scale * FED_CREDIT_RATE * (bpa + extraCreditBase + (claimMinus >= 0 ? Math.max(0, bpa - claimMinus) : 0));
    PROV_TAX.fedCredits = credits; // the minimum tax allows half of them (personTaxCA)
    return Math.max(0, scale * scaledProgressiveTax(Math.max(0, income), T.fedCaps, FED_RATES, factor) - credits);
  }
  // Quebec: a person's age amount (65+) plus retirement-income amount (the lesser of the amount and
  // 1.25 times the eligible pension or RRIF income); zero outside Quebec. The living-alone amount is
  // added by the caller (single filers only).
  export function quebecPoolAmount(ctx, age, pensionIncome, yearIndex) {
    const rule = currentProvince(ctx).rule,
      pool = rule.pooled;
    if (!pool) return 0;
    const g = rule.indexing.ageAmountIndexed ? taxIndexFactor(ctx, yearIndex) : 1;
    let amount = pensionIncome > 0 ? Math.min(pool.retirementAmount * g, pensionIncome * pool.retirementMultiplier) : 0;
    if (age >= 65) amount += pool.ageAmount * g;
    return amount;
  }
  // The index factor of a province that holds its amounts still through the year `pausedTo` (British Columbia, to 2030): 1 until then, and
  // after it the growth since that year.
  function resumedFactor(ctx, yearIndex, pausedTo) {
    const held = pausedTo - ctx.taxYear;
    if (held <= 0) return taxIndexFactor(ctx, yearIndex);
    return yearIndex <= held ? 1 : taxIndexFactor(ctx, yearIndex) / taxIndexFactor(ctx, held);
  }
  // A person's provincial basic personal amount (`fb`: its index factor; `ni`: net income), phased down where the province does.
  function provBasicAmount(rule, fb, ni) {
    const amount = rule.bpa.amount * fb,
      phase = rule.bpa.phase;
    if (!phase) return amount;
    const start = phase.start * fb,
      end = phase.end * fb,
      floor = phase.floor * fb;
    return floor + (amount - floor) * (ni <= start ? 1 : ni >= end ? 0 : (end - ni) / (end - start));
  }
  // Age amount (65+): reduced by 15% of net income over the threshold, plus a supplement that is not reduced.
  function provAgeAmount(a, fa, ni) {
    return Math.max(0, a.amount * fa - a.rate * Math.max(0, ni - a.threshold * fa)) + a.supplement * fa;
  }
  // Spouse amount: clamp(amount + threshold - the spouse's net income, 0, amount).
  const provSpouseAmount = (sp, fb, spouseNet) => Math.min(sp.amount * fb, Math.max(0, (sp.amount + sp.threshold) * fb - (spouseNet > 0 ? spouseNet : 0)));
  // Ontario's surtax on Ontario tax of `tax`.
  const surtaxOn = (s, sf, tax) => Math.max(0, tax - s.first * sf) * s.firstRate + Math.max(0, tax - s.second * sf) * s.secondRate;
  // The credit amounts a spouse has no income left to use, which the other spouse claims (federal Schedule 2 and each province's
  // Schedule S2, 2025, read 2026-12-29): the age and pension amounts (Saskatchewan: also the senior supplement and the child amounts), less what
  // is left of the person's income after their basic amount and their contribution and employment credits (`fedOwn` / `provOwn`).
  // The spouse amount and medical expenses do not count in it. `UNUSED.age`: the province's age amount alone is more than what is left (MB428-A, line 5). Quebec has its own transfer, of credits instead of amounts: quebecTax.
  // Leaves the result in UNUSED: read it right after the call.
  export const UNUSED = { fed: 0, prov: 0, age: false };
  function unusedAmounts(ctx, net, age, pension, yearIndex, fedOwn, provOwn, childKids) {
    UNUSED.fed = UNUSED.prov = 0;
    UNUSED.age = false;
    const senior = age >= 65;
    if (!senior && !(pension > 0) && !(childKids > 0)) return;
    const c = currentProvince(ctx),
      rule = c.rule,
      ix = rule.indexing;
    if (senior || pension > 0) {
      const T = figures(ctx),
        bpa = (T.bpaMin + T.bpaEnhanced) * taxIndexFactor(ctx, yearIndex), // an income in its phase-down uses every amount up
        left = net - bpa - fedOwn,
        amounts = ageAndPensionCreditBase(ctx, net, age, pension, yearIndex);
      UNUSED.fed = Math.max(0, amounts - Math.max(0, left));
    }
    if (rule.pooled) return;
    const f = ix.pausedTo === null ? taxIndexFactor(ctx, yearIndex) : resumedFactor(ctx, yearIndex, ix.pausedTo),
      fb = ix.bpaIndexed ? f : 1;
    const ageAmount = senior && rule.age ? provAgeAmount(rule.age, ix.ageAmountIndexed ? f : 1, net) : 0;
    let amounts = ageAmount;
    if (pension > 0 && rule.pension) amounts += Math.min(rule.pension.amount * (ix.pensionAmountIndexed ? f : 1), pension);
    if (childKids > 0 && rule.childAmount) amounts += childKids * rule.childAmount.amount * fb;
    if (amounts > 0) {
      const left = Math.max(0, net - provBasicAmount(rule, fb, net) - provOwn);
      UNUSED.prov = Math.max(0, amounts - left);
      UNUSED.age = ageAmount > left;
    }
  }
  // Provincial tax for one person: tax on the brackets, less each non-refundable credit
  // at the province's lowest rate (basic personal amount, with its phase-down where
  // there is one), floored at zero; then Ontario's surtax on that; then the eligible
  // dividend credit (against the provincial tax only, floored at zero; Ontario takes it
  // after the surtax, as form ON428 does); then Ontario's Health Premium, which is not
  // reduced by credits and is based on taxable income.
  export function provincialTaxCA(ctx, income, yearIndex, dtcBase = 0, age = 0, pensionIncome = 0, familyIncome = null, partnerPool = 0, spouseNet = -1, depKids = 0, childKids = 0, extraCredit = 0, medical = 0, redKids = 0, spouseAgeMoved = false, amtCredit = 0) {
    const c = currentProvince(ctx),
      rule = c.rule,
      ix = rule.indexing,
      f = ix.pausedTo === null ? taxIndexFactor(ctx, yearIndex) : resumedFactor(ctx, yearIndex, ix.pausedTo),
      ni = Math.max(0, income);
    const base = scaledProgressiveTax(ni, c.caps, c.rates, ix.bracketsIndexed ? f : 1, ix.capsFixedFrom);
    const bpa = provBasicAmount(rule, ix.bpaIndexed ? f : 1, ni);
    // Age amount (65+): reduced by 15% of net income over the threshold, plus a supplement
    // that is not reduced; pension amount: the first dollars of eligible pension income.
    let credits = bpa + extraCredit;
    if (medical > 0 && rule.medical) {
      const m = rule.medical,
        three = 0.03 * (m.familyIncome ? (familyIncome === null ? ni : familyIncome) : ni),
        floor = m.threshold === null ? three : Math.min(three, m.threshold * (ix.bpaIndexed ? f : 1));
      if (medical > floor) credits += medical - floor;
    }
    if (age >= 65 && rule.age) credits += provAgeAmount(rule.age, ix.ageAmountIndexed ? f : 1, ni);
    if (pensionIncome > 0 && rule.pension) credits += Math.min(rule.pension.amount * (ix.pensionAmountIndexed ? f : 1), pensionIncome);
    // Spouse or eligible-dependant amount (CRA TD1 forms, 2026): the amount, with the spouse's (or dependant's) net income
    // free up to a threshold, so the credit amount is clamp(amount + threshold - net income, 0, amount); the amounts index
    // like the basic personal amount. depKids > 0 is a single claimant's eligible dependant (a child under 18 with no
    // income). Saskatchewan also has a child amount for each child under 18 other than the one claimed as the dependant.
    let spouseCredit = 0;
    if (spouseNet >= 0 || depKids > 0 || childKids > 0) {
      const fb = ix.bpaIndexed ? f : 1,
        sp = rule.spouse,
        ch = rule.childAmount;
      if (sp && (spouseNet >= 0 || depKids > 0)) credits += spouseCredit = provSpouseAmount(sp, fb, spouseNet);
      if (ch) credits += ((depKids > 0 ? depKids - 1 : 0) + childKids) * ch.amount * fb;
    }
    // Manitoba's family tax benefit (Schedule MB428-A): an amount for the person, for a spouse or eligible dependant who is claimed, for
    // age 65 (one's own, and a spouse's whose age amount was moved to this return) and, unless a spouse is claimed, for each other child
    // up to 18, less 9% of net income. The amounts are not indexed.
    const fam = rule.familyBenefit;
    if (fam) {
      const people = 1 + (spouseCredit > 0 ? 1 : 0) + (age >= 65 ? 1 : 0) + (spouseAgeMoved ? 1 : 0),
        kids = depKids > 0 ? Math.max(0, redKids - 1) : spouseCredit > 0 ? 0 : redKids;
      credits += Math.max(0, fam.amount * people + fam.child * kids - fam.rate * ni);
    }
    // Quebec: age, retirement-income and living-alone amounts are one pool, reduced as a whole by
    // 18.75% of family income over the threshold (form TP-1015.3-V, Work Chart 2). For a couple the
    // two spouses' amounts are added and reduced ONCE; each spouse takes a share of what is left in
    // proportion to their own amounts (`partnerPool` is the other spouse's amount, `familyIncome`
    // both spouses' net income). `familyIncome` null means a single filer: own income, living alone.
    const pool = rule.pooled;
    if (pool) {
      const g = ix.ageAmountIndexed ? f : 1;
      let own = quebecPoolAmount(ctx, age, pensionIncome, yearIndex);
      if (familyIncome === null) own += pool.livingAlone * g;
      const total = own + partnerPool;
      if (total > 0) {
        const reduction = pool.reductionRate * Math.max(0, (familyIncome === null ? ni : familyIncome) - pool.reductionThreshold * g);
        credits += Math.max(0, total - reduction) * (own / total);
      }
    }
    let creditTax = rule.creditRate * credits;
    if (rule.creditTopUp !== null) creditTax += rule.creditTopUp.rate * Math.max(0, credits - rule.creditTopUp.over * (ix.bracketsIndexed ? f : 1));
    PROV_TAX.credits = creditTax; // Quebec's minimum tax allows half of them (personTaxCA)
    if (pool) {
      // A negative line 430: what is left of the credits and the dividend credit, for the spouse (quebecTax). Of it, `overCredits` is
      // credits: the dividend credit is used first (form TP-776.42-V, work chart 8).
      const dtc = dtcBase * rule.dividend.eligible;
      PROV_TAX.over = Math.max(0, creditTax + dtc - base);
      PROV_TAX.overCredits = Math.max(0, creditTax - Math.max(0, base - dtc));
    }
    let tax = Math.max(0, base - creditTax);
    // The province's credit for a minimum tax carryover: up to the tax less the dividend credit, before the surtax and the reductions
    // (every form 428 of 2025 in this order, read 2026-12-29).
    if (amtCredit > 0) tax -= Math.min(amtCredit, Math.max(0, tax - dtcBase * rule.dividend.eligible));
    PROV_TAX.basic = tax; // before the surtax: Ontario's surtax counts the minimum tax's share too (personTaxCA)
    if (rule.surtax) tax += surtaxOn(rule.surtax, ix.surtaxIndexed ? f : 1, tax);
    if (dtcBase > 0) tax = Math.max(0, tax - dtcBase * rule.dividend.eligible);
    // Low-income tax reduction (after the dividend credit, before Ontario's health premium).
    const li = rule.lowIncomeReduction;
    if (li) {
      const fb = ix.bpaIndexed ? f : 1;
      if (li.kind === 'perReturn') {
        const r = li.multiplier * (li.basic + li.child * redKids) * fb - tax;
        if (r > 0) tax = Math.max(0, tax - r);
      } else if (li.kind === 'income') {
        const r = li.basic * fb - li.rate * Math.max(0, ni - li.base * fb);
        if (r > 0) tax = Math.max(0, tax - r);
      }
      const ac = li.ageTaxCredit;
      if (ac && age >= ac.age && ni < ac.incomeBelow * fb) tax = Math.max(0, tax - ac.amount * fb);
    }
    PROV_TAX.pre = tax;
    if (rule.healthPremium) tax += ontarioHealthPremium(ni);
    PROV_TAX.last = tax;
    return tax;
  }
  // Quebec tax of one return after what the spouse passes on: `moved`, their negative line 430 (Revenu Quebec, line 431), and with Quebec's
  // minimum tax (amt.js), which allows half of the credits in it (`movedCredits`; form TP-776.42-V, work chart 8; both read 2026-12-29).
  // `regular`: the return's own tax; `gross`: the minimum before credits; `credits`: its own; `carry`: its carryover (-1: a final
  // return, no minimum tax). Fills AMT_OUT.addQ and usedQ.
  function quebecTax(regular, gross, credits, carry, moved, movedCredits) {
    AMT_OUT.addQ = AMT_OUT.usedQ = 0;
    const own = Math.max(0, regular - moved);
    if (carry < 0) return own;
    const minimum = Math.max(0, gross - AMT_CREDIT_SHARE * (credits + movedCredits));
    if (minimum > own) AMT_OUT.addQ = minimum - own;
    else if (carry > 0) AMT_OUT.usedQ = Math.min(carry, own - minimum);
    return own + AMT_OUT.addQ - AMT_OUT.usedQ;
  }
  export function oasClawback(ctx, netIncomeInclOas, oasReceived, yearIndex) {
    if (oasReceived <= 0) return 0;
    const factor = taxIndexFactor(ctx, yearIndex),
      threshold = figures(ctx).oasRecoveryThreshold * factor;
    return Math.min(oasReceived, Math.max(0, (netIncomeInclOas - threshold) * 0.15));
  }
  function ageAndPensionCreditBase(ctx, netIncome, age, pensionIncome, yearIndex) {
    let base = Math.min(PENSION_INCOME_AMOUNT, Math.max(0, pensionIncome));
    if (age >= 65) {
      const factor = taxIndexFactor(ctx, yearIndex),
        T = figures(ctx);
      base += Math.max(
        0,
        T.ageAmount * factor - AGE_AMOUNT_REDUCTION * Math.max(0, netIncome - T.ageThreshold * factor),
      );
    }
    return base;
  }
  export function personTaxCA(ctx, ordinaryIncome, gains, yearIndex, dtcBase = 0, age = 0, pensionIncome = 0, familyIncome = null, partnerPool = 0, oas = 0, spouseNet = -1, depKids = 0, childKids = 0, fedCredit = 0, provCredit = 0, provDeduction = 0, medical = 0, redKids = 0, amtCarry = 0, gainHalf = 0, provShift = 0, amtCarryQ = 0, spouseAgeMoved = false) {
    let taxableIncome = Math.max(0, ordinaryIncome + Math.max(0, gains) * 0.5),
      recovery = 0;
    if (oas > 0) {
      // oasClawback, inlined (hot path): 15% over the indexed threshold, up to the OAS received.
      const over = taxableIncome - figures(ctx).oasRecoveryThreshold * taxIndexFactor(ctx, yearIndex);
      if (over > 0) {
        recovery = over * 0.15 < oas ? over * 0.15 : oas;
        taxableIncome -= recovery;
      }
    }
    if (oas > 0) OAS_RECOVERY.last = recovery;
    let fedTax = federalTaxCA(
      ctx,
      taxableIncome,
      yearIndex,
      (age >= 65 || pensionIncome > 0 ? ageAndPensionCreditBase(ctx, taxableIncome, age, pensionIncome, yearIndex) : 0) +
        fedCredit +
        (medical > 0 ? Math.max(0, medical - Math.min(0.03 * taxableIncome, figures(ctx).medicalThreshold * taxIndexFactor(ctx, yearIndex))) : 0),
      spouseNet >= 0 ? spouseNet : depKids > 0 ? 0 : -1,
    );
    if (dtcBase > 0) fedTax = Math.max(0, fedTax - dtcBase * FEDERAL_ELIGIBLE_DTC);
    // The alternative minimum tax (amt.js). Only a capital gain or a dividend can make the minimum pass the regular tax (wages, pensions
    // and draws are taxed above 20.5% long before the exemption), so a return without either is skipped unless it has a carryover to
    // use. `amtCarry`: the person's unused minimum tax from earlier years; -1 for a final return, which owes none. `gainHalf`: the untaxed
    // half of the gains already counted in `ordinaryIncome` (one-time gains and asset sales).
    let amt = 0;
    AMT_OUT.add = AMT_OUT.used = AMT_OUT.addQ = AMT_OUT.usedQ = 0;
    if (amtCarry > 0 || (amtCarry === 0 && (gains > 0 || gainHalf > 0 || dtcBase > 0))) {
      const over = taxableIncome + Math.max(0, gains) * 0.5 + gainHalf - dtcBase * DIVIDEND_GROSS_UP_SHARE - figures(ctx).amtExemption * taxIndexFactor(ctx, yearIndex),
        minimum = over > 0 ? Math.max(0, over * AMT_RATE * fedRateScale(ctx, yearIndex) - AMT_CREDIT_SHARE * PROV_TAX.fedCredits) : 0;
      if (minimum > fedTax) AMT_OUT.add = amt = minimum - fedTax;
      else if (amtCarry > 0) {
        AMT_OUT.used = Math.min(amtCarry, fedTax - minimum);
        amt = -AMT_OUT.used;
      }
      fedTax += amt;
    }
    if (ctx.inputs.province === 'qc') fedTax *= 0.835;
    // `provShift`: pension income the federal return moved to (positive) or from the spouse that Quebec leaves where it was (buildTaxProfile).
    const provIncome = provDeduction > 0 || provShift !== 0 ? taxableIncome - provDeduction + provShift : taxableIncome;
    let provTax = provincialTaxCA(ctx, provIncome, yearIndex, dtcBase, age, pensionIncome + provShift, familyIncome, partnerPool, spouseNet, depKids, childKids, provCredit, medical, redKids, spouseAgeMoved, amt < 0 ? -amt * AMT_PROVINCE_RATE[ctx.inputs.province] : 0) + recovery;
    if (amt > 0) {
      let share = amt * AMT_PROVINCE_RATE[ctx.inputs.province];
      const rule = currentProvince(ctx).rule,
        s = rule.surtax;
      if (s) {
        // Ontario's surtax is on its tax with this share in it (Worksheet ON428 2025, line 72, read 2026-12-29).
        const sf = rule.indexing.surtaxIndexed ? taxIndexFactor(ctx, yearIndex) : 1,
          basic = PROV_TAX.basic;
        share += surtaxOn(s, sf, basic + share) - surtaxOn(s, sf, basic);
      }
      provTax += share;
    }
    // Quebec's own minimum tax, on the same returns (amt.js).
    PROV_TAX.gross = 0;
    if (ctx.inputs.province === 'qc' && amtCarry >= 0 && (amtCarryQ > 0 || gains > 0 || gainHalf > 0 || dtcBase > 0)) {
      const over = provIncome + Math.max(0, gains) * 0.5 + gainHalf - dtcBase * DIVIDEND_GROSS_UP_SHARE - figures(ctx).qcAmtExemption * taxIndexFactor(ctx, yearIndex);
      if (over > 0) PROV_TAX.gross = over * QC_AMT_RATE;
      quebecTax(PROV_TAX.last, PROV_TAX.gross, PROV_TAX.credits, amtCarryQ, 0, 0);
      provTax += AMT_OUT.addQ - AMT_OUT.usedQ;
    }
    PROV_TAX.fed = fedTax; // with PROV_TAX.pre: a zero means the return had no tax left for a credit (the medical claim chooser)
    return fedTax + provTax;
  }
  export function incomeTaxCA(ctx, profile, gains = 0, traditionalExtra = 0) {
    // Eligible pension income for the credit: the profile's pension (and RRIF
    // income at 65+, after any split) plus, from RRIF_PENSION_AGE, the discretionary
    // RRSP/RRIF draw, which counts as RRIF income. A profile built without
    // ages or pension fields (the Roth-style literals) reads as under 65, none.
    const ageA = profile.ageA || 0,
      ageB = profile.ageB || 0,
      penA = profile.penA || 0,
      penB = profile.penB || 0;
    const oasA = profile.oasA || 0,
      oasB = profile.oasB || 0;
    // Children under 18 (the eligible-dependant and child amounts); none on the common path.
    const deps = profile.dependents,
      kids = deps && deps.length ? countKids(deps, 0, 17) : 0,
      kids18 = kids > 0 ? countKids(deps, 0, 18) : deps && deps.length ? countKids(deps, 0, 18) : 0;
    const li = currentProvince(ctx).rule.lowIncomeReduction;
    // The household's eligible medical expenses (health premium and long-term care), claimed on one return.
    let med = profile.medical || 0;
    // Quebec health contributions (7N N7): the Health Services Fund on each return's non-employment income (OAS excluded, dividends at the
    // amount received) and the drug premium of every retired adult, which is also a medical expense.
    const hc = currentProvince(ctx).rule.healthContributions;
    let health = 0;
    OAS_RECOVERY.a = OAS_RECOVERY.b = 0;
    AMT_OUT.addA = AMT_OUT.addB = AMT_OUT.usedA = AMT_OUT.usedB = AMT_OUT.addQA = AMT_OUT.addQB = AMT_OUT.usedQA = AMT_OUT.usedQB = 0;
    if (profile.singlePerson) {
      if (hc) {
        const netQ = Math.max(0, profile.otherA + traditionalExtra + gains * 0.5),
          nonEmp = Math.max(0, netQ - (profile.earnedA || 0) + (profile.selfA || 0) - oasA - (profile.dtcA || 0) * 0.2753623);
        health = quebecHsf(ctx, nonEmp, profile.year, hc.hsf);
        if (!(profile.earnedA > (profile.selfA || 0))) {
          const ramq = quebecRamq(ctx, netQ, false, kids, profile.year, hc.ramq);
          health += ramq;
          med += ramq;
        }
      }
      const single = personTaxCA(
        ctx,
        profile.otherA + traditionalExtra,
        gains,
        profile.year,
        profile.dtcA,
        ageA,
        ageA >= RRIF_PENSION_AGE ? penA + traditionalExtra : penA,
        null,
        0,
        oasA,
        -1,
        kids,
        0,
        (profile.fedCreditA || 0) + (profile.hbFed || 0),
        (profile.provCreditA || 0) + (profile.hbProv || 0),
        profile.provDedA || 0,
        med,
        kids18,
        profile.amtCarryA,
        profile.gainHalfA,
        0,
        profile.amtCarryQA,
      );
      AMT_OUT.addA = AMT_OUT.add;
      AMT_OUT.usedA = AMT_OUT.used;
      AMT_OUT.addQA = AMT_OUT.addQ;
      AMT_OUT.usedQA = AMT_OUT.usedQ;
      const pSingle = PROV_TAX.last;
      if (oasA > 0) OAS_RECOVERY.a = OAS_RECOVERY.last;
      if (li && li.kind === 'family') {
        const netS = Math.max(0, profile.otherA + traditionalExtra + gains * 0.5);
        return single - lowIncomeFamilyReduction(ctx, li, ageA, 0, false, kids, kids18, netS, 0, pSingle, profile.year, currentProvince(ctx).rule.indexing.bpaIndexed);
      }
      if (med > 0 && ctx.inputs.province === 'on') {
        const net = Math.max(0, profile.otherA + traditionalExtra + gains * 0.5);
        return single - careAtHomeCredit(ctx, med, net, net, profile.year, ageA, 0);
      }
      return single + health;
    }
    const gainA = gains / 2,
      gainB = gains / 2,
      tradA = extraDrawA(profile, traditionalExtra),
      tradB = traditionalExtra - tradA;
    // Family net income (Quebec's reductions): both spouses' income with the 50% gains inclusion.
    const netA = Math.max(0, profile.otherA + tradA + gainA * 0.5),
      netB = Math.max(0, profile.otherB + tradB + gainB * 0.5),
      family = netA + netB;
    // One spouse amount a household: the higher-income partner claims for the other (A on a tie); the children go
    // to the lower-income parent (A on a tie), as the Saskatchewan child amount requires.
    // Two partners melted down to the same line differ only by rounding, which must not move a claim between two pricings of one year.
    const even = Math.abs(netA - netB) < 0.005,
      highA = even || netA > netB,
      lowA = even || netA < netB;
    const spouseA = highA ? netB : -1,
      spouseB = highA ? -1 : netA,
      kidsA = lowA ? kids : 0,
      kidsB = lowA ? 0 : kids;
    // The home buyers' amount goes to the higher income too, as the spouse amount does.
    const hbA = highA,
      fedCreditA = (profile.fedCreditA || 0) + (hbA ? profile.hbFed || 0 : 0),
      provCreditA = (profile.provCreditA || 0) + (hbA ? profile.hbProv || 0 : 0),
      fedCreditB = (profile.fedCreditB || 0) + (hbA ? 0 : profile.hbFed || 0),
      provCreditB = (profile.provCreditB || 0) + (hbA ? 0 : profile.hbProv || 0);
    const pensionA = ageA >= RRIF_PENSION_AGE ? penA + tradA - taxedForB(profile, traditionalExtra) : penA,
      pensionB = ageB >= RRIF_PENSION_AGE ? penB + tradB - taxedForA(profile, traditionalExtra) : penB;
    const shift = profile.provShift || 0; // (from A's Quebec return's view: B's is the opposite)
    if (hc) {
      const nonEmpA = Math.max(0, netA + shift - (profile.earnedA || 0) + (profile.selfA || 0) - oasA - (profile.dtcA || 0) * 0.2753623),
        nonEmpB = Math.max(0, netB - shift - (profile.earnedB || 0) + (profile.selfB || 0) - oasB - (profile.dtcB || 0) * 0.2753623);
      health = quebecHsf(ctx, nonEmpA, profile.year, hc.hsf) + quebecHsf(ctx, nonEmpB, profile.year, hc.hsf);
      const ramq = quebecRamq(ctx, family, true, kids, profile.year, hc.ramq);
      if (!(profile.earnedA > (profile.selfA || 0))) {
        health += ramq;
        med += ramq;
      }
      if (!(profile.earnedB > (profile.selfB || 0))) {
        health += ramq;
        med += ramq;
      }
    }
    // What each spouse cannot use of the age and pension amounts goes to the other's return (Schedule 2).
    unusedAmounts(ctx, netA, ageA, pensionA, profile.year, fedCreditA, provCreditA, kidsA);
    const movedFedA = UNUSED.fed,
      movedProvA = UNUSED.prov,
      movedAgeA = UNUSED.age;
    unusedAmounts(ctx, netB, ageB, pensionB, profile.year, fedCreditB, provCreditB, kidsB);
    const movedFedB = UNUSED.fed,
      movedProvB = UNUSED.prov,
      movedAgeB = UNUSED.age;
    // The medical claim goes to the lower-income partner (the preferred return), but a return with no tax left to absorb it wastes the
    // credit (a 65+ partner owes nothing up to about 27,700 federally), so with expenses both claimants are priced and the cheaper kept.
    const medPrefB = med > 0 && medicalClaimToB(ctx, netA, netB, profile.year);
    // Ontario with a 70+ spouse: the claimant also sets the Seniors Care at Home credit, so both claimants are priced on tax less that credit.
    const careSwap = med > 0 && ctx.inputs.province === 'on' && (ageA >= 70 || ageB >= 70); // 70: the row's careAtHome.age
    let medToB = medPrefB,
      taxA = 0,
      taxB = 0,
      pA = 0,
      pB = 0,
      bestCost = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      const toB = attempt === 0 ? medPrefB : !medPrefB;
      let tA = personTaxCA(ctx, profile.otherA + tradA, gainA, profile.year, profile.dtcA, ageA, pensionA, family, quebecPoolAmount(ctx, ageB, pensionB - shift, profile.year), oasA, spouseA, 0, kidsA, fedCreditA + movedFedB, provCreditA + movedProvB, profile.provDedA || 0, toB ? 0 : med, highA ? kids18 : 0, profile.amtCarryA, profile.gainHalfA, shift, profile.amtCarryQA, movedAgeB);
      const qA = PROV_TAX.last,
        fedA = PROV_TAX.fed,
        preA = PROV_TAX.pre,
        overA = PROV_TAX.over,
        overCreditsA = PROV_TAX.overCredits,
        grossA = PROV_TAX.gross,
        creditsA = PROV_TAX.credits,
        addA = AMT_OUT.add,
        usedA = AMT_OUT.used;
      let addQA = AMT_OUT.addQ,
        usedQA = AMT_OUT.usedQ;
      if (oasA > 0) OAS_RECOVERY.a = OAS_RECOVERY.last;
      let tB = personTaxCA(ctx, profile.otherB + tradB, gainB, profile.year, profile.dtcB, ageB, pensionB, family, quebecPoolAmount(ctx, ageA, pensionA + shift, profile.year), oasB, spouseB, 0, kidsB, fedCreditB + movedFedA, provCreditB + movedProvA, profile.provDedB || 0, toB ? med : 0, highA ? 0 : kids18, profile.amtCarryB, profile.gainHalfB, -shift, profile.amtCarryQB, movedAgeA);
      const qB = PROV_TAX.last,
        fedB = PROV_TAX.fed,
        preB = PROV_TAX.pre;
      if (oasB > 0) OAS_RECOVERY.b = OAS_RECOVERY.last;
      let addQB = AMT_OUT.addQ,
        usedQB = AMT_OUT.usedQ;
      if (hc) {
        // Quebec: the credits one spouse has no tax for go to the other's return. A final return (-1) owes no minimum tax.
        if (PROV_TAX.over > 0 && qA > 0) {
          const before = qA + addQA - usedQA;
          tA += quebecTax(qA, grossA, creditsA, profile.amtCarryA < 0 ? -1 : profile.amtCarryQA || 0, PROV_TAX.over, PROV_TAX.overCredits) - before;
          addQA = AMT_OUT.addQ;
          usedQA = AMT_OUT.usedQ;
        } else if (overA > 0 && qB > 0) {
          const before = qB + addQB - usedQB;
          tB += quebecTax(qB, PROV_TAX.gross, PROV_TAX.credits, profile.amtCarryB < 0 ? -1 : profile.amtCarryQB || 0, overA, overCreditsA) - before;
          addQB = AMT_OUT.addQ;
          usedQB = AMT_OUT.usedQ;
        }
      }
      const cost = careSwap ? tA + tB - careAtHomeCredit(ctx, med, toB ? netB : netA, family, profile.year, ageA, ageB) : tA + tB;
      if (attempt === 0 || cost < bestCost) {
        taxA = tA;
        taxB = tB;
        pA = qA;
        pB = qB;
        AMT_OUT.addA = addA;
        AMT_OUT.usedA = usedA;
        AMT_OUT.addB = AMT_OUT.add;
        AMT_OUT.usedB = AMT_OUT.used;
        AMT_OUT.addQA = addQA;
        AMT_OUT.usedQA = usedQA;
        AMT_OUT.addQB = addQB;
        AMT_OUT.usedQB = usedQB;
        medToB = toB;
        bestCost = cost;
      }
      // the other return can only do better if this one had no tax left for the credit and the other has some to reduce
      if (attempt === 0 && !(med > 0 && (careSwap || (toB ? (fedB === 0 && fedA > 0) || (preB === 0 && preA > 0) : (fedA === 0 && fedB > 0) || (preA === 0 && preB > 0))))) break;
    }
    let reduction = 0;
    if (li && li.kind === 'family') reduction = lowIncomeFamilyReduction(ctx, li, ageA, ageB, true, kids, kids18, netA, netB, pA + pB, profile.year, currentProvince(ctx).rule.indexing.bpaIndexed);
    if (med > 0 && ctx.inputs.province === 'on') return taxA + taxB - careAtHomeCredit(ctx, med, medToB ? netB : netA, family, profile.year, ageA, ageB);
    return taxA + taxB - reduction + health;
  }
  // Canada taxFor is the household's net cost of income: income tax minus the income-tested benefits it
  // triggers. The shared withdrawal solvers (drawTaxable and the Canada solvers) price a withdrawal as the change
  // in taxFor, so with this definition they see lost GIS and the other benefits as a cost of withdrawing. The
  // benefits are tax-free cash, so net cash is the same as a separate inflow; the engine reports gross tax and
  // each benefit separately (see runProjection).
  export function taxFor(ctx, profile, gains = 0, traditionalExtra = 0) {
    return incomeTaxCA(ctx, profile, gains, traditionalExtra) - benefitsFor(ctx, profile, gains, traditionalExtra);
  }
  // Pension income splitting — up to 50% of one spouse's eligible pension
  // income (RRIF/RRSP annuity from age 65, employer pension at any age; CPP,
  // OAS, and RRSP lump-sum withdrawals are not eligible) may be reallocated
  // to the other spouse's return. Solved by ternary search since combined
  // tax is convex in the amount transferred between two progressive-tax
  // filers.
  // Quebec's own return allows the transfer only from a spouse of 65 or older (Revenu Quebec, line 245, read 2026-12-26), so a workplace
  // pension split before then moves on the federal return alone. What Quebec leaves in place of a transfer of `x` from A to B (negative: B to A).
  export const quebecKeeps = (ctx, x, ageA, ageB) => (ctx.inputs.province === 'qc' && (x > 0 ? !(ageA >= 65) : !(ageB >= 65)) ? x : 0);
  // The last solves of each year index, newest over oldest: the runs of a search differ in a few years, so most of their solves repeat.
  // The key is every value the solve reads: its arguments, the fields of `pay`, and from the context the province, the tax year, the federal
  // rate change and the tax index factor of this year and, where a province's indexing is paused, of the year it resumes from
  // (tests/unit/canada/split-memo.test.js records the reads). Never cleared; a hit leaves the scratch objects as they were.
  const SPLIT_KEPT = 8;
  const splitMemo = [];
  const NO_PAY = { fedA: 0, provA: 0, dedA: 0, fedB: 0, provB: 0, dedB: 0, med: 0, rk: 0 }; // no `pay` prices the same
  // `start`: a transfer near the answer (the split before the year's draws), for a search of a third of the work (searchNear).
  export function solvePensionSplit(ctx, otherA, otherB, eligibleA, eligibleB, yearIndex, ageA = 0, ageB = 0, oasA = 0, oasB = 0, kids = 0, pay = null, start = null) {
    if (-(0.5 * eligibleB) >= 0.5 * eligibleA) return 0; // nothing to split
    const { province, fedRateChangePct, fedRateChangeYear } = ctx.inputs,
      { taxYear } = ctx,
      { pausedTo } = currentProvince(ctx).rule.indexing,
      f = taxIndexFactor(ctx, yearIndex),
      held = pausedTo === null || pausedTo <= taxYear ? 1 : taxIndexFactor(ctx, pausedTo - taxYear),
      kept = (splitMemo[yearIndex] ??= { next: 0, entries: [] }),
      { entries } = kept,
      p = pay ?? NO_PAY;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (
        e.otherA === otherA && e.otherB === otherB && e.eligibleA === eligibleA && e.eligibleB === eligibleB && e.f === f && e.held === held &&
        e.ageA === ageA && e.ageB === ageB && e.oasA === oasA && e.oasB === oasB && e.kids === kids &&
        e.province === province && e.taxYear === taxYear && e.fedRateChangePct === fedRateChangePct && e.fedRateChangeYear === fedRateChangeYear &&
        e.fedA === p.fedA && e.provA === p.provA && e.dedA === p.dedA && e.fedB === p.fedB && e.provB === p.provB && e.dedB === p.dedB && e.med === p.med && e.rk === p.rk && e.start === start
      )
        return e.transfer;
    }
    const transfer = searchPensionSplit(ctx, otherA, otherB, eligibleA, eligibleB, yearIndex, ageA, ageB, oasA, oasB, kids, pay, start);
    // (an object a solve: a solve prices two returns over a hundred times)
    entries[kept.next] = {
      otherA, otherB, eligibleA, eligibleB, f, held, ageA, ageB, oasA, oasB, kids, province, taxYear, fedRateChangePct, fedRateChangeYear,
      fedA: p.fedA, provA: p.provA, dedA: p.dedA, fedB: p.fedB, provB: p.provB, dedB: p.dedB, med: p.med, rk: p.rk, start, transfer,
    };
    kept.next = (kept.next + 1) % SPLIT_KEPT;
    return transfer;
  }
  // The best transfer in [lo, hi] by 32 cells, the equal-income transfer and `start`, then golden-section steps around the best of them: 47
  // pricings where the full search takes 133. Over 1,500 real years it cost at most $6.67 more tax than the full search.
  const NEAR_CELLS = 32,
    GOLDEN = 0.6180339887498949; // (sqrt(5) - 1) / 2
  function searchNear(priceOf, lo, hi, equal, start) {
    let best = 0,
      bestTax = Infinity;
    const price = (x) => {
        const tax = priceOf(x);
        if (tax < bestTax) {
          bestTax = tax;
          best = x;
        }
        return tax;
      },
      step = (hi - lo) / NEAR_CELLS;
    for (let i = 0; i <= NEAR_CELLS; i++) price(i === NEAR_CELLS ? hi : lo + step * i);
    price(equal);
    price(Math.min(hi, Math.max(lo, start)));
    let l = Math.max(lo, best - step),
      h = Math.min(hi, best + step),
      c = h - GOLDEN * (h - l),
      d = l + GOLDEN * (h - l),
      taxC = price(c),
      taxD = price(d);
    for (let i = 0; i < 10; i++) {
      if (taxC < taxD) {
        h = d;
        d = c;
        taxD = taxC;
        c = h - GOLDEN * (h - l);
        taxC = price(c);
      } else {
        l = c;
        c = d;
        taxC = taxD;
        d = l + GOLDEN * (h - l);
        taxD = price(d);
      }
    }
    return best;
  }
  function searchPensionSplit(ctx, otherA, otherB, eligibleA, eligibleB, yearIndex, ageA, ageB, oasA, oasB, kids, pay, start) {
    const maxAtoB = 0.5 * eligibleA,
      maxBtoA = 0.5 * eligibleB;
    let lo = -maxBtoA,
      hi = maxAtoB;
    if (lo >= hi) return 0;
    // The transferred amount counts as pension income for the receiver, so the
    // pension credit and the age-amount clawback both move with it.
    const family = Math.max(0, otherA) + Math.max(0, otherB), // unchanged by the transfer
      quebec = ctx.inputs.province === 'qc';
    // Same claims as incomeTaxCA: the higher-income partner claims the spouse amount, the lower-income parent the children.
    const combinedTax = (x) => {
      const nA = otherA - x,
        nB = otherB + x,
        kept = quebecKeeps(ctx, x, ageA, ageB),
        withMed = pay && pay.med > 0,
        prefB = withMed && medicalClaimToB(ctx, nA, nB, yearIndex);
      const spA = nA >= nB ? Math.max(0, nB) : -1,
        spB = nB > nA ? Math.max(0, nA) : -1,
        kA = nA <= nB ? kids : 0,
        kB = nB < nA ? kids : 0,
        penA = eligibleA - x,
        penB = eligibleB + x;
      let fedA = pay ? pay.fedA : 0,
        provA = pay ? pay.provA : 0,
        fedB = pay ? pay.fedB : 0,
        provB = pay ? pay.provB : 0;
      unusedAmounts(ctx, Math.max(0, nA), ageA, penA, yearIndex, fedA, provA, kA);
      const fromAFed = UNUSED.fed,
        fromAProv = UNUSED.prov,
        agedA = UNUSED.age;
      unusedAmounts(ctx, Math.max(0, nB), ageB, penB, yearIndex, fedB, provB, kB);
      const agedB = UNUSED.age;
      fedA += UNUSED.fed;
      provA += UNUSED.prov;
      fedB += fromAFed;
      provB += fromAProv;
      const priceA = (med) => personTaxCA(ctx, nA, 0, yearIndex, 0, ageA, penA, family, quebecPoolAmount(ctx, ageB, penB - kept, yearIndex), oasA, spA, 0, kA, fedA, provA, pay ? pay.dedA : 0, med, pay && nA >= nB ? pay.rk : 0, 0, 0, kept, 0, agedB),
        priceB = (med) => personTaxCA(ctx, nB, 0, yearIndex, 0, ageB, penB, family, quebecPoolAmount(ctx, ageA, penA + kept, yearIndex), oasB, spB, 0, kB, fedB, provB, pay ? pay.dedB : 0, med, pay && nB > nA ? pay.rk : 0, 0, 0, -kept, 0, agedA);
      // Both returns, less what Quebec lets one spouse pass to the other (line 431; there is no gain or dividend here, so no minimum tax).
      const both = (medA, medB) => {
        const a1 = priceA(medA);
        leftFedA = PROV_TAX.fed;
        leftA = PROV_TAX.pre;
        const overA = PROV_TAX.over,
          b1 = priceB(medB);
        return quebec ? a1 + b1 - Math.min(overA, PROV_TAX.pre) - Math.min(PROV_TAX.over, leftA) : a1 + b1;
      };
      let leftFedA = 0,
        leftA = 0;
      const t1 = both(withMed && !prefB ? pay.med : 0, withMed && prefB ? pay.med : 0),
        leftFedB = PROV_TAX.fed,
        leftB = PROV_TAX.pre;
      // a claimant with no tax left wastes the credit: price the other return too and keep the cheaper
      if (!withMed || !(prefB ? (leftFedB === 0 && leftFedA > 0) || (leftB === 0 && leftA > 0) : (leftFedA === 0 && leftFedB > 0) || (leftA === 0 && leftB > 0))) return t1;
      const t2 = both(prefB ? pay.med : 0, prefB ? 0 : pay.med);
      return t2 < t1 ? t2 : t1;
    };
    if (start !== null) return searchNear(combinedTax, lo, hi, Math.min(hi, Math.max(lo, (otherA - otherB) / 2)), start);
    // Combined tax is not convex in the transfer: the age-amount clawback, the low-income reductions and the amounts a spouse passes on
    // each bend it back, so a ternary search over the whole range can settle in the wrong dip. Scan a coarse grid first and run the
    // ternary search inside the best cell. Where both partners are on the same marginal rate the tax is flat over a wide
    // stretch, with a narrow dip where their incomes are equal that neither the
    // grid nor the search can see, so that transfer is also a candidate.
    const loAll = lo,
      hiAll = hi,
      cells = 96,
      step = (hi - lo) / cells;
    let bestI = 0,
      bestTax = Infinity;
    for (let i = 0; i <= cells; i++) {
      const tax = combinedTax(lo + step * i);
      if (tax < bestTax) {
        bestTax = tax;
        bestI = i;
      }
    }
    lo = loAll + step * Math.max(0, bestI - 1);
    hi = loAll + step * Math.min(cells, bestI + 1);
    for (let i = 0; i < 17; i++) {
      const m1 = lo + (hi - lo) / 3,
        m2 = hi - (hi - lo) / 3;
      if (combinedTax(m1) < combinedTax(m2)) hi = m2;
      else lo = m1;
    }
    const found = (lo + hi) / 2;
    const equal = Math.min(hiAll, Math.max(loAll, (otherA - otherB) / 2));
    return combinedTax(equal) < combinedTax(found) ? equal : found;
  }
  // CPP contributions (employee side): 5.95% (5.75% from 2027) on earnings between the basic
  // exemption and the YMPE, plus 4% (CPP2) between the YMPE and YAMPE. Quebec
  // residents pay QPP instead (6.30% on the same band, same 4% second tier) plus
  // the QPIP premium (0.430% up to its own ceiling), from the province row. This is the
  // contribution alone (kept for the tests); the engine's payroll cost, the EI
  // premium and the credits and deductions they give are in payrollItems below.
  export function cppContribution(ctx, wages, yearIndex) {
    const f = taxIndexFactor(ctx, yearIndex),
      T = figures(ctx),
      ympe = T.ympe * f,
      yampe = T.yampe * f,
      exemption = T.pensionExemption * f;
    const payroll = currentProvince(ctx).rule.payroll,
      cpp1 = Math.max(0, Math.min(wages, ympe) - exemption) * payroll.pensionRate,
      cpp2 = Math.max(0, Math.min(wages, yampe) - ympe) * 0.04;
    return payroll.premium ? cpp1 + cpp2 + Math.min(wages, payroll.premium.max * f) * payroll.premium.rate : cpp1 + cpp2;
  }
  export function medicalClaimToB(ctx, netA, netB, yearIndex) {
    const bpa = figures(ctx).bpaMin * taxIndexFactor(ctx, yearIndex);
    return netA <= netB ? netA < bpa : netB >= bpa;
  }
  // Ontario Seniors Care at Home Tax Credit (refundable): a household with someone 70 or older gets 25 percent of up to 6,000 of
  // the claimable medical expenses, reduced by 5 percent of family net income over 35,000 (ontario.ca, claimed on ON479).
  function careAtHomeCredit(ctx, med, netClaimant, famNet, yearIndex, ageA, ageB) {
    const rule = currentProvince(ctx).rule,
      c = rule.careAtHome;
    if (!c || !(med > 0) || !(ageA >= c.age || ageB >= c.age)) return 0;
    const fb = rule.indexing.bpaIndexed ? taxIndexFactor(ctx, yearIndex) : 1,
      claimable = med - Math.min(0.03 * netClaimant, rule.medical.threshold * fb);
    if (!(claimable > 0)) return 0;
    return Math.max(0, c.rate * Math.min(c.maxExpenses, claimable) - c.reductionRate * Math.max(0, famNet - c.startIncome));
  }
  export function quebecHsf(ctx, income, yearIndex, h = currentProvince(ctx).rule.healthContributions.hsf) {
    const f = taxIndexFactor(ctx, yearIndex),
      t1 = h.t1 * f;
    if (!(income > t1)) return 0;
    const t2 = h.t2 * f;
    if (income <= t2) return Math.min(h.cap1, h.rate * (income - t1));
    return Math.min(h.cap2, h.cap1 + h.rate * (income - t2));
  }
  export function quebecRamq(ctx, familyIncome, couple, kids, yearIndex, r = currentProvince(ctx).rule.healthContributions.ramq) {
    const g = couple ? r.couple : r.single,
      f = taxIndexFactor(ctx, yearIndex),
      u = familyIncome / f - (g.exempt + (kids > 1 ? g.childMore : kids === 1 ? g.childOne : 0));
    if (!(u > 0)) return 0;
    let cap = RAMQ_CAP.get(g);
    if (cap === undefined) {
      cap = r.step + (r.max - g.low * r.step) / g.high; // the income used at which the table reaches the maximum
      RAMQ_CAP.set(g, cap);
    }
    if (u >= cap) return f * r.max;
    return f * Math.min(r.max, g.low * Math.min(u, r.step) + g.high * Math.max(0, u - r.step));
  }
  function lowIncomeFamilyReduction(ctx, li, ageA, ageB, couple, kidsU18, kids18, netA, netB, pTotal, yearIndex, indexed) {
    const fb = indexed ? taxIndexFactor(ctx, yearIndex) : 1,
      afi = netA + netB;
    const eligibility = li.eligibility;
    if (eligibility) {
      if (couple || kidsU18 > 0 ? !(afi < eligibility.familyBelow * fb) : !(afi < eligibility.singleBelow * fb)) return 0;
    }
    const dependant = !couple && kidsU18 > 0;
    let items = li.basic + (couple ? li.spouse : dependant ? li.dependant : 0) + li.child * (dependant ? Math.max(0, kids18 - 1) : kids18);
    if (li.age > 0) items += li.age * ((ageA >= 65 ? 1 : 0) + (couple && ageB >= 65 ? 1 : 0));
    const baseIncome = li.baseWithDependants !== null && (couple || dependant) ? li.baseWithDependants : li.base,
      r = items * fb - li.rate * Math.max(0, afi - baseIncome * fb);
    return r > 0 ? (r < pTotal ? r : pTotal) : 0;
  }
  // `age` is the earner's: CPP contributions stop at 70 (canada.ca "Contributions to the Canada Pension Plan", read 2026-12-26); EI has no age
  // limit. The QPP's stop after the year of the 72nd birthday; the choice to stop from 65 (while drawing the pension) is not modeled.
  // `self` is net self-employment income (Schedule 8, 2025, read 2026-12-26): both halves of the CPP on what the wages leave of the same
  // yearly limits, half of the base part a credit and the rest a deduction, and no EI (optional for the self-employed; not modeled).
  export function payrollItems(ctx, wages, yearIndex, age = 0, self = 0) {
    PAY.cash = PAY.fedCredit = PAY.provCredit = PAY.deduction = PAY.provDeduction = PAY.gisLeft = 0;
    if (!(wages > 0)) {
      if (self > 0) selfEmployedCpp(ctx, 0, self, yearIndex, age);
      return PAY;
    }
    const f = taxIndexFactor(ctx, yearIndex),
      T = figures(ctx),
      rule = currentProvince(ctx).rule,
      payroll = rule.payroll,
      contributes = !(age >= (rule.pooled ? QPP_END_AGE : CPP_END_AGE)),
      band = contributes ? Math.max(0, Math.min(wages, T.ympe * f) - T.pensionExemption * f) : 0,
      base = band * (payroll.pensionRate - CPP_ENHANCED_RATE),
      enhanced = contributes ? band * CPP_ENHANCED_RATE + Math.max(0, Math.min(wages, T.yampe * f) - T.ympe * f) * 0.04 : 0,
      ei = Math.min(wages, T.eiMaximum * f) * payroll.eiRate,
      qpip = payroll.premium ? Math.min(wages, payroll.premium.max * f) * payroll.premium.rate : 0,
      credit = base + ei + qpip;
    PAY.cash = base + enhanced + ei + qpip;
    PAY.deduction = enhanced;
    PAY.gisLeft = base + ei;
    PAY.fedCredit = credit + Math.min(T.employmentAmount * f, wages);
    if (rule.pooled) PAY.provDeduction = Math.min(QC_WORKERS_DEDUCTION_RATE * wages, T.qcWorkersDeduction * f);
    else PAY.provCredit = credit;
    if (self > 0) selfEmployedCpp(ctx, wages, self, yearIndex, age);
    return PAY;
  }
  // Adds the CPP / QPP on self-employment income to PAY (Schedule 8, Part 5; Part 4 with no wages).
  function selfEmployedCpp(ctx, wages, self, yearIndex, age) {
    const f = taxIndexFactor(ctx, yearIndex),
      T = figures(ctx),
      rule = currentProvince(ctx).rule;
    if (age >= (rule.pooled ? QPP_END_AGE : CPP_END_AGE)) return;
    const exempt = T.pensionExemption * f,
      ympe = T.ympe * f,
      wageBand = Math.max(0, Math.min(wages, ympe) - exempt),
      wageSecond = Math.max(0, Math.min(wages, T.yampe * f) - ympe),
      freeLeft = Math.max(0, exempt - wages), // the basic exemption the wages did not use
      band = Math.max(0, Math.min(self, ympe - exempt - wageBand) - Math.max(0, freeLeft - Math.max(0, self - (ympe - exempt)))),
      second = self + wages > ympe ? Math.max(0, Math.min((T.yampe - T.ympe) * f - wageSecond, self - freeLeft - band)) : 0,
      base = 2 * band * (rule.payroll.pensionRate - CPP_ENHANCED_RATE),
      enhanced = 2 * (band * CPP_ENHANCED_RATE + second * 0.04);
    PAY.cash += base + enhanced;
    PAY.deduction += base / 2 + enhanced;
    PAY.fedCredit += base / 2;
    PAY.gisLeft += base / 2;
    if (!rule.pooled) PAY.provCredit += base / 2;
  }
  // Employee CPP/QPP, QPIP and EI contributions on this year's wages (net of pre-tax health
  // premiums), both partners. Separate from taxFor(), which covers income tax.
  export function payrollTax(ctx, { wageA, wageB, healthPremiumA, healthPremiumB, year, age, ageB, selfA = 0, selfB = 0 }) {
    return (
      payrollItems(ctx, Math.max(0, wageA - healthPremiumA), year, age, selfA).cash +
      payrollItems(ctx, Math.max(0, wageB - healthPremiumB), year, ageB, selfB).cash
    );
  }
