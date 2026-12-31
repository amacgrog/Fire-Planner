// stateIncomeTax: the generic evaluator for STATE_RULES rows, with scratch sources

import { INH_DECEDENT, INH_EXEMPT, NO_AGES, SS_AGI_TESTED, SS_EXEMPT, SS_PHASE, SS_SHARE, SS_SUBTRACTION, SS_TIERED, STATE_RULES, SCHEDULE_FAMILIES, NO_BASE_YEARS, SS_TAXED, INH_CODE, INH_ORDINARY, INH_HEIR, INH_HEIR_ANY } from './state-rules.js';
import { taxYearOf, seniorDeduction, standardDeduction, ageAdditionalDeduction } from './federal-rules.js';
import { stateCodeAt } from './resident-state.js';
import { NO_DEPENDENTS } from '../../../shared/core/inputs/lists.js';
import { taxIndexFactor } from '../../../shared/core/projection/year-factors.js';

  export function stateRuleFor(code) {
    let rule = stateRuleCache[code];
    if (rule === undefined) rule = stateRuleCache[code] = compileStateRule(code);
    return rule;
  }
  // E1e: the compiled rule in force in a projection year (stateIncomeTax's variant selection, for the once-a-year inherited setup).
  // This and the variant loop at the top of stateIncomeTax must select the same variant: change both together. (stateIncomeTax
  // keeps its own copy because it is the hot path; do not route it through this helper.)
  export function stateRuleForYear(ctx, yearIndex) {
    const rule = stateRuleFor(stateCodeAt(ctx.inputs, yearIndex));
    if (!rule || !rule.variants) return rule;
    const taxYear = taxYearOf(ctx, yearIndex);
    for (let v = rule.variants.length - 1; v >= 0; v--) if (taxYear >= rule.variants[v].fromYear) return rule.variants[v];
    return rule;
  }
  // codeYear: the year whose state of residence taxes the profile, when it is not the year priced (lambdaEstimate's samples: taxFor).
  export function stateIncomeTax(ctx, sources, filing, yearIndex, codeYear = yearIndex) {
    let rule = stateRuleFor(stateCodeAt(ctx.inputs, codeYear));
    if (!rule || rule.noTax) return 0;
    // A scheduled change: the latest variant whose tax year has arrived replaces the base row.
    if (rule.variants) {
      const taxYear = taxYearOf(ctx, yearIndex);
      for (let v = rule.variants.length - 1; v >= 0; v--)
        if (taxYear >= rule.variants[v].fromYear) {
          rule = rule.variants[v];
          break;
        }
    }
    // Each family of parameters has its own indexing flag (rule.idx): states index some and not others.
    // A scheduled family holds statutory dollars of its base year, so it indexes from there (by.x = 0: plan start).
    const base = rule.anyIndexed ? taxIndexFactor(ctx, yearIndex) : 1,
      by = rule.baseYears,
      cy = ctx.taxYear,
      // Families of one base year share the factor (most schedules move every family in the same year), so it is worked out once.
      sBr = by.br > cy ? base / taxIndexFactor(ctx, by.br - cy) : base,
      sSd = by.sd === by.br ? sBr : by.sd > cy ? base / taxIndexFactor(ctx, by.sd - cy) : base,
      sEx = by.ex === by.br ? sBr : by.ex === by.sd ? sSd : by.ex > cy ? base / taxIndexFactor(ctx, by.ex - cy) : base,
      sCt = by.ct === by.br ? sBr : by.ct === by.ex ? sEx : by.ct > cy ? base / taxIndexFactor(ctx, by.ct - cy) : base,
      sCa = by.ca === by.ct ? sCt : by.ca > cy ? base / taxIndexFactor(ctx, by.ca - cy) : base,
      sRe = by.re === by.br ? sBr : by.re > cy ? base / taxIndexFactor(ctx, by.re - cy) : base,
      fBr = rule.idx.bracketsIndexed ? sBr : 1,
      fSd = rule.idx.standardDeductionIndexed ? sSd : 1,
      fEx = rule.idx.personalExemptionIndexed ? sEx : 1,
      fCa = rule.idx.creditAmountsIndexed ? sCa : 1,
      fCt = rule.idx.creditThresholdsIndexed ? sCt : 1,
      fRe = rule.idx.retirementExclusionIndexed ? sRe : 1,
      colKey = rule.statusAs[filing] || 'single',
      col = rule.cols[colKey],
      // The qualified dividends inside the gains, where the state's break is for capital gains only (base.gainsOnly).
      dividends = rule.gainsOnly && sources.qualifiedDividends > 0 ? Math.min(sources.qualifiedDividends, Math.max(0, sources.gains)) : 0,
      ordinary0 = Math.max(0, sources.wages + sources.pension + sources.retirement),
      ordinaryNonSS = dividends > 0 ? ordinary0 + dividends : ordinary0,
      gains = dividends > 0 ? sources.gains - dividends : Math.max(0, sources.gains),
      taxableSS = Math.max(0, sources.taxableSS);
    let includedGains = gains * rule.gainsIncluded;
    if (rule.gainsDeduction > 0) includedGains = Math.max(0, includedGains - rule.gainsDeduction * fSd);
    // E1e: an inherited traditional draw (spec 6.4). Every read sits inside this gate: test sources objects may lack the
    // fields, and a legacy call computes exactly today's doubles.
    const inh = sources.inherited > 0 ? sources.inherited : 0;
    let start = rule.ordinary ? (inh > 0 ? ordinaryNonSS + inh : ordinaryNonSS) + includedGains : includedGains,
      ssSubtraction = 0,
      ssSplit = null;
    if (rule.ss !== SS_EXEMPT) {
      start += taxableSS;
      if (rule.ss === SS_SUBTRACTION) {
        const senior = countAtLeast(sources.ages || [], rule.ssRule.seniorAge) > 0;
        ssSubtraction = senior ? taxableSS : Math.min(taxableSS, rule.ssRule.belowSeniorCap * fRe);
      } else if (rule.ss === SS_AGI_TESTED) {
        // Exempt below an AGI, otherwise only a share of the benefits received is taxed.
        ssSubtraction =
          start < rule.ssRule.exemptBelow[colKey] * fRe
            ? taxableSS
            : taxableSS - Math.min(taxableSS, rule.ssRule.taxedShareOfBenefits * (sources.ssBenefits || 0));
      } else if (rule.ss === SS_SHARE) {
        // A share of the taxable benefits is subtracted, from a step table of the AGI.
        ssSubtraction = taxableSS * stateStepValue(rule.ssRule.tables[colKey], start, rule.ssRule.inclusive, fRe);
      } else if (rule.ss === SS_PHASE) {
        // All of it below `start`, none at `end`, falling in a straight line between.
        const lo = rule.ssRule.start[colKey] * fRe,
          hi = rule.ssRule.end[colKey] * fRe;
        ssSubtraction = taxableSS * Math.min(1, Math.max(0, (hi - start) / (hi - lo)));
      } else if (rule.ss === SS_TIERED) {
        // Per filer, by the filer's own age: the highest tier reached applies; within it all of the filer's taxable
        // benefits while the AGI is at or under the tier's limit (none = no limit), otherwise at most `capOverLimit`.
        const ages = sources.ages || NO_AGES,
          tiers = rule.ssRule.tiers;
        ssSplit = [0, 0];
        for (let i = 0; i < 2; i++) {
          const age = ages[i];
          if (age === null || age === undefined) continue;
          let tier = null;
          for (let t = 0; t < tiers.length; t++) if (age >= tiers[t].minAge) tier = tiers[t];
          if (!tier) continue;
          const own = Math.max(0, (i === 0 ? sources.taxableSSA : sources.taxableSSB) || 0);
          ssSplit[i] = tier.agiLimit === null || start <= tier.agiLimit[colKey] * fRe ? own : Math.min(own, tier.capOverLimit * fRe);
        }
        ssSubtraction = ssSplit[0] + ssSplit[1];
      }
    }
    // The federal AGI, for a test that reads it (`measure: 'federal'`): every gain, dividend and taxable benefit.
    const fedAgi = rule.readsFederalAgi ? federalMagi(start, sources, rule, rule.ordinary ? includedGains + dividends : includedGains) : 0;
    // Each filer's own Social Security subtraction, for a retirement cap it shares (the household's, in
    // proportion to the taxable benefits).
    if (ssSplit === null && rule.needsSsSplit && ssSubtraction > 0 && taxableSS > 0)
      ssSplit = [(ssSubtraction * (sources.taxableSSA || 0)) / taxableSS, (ssSubtraction * (sources.taxableSSB || 0)) / taxableSS];
    // `start` stands for the federal AGI; `agi` is the state's AGI after its own subtractions.
    let agi = start - ssSubtraction - stateRetirementExclusion(rule.retirement, sources, fRe, colKey, start, ssSplit, rule.inhKind, fedAgi);
    // E1e: the exempt and decedent kinds subtract here; the heir kinds went through the retirement exclusion above.
    if (inh > 0 && rule.ordinary) {
      if (rule.inhKind === INH_EXEMPT) agi -= inh;
      else if (rule.inhKind === INH_DECEDENT) agi -= Math.min(inh, sources.inheritedExclA + sources.inheritedExclB);
    }
    // The first dollars of long-term gain are free, up to a share of the federal taxable income (Vermont, 32 V.S.A. 5811(21)(B)(ii)):
    // statutory dollars, not indexed. `start` is the federal AGI there; the federal deduction is the standard one with the amounts at 65.
    if (rule.gainsExclusion !== null && includedGains > 0) {
      const ages = sources.ages || NO_AGES,
        federalTaxable = Math.max(0, start - standardDeduction(ctx, filing, yearIndex, ages) - seniorDeduction(ctx, filing, yearIndex, ages, start));
      agi -= Math.min(includedGains, rule.gainsExclusion.amount, rule.gainsExclusion.federalTaxableShare * federalTaxable);
    }
    // The federal income tax paid (one lagged pass, see taxFor), as a subtraction from the state AGI.
    let federalAllowance = 0;
    if (rule.lagged !== null) {
      federalAllowance = stateFederalTaxAllowance(rule.lagged, colKey, rule.laggedMeasure === 2 ? fedAgi : rule.laggedMeasure === 1 ? start : agi, sources.federalTax || 0, fSd, fCt);
      if (rule.lagged.placement === 'subtraction') agi -= federalAllowance;
    }
    let exemption = col.exemption * fEx;
    if (rule.exemptionPhaseOut) {
      const p = rule.exemptionPhaseOut,
        over = agi - p.start[colKey] * fCt;
      if (over > 0)
        exemption = Math.max(0, exemption - (typeof p.step === 'number' ? p.step : p.step[colKey]) * fEx * Math.ceil(over / (p.width * fCt)));
    }
    // A share of the exemption that falls with the state AGI (Maine).
    if (rule.exemptionFraction !== null) exemption *= phaseLeft(agi, rule.exemptionFraction.start[colKey] * fCt, rule.exemptionFraction.width);
    // A cutoff (Ohio from 2026, R.C. 5747.025): no exemption, the filers' or the dependents', once the state AGI reaches `below`.
    const noExemptions = rule.exemptionCutoff !== null && agi >= rule.exemptionCutoff[colKey] * fCt;
    if (noExemptions) exemption = 0;
    // Steps of a share (Maryland): every exemption, the filers' and the dependents', keeps the table's share at this federal AGI.
    // Or fifths of it by the state AGI (Rhode Island).
    const exemptionShare =
      rule.exemptionShare !== null ? stateStepValue(rule.exemptionShare[colKey], fedAgi, false, fCt)
      : rule.exemptionFifths !== null ? fifthsLeft(agi, rule.exemptionFifths.start * fCt, rule.exemptionFifths.width * fCt)
      : 1;
    if (exemptionShare !== 1) exemption *= exemptionShare;
    // A straight-line exemption (New Mexico): each exemption (the filers' and `dependent` per qualifying child) loses `rate` dollars per
    // dollar of federal AGI over the start, none left at `full`.
    if (rule.exemptionLinear) {
      const p = rule.exemptionLinear,
        over = start - p.start[colKey] * fCt,
        pool = exemption + countQualifyingChildren(sources.dependents || NO_DEPENDENTS) * p.dependent * fEx;
      exemption = over > 0 ? pool * Math.max(0, 1 - (p.rate[colKey] * over) / (p.full * fEx)) : pool;
    }
    // The deduction: the federal standard deduction (a conforming state), or the state's own, phased by AGI.
    let deduction;
    if (rule.conformStd) {
      const ages = sources.ages || NO_AGES;
      deduction = standardDeduction(ctx, filing, yearIndex, rule.conformAge ? ages : NO_AGES);
      // Colorado: over a federal AGI the deduction above a limit is added back (statutory dollars, both). The senior deduction is another line.
      if (rule.stdLimit !== null && fedAgi > rule.stdLimit.over) deduction = Math.min(deduction, rule.stdLimit.limit[colKey]);
      if (rule.conformSenior) deduction += seniorDeduction(ctx, filing, yearIndex, ages, federalMagi(start, sources, rule, rule.ordinary ? includedGains + dividends : includedGains));
    } else {
      deduction = col.standard * fSd;
      if (rule.stdPhase) deduction = statePhasedDeduction(rule.stdPhase, colKey, deduction, rule.stdPhase.measure === 'federal' ? fedAgi : agi, fSd, fCt);
      // The state's own deduction plus the federal 65+ add-on and the senior deduction (DC 2026-2029, D.C. Code 47-1801.04(4)(A)(v)
      // and 47-1803.04); a row that sets neither flag skips this.
      if (rule.conformAge || rule.conformSenior) {
        const ages = sources.ages || NO_AGES;
        if (rule.conformAge) deduction += ageAdditionalDeduction(ctx, filing, yearIndex, ages);
        if (rule.conformSenior) deduction += seniorDeduction(ctx, filing, yearIndex, ages, federalMagi(start, sources, rule, rule.ordinary ? includedGains + dividends : includedGains));
      }
    }
    // The share of the whole standard deduction left at this state AGI, the row's own amounts at 65 included (Maine).
    let stdLeft = 1;
    if (rule.stdFraction !== null) {
      stdLeft = phaseLeft(agi, rule.stdFraction.start[colKey] * fCt, rule.stdFraction.width[colKey]);
      deduction *= stdLeft;
    }
    if (rule.stdFifths !== null) deduction *= fifthsLeft(agi, rule.stdFifths.start * fCt, rule.stdFifths.width * fCt);
    if (federalAllowance > 0 && rule.lagged.placement === 'deduction') deduction += federalAllowance;
    // Gains with their own flat rate leave the bracketed base (the ordinary deduction does not offset them).
    const separateGains = rule.gainsRate === null && rule.gainsRates === null ? 0 : Math.min(includedGains, Math.max(0, agi));
    let taxable = agi - separateGains - deduction - exemption;
    if (rule.dependentExemption && !noExemptions)
      taxable -= Math.max(0, countQualifyingChildren(sources.dependents || NO_DEPENDENTS) - rule.dependentSkip) * rule.dependentExemption * fEx * exemptionShare;
    else if (rule.dependentTiers && !noExemptions) {
      const kids = countQualifyingChildren(sources.dependents || NO_DEPENDENTS);
      if (kids) taxable -= kids * stateStepValue(rule.dependentTiers[colKey], agi, false, fCt) * fEx;
    }
    if (rule.seniorExemption) {
      const se = rule.seniorExemption,
        seniors = countAtLeast(sources.ages || NO_AGES, se.age);
      if (seniors && se.phaseOut && se.phaseOut.perReturn === true) {
        // One amount for the return, the filers' amounts together, reduced once (Virginia).
        // `extra`: a further exemption per filer that income does not reduce (Virginia's $800).
        taxable -= Math.max(0, seniors * se.amount * fEx - se.phaseOut.rate * Math.max(0, agi - se.phaseOut.start[colKey] * fCt)) + seniors * (se.extra || 0) * fEx;
      } else if (seniors && se.lessSocialSecurity === true) {
        // Per person, less the filer's own Social Security subtraction (West Virginia).
        if (sources.ages[0] >= se.age) taxable -= Math.max(0, se.amount * fEx - (sources.taxableSSA || 0));
        if (sources.ages[1] >= se.age) taxable -= Math.max(0, se.amount * fEx - (sources.taxableSSB || 0));
      } else if (seniors) {
        let per = (typeof se.amount === 'number' ? se.amount : se.amount[colKey]) * fEx;
        if (se.phaseOut) {
          const rate = typeof se.phaseOut.rate === 'number' ? se.phaseOut.rate : se.phaseOut.rate[colKey];
          per = Math.max(0, per - rate * Math.max(0, (se.phaseOut.basis === 'federal' ? start : agi) - se.phaseOut.start[colKey] * fCt));
        }
        taxable -= seniors * per * stdLeft;
      }
    }
    // A deduction against all income from an age, instead of the retirement exclusion and the exemptions, when it leaves less (Michigan).
    if (rule.altSenior !== null && countAtLeast(sources.ages || NO_AGES, rule.altSenior.age) > 0) {
      const alt = start - Math.max(0, rule.altSenior.amount[colKey] - (rule.altSenior.lessSocialSecurity ? taxableSS : 0));
      if (alt < taxable) taxable = alt;
    }
    const income = Math.max(0, taxable);
    let tax = rule.graduated ? graduatedTax(income, col.starts, col.rates, fBr) : income * rule.flatRate;
    if (separateGains > 0) {
      // Flat rate, or one rate per ordinary bracket applied to the gains stacked on top of the ordinary income (Montana).
      if (rule.gainsRates !== null)
        tax += graduatedTax(income + separateGains, col.starts, rule.gainsRates, fBr) - graduatedTax(income, col.starts, rule.gainsRates, fBr);
      else tax += separateGains * rule.gainsRate;
    }
    // A fixed amount once the base passes a threshold (Ohio: $332 plus 2.75% of the excess over $26,050, R.C. 5747.02): the
    // 'thresholdAmount' addition, compiled out of the loop (a row without one skips it).
    if (rule.lumpAmount !== 0) {
      const fa = rule.lumpIndexed ? (by.ad > cy ? base / taxIndexFactor(ctx, by.ad - cy) : base) : 1;
      if (income > rule.lumpAt[colKey] * fa) tax += rule.lumpAmount * fa;
    }
    for (let i = 0; i < rule.additions.length; i++) {
      const a = rule.additions[i];
      const fa = a.indexed ? (by.ad > cy ? base / taxIndexFactor(ctx, by.ad - cy) : base) : 1; // each addition says whether its thresholds index
      if (a.kind === 'threshold')
        tax += Math.max(0, income - (typeof a.threshold === 'number' ? a.threshold : a.threshold[colKey]) * fa) * a.rate;
      else if (a.kind === 'agiExcess') tax = Math.max(tax, (fedAgi - a.threshold * fa) * a.rate); // the tax so far is credited against it (Washington)
      else if (a.kind === 'agiStep') tax += stateStepValue(a.tables[colKey], agi, false, fa);
      else if (a.kind === 'benefitRecapture') tax = stateBenefitRecapture(a, colKey, col, agi, income, tax, fa);
    }
    // Spouses taxed separately on one return, where the state allows it and it costs less (base.spouses).
    if (rule.spouseSplit !== 0 && filing === 'mfj' && sources.wagesA !== undefined && income > 0) {
      const apart = stateSpouseTax(rule, sources, includedGains + dividends, income, tax, agi, fBr, fSd, fEx, fCt, by.ad > cy ? base / taxIndexFactor(ctx, by.ad - cy) : base);
      if (apart < tax) tax = apart;
    }
    if (rule.credits.length) {
      // `left`: the tax after the nonrefundable credits listed before this one (Ohio's joint filing credit is a share of it).
      const cc = { agi, fedAgi: start, trueFedAgi: fedAgi, income, tax, left: tax, sources, fEx, fCa, fCt, filing };
      let remaining = tax,
        refundable = 0;
      for (let i = 0; i < rule.credits.length; i++) {
        cc.left = remaining;
        const cr = rule.credits[i],
          amount = stateCreditAmount(cr, colKey, cc);
        if (cr.refundable) refundable += amount;
        else remaining -= Math.min(amount, Math.max(0, remaining));
      }
      tax = remaining - refundable;
    }
    // Nebraska: the tax after credits is never over the federal income tax before credits (Neb. Rev. Stat. 77-2715).
    if (rule.federalCap && tax > sources.federalBeforeCredits) tax = sources.federalBeforeCredits;
    if (rule.localRate > 0) tax += income * rule.localRate;
    return tax;
  }
  // The tax before credits of a couple taxed separately on one return (base.spouses.deductions):
  //   'own'    each spouse's income less the single deductions, on the single table (DE, AR, KY)
  //   'any'    the couple's deductions divided as they like: the split that costs least evens the two taxable incomes out, as far as
  //            the smaller income reaches (DC, MS)
  //   'adjust' the 'any' split as a credit (Virginia's spouse tax adjustment): none unless each spouse's own income, less their half of
  //            the age deduction and their own exemptions, is above zero, and `maximum` once both use up the lower brackets
  //   'share'  the joint taxable income divided by each spouse's share of the income before exclusions (MO)
  // Wages, pensions, withdrawals and benefits are their owner's; interest, dividends and gains are half each. `invest` is the
  // taxed part of the gains and the dividends, `income` the joint taxable income, `tax` the tax on it and `agi` the state AGI.
  function stateSpouseTax(rule, sources, invest, income, tax, agi, fBr, fSd, fEx, fCt, fAd) {
    const half = (invest + (sources.interest || 0)) / 2,
      inhOn = sources.inherited > 0 && rule.inhKind !== INH_EXEMPT,
      ssOn = rule.ss !== SS_EXEMPT;
    let a = Math.max(0, sources.wagesA + sources.pensionA + sources.retirementA) + half + (inhOn ? sources.inheritedA : 0) + (ssOn ? sources.taxableSSA : 0),
      b = Math.max(0, sources.wagesB + sources.pensionB + sources.retirementB) + half + (inhOn ? sources.inheritedB : 0) + (ssOn ? sources.taxableSSB : 0);
    if (rule.spouseSplit === SPLIT_SHARE) {
      a = a + b > 0 ? (income * a) / (a + b) : income;
      b = income - a;
    } else if (rule.spouseSplit === SPLIT_ADJUST) {
      const se = rule.seniorExemption,
        oldA = sources.ages[0] >= se.age ? 1 : 0,
        oldB = sources.ages[1] >= se.age ? 1 : 0,
        // the age deduction of the return, divided evenly between the spouses who have one
        each = oldA + oldB > 0 ? Math.max(0, (oldA + oldB) * se.amount * fEx - se.phaseOut.rate * Math.max(0, agi - se.phaseOut.start.mfj * fCt)) / (oldA + oldB) : 0,
        own = rule.cols.single.exemption * fEx,
        small = Math.min(a - own - oldA * (each + se.extra * fEx), b - own - oldB * (each + se.extra * fEx)),
        top = rule.cols.single.starts[rule.cols.single.starts.length - 1] * fBr;
      if (small <= 0) return tax;
      if (small > top && income > 2 * top) return tax - rule.spouseMaximum;
      b = Math.min(small, income / 2);
      a = income - b;
    } else {
      if (rule.retirement.kind === 'perPerson') {
        a -= EXCLUDED[0];
        b -= EXCLUDED[1];
      }
      if (rule.spouseSplit === SPLIT_ANY) {
        const small = Math.max(0, Math.min(a, b, income / 2));
        a = income - small;
        b = small;
      } else {
        const own = rule.cols.single.standard * fSd + rule.cols.single.exemption * fEx,
          se = rule.seniorExemption,
          ages = sources.ages;
        a = Math.max(0, a - own - (se && ages[0] >= se.age ? se.amount * fEx : 0));
        b = Math.max(0, b - own - (se && ages[1] >= se.age ? se.amount * fEx : 0));
      }
    }
    let taxA = stateColumnTax(rule, a, fBr, fAd),
      taxB = stateColumnTax(rule, b, fBr, fAd);
    // A spouse's personal credits stay in that spouse's column (Delaware): what one column cannot use is lost, so the tax is raised
    // to them here and the household's credits then come off the sum.
    const own = rule.spouseCredits;
    if (own !== null) {
      taxA = Math.max(taxA, (own.personal.single + (sources.ages[0] >= own.senior.age ? own.senior.amount : 0)) * fEx);
      taxB = Math.max(taxB, (own.personal.single + (sources.ages[1] >= own.senior.age ? own.senior.amount : 0)) * fEx);
    }
    return taxA + taxB;
  }
  // One spouse's column: the single table (or the flat rate) and the 'threshold' additions.
  function stateColumnTax(rule, income, fBr, fAd) {
    let tax = rule.graduated ? graduatedTax(income, rule.cols.single.starts, rule.cols.single.rates, fBr) : income * rule.flatRate;
    for (let i = 0; i < rule.additions.length; i++) {
      const x = rule.additions[i];
      tax += Math.max(0, income - x.threshold * (x.indexed ? fAd : 1)) * x.rate;
    }
    return tax;
  }
  const SPLIT_OWN = 1,
    SPLIT_ANY = 2,
    SPLIT_SHARE = 3,
    SPLIT_ADJUST = 4;
  // Each filer's retirement exclusion of the last per-person stateRetirementExclusion call (read by stateSpouseTax right after it).
  const EXCLUDED = [0, 0];
  // load-time: creates a null-prototype cache object; reads nothing
  // Each row is resolved once per state code into flat arrays (no allocation per call).
  const stateRuleCache = Object.create(null);
  function compileStateRule(code) {
    const row = STATE_RULES[code];
    if (!row) return null;
    const rule = compileRow(row);
    // Each variant builds on the one before it (a later change keeps an earlier one), and each family remembers
    // the base year of the latest variant that touched it.
    if (row.schedule.length) {
      let current = row;
      const years = { ...NO_BASE_YEARS };
      rule.variants = row.schedule.map((s) => {
        const { fromYear, baseYear, estimated, ...over } = s;
        current = { ...current, ...over, schedule: [] };
        for (const key of Object.keys(over)) for (const f of SCHEDULE_FAMILIES[key] || []) years[f] = baseYear === undefined ? fromYear : baseYear;
        const v = compileRow(current);
        v.fromYear = fromYear;
        v.baseYears = { ...years };
        return v;
      });
    }
    // taxFor builds the inputs before it knows the year, so the flag covers every variant.
    if (rule.variants && rule.variants.some((v) => v.needsPerPerson)) rule.needsPerPerson = true;
    return rule;
  }
  function compileRow(row) {
    const ik = row.inherited ? row.inherited.kind : 'ordinary';
    const cols = {};
    for (const key of ['single', 'mfj', 'hoh']) {
      if (row.standardDeduction[key] === undefined) continue;
      const brackets = row.tax.kind === 'graduated' ? row.tax.columns[key] : null;
      cols[key] = {
        standard: row.standardDeduction[key],
        exemption: row.exemption[key],
        starts: brackets && brackets.map((b) => b[0]),
        rates: brackets && brackets.map((b) => b[1]),
      };
    }
    const spouses = row.base.spouses || null;
    const phase = row.federalTaxSubtraction === 'none' ? null : row.federalTaxSubtraction.phase,
      ss = row.base.socialSecurity,
      dep = row.dependentExemption,
      conform = row.federalConformity,
      lump = row.additions.find((a) => a.kind === 'thresholdAmount') || null,
      lumpAt = (key) => (typeof lump.threshold === 'number' ? lump.threshold : lump.threshold[key]);
    return {
      noTax: row.tax.kind === 'none',
      idx: row.indexing,
      anyIndexed: Object.values(row.indexing).some(Boolean) || row.additions.some((a) => a.indexed),
      statusAs: row.statusAs,
      flatRate: row.tax.kind === 'flat' ? row.tax.rate : 0,
      graduated: row.tax.kind === 'graduated',
      additions: row.additions.filter((a) => a.kind !== 'thresholdAmount'),
      // The row's 'thresholdAmount' addition (at most one), as flat fields read before the additions loop.
      lumpAmount: lump ? lump.amount : 0,
      lumpAt: lump ? { single: lumpAt('single'), mfj: lumpAt('mfj'), hoh: lumpAt('hoh') } : null,
      lumpIndexed: lump ? lump.indexed : false,
      ordinary: row.base.ordinary,
      gainsIncluded: row.base.gainsIncluded,
      gainsOnly: row.base.gainsOnly === true,
      taxedContributions: row.base.taxedContributions || null,
      // The year loop puts the HSA's contributions and dividends on the profile (stateHsaA/B); no per-person flag (needsPerPerson) needed.
      hsaTaxed: row.base.hsaTaxed === true,
      // Spouses taxed separately on one return (stateSpouseTax), and the tax capped at the federal tax.
      spouseSplit: spouses === null ? 0 : spouses.deductions === 'own' ? SPLIT_OWN : spouses.deductions === 'any' ? SPLIT_ANY : spouses.deductions === 'adjust' ? SPLIT_ADJUST : SPLIT_SHARE,
      spouseMaximum: spouses !== null && spouses.maximum ? spouses.maximum : 0,
      spouseCredits: spouses !== null && spouses.ownCredits ? row.credits.find((c) => c.kind === 'exemptionCredits') : null,
      federalCap: row.base.federalTaxCap === true,
      ss:
        ss === 'taxed'
          ? SS_TAXED
          : typeof ss !== 'object'
            ? SS_EXEMPT
            : ss.kind === 'agiTested'
              ? SS_AGI_TESTED
              : ss.kind === 'ageAgiTiered'
                ? SS_TIERED
                : ss.kind === 'agiShare'
                  ? SS_SHARE
                  : ss.kind === 'agiPhaseOut'
                    ? SS_PHASE
                    : SS_SUBTRACTION,
      gainsRate: Array.isArray(row.base.gainsRate) ? null : row.base.gainsRate,
      gainsRates: Array.isArray(row.base.gainsRate) ? row.base.gainsRate : null,
      gainsDeduction: row.base.gainsDeduction,
      gainsExclusion: row.base.gainsExclusion || null,
      lagged: row.federalTaxSubtraction === 'none' ? null : row.federalTaxSubtraction,
      // The income the subtraction's step table reads: 0 the state AGI, 1 before the state's own exclusions, 2 the federal AGI.
      laggedMeasure: phase === null ? 0 : phase.measure === 'federal' ? 2 : phase.measure === 'beforeExclusions' ? 1 : 0,
      readsFederalAgi: (phase !== null && phase.measure === 'federal') || row.standardDeductionPhase.measure === 'federal' || row.standardDeductionPhase.kind === 'limit' || row.additions.some((a) => a.kind === 'agiExcess') || row.exemptionPhaseOut.kind === 'share' || row.credits.some((c) => c.kind === 'seniorCredit') || !!row.retirementExclusion.phaseOut,
      localRate: row.localTax === 'notModeled' ? 0 : row.localTax.rate,
      ssRule: typeof ss === 'object' ? ss : null,
      retirement: compileRetirement(row.retirementExclusion),
      inhKind: INH_CODE[ik],
      inhCap: ik === 'decedent' ? row.inherited.cap : 0,
      needsSsSplit: row.retirementExclusion.kind === 'perPerson' && row.retirementExclusion.reducedBy === 'socialSecuritySubtracted',
      // Whether the row reads the per-person inputs of the sources (pension, traditional draw, Social Security by partner).
      needsPerPerson: !!row.base.taxedContributions || spouses !== null || row.retirementExclusion.kind === 'perPerson' || row.seniorExemption.lessSocialSecurity === true || (typeof ss === 'object' && ss.kind === 'ageAgiTiered'),
      exemptionPhaseOut: row.exemptionPhaseOut.kind === 'stepDown' ? row.exemptionPhaseOut : null,
      exemptionLinear: row.exemptionPhaseOut.kind === 'linear' ? row.exemptionPhaseOut : null,
      exemptionShare: row.exemptionPhaseOut.kind === 'share' ? row.exemptionPhaseOut.tables : null,
      exemptionCutoff: row.exemptionPhaseOut.kind === 'cutoff' ? row.exemptionPhaseOut.below : null,
      exemptionFraction: row.exemptionPhaseOut.kind === 'fraction' ? row.exemptionPhaseOut : null,
      exemptionFifths: row.exemptionPhaseOut.kind === 'fifths' ? row.exemptionPhaseOut : null,
      dependentExemption: typeof dep === 'number' ? dep : dep.kind === 'afterFirst' ? dep.amount : 0,
      dependentSkip: typeof dep !== 'number' && dep.kind === 'afterFirst' ? 1 : 0,
      dependentTiers: typeof dep === 'number' || dep.kind === 'afterFirst' ? null : dep.tables,
      seniorExemption: row.seniorExemption.kind === 'perSenior' ? row.seniorExemption : null,
      altSenior: row.seniorExemption.kind === 'alternative' ? row.seniorExemption : null,
      stdPhase: row.standardDeductionPhase.kind === 'stepDown' || row.standardDeductionPhase.kind === 'linear' ? row.standardDeductionPhase : null,
      stdFraction: row.standardDeductionPhase.kind === 'fraction' ? row.standardDeductionPhase : null,
      stdFifths: row.standardDeductionPhase.kind === 'fifths' ? row.standardDeductionPhase : null,
      stdLimit: row.standardDeductionPhase.kind === 'limit' ? row.standardDeductionPhase : null,
      conformStd: conform.standardDeduction,
      conformAge: conform.ageAdditional,
      conformSenior: conform.seniorDeduction,
      credits: row.credits,
      cols,
      // Scheduled variants (see `schedule`); the base compiled row has none, and its div says nothing moves.
      variants: null,
      fromYear: 0,
      baseYears: NO_BASE_YEARS,
    };
  }
  // A per-person exclusion is flattened once (ages and caps in plain arrays, absent buckets as an age nobody reaches).
  function compileRetirement(ex) {
    if (ex.kind !== 'perPerson') return ex;
    return {
      kind: 'perPerson',
      pensionFrom: ex.applies.pension ? ex.pensionMinAge : Infinity,
      tradFrom: ex.applies.traditional ? ex.traditionalMinAge : Infinity,
      // Employer-plan (401(k)) money drawn after retirement is exempt at any age (Pennsylvania); see sources.retirement401kA/B.
      employerPlan: ex.applies.employerPlanAfterRetirement === true,
      tradCap: ex.traditionalCap === undefined ? Infinity : ex.traditionalCap,
      investment: ex.applies.investment === true,
      investFrom: ex.investmentMinAge === undefined ? 0 : ex.investmentMinAge,
      // The age from which employer-plan (401(k)) money qualifies while IRA money waits for `traditionalMinAge` (Maine: 55).
      planFrom: ex.employerPlanMinAge === undefined ? Infinity : ex.employerPlanMinAge,
      // One limit for the whole return: 1 the column's cap (Michigan), 2 the sum of the filers' caps (Wisconsin), 0 one each.
      shared: ex.sharedCap === 'return' ? 1 : ex.sharedCap === 'sum' ? 2 : 0,
      // From the minimum age only employer-plan (401(k)) money qualifies, never an IRA (Rhode Island, PUB 2026-01); same 401(k) share.
      employerPlanOnly: ex.applies.employerPlanOnly === true,
      // A Roth conversion is excluded at any age (Pennsylvania, PA-40 instructions: Roth IRA Rollover); see sources.convA/B.
      conversionExempt: ex.applies.conversionExempt === true,
      // A Roth conversion never takes the exclusion, at any age and from any account (Maine); see sources.convA/B, conv401kA/B.
      conversionTaxed: ex.applies.conversionTaxed === true,
      tierAges: ex.tiers.map((t) => t[0]),
      tierCaps: ex.tiers.map((t) => (t[1] === null ? Infinity : t[1])), // a number or { single, mfj, hoh }
      reducedBy: ex.reducedBy === 'benefitsReceived' ? 1 : ex.reducedBy === 'socialSecuritySubtracted' ? 2 : 0,
      share: ex.share,
      // The exclusion shrinks with the federal AGI, after the caps (Maine).
      phaseOut: ex.phaseOut || null,
      // The share is of the whole pension and withdrawal income, in place of the cap (New Jersey, form NJ-1040 line 28a), and
      // the cap or share left over covers other income while pay is at most `unusedMaxPay` (line 28b, Worksheet D).
      shareOfWhole: ex.shareOf === 'whole',
      unusedMaxPay: ex.unused ? ex.unused.maxPay : -1,
    };
  }
  // Amount of pension and traditional-withdrawal income a state leaves out. Kinds read each filer's own pension and traditional
  // income: 'agiPhasedShare' (all of it times a share that falls with the AGI, from a step table) and 'perPerson':
  //   pensionMinAge / traditionalMinAge  the filer's age from which each bucket counts
  //   applies { pension, traditional }   which buckets the state lets in at all
  //   tiers [[minAge, cap|null], ...]    the cap is the highest tier the filer has reached (null: no
  //                                      limit); a filer under the first tier gets nothing
  //   reducedBy                          'none' | 'socialSecuritySubtracted' (the filer's own Social
  //                                      Security subtraction uses up the same cap: CO) |
  //                                      'benefitsReceived' (all the filer's benefits, taxable or not: ME)
  //   share                              null, or { inclusive, tables }: the total times a step-table
  //                                      value of the AGI (NJ-style, or ME's phase-out)
  //   shareOf: 'whole' (optional)        under 1 the share replaces the cap: that share of all the pension and
  //                                      withdrawal income of the filers old enough (NJ, GIT-1 & 2)
  //   unused: { maxPay } (optional)      what is left of the cap (or, under 1, of the share of the whole `agi`) covers the
  //                                      other income of the filers old enough, while pay and profit are at most maxPay (NJ)
  //   applies.investment (optional)      interest, dividends and gains count as well, half to each filer (GA, DE)
  //   investmentMinAge (optional)        the filer's age from which their half of it counts (DE: 60)
  //   traditionalCap (optional)          the traditional bucket's own limit per filer (AL)
  //   employerPlanMinAge (optional)      401(k) money counts from this age, before IRA money does (ME)
  //   phaseOut (optional)                { start by column, width }: the exclusion loses the share (federal AGI - start) / width,
  //                                      after the caps; the start rises with the retirement family, the width is fixed (ME)
  //   applies.conversionTaxed (optional) a Roth conversion is no pension income: it never takes the exclusion (ME)
  //   sharedCap (optional)               'return': the cap is the return's, both filers share it (MI) | 'sum': the
  //                                      filers' caps are added and shared (WI)
  // ssSplit is [A, B]: each filer's Social Security subtraction (the household's, in proportion to the
  // taxable benefits), or null.
  function stateRetirementExclusion(ex, sources, factor, colKey, agi, ssSplit, inhKind = INH_ORDINARY, fedAgi = 0) {
    if (ex.kind === 'none') return 0;
    const ages = sources.ages || [];
    if (ex.kind === 'perPerson') {
      let total = 0,
        sharedCap = 0;
      EXCLUDED[0] = 0;
      EXCLUDED[1] = 0;
      for (let i = 0; i < 2; i++) {
        const age = ages[i];
        if (age === null || age === undefined) continue;
        let cap = -1;
        for (let t = 0; t < ex.tierAges.length; t++)
          if (age >= ex.tierAges[t]) cap = (typeof ex.tierCaps[t] === 'number' ? ex.tierCaps[t] : ex.tierCaps[t][colKey]) * factor;
        // E1e: the inherited draw of this filer (heir kinds only); every read is behind sources.inherited > 0.
        const inhI = (inhKind === INH_HEIR || inhKind === INH_HEIR_ANY) && sources.inherited > 0 ? Math.max(0, (i === 0 ? sources.inheritedA : sources.inheritedB) || 0) : 0;
        // One limit for the return, not one per filer: the sum of the filers' limits (Wisconsin), or the column's (Michigan).
        if (ex.shared !== 0 && cap > 0) sharedCap = ex.shared === 1 ? cap : sharedCap + cap;
        if (cap < 0) {
          // Colorado under 55: only the inherited amount (a death benefit) is excluded, up to the first tier's cap.
          if (inhKind === INH_HEIR_ANY && inhI > 0) total += EXCLUDED[i] = Math.min(inhI, (typeof ex.tierCaps[0] === 'number' ? ex.tierCaps[0] : ex.tierCaps[0][colKey]) * factor);
          continue;
        }
        const pension = age >= ex.pensionFrom ? Math.max(0, (i === 0 ? sources.pensionA : sources.pensionB) || 0) : 0,
          // Without the year's conversion where the state gives it no exclusion (Maine), and so its 401(k) part below.
          conv = ex.conversionTaxed ? (i === 0 ? sources.convA : sources.convB) || 0 : 0,
          conv401k = conv > 0 ? (i === 0 ? sources.conv401kA : sources.conv401kB) || 0 : 0,
          retirement = Math.max(0, ((i === 0 ? sources.retirementA : sources.retirementB) || 0) - conv),
          traditional = age >= ex.tradFrom
            ? ex.employerPlanOnly ? Math.min(retirement, Math.max(0, (i === 0 ? sources.retirement401kA : sources.retirement401kB) || 0)) : retirement
            : age >= ex.planFrom
              ? Math.min(retirement, Math.max(0, ((i === 0 ? sources.retirement401kA : sources.retirement401kB) || 0) - conv401k))
            : ex.employerPlan || ex.conversionExempt
              ? Math.min(retirement, ex.conversionExempt
                ? Math.max(0, ((i === 0 ? sources.convA : sources.convB) || 0) + (ex.employerPlan ? ((i === 0 ? sources.retirement401kA : sources.retirement401kB) || 0) - ((i === 0 ? sources.conv401kA : sources.conv401kB) || 0) : 0))
                // (a row with the employer-plan rule and neither conversion rule would count a 401(k) conversion here: none today)
                : Math.max(0, (i === 0 ? sources.retirement401kA : sources.retirement401kB) || 0))
              : 0;
        let traditionalAll = inhI > 0 && (inhKind === INH_HEIR_ANY || age >= ex.tradFrom) ? traditional + inhI : traditional;
        // Withdrawals under a cap of their own, beside an uncapped pension (Alabama).
        if (traditionalAll > ex.tradCap) traditionalAll = ex.tradCap;
        // Investment income counts too, half to each filer of a joint return (Georgia; Delaware from 60).
        if (ex.investment && age >= ex.investFrom) traditionalAll += Math.max(0, sources.gains + (sources.interest || 0)) / (ages.length > 1 && ages[0] !== null && ages[1] !== null && ages[1] !== undefined ? 2 : 1);
        let room = ex.shared !== 0 ? Infinity : cap;
        if (ex.reducedBy === 1) room = Math.max(0, cap - ((i === 0 ? sources.ssBenefitsA : sources.ssBenefitsB) || 0));
        else if (ex.reducedBy === 2) room = Math.max(0, cap - (ssSplit ? ssSplit[i] : 0));
        total += EXCLUDED[i] = Math.min(pension + traditionalAll, room);
      }
      if (ex.shareOfWhole) {
        const share = stateStepValue(ex.share.tables[colKey], agi, ex.share.inclusive, factor);
        if (share === 0) return 0;
        const excluded = share === 1 ? Math.min(total, sharedCap) : share * total;
        // Pay and business profit: `notPay` is what else `wages` holds beside the interest (streams and HSA dividends), less the
        // health insurance deduction taken out of the profit there.
        if (!(sources.wages - (sources.interest || 0) - (sources.notPay || 0) <= ex.unusedMaxPay)) return excluded;
        const oldA = ages[0] >= ex.pensionFrom,
          joint = ages.length > 1 && ages[1] !== null && ages[1] !== undefined,
          oldB = joint && ages[1] >= ex.pensionFrom;
        if (!oldA && !oldB) return excluded;
        // Both old enough (or one person): all the return's other income; else only that spouse's own, half of the investments.
        const all = joint && !(oldA && oldB) ? total + ((oldA ? sources.wagesA : sources.wagesB) || 0) + (sources.gains + (sources.interest || 0)) / 2 : agi,
          left = (share === 1 ? sharedCap : share * agi) - excluded;
        return excluded + Math.max(0, Math.min(left, all - excluded));
      }
      if (ex.shared !== 0) total = Math.min(total, sharedCap);
      if (ex.phaseOut !== null) {
        const left = phaseLeft(fedAgi, ex.phaseOut.start[colKey] * factor, ex.phaseOut.width);
        EXCLUDED[0] *= left;
        EXCLUDED[1] *= left;
        total *= left;
      }
      return ex.share ? total * stateStepValue(ex.share.tables[colKey], agi, ex.share.inclusive, factor) : total;
    }
    let retirement = Math.max(0, sources.pension + sources.retirement);
    if (inhKind === INH_HEIR && sources.inherited > 0) retirement += sources.inherited; // E1e: Connecticut's inherited IRA draw
    if (ex.kind === 'agiPhasedShare')
      return retirement * stateStepValue(ex.tables[colKey], agi, ex.inclusive, factor);
    return 0;
  }
  // What a state lets the filer deduct for the federal income tax paid: the tax, up to the cap for the column
  // (an amount, scaled with the deduction family), the cap itself scaled by an AGI step table where the state phases it out.
  function stateFederalTaxAllowance(l, colKey, agi, federalTax, fSd, fCt) {
    if (!(federalTax > 0)) return 0;
    let cap = l.cap === null ? Infinity : l.cap[colKey] * fSd;
    if (l.phase) {
      const share = stateStepValue(l.phase.tables[colKey], agi, false, fCt);
      // basis 'cap': the cap shrinks with income (Oregon); basis 'tax': only a share of the tax counts (Missouri).
      if (l.phase.basis === 'tax') return Math.min(federalTax * share, cap);
      cap *= share;
    }
    return Math.min(federalTax, cap);
  }
  // The share of a deduction left when it falls in a straight line over `width` dollars of income from `start`. Only the start
  // rises with prices (Maine, 36 M.R.S. 5403: the numerators are adjusted, the denominators are not).
  function phaseLeft(income, start, width) {
    return income > start ? Math.max(0, 1 - (income - start) / width) : 1;
  }
  // The share left when a fifth goes for each `width`, or part of one, over `start` (Rhode Island's worksheets): none past four.
  function fifthsLeft(income, start, width) {
    return income > start ? Math.max(0, 5 - Math.ceil((income - start) / width)) / 5 : 1;
  }
  // A standard deduction that steps down or phases out with the state AGI (`standardDeductionPhase`):
  // 'stepDown' loses `step` per `width` of AGI over `start` down to `floor`; 'linear' falls from the
  // full amount at `start` to `floor` at `end`. The amounts index with the deduction family, the AGI
  // bounds with the credit-threshold family. `agi` is the income the row's `measure` names.
  function statePhasedDeduction(p, colKey, amount, agi, fSd, fCt) {
    const c = p.columns[colKey],
      over = agi - c.start * fCt;
    if (!(over > 0)) return amount;
    const floor = c.floor * fSd;
    if (p.kind === 'stepDown') return Math.max(floor, amount - c.step * fSd * Math.ceil(over / (c.width * fCt)));
    return amount - (amount - floor) * Math.min(1, over / ((c.end - c.start) * fCt));
  }
  // New York's tax benefit recapture. Above `agiStart` of NY AGI the benefit of the lower
  // brackets is taken back, phased in over `phaseWidth` of AGI, until the whole taxable income
  // is taxed at the rate of its own top band; `tiers` lists [taxable band start, that band's
  // rate] (the first band covers everything below the second). The state's worksheets state the
  // same thing with constants: for taxable income in band k over band start s, rate r and the
  // previous band's rate q, tax = T(income) + (q*s - T(s)) + (r - q)*s * ratio, ratio the AGI
  // over s as a share of phaseWidth (the first band: T + (r*income - T) * ratio, ratio from
  // agiStart). Above `flatAbove` of AGI everything is taxed at `flatRate`.
  function stateBenefitRecapture(a, colKey, col, agi, income, tax, factor) {
    if (agi <= a.agiStart * factor) return tax;
    if (agi > a.flatAbove * factor) return income * a.flatRate;
    const tiers = a.tiers[colKey],
      width = a.phaseWidth * factor,
      ratioOf = (excess) => Math.round(Math.min(1, Math.max(0, excess) / width) * 10000) / 10000;
    let k = 0;
    for (let i = 1; i < tiers.length; i++) if (income > tiers[i][0] * factor) k = i;
    const rate = tiers[k][1];
    if (k === 0) return tax + (rate * income - tax) * ratioOf(agi - a.agiStart * factor);
    const s = tiers[k][0] * factor,
      prevRate = tiers[k - 1][1],
      base = prevRate * s - graduatedTax(s, col.starts, col.rates, factor);
    return tax + base + (rate - prevRate) * s * ratioOf(agi - s);
  }
  // Tax on `income` from graduated brackets; bracket i runs from starts[i] to starts[i + 1]
  // (the last is open-ended), scaled by the index factor.
  function graduatedTax(income, starts, rates, factor) {
    let tax = 0,
      prev = 0;
    const n = starts.length;
    for (let i = 0; i < n; i++) {
      const cap = i === n - 1 ? Infinity : starts[i + 1] * factor;
      tax += Math.min(Math.max(0, income - prev), cap - prev) * rates[i];
      prev = cap;
      if (income <= cap) break;
    }
    return tax;
  }
  // One credit's amount. `c` is the evaluator context: { agi (state AGI after the state's
  // own subtractions), fedAgi (before them), income (the base after deductions), tax (before
  // credits), left (the tax after the nonrefundable credits listed before this one), sources, factor }. Kinds:
  //   'exemptionCredits'   personal (by column) + a senior amount per filer at or over `senior.age`
  //                        + `dependent` per qualifying child, each credit reduced by
  //                        `phaseOut.reduction` per `phaseOut.width` of federal AGI over `phaseOut.start`
  //   'renterCredit'       a flat amount by column for a renter whose state AGI is at or under a limit
  //   'childCredit'        per qualifying child by age (`tiers`: [maxAge, amount], first match), the total
  //                        reduced by `phaseOut.per` per `phaseOut.width` of federal AGI over `phaseOut.start`
  //                        (or `phaseOut.rate` per dollar; `measure`, `maxChildren`, `fixed`: see the case)
  //   'propertyTaxCredit'  min(property tax paid, max), cut by `stepPct` per `stepWidth` of state AGI
  //                        over a limit by column
  //   'taxForgiveness'     a share of the tax: all of it while the base is at or under a limit (by column
  //                        plus `perDependent` per qualifying child), then cut by `stepPct` per `stepWidth`
  //   'agiStepFraction'    a fraction of the tax from a step table of the state AGI
  function stateCreditAmount(cr, colKey, c) {
    // Three index factors: personal-exemption-type amounts (fEx), other credit amounts (fCa) and the
    // income thresholds, limits and step widths (fCt).
    const fEx = c.fEx,
      fCa = c.fCa,
      fCt = c.fCt,
      sources = c.sources,
      deps = sources.dependents || NO_DEPENDENTS;
    switch (cr.kind) {
      case 'exemptionCredits': {
        const seniors = countAtLeast(sources.ages || [], cr.senior.age),
          kids = countQualifyingChildren(deps),
          count = cr.personalCount[colKey] + seniors + kids,
          gross = (cr.personal[colKey] + seniors * cr.senior.amount + kids * cr.dependent) * fEx,
          over = c.fedAgi - cr.phaseOut.start[colKey] * fCt;
        if (!(over > 0)) return gross;
        const steps = Math.ceil(over / (cr.phaseOut.width * fCt));
        // `separateFloors`: the personal and senior credits and the dependent credits are each cut and floored at zero on their
        // own (California, 2025 Form 540 AGI Limitation Worksheet, lines i and m), so a cut the personal credits cannot absorb
        // does not come off the dependent credits.
        if (cr.phaseOut.separateFloors === true) {
          const cut = cr.phaseOut.reduction * fEx * steps,
            own = (cr.personal[colKey] + seniors * cr.senior.amount) * fEx;
          return Math.max(0, own - (cr.personalCount[colKey] + seniors) * cut) + Math.max(0, kids * cr.dependent * fEx - kids * cut);
        }
        return Math.max(0, gross - count * cr.phaseOut.reduction * fEx * steps);
      }
      case 'renterCredit':
        return sources.rent > 0 && c.agi <= cr.agiLimit[colKey] * fCt ? cr.amount[colKey] * fCa : 0;
      case 'childCredit': {
        // The phase-out comes off the household's total, not off each child's amount. A status can have its own
        // threshold (a qualifying surviving spouse reads the joint column elsewhere but not here). Options (7O O4):
        // `phaseOut.measure` ('stateAgi' or 'income'; default the federal AGI), `phaseOut.rate` (a straight line, credit
        // dollars lost per dollar over the start, a percentage that never indexes; else `per` per `width`; `phaseOut.share` { width, round }: a
        // percentage of the whole credit, Oregon; `phaseOut.perChild`: the cut comes off each child, Vermont), `maxChildren` (a cap on
        // the children counted) and `fixed` (the statute does not index this credit, whatever the row's flags say).
        const ca = cr.fixed === true ? 1 : fCa,
          ct = cr.fixed === true ? 1 : fCt,
          po = cr.phaseOut,
          measure = po.measure === 'stateAgi' ? c.agi : po.measure === 'income' ? c.income : c.fedAgi,
          start = po.start[c.filing] !== undefined ? po.start[c.filing] : po.start[colKey],
          over = measure - start * ct,
          cut = po.share !== undefined ? 0 : over > 0 ? (po.rate !== undefined ? po.rate * over : Math.ceil(over / ((typeof po.width === 'number' ? po.width : po.width[colKey]) * ct)) * po.per * ca) : 0;
        let total = 0,
          counted = 0;
        for (let i = 0; i < deps.length; i++) {
          if (!deps[i].qualifyingChild) continue;
          for (let t = 0; t < cr.tiers.length; t++)
            if (deps[i].age <= cr.tiers[t][0]) {
              if (cr.maxChildren === undefined || counted < cr.maxChildren) total += po.perChild === true ? Math.max(0, cr.tiers[t][1] * ca - cut) : cr.tiers[t][1] * ca;
              counted++;
              break;
            }
        }
        if (po.share !== undefined) {
          // A percentage of the whole credit (Oregon, ORS 315.273(4)): the income over the start divided by a fixed width
          // (a divisor, not a dollar amount, so it is not indexed), rounded as the state's worksheet does, applied to the
          // capped total.
          const raw = over > 0 ? over / po.share.width : 0,
            f = po.share.round === undefined ? 0 : Math.pow(10, po.share.round);
          return total * (1 - Math.min(1, f ? Math.round(raw * f) / f : raw));
        }
        return po.perChild === true ? total : Math.max(0, total - cut);
      }
      case 'propertyTaxCredit': {
        const over = c.agi - cr.limit[colKey] * fCt,
          share = over > 0 ? Math.max(0, 1 - cr.stepPct * Math.ceil(over / (cr.stepWidth * fCt))) : 1;
        return Math.min(sources.propertyTax || 0, cr.max * fCa) * share;
      }
      case 'taxForgiveness': {
        const limit = (cr.limit[colKey] + countQualifyingChildren(deps) * cr.perDependent) * fCt,
          over = c.income - limit,
          share = over > 0 ? Math.max(0, 1 - cr.stepPct * Math.ceil(over / (cr.stepWidth * fCt))) : 1;
        return c.tax * share;
      }
      case 'agiStepFraction':
        return c.tax * stateStepValue(cr.tables[colKey], c.agi, false, fCt);
      case 'incomeTestedCredit': {
        // A flat amount per filing column, plus a senior amount per filer at or over `perSenior.age` and an amount per
        // qualifying child; none above the AGI `limit` (or cut by `taper.pct` per `taper.width` of AGI over it, or by `taper.rate` dollars per dollar).
        let gross = cr.amount[colKey];
        if (cr.perSenior) {
          // `perReturn`: one amount when any filer is old enough (Ohio's $50 senior citizen credit, R.C. 5747.055(F)).
          const seniors = countAtLeast(sources.ages || [], cr.perSenior.age);
          gross += (cr.perSenior.perReturn === true ? (seniors > 0 ? 1 : 0) : seniors) * cr.perSenior.amount;
        }
        if (cr.perDependent) gross += countQualifyingChildren(deps) * cr.perDependent;
        gross *= fCa;
        if (cr.limit === null) return gross;
        const over = c.agi - cr.limit[colKey] * fCt;
        if (!(over > 0)) return gross;
        if (cr.taper === null) return 0;
        // A straight line (`rate` of the credit lost per dollar of AGI over the limit, in dollars) or steps (`pct` of it per `width`).
        if (cr.taper.rate !== undefined) return Math.max(0, gross - cr.taper.rate * over);
        return gross * Math.max(0, 1 - cr.taper.pct * Math.ceil(over / (cr.taper.width * fCt)));
      }
      case 'childStepCredit': {
        // An amount per qualifying child from a step table of the federal AGI (New Mexico's Child Income Tax Credit).
        // Options: `maxAge` (only children up to that age count: New Jersey's under six) and `measure` ('income': the state
        // taxable income, not the federal AGI).
        let kids = 0;
        if (cr.maxAge === undefined) kids = countQualifyingChildren(deps);
        else for (let i = 0; i < deps.length; i++) if (deps[i].qualifyingChild && deps[i].age <= cr.maxAge) kids++;
        return kids ? kids * stateStepValue(cr.tables[colKey], cr.measure === 'income' ? c.income : c.fedAgi, false, fCt) * fCa : 0;
      }
      case 'propertyTaxShareCredit':
        // A share of the property tax paid (Illinois: 5%), lost above an AGI limit by column.
        return c.agi <= cr.agiLimit[colKey] * fCt ? Math.max(0, sources.propertyTax || 0) * cr.rate : 0;
      case 'taxShareCredit': {
        // A share of the tax left after the nonrefundable credits listed before it, up to a maximum, by column (Ohio's joint filing
        // credit: a share of Schedule of Credits line 11). The share is a number, or a step table of the base after exemptions (Ohio:
        // 20% / 15% / 10% / 5% by MAGI less exemptions, IT 1040 line 12).
        // `agiBelow`: none once the state AGI reaches it (Ohio from 2026: modified AGI under $500,000, R.C. 5747.05(E)(2)).
        if (cr.agiBelow !== undefined && c.agi >= cr.agiBelow[colKey] * fCt) return 0;
        const sh = cr.share[colKey];
        return Math.min(cr.max[colKey] * fCa, (typeof sh === 'number' ? sh : stateStepValue(sh, c.income, false, fCt)) * Math.max(0, c.left));
      }
      case 'seniorCredit': {
        // An amount by the number of filers at or over `age` (Maryland: `one` or `two` by column), none over the `limit` of federal AGI.
        const seniors = countAtLeast(sources.ages || [], cr.age);
        return seniors > 0 && c.trueFedAgi <= cr.limit[colKey] * fCt ? (seniors > 1 ? cr.two : cr.one)[colKey] * fCa : 0;
      }
      case 'ssCredit':
        // A credit of `rate` on the taxable Social Security benefits, reduced by `phase.rate` per dollar of AGI over `phase.start`.
        return Math.max(0, cr.rate * Math.max(0, sources.taxableSS) - (cr.phase ? cr.phase.rate * Math.max(0, c.agi - cr.phase.start[colKey] * (cr.fixed ? 1 : fCt)) : 0));
      default:
        return 0;
    }
  }
  // The federal modified AGI the senior deduction's phase-out reads (IRC 151(f)): the federal AGI, with all of the gains and the
  // taxable Social Security, even where the state leaves some of them out of its own start.
  function federalMagi(start, sources, rule, includedGains) {
    let m = start + Math.max(0, sources.gains) - includedGains;
    if (rule.ss === SS_EXEMPT) m += Math.max(0, sources.taxableSS);
    if (!rule.ordinary) m += Math.max(0, sources.wages + sources.pension + sources.retirement) + (sources.inherited > 0 ? sources.inherited : 0);
    return m;
  }
  function countAtLeast(ages, minAge) {
    let n = 0;
    for (let i = 0; i < ages.length; i++) if (ages[i] >= minAge) n++;
    return n;
  }
  function countQualifyingChildren(dependents) {
    let n = 0;
    for (let i = 0; i < dependents.length; i++) if (dependents[i].qualifyingChild) n++;
    return n;
  }
  // The value of a step table at `x`: the last row whose lower bound (scaled by the index
  // factor) is below x (at or below it if `inclusive`); the first row's value under all of them.
  function stateStepValue(rows, x, inclusive, factor) {
    let value = rows[0][1];
    for (let i = 1; i < rows.length; i++) {
      const from = rows[i][0] * factor;
      if (inclusive ? x >= from : x > from) value = rows[i][1];
      else break;
    }
    return value;
  }
  // The state-tax inputs of one return. taxFor refills one of these per call instead of allocating a new object (and
  // arrays) for every call: stateIncomeTax reads it and keeps nothing, and the two returns of the two-filer branch
  // use two objects because both are built before either is evaluated. The per-person fields are only written (and
  // so only valid) when the selected row reads them (rule.needsPerPerson); every row reads the others.
  export function newStateSources(agesCount) {
    return {
      wages: 0, wagesA: 0, wagesB: 0, notPay: 0, pension: 0, retirement: 0, gains: 0, qualifiedDividends: 0, interest: 0, taxableSS: 0, ages: new Array(agesCount).fill(0),
      pensionA: 0, pensionB: 0, retirementA: 0, retirementB: 0, retirement401kA: 0, retirement401kB: 0, convA: 0, convB: 0, conv401kA: 0, conv401kB: 0, federalTax: 0, federalBeforeCredits: 0,
      ssBenefits: 0, ssBenefitsA: 0, ssBenefitsB: 0, taxableSSA: 0, taxableSSB: 0,
      dependents: NO_DEPENDENTS, propertyTax: 0, rent: 0,
      // E1e: an inherited traditional draw by partner (slot A of its own sources for a second return) and the New York decedent room.
      inherited: 0, inheritedA: 0, inheritedB: 0, inheritedExclA: 0, inheritedExclB: 0,
    };
  }
  // load-time: builds the four scratch source objects with newStateSources, a function declared in this file that reads NO_DEPENDENTS from a module outside any cycle
  export const SOURCES_JOINT = newStateSources(2),
    SOURCES_SINGLE = newStateSources(1),
    SOURCES_A = newStateSources(1),
    SOURCES_B = newStateSources(1);
