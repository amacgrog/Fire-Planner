// US federal tax: brackets, gains, NIIT, payroll, child credits, taxFor

import { filingKey, NIIT_THRESHOLD, taxYearOf, FILING, filingRow, standardDeduction, federalDeduction, amtDeductions, amtExemption, amtExemptionLeft, amtFlatTax, fedRateScale, fedGainRateScale } from './federal-rules.js';
import { figures } from './year-tables.js';
import { clamp, pct } from '../../../shared/core/format/numbers.js';
import { dependentsInYear, NO_DEPENDENTS } from '../../../shared/core/inputs/lists.js';
import { taxIndexFactor } from '../../../shared/core/projection/year-factors.js';
import { stateCodeAt } from './resident-state.js';
import { SOURCES_A, SOURCES_B, SOURCES_JOINT, SOURCES_SINGLE, stateRuleFor, stateIncomeTax } from './state-tax.js';
import { returnStatusA, taxableSocialSecurity } from './social-security-tax.js';

  // E1c: the qualified business income deduction (IRC 199A), federal only, below AGI. the limits are `qbi` in
  // year-tables.js (threshold indexed; the phase-in width is a fixed statutory amount since OBBBA section 70105). Every
  // business is treated as a specified service business with no W-2 wages and no property (owner decision): full 20%
  // up to the threshold, 20% x ap^2 inside the range, nothing above; capped at 20% of taxable income less net capital
  // gain (which includes qualified dividends). The minimum ($400 in 2026, IRC 199A(i)) applies after the cap, to a taxpayer with
  // `minimumQbi` ($1,000) of QBI from qualified businesses: an SSTB counts only at the applicable percentage, and not at all above the
  // range (199A(d)(1)(A), (d)(3)).
  const QBI_WIDTH = { joint: 150000, other: 75000 };
  export function niitTax(magi, netInvestmentIncome, filing = 'mfj') {
    return (
      0.038 *
      Math.min(
        Math.max(0, netInvestmentIncome),
        Math.max(0, magi - NIIT_THRESHOLD[filingKey(filing, 'niit')]),
      )
    );
  }
  // Annual taxable investment income on the taxable brokerage account and
  // the taxable bond reserve/cash. Dividends and interest are part of the
  // modeled total return (never added on top of it), but unlike unrealized
  // growth they are taxed in the year they are paid: non-qualified
  // dividends and interest as ordinary income, qualified dividends at
  // long-term gain rates. Computed on start-of-year balances. Reinvested
  // dividends/interest raise cost basis (see the callers) so the gain
  // realized at sale is not taxed a second time. Taxable-bond interest uses
  // the planner's bond return assumption as its yield in both engines.
  export function investmentIncome(ctx, taxableBal, bondTaxableBal, cashBal, bondRate, cashRate) {
    const divTotal = Math.max(0, taxableBal) * pct(ctx.inputs.dividendYield),
      qualified = divTotal * clamp(pct(ctx.inputs.qualifiedDivPct), 0, 1),
      bondInterest = Math.max(0, bondTaxableBal) * Math.max(0, bondRate),
      cashInterest = Math.max(0, cashBal) * Math.max(0, cashRate);
    return {
      ordinary: divTotal - qualified + bondInterest + cashInterest,
      qualified,
      divTotal,
      bondInterest,
    };
  }
  // Additional Medicare Tax (IRC 3101(b)(2)/1401(b)(2)): 0.9% of Medicare
  // wages above $250,000 (MFJ, combined) or $200,000 (single). The thresholds
  // are set by statute and are NOT inflation-indexed, so they deliberately skip
  // taxIndexFactor — bracket creep applies to them in nominal projections.
  // `filing === 'single'` covers both one person and two separate filers
  // (marry-later, before the wedding), each measured against their own $200k.
  export function additionalMedicareTax(wagesA, wagesB, filing) {
    const rate = 0.009;
    if (filingKey(filing, 'medicare') === 'mfj') return Math.max(0, wagesA + wagesB - 250000) * rate;
    return (Math.max(0, wagesA - 200000) + Math.max(0, wagesB - 200000)) * rate;
  }
  // Tax filing status for the year (a key of FILING).
  //  - Unmarried with a qualifying child that year: head of household; without: single.
  //    This covers a single person, a survivor after the window below, and an unmarried
  //    couple (the household return is then two separate filers, see taxFor, so its
  //    household status stays 'single' and Partner A, who claims the children, files HoH).
  //  - "Start single, then file MFJ" (marryLater): two single filers until Partner A reaches
  //    marriageAgeA.
  //  - Survivor, if the couple was married that year: MFJ for the year of death
  //    (IRC 6013(a)(3)); qualifying surviving spouse (MFJ brackets and deduction) for the next
  //    two tax years while a qualifying child exists that year; then as an unmarried person.
  export function filingStatusFor(ctx, { age, singlePerson, isSurvivorPeriod, year, deathYear }) {
    const married = ctx.inputs.marryLater ? age >= ctx.inputs.marriageAgeA : ctx.inputs.filingStatus === 'mfj';
    const hasChild = dependentsInYear(ctx.inputs, taxYearOf(ctx, year)).some((d) => d.qualifyingChild);
    const unmarried = hasChild ? 'hoh' : 'single';
    let filing;
    if (isSurvivorPeriod) {
      filing =
        !married ? unmarried : year === deathYear ? 'mfj' : year - deathYear <= 2 && hasChild ? 'qss' : unmarried;
    } else if (singlePerson) filing = unmarried;
    else if (ctx.inputs.marryLater) filing = age >= ctx.inputs.marriageAgeA ? 'mfj' : 'single';
    else filing = ctx.inputs.filingStatus;
    return { filing };
  }
  // E1c: self-employment tax (IRC 1401, 1402) on one person's year of self-employment profit se. Net earnings are 92.35%
  // of profit; nothing is due under $400 of net earnings. Social Security (12.4%) stops at the wage base less that person's
  // W-2 Social Security wages; Medicare is 2.9% of all net earnings. half (IRC 164(f)) is deducted from income; the 0.9%
  // Additional Medicare Tax is figured in payrollTax on wages plus ne. Pure; fills out.
  export const SE_OUT = { tax: 0, half: 0, ne: 0 };
  // Federal child credits for one return (IRC 24). The amounts are in year-tables.js
  // (2026: Rev. Proc. 2025-32, via secondary sources): the Child Tax Credit is $2,200 in 2026 per child aged 16 or under at year end,
  // of which at most $1,700 is refundable (the ACTC, 15% of earned income over $2,500), both
  // indexed with the tax parameters from the plan's first year. The Credit for Other Dependents is $500 (not
  // indexed, nonrefundable) for a qualifying child who is not CTC-eligible (17 and over: 17-18,
  // and students to 23). The two share one phase-out: $50 per $1,000 (or part) of MAGI over
  // $200,000 ($400,000 joint), thresholds that are NOT indexed. Both are limited to the federal
  // income tax (ordinary + long-term gains tax; not state tax, NIIT or payroll tax).
  // `dependents` is the `dependentsInYear` list (a missing list means none). Every child and
  // parent is assumed to have a valid Social Security number. Returns the credit pieces; taxFor
  // subtracts `nonrefundable + refundable` from the federal tax.
  // Ordering inside the combined credit (it only matters below the phase-out, where the tax limit
  // binds): the phase-out reduction comes off the CTC part first, the tax absorbs the nonrefundable
  // ODC first, and only the unused CTC can be refunded.
  export const CTC_MAX_AGE = 16,
    ODC_PER_DEPENDENT = 500,
    CTC_PHASE_START = { mfj: 400000, single: 200000 },
    CTC_PHASE_STEP = 1000,
    CTC_PHASE_PER_STEP = 50,
    ACTC_EARNED_FLOOR = 2500,
    ACTC_RATE = 0.15;
  const NO_CHILD_CREDIT = { nonrefundable: 0, refundable: 0 };
  // `scale` is the year's federal rate what-if (feedback C2, fedRateScale): taxFor reads it once per call and passes it.
  export function ordinaryTax(ctx, income, yearIndex, filing = 'mfj', deduction = standardDeduction(ctx, filing, yearIndex), scale = fedRateScale(ctx, yearIndex)) {
    const factor = taxIndexFactor(ctx, yearIndex);
    const baseBrackets = figures(ctx).brackets[filingKey(filing, 'brackets')];
    let taxable = Math.max(0, income - deduction),
      tax = 0,
      prev = 0;
    for (const [cap, rate] of baseBrackets) {
      const ceiling = cap === Infinity ? Infinity : cap * factor;
      const slice = Math.min(taxable - prev, ceiling - prev);
      if (slice > 0) tax += slice * rate;
      if (taxable <= ceiling) break;
      prev = ceiling;
    }
    return tax * scale;
  }
  export function longTermGainTax(ctx, gain, ordinary, yearIndex, filing = 'mfj', deduction = standardDeduction(ctx, filing, yearIndex), scale = fedGainRateScale(ctx, yearIndex)) {
    if (gain <= 0) return 0;
    const factor = taxIndexFactor(ctx, yearIndex),
      [zeroBase, fifteenBase] = figures(ctx).gainBands[filingKey(filing, 'gains')],
      zeroLimit = zeroBase * factor,
      fifteenLimit = fifteenBase * factor;
    // Any standard deduction left over after ordinary income also shelters
    // long-term gains/qualified dividends (taxable income is gains plus
    // ordinary income minus the deduction), which matters most for an early
    // retiree living mostly on dividends and realized gains.
    gain = Math.max(0, gain - Math.max(0, deduction - ordinary));
    if (gain <= 0) return 0;
    const ordinaryTaxable = Math.max(0, ordinary - deduction),
      zeroRoom = Math.max(0, zeroLimit - ordinaryTaxable),
      zeroGain = Math.min(gain, zeroRoom),
      fifteenGain = Math.min(
        Math.max(0, gain - zeroGain),
        Math.max(0, fifteenLimit - ordinaryTaxable - zeroGain),
      ),
      twentyGain = Math.max(0, gain - zeroGain - fifteenGain);
    return (fifteenGain * 0.15 + twentyGain * 0.2) * scale;
  }
  // One return's regular tax: the ordinary rates plus the gains' own. IRC 1(h)(1) caps it at the ordinary tax on all of the income,
  // which can only bind when a rate what-if cuts the ordinary rates and leaves the gains' (gs above rs); today's gain rates are always the lower.
  function regularTax(ctx, ordinary, gains, yearIndex, filing, deduction, rs, gs) {
    const split = ordinaryTax(ctx, ordinary, yearIndex, filing, deduction, rs) + longTermGainTax(ctx, gains, ordinary, yearIndex, filing, deduction, gs);
    return gs > rs && gains > 0 ? Math.min(split, ordinaryTax(ctx, ordinary + gains, yearIndex, filing, deduction, rs)) : split;
  }
  // The alternative minimum tax one return owes on top of its regular tax (IRC 55): 26% / 28% of the income over the exemption,
  // with the gains at their own rates (55(b)(3); the 0% and 15% room as on the regular return), less the regular tax. `ordinary` and
  // `gains` are the return's income, `deduction` its federal deduction, `qbi` the business-income deduction (allowed here too).
  // `scale` is the rate what-if (1 without one) and `gainScale` the gains', which the regular tax passed in already carries: `regular` is then priced again.
  export function amtTax(ctx, ordinary, gains, yearIndex, filing, ages, deduction, qbi, regular, mortgageInterest, medical, scale, gainScale = scale) {
    const agi = ordinary + gains;
    if (agi <= amtExemption(ctx, filing, yearIndex)) return 0;
    const amti = agi - qbi - amtDeductions(ctx, filing, yearIndex, ages, agi, deduction, mortgageInterest, medical),
      excess = amti - amtExemptionLeft(ctx, filing, yearIndex, amti);
    if (excess <= 0) return 0;
    // The gains' rates left alone by a what-if: the two taxes do not move together, so both are taken at the changed rates.
    if (gainScale !== scale) {
      const all = amtFlatTax(ctx, yearIndex, excess) * scale;
      if (all <= regular) return 0;
      return Math.max(0, (gains > 0 ? Math.min(all, amtFlatTax(ctx, yearIndex, Math.max(0, excess - gains)) * scale + longTermGainTax(ctx, Math.min(gains, excess), Math.max(0, ordinary - deduction - qbi), yearIndex, filing, 0, gainScale)) : all) - regular);
    }
    const law = scale === 1 ? regular : ordinaryTax(ctx, ordinary, yearIndex, filing, deduction + qbi, 1) + longTermGainTax(ctx, gains, ordinary, yearIndex, filing, deduction + qbi, 1),
      flat = amtFlatTax(ctx, yearIndex, excess);
    if (flat <= law) return 0;
    const tentative = gains > 0 ? Math.min(flat, amtFlatTax(ctx, yearIndex, Math.max(0, excess - gains)) + longTermGainTax(ctx, Math.min(gains, excess), Math.max(0, ordinary - deduction - qbi), yearIndex, filing, 0, 1)) : flat;
    return Math.max(0, tentative - law) * scale;
  }
  export function childCredits(ctx, dependents, filing, yearIndex, magi, federalTax, earnedIncome) {
    if (!dependents || !dependents.length) return NO_CHILD_CREDIT;
    let ctcChildren = 0,
      otherDependents = 0;
    for (const d of dependents) {
      if (!d.qualifyingChild) continue;
      if (d.age <= CTC_MAX_AGE) ctcChildren++;
      else otherDependents++;
    }
    if (!ctcChildren && !otherDependents) return NO_CHILD_CREDIT;
    const factor = taxIndexFactor(ctx, yearIndex),
      excess = Math.max(0, magi - CTC_PHASE_START[filingKey(filing, 'ctc')]),
      reduction = Math.ceil(excess / CTC_PHASE_STEP - 1e-9) * CTC_PHASE_PER_STEP,
      ctcFull = figures(ctx).ctcPerChild * factor * ctcChildren,
      ctcPart = Math.max(0, ctcFull - reduction),
      odcPart = Math.max(0, ODC_PER_DEPENDENT * otherDependents - Math.max(0, reduction - ctcFull)),
      nonrefundable = Math.min(ctcPart + odcPart, Math.max(0, federalTax)),
      refundable = Math.min(
        Math.max(0, ctcPart - Math.max(0, nonrefundable - odcPart)),
        figures(ctx).ctcRefundableCap * factor * ctcChildren,
        ACTC_RATE * Math.max(0, earnedIncome - ACTC_EARNED_FLOOR),
      );
    return { nonrefundable, refundable };
  }
  // The federal income tax liability a state may deduct: ordinary plus long-term-gain tax minus the nonrefundable child
  // credits, floored at zero, computed with a state tax of zero (the lagged pass: the federal itemizing test is the only
  // thing the real state tax could change). Not NIIT, payroll tax, Additional Medicare Tax or the refundable ACTC.
  export function federalLiabilityForState(ctx, status, year, ages, ordinary, gains, propertyTax, mortgageInterest, dependents, earned, medical, qbiBase, rs, gs) {
    const deduction = federalDeduction(ctx, status, year, ages, ordinary + gains, 0, propertyTax, mortgageInterest, medical),
      // E1c: the qualified business income deduction, below AGI (0 for everyone without self-employment).
      qbi = qbiBase > 0 ? qbiDeduction(ctx, qbiBase, Math.max(0, ordinary + gains - deduction), gains, filingRow(status).joint, year) : 0,
      federal = regularTax(ctx, ordinary, gains, year, status, deduction + qbi, rs, gs),
      credits = childCredits(ctx, dependents, status, year, ordinary + gains, federal, earned);
    return Math.max(0, federal - credits.nonrefundable);
  }
  export function qbiDeduction(ctx, qbi, taxable, netGain, joint, yearIndex) {
    if (!(qbi > 0)) return 0;
    const f = taxIndexFactor(ctx, yearIndex),
      Q = figures(ctx).qbi,
      threshold = (joint ? Q.joint : Q.other) * f,
      width = joint ? QBI_WIDTH.joint : QBI_WIDTH.other,
      ap = Math.min(1, Math.max(0, 1 - (taxable - threshold) / width)),
      d = Math.min(0.2 * qbi * ap * ap, 0.2 * Math.max(0, taxable - netGain));
    return ap * qbi >= Q.minimumQbi * f ? Math.max(d, Q.minimum * f) : d;
  }
  // The 401(k) part of one filer's traditional income: the RMD at the start-of-year share `frac`, the discretionary draw
  // `draw` at `drawFrac` (the share after the year's conversion; a profile without one uses `frac`) and the conversion's
  // own 401(k) dollars `conv401k`.
  function k401Part(rmd, frac, draw, drawFrac, conv401k) {
    const f = frac || 0;
    return rmd * f + draw * (drawFrac === undefined ? f : drawFrac) + conv401k;
  }
  // Contributions the state does not deduct (Pennsylvania, New Jersey, Massachusetts; STATE_RULES base.taxedContributions): they are
  // wages on the state return, and what they already paid tax on (the basis at the year's start, by filer) comes out of later
  // traditional draws first. Rewrites the state scratch object the caller has just filled
  // (its per-person draws are there: such a row sets needsPerPerson).
  function stateContributions(sources, added, basisA, basisB) {
    sources.wages += added;
    if (!(basisA + basisB > 0)) return;
    const outA = Math.min(basisA, Math.max(0, sources.retirementA)),
      outB = Math.min(basisB, Math.max(0, sources.retirementB));
    sources.retirementA -= outA;
    sources.retirementB -= outB;
    sources.retirement -= outA + outB;
  }
  export function taxFor(ctx, profile, gains = 0, traditionalExtra = 0) {
    // Annual dividends/interest (profile.invOrd ordinary, profile.invQual
    // qualified) are household-level and taxed every year; qualified
    // dividends stack with realized gains at long-term rates and, like
    // ordinary interest, count toward provisional income and NIIT.
    const invOrd = Math.max(0, profile.invOrd || 0),
      invQual = Math.max(0, profile.invQual || 0);
    gains += invQual;
    const dependents = profile.dependents || NO_DEPENDENTS,
      propertyTax = profile.propertyTax || 0,
      rent = profile.rent || 0,
      // Not-earned income streams ride in their owner's slot of `other` (E1b); the state taxes them as wages.
      extraA = profile.extraA || 0,
      extraB = profile.extraB || 0,
      seOn = profile.seOn === true,
      // E1d: a year with a taxable one-time gain (buildTaxProfile; a profile built elsewhere has no flag: no lump). The
      // lump gain is added inside each branch, never here beside invQual (the two-filer branch splits `gains` 50/50).
      lumpOn = profile.lumpOn === true,
      // E1e: the profile carries an inherited account (always set in an inherited run; spec 6.3).
      // Moving house: this year's sale has a gain the year's state must not tax (homeGainSkipA/B) and the home state's own tax on it.
      homeOn = profile.homeOn === true,
      inhOn = profile.inhOn === true,
      // Feedback C2: the year's federal rate what-if, read once per call (1 while the percent is 0, reading nothing else).
      // A profile may price its rates at another year than it indexes at (rateYear: lambdaEstimate's future samples).
      ratePct = ctx.inputs.fedRateChangePct,
      rateYear = ratePct && profile.rateYear !== undefined ? profile.rateYear : profile.year,
      rs = ratePct ? fedRateScale(ctx, rateYear) : 1,
      gs = ratePct ? fedGainRateScale(ctx, rateYear) : 1,
      // One lookup: a state with no income tax (or an unknown code) skips building the inputs; only a row that
      // deducts federal income tax pays for the extra (lagged) federal pass.
      // The state lived in: a future sample (rateYear) is taxed by its own year's state, at this year's indexing.
      codeYear = profile.rateYear !== undefined ? profile.rateYear : profile.year,
      stateRule = stateRuleFor(stateCodeAt(ctx.inputs, codeYear)),
      stateOn = !!stateRule && !stateRule.noTax,
      lagged = stateOn && stateRule.lagged !== null,
      // Nebraska's tax is capped at the federal tax before credits: the same extra pass, without the child credits.
      capped = stateOn && stateRule.federalCap,
      perPerson = stateOn && stateRule.needsPerPerson;
    // E1c: self-employment net rides in other; the state taxes it as wages, and it is earned income for the ACTC. The fields
    // (and every term built from them below) are read only when the profile has self-employment (profile.seOn, set by
    // buildTaxProfile); every term is skipped, not added as a zero, so a household without it pays one test per call.
    let seNetA = 0, seNetB = 0, seEarnedA = 0, seEarnedB = 0,
      // the self-employed health insurance deduction (162(l)), above the line on the owner's return
      seHA = 0, seHB = 0,
      // the QBI base (profit less half the SE tax and the plan money), before 162(l)
      sePlanNetA = 0, sePlanNetB = 0;
    if (seOn) {
      seNetA = profile.seNetA || 0;
      seNetB = profile.seNetB || 0;
      seEarnedA = profile.seEarnedA || 0;
      seEarnedB = profile.seEarnedB || 0;
      seHA = profile.seHealthA || 0;
      seHB = profile.seHealthB || 0;
      sePlanNetA = profile.sePlanNetA || 0;
      sePlanNetB = profile.sePlanNetB || 0;
    }
    // Taxable brokerage gains and additional traditional distributions can
    // increase provisional income, so calculate taxable SS only after the
    // year's withdrawal amounts are known.
    if (filingRow(profile.filing).joint) {
      // E1d: the year's lump gains join the branch's gains once, so every reader below sees them.
      if (lumpOn) gains += profile.lumpGainA + profile.lumpGainB;
      // The household's other income net of the 162(l) deduction, read once (both sums below start with it).
      let otherAB = seOn ? profile.otherA + profile.otherB - (seHA + seHB) : profile.otherA + profile.otherB;
      // E1e: the last-resort inherited draws of the pass (the scheduled draw is already in otherA/B).
      if (inhOn) otherAB += profile.inhExtraA + profile.inhExtraB;
      const other = otherAB + gains + traditionalExtra + invOrd;
      const taxableSS = taxableSocialSecurity(profile.ssA + profile.ssB, other, 'mfj');
      const ordinary = otherAB + traditionalExtra + invOrd + taxableSS;
      let sources = null;
      if (stateOn) {
        sources = SOURCES_JOINT;
        sources.wages = profile.wageA + profile.wageB + invOrd + (extraA + extraB);
        if (seOn) sources.wages += seNetA - seHA + (seNetB - seHB);
        sources.pension = profile.pensionA + profile.pensionB;
        sources.retirement = profile.rmdA + profile.rmdB + traditionalExtra;
        sources.gains = homeOn ? gains - (profile.homeGainSkipA + profile.homeGainSkipB) : gains;
        sources.qualifiedDividends = invQual;
        sources.interest = invOrd;
        sources.notPay = extraA + extraB - (seHA + seHB) + (profile.stateHsaDivA || 0) + (profile.stateHsaDivB || 0);
        sources.taxableSS = taxableSS;
        sources.ages[0] = profile.ageA;
        sources.ages[1] = profile.ageB;
        if (perPerson) {
          // Per-person amounts: the discretionary traditional draw follows each partner's share
          // of the pool in the year (the account ledger).
          const shareA = profile.ownerShareA === undefined ? 0.5 : profile.ownerShareA;
          sources.pensionA = profile.pensionA;
          sources.pensionB = profile.pensionB;
          sources.wagesA = profile.wageA + extraA;
          sources.wagesB = profile.wageB + extraB;
          if (seOn) {
            sources.wagesA += seNetA - seHA;
            sources.wagesB += seNetB - seHB;
          }
          sources.retirementA = profile.rmdA + traditionalExtra * shareA;
          sources.retirementB = profile.rmdB + traditionalExtra * (1 - shareA);
          // The year's Roth conversion is the first dollars of traditionalExtra, split like the draw. The 401(k) part
          // of each filer's traditional income: the RMD at the start-of-year share, the conversion at its own share (IRAs
          // first) and the rest of the draw at the share after the conversion (see k401Part).
          const conv = profile.conv > 0 ? Math.min(profile.conv, traditionalExtra) : 0;
          sources.convA = conv * shareA;
          sources.convB = conv * (1 - shareA);
          sources.conv401kA = sources.convA * (profile.convK401FracA || 0);
          sources.conv401kB = sources.convB * (profile.convK401FracB || 0);
          sources.retirement401kA = k401Part(profile.rmdA, profile.k401FracA, traditionalExtra * shareA - sources.convA, profile.k401DrawFracA, sources.conv401kA);
          sources.retirement401kB = k401Part(profile.rmdB, profile.k401FracB, traditionalExtra * (1 - shareA) - sources.convB, profile.k401DrawFracB, sources.conv401kB);
          sources.ssBenefitsA = profile.ssA;
          sources.ssBenefitsB = profile.ssB;
          // Per-person Social Security: each partner's benefits, and the taxable part split in proportion.
          sources.taxableSSA = profile.ssA + profile.ssB > 0 ? (taxableSS * profile.ssA) / (profile.ssA + profile.ssB) : 0;
          sources.taxableSSB = profile.ssA + profile.ssB > 0 ? (taxableSS * profile.ssB) / (profile.ssA + profile.ssB) : 0;
        }
        sources.federalTax = !lagged ? 0 : federalLiabilityForState(ctx, 'mfj', profile.year, [profile.ageA, profile.ageB], ordinary, gains, profile.propertyTax || 0, profile.mortgageInterest || 0, profile.dependents, profile.wageA + profile.wageB + (seEarnedA + seEarnedB), profile.medicalExpense || 0, sePlanNetA + sePlanNetB - seHA - seHB, rs, gs);
        if (capped) sources.federalBeforeCredits = federalLiabilityForState(ctx, 'mfj', profile.year, [profile.ageA, profile.ageB], ordinary, gains, profile.propertyTax || 0, profile.mortgageInterest || 0, NO_DEPENDENTS, profile.wageA + profile.wageB + (seEarnedA + seEarnedB), profile.medicalExpense || 0, sePlanNetA + sePlanNetB - seHA - seHB, rs, gs);
        sources.ssBenefits = profile.ssA + profile.ssB;
        sources.dependents = dependents;
        sources.propertyTax = propertyTax;
        sources.rent = rent;
        // E1e: written on every call (the scratch object is reused); read only when sources.inherited > 0.
        if (inhOn) {
          sources.inheritedA = profile.inheritedA + profile.inhExtraA;
          sources.inheritedB = profile.inheritedB + profile.inhExtraB;
          sources.inherited = sources.inheritedA + sources.inheritedB;
          sources.inheritedExclA = profile.inhExclA;
          sources.inheritedExclB = profile.inhExclB;
        } else {
          sources.inherited = 0;
          sources.inheritedA = 0;
          sources.inheritedB = 0;
          sources.inheritedExclA = 0;
          sources.inheritedExclB = 0;
        }
      }
      if (stateOn && profile.stateAddOn === true) stateContributions(sources, profile.stateAddA + profile.stateAddB, profile.stateBasisA, profile.stateBasisB);
      // The HSA money the state taxes is wages on its return only (base.hsaTaxed; in all three branches).
      if (stateOn && profile.stateHsaA + profile.stateHsaB > 0) {
        sources.wages += profile.stateHsaA + profile.stateHsaB;
        if (perPerson) {
          sources.wagesA += profile.stateHsaA;
          sources.wagesB += profile.stateHsaB;
        }
      }
      const yearStateTax = stateIncomeTax(ctx, sources, 'mfj', profile.year, codeYear),
        stateTaxPaid = homeOn ? yearStateTax + (profile.homeStateTaxA + profile.homeStateTaxB) : yearStateTax,
        deduction = federalDeduction(
          ctx,
          'mfj',
          profile.year,
          [profile.ageA, profile.ageB],
          ordinary + gains,
          stateTaxPaid,
          profile.propertyTax || 0,
          profile.mortgageInterest || 0,
          profile.medicalExpense || 0,
        ),
        // E1c: the QBI deduction, one for the joint return, below the federal deduction (only with self-employment).
        deductionQ =
          seOn && sePlanNetA + sePlanNetB > 0
            ? deduction + qbiDeduction(ctx, sePlanNetA - seHA + (sePlanNetB - seHB), Math.max(0, ordinary + gains - deduction), gains, true, profile.year)
            : deduction;
      let federal =
        regularTax(ctx, ordinary, gains, profile.year, 'mfj', deductionQ, rs, gs);
      if (ordinary + gains > amtExemption(ctx, 'mfj', profile.year))
        federal += amtTax(ctx, ordinary, gains, profile.year, 'mfj', [profile.ageA, profile.ageB], deduction, deductionQ - deduction, federal, profile.mortgageInterest || 0, profile.medicalExpense || 0, rs, gs);
      const credits = childCredits(ctx, profile.dependents, 'mfj', profile.year, ordinary + gains, federal, seOn ? profile.wageA + profile.wageB + (seEarnedA + seEarnedB) : profile.wageA + profile.wageB);
      return (
        federal - credits.nonrefundable - credits.refundable +
        stateTaxPaid +
        // E1d: an active-business lump gain is not net investment income: IRC 1411(c)(1)(A)(iii) (gain on property held in an active trade or business), with 1411(c)(4) for the partnership and S-corporation look-through; it stays in the MAGI.
        niitTax(ordinary + gains, lumpOn ? gains + invOrd - (profile.lumpGainNoNiitA + profile.lumpGainNoNiitB) : gains + invOrd, 'mfj')
      );
    }
    // Everyone who is not on a joint return is one person (single, head of household or a
    // qualifying surviving spouse), or, in the last branch, two separate filers.
    const status = FILING[profile.filing] && profile.filing !== 'mfj' ? profile.filing : 'single';
    if (profile.singlePerson) {
      // E1d: the year's lump gains join the branch's gains once, so every reader below sees them.
      if (lumpOn) gains += profile.lumpGainA + profile.lumpGainB;
      let otherA1 = seOn ? profile.otherA - seHA : profile.otherA;
      if (inhOn) otherA1 += profile.inhExtraA;
      const taxableSS = taxableSocialSecurity(
        profile.ssA,
        otherA1 + gains + traditionalExtra + invOrd,
        status,
      );
      const ordinary = otherA1 + traditionalExtra + invOrd + taxableSS;
      let sources = null;
      if (stateOn) {
        sources = SOURCES_SINGLE;
        sources.wages = profile.wageA + invOrd + extraA;
        if (seOn) sources.wages += seNetA - seHA;
        sources.pension = profile.pensionA;
        sources.retirement = profile.rmdA + traditionalExtra;
        sources.gains = homeOn ? gains - (profile.homeGainSkipA + profile.homeGainSkipB) : gains;
        sources.qualifiedDividends = invQual;
        sources.interest = invOrd;
        sources.notPay = extraA - seHA + (profile.stateHsaDivA || 0);
        sources.taxableSS = taxableSS;
        sources.ages[0] = profile.ageA;
        if (perPerson) {
          sources.pensionA = profile.pensionA;
          sources.pensionB = 0;
          sources.retirementA = profile.rmdA + traditionalExtra;
          sources.retirementB = 0;
          // The Roth conversion part of traditionalExtra and the 401(k) parts (see the joint branch).
          sources.convA = profile.conv > 0 ? Math.min(profile.conv, traditionalExtra) : 0;
          sources.convB = 0;
          sources.conv401kA = sources.convA * (profile.convK401FracA || 0);
          sources.conv401kB = 0;
          sources.retirement401kA = k401Part(profile.rmdA, profile.k401FracA, traditionalExtra - sources.convA, profile.k401DrawFracA, sources.conv401kA);
          sources.retirement401kB = 0;
          sources.ssBenefitsA = profile.ssA;
          sources.ssBenefitsB = 0;
          sources.taxableSSA = taxableSS;
          sources.taxableSSB = 0;
        }
        sources.federalTax = !lagged ? 0 : federalLiabilityForState(ctx, status, profile.year, [profile.ageA], ordinary, gains, profile.propertyTax || 0, profile.mortgageInterest || 0, profile.dependents, profile.wageA + seEarnedA, profile.medicalExpense || 0, sePlanNetA - seHA, rs, gs);
        if (capped) sources.federalBeforeCredits = federalLiabilityForState(ctx, status, profile.year, [profile.ageA], ordinary, gains, profile.propertyTax || 0, profile.mortgageInterest || 0, NO_DEPENDENTS, profile.wageA + seEarnedA, profile.medicalExpense || 0, sePlanNetA - seHA, rs, gs);
        sources.ssBenefits = profile.ssA;
        sources.dependents = dependents;
        sources.propertyTax = propertyTax;
        sources.rent = rent;
        if (inhOn) {
          sources.inheritedA = profile.inheritedA + profile.inhExtraA;
          sources.inheritedB = 0;
          sources.inherited = sources.inheritedA;
          sources.inheritedExclA = profile.inhExclA;
          sources.inheritedExclB = 0;
        } else {
          sources.inherited = 0;
          sources.inheritedA = 0;
          sources.inheritedB = 0;
          sources.inheritedExclA = 0;
          sources.inheritedExclB = 0;
        }
      }
      if (stateOn && profile.stateAddOn === true) stateContributions(sources, profile.stateAddA, profile.stateBasisA, 0);
      if (stateOn && profile.stateHsaA > 0) sources.wages += profile.stateHsaA;
      const yearStateTax = stateIncomeTax(ctx, sources, status, profile.year, codeYear),
        stateTaxPaid = homeOn ? yearStateTax + (profile.homeStateTaxA + profile.homeStateTaxB) : yearStateTax,
        deduction = federalDeduction(
          ctx,
          status,
          profile.year,
          [profile.ageA],
          ordinary + gains,
          stateTaxPaid,
          profile.propertyTax || 0,
          profile.mortgageInterest || 0,
          profile.medicalExpense || 0,
        ),
        deductionQ =
          seOn && sePlanNetA > 0
            ? deduction + qbiDeduction(ctx, sePlanNetA - seHA, Math.max(0, ordinary + gains - deduction), gains, false, profile.year)
            : deduction;
      let federal =
        regularTax(ctx, ordinary, gains, profile.year, status, deductionQ, rs, gs);
      if (ordinary + gains > amtExemption(ctx, status, profile.year))
        federal += amtTax(ctx, ordinary, gains, profile.year, status, [profile.ageA], deduction, deductionQ - deduction, federal, profile.mortgageInterest || 0, profile.medicalExpense || 0, rs, gs);
      const credits = childCredits(ctx, profile.dependents, status, profile.year, ordinary + gains, federal, seOn ? profile.wageA + seEarnedA : profile.wageA);
      return (
        federal - credits.nonrefundable - credits.refundable +
        stateTaxPaid +
        niitTax(ordinary + gains, lumpOn ? gains + invOrd - (profile.lumpGainNoNiitA + profile.lumpGainNoNiitB) : gains + invOrd, status)
      );
    }
    // Partner A claims the children (owner decision), so A's return is head of household
    // while a qualifying child exists; B's is single.
    const statusA = returnStatusA(profile.dependents);
    const halfProperty = propertyTax / 2,
      halfRent = rent / 2;
    // The discretionary traditional draw follows each partner's share of the pool in the year (the
    // account ledger; an even split when the profile carries none), so each separate return is taxed
    // on the money that comes out of that partner's own accounts.
    const shareA = profile.ownerShareA === undefined ? 0.5 : profile.ownerShareA;
    let gainA = gains / 2,
      gainB = gains / 2;
    const tradA = traditionalExtra * shareA,
      tradB = traditionalExtra * (1 - shareA),
      invA = invOrd / 2,
      invB = invOrd / 2;
    // E1d: each owner's lump gain on their own return.
    if (lumpOn) {
      gainA += profile.lumpGainA;
      gainB += profile.lumpGainB;
    }
    let otherA2 = seOn ? profile.otherA - seHA : profile.otherA,
      otherB2 = seOn ? profile.otherB - seHB : profile.otherB;
    if (inhOn) {
      otherA2 += profile.inhExtraA;
      otherB2 += profile.inhExtraB;
    }
    const taxableSSA = taxableSocialSecurity(
      profile.ssA,
      otherA2 + gainA + tradA + invA,
      statusA,
    );
    const taxableSSB = taxableSocialSecurity(
      profile.ssB,
      otherB2 + gainB + tradB + invB,
      'single',
    );
    const ordinaryA = otherA2 + tradA + invA + taxableSSA,
      ordinaryB = otherB2 + tradB + invB + taxableSSB;
    let sourcesA = null,
      sourcesB = null;
    if (stateOn) {
      sourcesA = SOURCES_A;
      sourcesA.wages = profile.wageA + invA + extraA;
      if (seOn) sourcesA.wages += seNetA - seHA;
      sourcesA.pension = profile.pensionA;
      sourcesA.retirement = profile.rmdA + tradA;
      sourcesA.gains = homeOn ? gainA - profile.homeGainSkipA : gainA;
      sourcesA.qualifiedDividends = invQual / 2;
      sourcesA.interest = invA;
      sourcesA.notPay = extraA - seHA + (profile.stateHsaDivA || 0);
      sourcesA.taxableSS = taxableSSA;
      sourcesA.ages[0] = profile.ageA;
      if (perPerson) {
        sourcesA.pensionA = profile.pensionA;
        sourcesA.pensionB = 0;
        sourcesA.retirementA = profile.rmdA + tradA;
        sourcesA.retirementB = 0;
        // The Roth conversion part of traditionalExtra, split like the draw, and the 401(k) parts (see the joint branch).
        sourcesA.convA = profile.conv > 0 ? Math.min(profile.conv, traditionalExtra) * shareA : 0;
        sourcesA.convB = 0;
        sourcesA.conv401kA = sourcesA.convA * (profile.convK401FracA || 0);
        sourcesA.conv401kB = 0;
        sourcesA.retirement401kA = k401Part(profile.rmdA, profile.k401FracA, tradA - sourcesA.convA, profile.k401DrawFracA, sourcesA.conv401kA);
        sourcesA.retirement401kB = 0;
        sourcesA.ssBenefitsA = profile.ssA;
        sourcesA.ssBenefitsB = 0;
        sourcesA.taxableSSA = taxableSSA;
        sourcesA.taxableSSB = 0;
      }
      sourcesA.federalTax = !lagged ? 0 : federalLiabilityForState(ctx, statusA, profile.year, [profile.ageA], ordinaryA, gainA, halfProperty, (profile.mortgageInterest || 0) / 2, profile.dependents, profile.wageA + seEarnedA, (profile.medicalExpense || 0) / 2, sePlanNetA - seHA, rs, gs);
      if (capped) sourcesA.federalBeforeCredits = federalLiabilityForState(ctx, statusA, profile.year, [profile.ageA], ordinaryA, gainA, halfProperty, (profile.mortgageInterest || 0) / 2, NO_DEPENDENTS, profile.wageA + seEarnedA, (profile.medicalExpense || 0) / 2, sePlanNetA - seHA, rs, gs);
      sourcesA.ssBenefits = profile.ssA;
      sourcesA.dependents = dependents;
      sourcesA.propertyTax = halfProperty;
      sourcesA.rent = halfRent;
      // E1e: each return's own draw in its slot A (as retirementA is filled for B's return).
      if (inhOn) {
        sourcesA.inheritedA = profile.inheritedA + profile.inhExtraA;
        sourcesA.inherited = sourcesA.inheritedA;
        sourcesA.inheritedExclA = profile.inhExclA;
      } else {
        sourcesA.inherited = 0;
        sourcesA.inheritedA = 0;
        sourcesA.inheritedExclA = 0;
      }
      sourcesA.inheritedB = 0;
      sourcesA.inheritedExclB = 0;
      sourcesB = SOURCES_B;
      sourcesB.wages = profile.wageB + invB + extraB;
      if (seOn) sourcesB.wages += seNetB - seHB;
      sourcesB.pension = profile.pensionB;
      sourcesB.retirement = profile.rmdB + tradB;
      sourcesB.gains = homeOn ? gainB - profile.homeGainSkipB : gainB;
      sourcesB.qualifiedDividends = invQual / 2;
      sourcesB.interest = invB;
      sourcesB.notPay = extraB - seHB + (profile.stateHsaDivB || 0);
      sourcesB.taxableSS = taxableSSB;
      sourcesB.ages[0] = profile.ageB;
      if (perPerson) {
        // Partner B's own return: the slot a one-person return reads is A.
        sourcesB.pensionA = profile.pensionB;
        sourcesB.pensionB = 0;
        sourcesB.retirementA = profile.rmdB + tradB;
        sourcesB.retirementB = 0;
        sourcesB.convA = profile.conv > 0 ? Math.min(profile.conv, traditionalExtra) * (1 - shareA) : 0;
        sourcesB.convB = 0;
        sourcesB.conv401kA = sourcesB.convA * (profile.convK401FracB || 0);
        sourcesB.conv401kB = 0;
        sourcesB.retirement401kA = k401Part(profile.rmdB, profile.k401FracB, tradB - sourcesB.convA, profile.k401DrawFracB, sourcesB.conv401kA);
        sourcesB.retirement401kB = 0;
        sourcesB.ssBenefitsA = profile.ssB;
        sourcesB.ssBenefitsB = 0;
        sourcesB.taxableSSA = taxableSSB;
        sourcesB.taxableSSB = 0;
      }
      sourcesB.federalTax = !lagged ? 0 : federalLiabilityForState(ctx, 'single', profile.year, [profile.ageB], ordinaryB, gainB, halfProperty, (profile.mortgageInterest || 0) / 2, NO_DEPENDENTS, profile.wageB + seEarnedB, (profile.medicalExpense || 0) / 2, sePlanNetB - seHB, rs, gs);
      if (capped) sourcesB.federalBeforeCredits = federalLiabilityForState(ctx, 'single', profile.year, [profile.ageB], ordinaryB, gainB, halfProperty, (profile.mortgageInterest || 0) / 2, NO_DEPENDENTS, profile.wageB + seEarnedB, (profile.medicalExpense || 0) / 2, sePlanNetB - seHB, rs, gs);
      sourcesB.ssBenefits = profile.ssB;
      sourcesB.dependents = NO_DEPENDENTS;
      sourcesB.propertyTax = halfProperty;
      sourcesB.rent = halfRent;
      if (inhOn) {
        sourcesB.inheritedA = profile.inheritedB + profile.inhExtraB;
        sourcesB.inherited = sourcesB.inheritedA;
        sourcesB.inheritedExclA = profile.inhExclB;
      } else {
        sourcesB.inherited = 0;
        sourcesB.inheritedA = 0;
        sourcesB.inheritedExclA = 0;
      }
      sourcesB.inheritedB = 0;
      sourcesB.inheritedExclB = 0;
    }
    // Two separate returns: the household's property tax and deductible mortgage
    // interest are split 50/50 between them, and each return picks its own
    // standard-or-itemized deduction.
    if (stateOn && profile.stateAddOn === true) {
      stateContributions(sourcesA, profile.stateAddA, profile.stateBasisA, 0);
      stateContributions(sourcesB, profile.stateAddB, profile.stateBasisB, 0);
    }
    if (stateOn && profile.stateHsaA + profile.stateHsaB > 0) {
      sourcesA.wages += profile.stateHsaA;
      sourcesB.wages += profile.stateHsaB;
    }
    const yearStateTaxA = stateIncomeTax(ctx, sourcesA, statusA, profile.year, codeYear),
      yearStateTaxB = stateIncomeTax(ctx, sourcesB, 'single', profile.year, codeYear),
      stateTaxA = homeOn ? yearStateTaxA + profile.homeStateTaxA : yearStateTaxA,
      stateTaxB = homeOn ? yearStateTaxB + profile.homeStateTaxB : yearStateTaxB,
      halfInterest = (profile.mortgageInterest || 0) / 2,
      halfMedical = (profile.medicalExpense || 0) / 2,
      deductionA0 = federalDeduction(ctx, statusA, profile.year, [profile.ageA], ordinaryA + gainA, stateTaxA, halfProperty, halfInterest, halfMedical),
      deductionB0 = federalDeduction(ctx, 'single', profile.year, [profile.ageB], ordinaryB + gainB, stateTaxB, halfProperty, halfInterest, halfMedical);
    // E1c: each return's own QBI deduction, below its federal deduction (only with self-employment).
    const deductionA =
        seOn && sePlanNetA > 0
          ? deductionA0 + qbiDeduction(ctx, sePlanNetA - seHA, Math.max(0, ordinaryA + gainA - deductionA0), gainA, false, profile.year)
          : deductionA0,
      deductionB =
        seOn && sePlanNetB > 0
          ? deductionB0 + qbiDeduction(ctx, sePlanNetB - seHB, Math.max(0, ordinaryB + gainB - deductionB0), gainB, false, profile.year)
          : deductionB0;
    // The alternative minimum tax of each return (0 for nearly every household).
    let amtA = 0, amtB = 0;
    if (ordinaryA + gainA > amtExemption(ctx, statusA, profile.year))
      amtA = amtTax(ctx, ordinaryA, gainA, profile.year, statusA, [profile.ageA], deductionA0, deductionA - deductionA0, regularTax(ctx, ordinaryA, gainA, profile.year, statusA, deductionA, rs, gs), halfInterest, halfMedical, rs, gs);
    if (ordinaryB + gainB > amtExemption(ctx, 'single', profile.year))
      amtB = amtTax(ctx, ordinaryB, gainB, profile.year, 'single', [profile.ageB], deductionB0, deductionB - deductionB0, regularTax(ctx, ordinaryB, gainB, profile.year, 'single', deductionB, rs, gs), halfInterest, halfMedical, rs, gs);
    // What the cap of regularTax takes off the two returns (only a what-if with gs above rs); taken off last, as the credits are, so the sum without it keeps its order.
    let capOff = 0;
    if (gs > rs) {
      if (gainA > 0) capOff = ordinaryTax(ctx, ordinaryA, profile.year, statusA, deductionA, rs) + longTermGainTax(ctx, gainA, ordinaryA, profile.year, statusA, deductionA, gs) - regularTax(ctx, ordinaryA, gainA, profile.year, statusA, deductionA, rs, gs);
      if (gainB > 0) capOff += ordinaryTax(ctx, ordinaryB, profile.year, 'single', deductionB, rs) + longTermGainTax(ctx, gainB, ordinaryB, profile.year, 'single', deductionB, gs) - regularTax(ctx, ordinaryB, gainB, profile.year, 'single', deductionB, rs, gs);
    }
    // The child credits go on Partner A's return (A claims the children). Computed only when
    // there are children, and subtracted last, so the no-children sum keeps its exact order.
    let creditA = 0;
    if (profile.dependents && profile.dependents.length) {
      const federalA =
        regularTax(ctx, ordinaryA, gainA, profile.year, statusA, deductionA, rs, gs) +
        amtA;
      const c = childCredits(ctx, profile.dependents, statusA, profile.year, ordinaryA + gainA, federalA, seOn ? profile.wageA + seEarnedA : profile.wageA);
      creditA = c.nonrefundable + c.refundable;
    }
    return (
      ordinaryTax(ctx, ordinaryA, profile.year, statusA, deductionA, rs) +
      ordinaryTax(ctx, ordinaryB, profile.year, 'single', deductionB, rs) +
      longTermGainTax(ctx, gainA, ordinaryA, profile.year, statusA, deductionA, gs) +
      longTermGainTax(ctx, gainB, ordinaryB, profile.year, 'single', deductionB, gs) +
      stateTaxA +
      stateTaxB +
      niitTax(ordinaryA + gainA, lumpOn ? gainA + invA - profile.lumpGainNoNiitA : gainA + invA, statusA) +
      niitTax(ordinaryB + gainB, lumpOn ? gainB + invB - profile.lumpGainNoNiitB : gainB + invB, 'single') +
      amtA +
      amtB -
      creditA -
      capOff
    );
  }
  export function selfEmploymentTax(ctx, se, ssWages, yearIndex, out) {
    const ne = 0.9235 * se;
    if (!(ne >= 400)) {
      out.tax = 0; out.half = 0; out.ne = 0;
      return out;
    }
    out.tax = 0.124 * Math.min(ne, Math.max(0, figures(ctx).wageBase * taxIndexFactor(ctx, yearIndex) - ssWages)) + 0.029 * ne;
    out.half = out.tax / 2;
    out.ne = ne;
    return out;
  }
  function wageFica(ctx, wages, yearIndex) {
    const f = taxIndexFactor(ctx, yearIndex);
    return Math.min(wages, figures(ctx).wageBase * f) * 0.062 + wages * 0.0145;
  }
  // Employee-side payroll tax on this year's wages (Social Security + Medicare
  // per partner, wages net of pre-tax health premiums) plus the 0.9% Additional
  // Medicare Tax. Separate from taxFor(), which covers income tax.
  export function payrollTax(ctx, { wageA, wageB, healthPremiumA, healthPremiumB, filing, year, streamWagesA = 0, streamWagesB = 0, streamPremiumA = 0, streamPremiumB = 0, seTaxA = 0, seTaxB = 0, seNeA = 0, seNeB = 0 }) {
    const taxableWagesA = Math.max(0, wageA - healthPremiumA) + Math.max(0, streamWagesA - streamPremiumA),
      taxableWagesB = Math.max(0, wageB - healthPremiumB) + Math.max(0, streamWagesB - streamPremiumB);
    return (
      wageFica(ctx, taxableWagesA, year) +
      wageFica(ctx, taxableWagesB, year) +
      seTaxA +
      seTaxB +
      additionalMedicareTax(taxableWagesA + seNeA, taxableWagesB + seNeB, filing)
    );
  }
