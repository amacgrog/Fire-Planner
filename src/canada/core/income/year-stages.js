// Canada per-year stages: CPP/OAS, housing, contributions, health cost, tax profile

import { homeInYear } from '../../../shared/core/income/home-moves.js';
import { isWidowed, oasShort } from './cpp-oas.js';
import { PROVINCE_RULES } from '../tax/province-rules.js';
import { countKids } from '../benefits/benefits.js';
import { benefitRules } from '../benefits/benefit-rules.js';
import { dependentsInYear } from '../../../shared/core/inputs/lists.js';
import { medicalGrowth } from '../../../shared/core/projection/year-factors.js';
import { ROOM_OUT, rrspForPartner, tfsaForPartner } from '../accounts/partner-accounts.js';
import { quebecKeeps, solvePensionSplit, payrollItems } from '../tax/tax.js';
import { figures } from '../tax/year-tables.js';
import { pct } from '../../../shared/core/format/numbers.js';
import { planStartMonthOf } from '../../../shared/core/income/year-share.js';

  // Home buyers' amounts for a first-time buyer in the purchase year (7N N10): the federal 10,000 and the province's own
  // (Saskatchewan 15,000 from 2025, Quebec 10,000 = the 1,400 maximum at its 14% rate), each a non-refundable credit base.
  // Statutory flat amounts, not indexed. One claim on the higher-income partner's return.
  const HOME_BUYERS_AMOUNT = 10000;
  export function homeBuyerAmounts(code) {
    const rule = PROVINCE_RULES[code];
    return [HOME_BUYERS_AMOUNT, rule && rule.homeBuyer ? rule.homeBuyer.amount : 0];
  }
  // The tax profile handed to taxFor() for the year, and each partner's income. Canada taxes spouses as two individuals, so
  // `totalA`/`totalB` are each partner's own income (zero if deceased), and with
  // pension income splitting enabled up to half of eligible pension/RRIF income
  // moves between them to minimize combined tax (`splitA`/`splitB` after the
  // transfer). A deceased Partner A remaps the survivor into the A slot, because
  // taxFor()'s single-person branch reads only the A fields.
  export function buildTaxProfile(ctx, {
    wageA,
    wageB,
    rrspContribA,
    rrspContribB,
    fhsaContribA,
    fhsaContribB,
    healthPremiumA,
    healthPremiumB,
    pensionA,
    pensionB,
    rrifA,
    rrifB,
    extraIncome,
    cppA,
    cppB,
    oasGrossA,
    oasGrossB,
    age,
    ageB,
    year,
    singlePerson,
    isSurvivorPeriod,
    deceasedIsA,
    deceasedIsB,
    inv,
    rentPaid,
    propertyTaxPaid,
    homeBuyer = false,
    medical = 0,
    preWageA = 0,
    preWageB = 0,
    preOtherA = 0,
    preOtherB = 0,
    selfA = 0,
    selfB = 0,
    amtCarryA = 0,
    amtCarryB = 0,
    amtCarryQA = 0,
    amtCarryQB = 0,
    homeAssessed = 0,
    gainHalfA = 0,
    gainHalfB = 0,
  }) {
    // preWageA/B and preOtherA/B are income beside the main pay: a wage stream's or lump's pay and other income (streams, lumps,
    // EI benefits, the taxable half of a gain), and (Months PR 1, a stub year 0) what a partner earned before the plan start month: employment income on the wage side (payroll items and the earned income see it), other income on the slot.
    // A deceased Partner A's remap carries B's with the rest of B's slot.
    // Payroll items per earner (7N N4): the enhanced CPP/QPP contribution is deducted from income, the base contribution,
    // EI and QPIP premiums and the employment amount become credit bases carried on the profile.
    const payA = { ...payrollItems(ctx, Math.max(0, wageA + preWageA - healthPremiumA), year, age, selfA) },
      payB = { ...payrollItems(ctx, Math.max(0, wageB + preWageB - healthPremiumB), year, ageB, selfB) };
    const earnedA = Math.max(0, wageA + preWageA + selfA - rrspContribA - fhsaContribA - healthPremiumA),
      earnedB = Math.max(0, wageB + preWageB + selfB - rrspContribB - fhsaContribB - healthPremiumB);
    // For the benefits: the pay before those contributions, the CPP / QPP and EI taken from it, and what a partial OAS falls short of a full one.
    const workA = Math.max(0, wageA + preWageA + selfA - healthPremiumA),
      workB = Math.max(0, wageB + preWageB + selfB - healthPremiumB),
      cppEiA = payA.gisLeft + payA.deduction,
      cppEiB = payB.gisLeft + payB.deduction,
      oasFull = benefitRules(ctx).oas.recommendedMonthly,
      oasShortA = oasGrossA > 0 ? oasShort(ctx.inputs, 'A', oasFull) : 0,
      oasShortB = oasGrossB > 0 ? oasShort(ctx.inputs, 'B', oasFull) : 0;
    const otherA =
        earnedA +
        pensionA +
        rrifA +
        extraIncome +
        preOtherA -
        payA.deduction,
      otherB =
        earnedB +
        pensionB +
        rrifB +
        preOtherB -
        payB.deduction;
    // Pension income splitting: up to 50% of eligible pension/RRIF income
    // may be reallocated between spouses to minimize combined federal +
    // provincial tax. CPP, OAS, and wages are not eligible.
    // It naturally disables once the household is effectively single
    // (either ctx.inputs.singlePerson, or one partner has died).
    const effectiveSingle = singlePerson || isSurvivorPeriod;
    const invToB = isSurvivorPeriod && deceasedIsA,
      shareA = effectiveSingle ? (invToB ? 0 : 1) : 0.5,
      shareB = effectiveSingle ? (invToB ? 1 : 0) : 0.5;
    // Income belongs to whoever is alive: a deceased partner's slot is zero,
    // and when Partner A is the one who died the survivor's own income
    // (wages/pension/RRIF, CPP, OAS) is Partner B's, plus the household's
    // extra-income streams, which live in Partner A's `otherA`. (Before this
    // was fixed, B's income was zeroed whenever effectiveSingle was true, so
    // a surviving Partner B owed almost no tax.)
    const aliveA = !(isSurvivorPeriod && deceasedIsA),
      aliveB = !singlePerson && !(isSurvivorPeriod && deceasedIsB);
    const totalA = aliveA ? otherA + cppA + oasGrossA + (inv.ordinary + inv.eligGrossed) * shareA : 0,
      totalB = aliveB
        ? otherB + (invToB ? extraIncome : 0) + cppB + oasGrossB + (inv.ordinary + inv.eligGrossed) * shareB
        : 0;
    // The home buyers' amount (a first-time buyer in the purchase year) goes on the higher-income partner's return.
    const hb = homeBuyer ? homeBuyerAmounts(ctx.inputs.province) : [0, 0],
      hbToB = !effectiveSingle && totalB > totalA;
    const splitPay = {
      fedA: payA.fedCredit + (hbToB ? 0 : hb[0]),
      provA: payA.provCredit + (hbToB ? 0 : hb[1]),
      dedA: payA.provDeduction,
      fedB: payB.fedCredit + (hbToB ? hb[0] : 0),
      provB: payB.provCredit + (hbToB ? hb[1] : 0),
      dedB: payB.provDeduction,
      med: medical,
      rk: countKids(dependentsInYear(ctx.inputs, ctx.taxYear + year), 0, 18),
    };
    const dtcA = inv.eligGrossed * shareA,
      dtcB = inv.eligGrossed * shareB;
    const eligibleA = pensionA + (age >= 65 ? rrifA : 0),
      eligibleBOwn = pensionB + (ageB >= 65 ? rrifB : 0),
      eligibleB = effectiveSingle ? 0 : eligibleBOwn;
    const splitOn = ctx.inputs.pensionSplitEnabled && !effectiveSingle,
      kids17 = splitOn ? countKids(dependentsInYear(ctx.inputs, ctx.taxYear + year), 0, 17) : 0;
    const splitTransfer =
      splitOn
        ? solvePensionSplit(ctx, totalA, totalB, eligibleA, eligibleB, year, age, ageB, aliveA ? oasGrossA : 0, aliveB ? oasGrossB : 0, kids17, splitPay)
        : 0;
    const splitA = totalA - splitTransfer,
      splitB = totalB + splitTransfer;
    const profile =
      isSurvivorPeriod && deceasedIsA
        ? { otherA: splitB, otherB: 0, dtcA: dtcB, dtcB: 0, penA: eligibleBOwn, penB: 0, ageA: ageB, ageB: null, singlePerson: true, year, oasA: oasGrossB, oasB: 0, earnedA: earnedB, earnedB: 0, workA: workB, workB: 0, cppEiA: cppEiB, cppEiB: 0, cppEiLeftA: payB.gisLeft, cppEiLeftB: 0, oasShortA: oasShortB, oasShortB: 0, survivor: true, dependents: dependentsInYear(ctx.inputs, ctx.taxYear + year), rentPaid, propertyTaxPaid, medical, fedCreditA: payB.fedCredit + hb[0], provCreditA: payB.provCredit + hb[1], provDedA: payB.provDeduction, selfA: selfB, selfB: 0, amtCarryA: amtCarryB, amtCarryB: 0, amtCarryQA: amtCarryQB, amtCarryQB: 0, provShift: 0, homeAssessed, gainHalfA: gainHalfB, gainHalfB: 0, tradShareA: 1, meltA: 0, meltB: 0, hbFed: 0, hbProv: 0 }
        : {
            otherA: splitA,
            otherB: splitB,
            dtcA,
            dtcB,
            penA: eligibleA - splitTransfer,
            penB: eligibleB + splitTransfer,
            ageA: age,
            ageB,
            singlePerson: effectiveSingle,
            year,
            oasA: aliveA ? oasGrossA : 0,
            oasB: aliveB ? oasGrossB : 0,
            earnedA,
            earnedB,
            workA,
            workB,
            cppEiA,
            cppEiB,
            cppEiLeftA: payA.gisLeft,
            cppEiLeftB: payB.gisLeft,
            oasShortA,
            oasShortB,
            survivor: isSurvivorPeriod || isWidowed(ctx.inputs), // the Allowance for the Survivor (benefitsFor)
            dependents: dependentsInYear(ctx.inputs, ctx.taxYear + year),
            rentPaid,
            propertyTaxPaid,
            medical,
            // A couple's home buyers' amount is carried apart: incomeTaxCA puts it on the higher income with the year's draws counted.
            fedCreditA: payA.fedCredit,
            fedCreditB: payB.fedCredit,
            provCreditA: payA.provCredit,
            provCreditB: payB.provCredit,
            provDedA: splitPay.dedA,
            provDedB: splitPay.dedB,
            hbFed: hb[0],
            hbProv: hb[1],
            selfA,
            selfB,
            amtCarryA,
            amtCarryB,
            amtCarryQA,
            amtCarryQB,
            provShift: splitTransfer === 0 ? 0 : quebecKeeps(ctx, splitTransfer, age, ageB),
            homeAssessed,
            gainHalfA, // the untaxed half of the one-time gains in otherA (the minimum tax counts it)
            gainHalfB,
            // The year loop sets these once the RRIF minimums and the meltdown have left their owners' accounts (extraDrawA reads them).
            tradShareA: 0.5,
            attrToA: 0, // (a spousal RRSP's: spousalYearTop)
            attrToB: 0,
            meltA: 0,
            meltB: 0,
            drawnA: 0,
            drawnAll: 0,
            lifDrawnA: 0,
            lifDrawnB: 0,
            lifRoomA: 0,
            lifRoomB: 0,
          };
    // What splitting again with the year's draws needs (../projection/split-after-draws.js).
    const split = splitOn ? { x: splitTransfer, totalA, totalB, eligibleA, eligibleB, age, ageB, year, oasA: profile.oasA, oasB: profile.oasB, kids: kids17, pay: splitPay } : null;
    return { aliveA, aliveB, totalA, totalB, splitA, splitB, profile, split };
  }
  // One partner's yearly health premium once retired, for the projected expense (shared; the US version can follow age): the typed
  // amount, half of it for each of a couple.
  export function retireePremium(ctx, age, yearIndex, singlePerson) {
    return singlePerson ? ctx.inputs.healthcare : ctx.inputs.healthcare / 2;
  }
  // No premium here ends at 65, so a nest egg has none to count once (shared; the US version can).
  export function earlyPremium() {
    return null;
  }
  // Healthcare and long-term-care cost for the year. Provincial coverage is
  // universal at every age, so `healthcare` is the supplemental private
  // insurance once retired (flat; no age-65 change in Canada).
    // A couple is assumed to have coverage available for both partners as
    // long as either one is still working — a retired partner isn't
    // paying for private supplemental insurance solo while their spouse
    // still has a job-based plan they can be added to. So for a couple,
    // this cost doesn't apply until BOTH partners have stopped working.
    // Single-person and survivor cases are unaffected — there's no
    // spouse's plan to fall back on.
  // Months PR 1: `share` (below 1 only in a stub year 0) is the part of the year the plan pays: healthcare and ltc are that share
  // of the year's; healthcareFull and ltcFull are the whole year's (the reserve sizing reads them).
  export function healthcareCost(ctx, { workingA, workingB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB, factor, year, age, ageB, share = 1 }) {
    const bothRetired = !workingA && !workingB;
    const healthcare = singlePerson
      ? (workingA ? 0 : ctx.inputs.healthcare) * factor * medicalGrowth(ctx, year)
      : isSurvivorPeriod
        ? ((deceasedIsA ? workingB : workingA) ? 0 : ctx.inputs.healthcare / 2) * factor * medicalGrowth(ctx, year)
        : (bothRetired ? ctx.inputs.healthcare : 0) * factor * medicalGrowth(ctx, year);
    const ltc = ctx.inputs.ltcEnabled
      ? (age >= ctx.inputs.ltcAgeA && !(isSurvivorPeriod && deceasedIsA) ? ctx.inputs.ltcYearlyA : 0) *
          factor * medicalGrowth(ctx, year) +
        (!singlePerson && ageB >= ctx.inputs.ltcAgeB && !(isSurvivorPeriod && deceasedIsB)
          ? ctx.inputs.ltcYearlyB
          : 0) *
          factor * medicalGrowth(ctx, year)
      : 0;
    if (share !== 1) return { healthcare: healthcare * share, ltc: ltc * share, healthcareFull: healthcare, ltcFull: ltc };
    return { healthcare, ltc, healthcareFull: healthcare, ltcFull: ltc };
  }
  // RRIF minimum withdrawal factors (CRA prescribed factors). An RRSP must be
  // converted to a RRIF by the end of the year the holder turns 71; ages
  // 65-70 use the 1/(90-age) formula for a RRIF opened voluntarily before
  // then, though this planner only applies the minimum starting at 71 to
  // match its simplified single conversion-age assumption.
  export function rrifMinPct(age) {
    if (age < 71) return 0;
    const table = {
      71: 0.0528,
      72: 0.054,
      73: 0.0553,
      74: 0.0567,
      75: 0.0582,
      76: 0.0598,
      77: 0.0617,
      78: 0.0636,
      79: 0.0658,
      80: 0.0682,
      81: 0.0708,
      82: 0.0738,
      83: 0.0771,
      84: 0.0808,
      85: 0.0851,
      86: 0.0899,
      87: 0.0955,
      88: 0.1021,
      89: 0.1099,
      90: 0.1192,
      91: 0.1306,
      92: 0.1449,
      93: 0.1634,
      94: 0.1879,
    };
    return age >= 95 ? 0.2 : table[age] || 0.2;
  }
  // RRSP, TFSA and FHSA contributions for one year, from each partner's modeled
  // wage (zero once retired). The RRSP and TFSA rooms, what they leave unused and the catch-up are partner-accounts.js (`room`, the
  // unused room of each account, is updated in place);
  // the TFSA and FHSA take a percent of wages up to their annual limits (2026
  // values; the RRSP and TFSA limits scaled by limitFactor, the FHSA's fixed $8,000 not: the law does not index it). The FHSA is only open while saving for a
  // future purchase (rentThenBuy, before the buy year) and has a $40,000
  // lifetime cap, so the caller passes what each partner has already put in.
  // Returns RRSP amounts as traditionalContrib and TFSA amounts as rothContrib.
  // Months PR 1: a stub year 0 passes the whole year's wages and multiplies the outputs by its share (the caller).
  export function retirementContributions(ctx, { wageA, wageB, year, limitFactor, futureBuy, fhsaUsedA, fhsaUsedB, room, matchA = 0, matchB = 0, moreEarnedA = 0, moreEarnedB = 0, age = 0, ageB = 0, factor = 1, share = 1 }) {
    const inputs = ctx.inputs,
      T = figures(ctx),
      rrspLimit = T.rrsp * limitFactor,
      tfsaLimit = T.tfsa * limitFactor,
      first = year === 0;
    rrspForPartner({ wage: wageA, match: matchA, moreEarned: moreEarnedA, rate: pct(inputs.rrspPctA), payRate: inputs.rrspModeA === 'pay' ? pct(inputs.rrspPayPctA) : -1, catchUp: inputs.rrspCatchUpA * factor, carried: room.rrspA, entered: first ? inputs.rrspRoomA : 0, limit: rrspLimit, age, share });
    const rrspContribA = ROOM_OUT.contrib;
    room.rrspA = ROOM_OUT.left;
    rrspForPartner({ wage: wageB, match: matchB, moreEarned: moreEarnedB, rate: pct(inputs.rrspPctB), payRate: inputs.rrspModeB === 'pay' ? pct(inputs.rrspPayPctB) : -1, catchUp: inputs.rrspCatchUpB * factor, carried: room.rrspB, entered: first ? inputs.rrspRoomB : 0, limit: rrspLimit, age: ageB, share });
    const rrspContribB = ROOM_OUT.contrib;
    room.rrspB = ROOM_OUT.left;
    tfsaForPartner({ wage: wageA, rate: pct(inputs.tfsaPctA), catchUp: inputs.tfsaCatchUpA * factor, carried: room.tfsaA, entered: first ? inputs.tfsaRoomA : 0, limit: tfsaLimit, share });
    const tfsaContribA = ROOM_OUT.contrib;
    room.tfsaA = ROOM_OUT.left;
    tfsaForPartner({ wage: wageB, rate: pct(inputs.tfsaPctB), catchUp: inputs.tfsaCatchUpB * factor, carried: room.tfsaB, entered: first ? inputs.tfsaRoomB : 0, limit: tfsaLimit, share });
    const tfsaContribB = ROOM_OUT.contrib;
    room.tfsaB = ROOM_OUT.left;
    const traditionalContrib = rrspContribA + rrspContribB,
      rothContrib = tfsaContribA + tfsaContribB;
    const fhsaAnnualCap = T.fhsa,
      fhsaLifetimeCap = 40000;
    const fhsaEligible = ctx.inputs.tenure === 'rentThenBuy' && year < futureBuy.buyYear;
    const fhsaContribA = fhsaEligible
      ? Math.max(
          0,
          Math.min(wageA * pct(ctx.inputs.fhsaPctA), fhsaAnnualCap, fhsaLifetimeCap - fhsaUsedA),
        )
      : 0;
    const fhsaContribB = fhsaEligible
      ? Math.max(
          0,
          Math.min(wageB * pct(ctx.inputs.fhsaPctB), fhsaAnnualCap, fhsaLifetimeCap - fhsaUsedB),
        )
      : 0;
    const fhsaContrib = fhsaContribA + fhsaContribB;
    return { rrspContribA, rrspContribB, fhsaContribA, fhsaContribB, fhsaContrib, tfsaContribA, tfsaContribB, traditionalContrib, rothContrib };
  }
  // Mandatory RRIF minimum withdrawals for the year, from the pooled RRSP/RRIF
  // balance: each partner's own part (`shareA` is Partner A's; the whole balance once only
  // one partner remains) at the owner's age, and the deceased partner's minimum drops out in the
  // survivor period. rrifA/rrifB are ordinary income; `rmd` is capped at the balance.
  export function requiredDistributions({
    traditional,
    bondTraditional,
    age,
    ageB,
    singlePerson,
    isSurvivorPeriod,
    deceasedIsA,
    shareA,
  }) {
    const traditionalBeforeRmd = traditional + bondTraditional,
      whole = singlePerson || isSurvivorPeriod;
    let rrifA = rrifMinPct(age) * (whole ? traditionalBeforeRmd : traditionalBeforeRmd * shareA),
      rrifB = !singlePerson ? rrifMinPct(ageB) * (whole ? traditionalBeforeRmd : traditionalBeforeRmd * (1 - shareA)) : 0;
    if (isSurvivorPeriod) {
      if (deceasedIsA) rrifA = 0;
      else rrifB = 0;
    }
    const rmd = Math.min(traditionalBeforeRmd, rrifA + rrifB);
    return { traditionalBeforeRmd, rrifA, rrifB, rmd };
  }
  // Shelter cost for one year: rent, or (once a home is owned) mortgage payment
  // + maintenance + property tax and insurance, plus the one-off cash cost in
  // the year a future purchase happens. In the purchase year the FHSA balance
  // pays part of that cost first, and whatever is left rolls tax-free into the
  // TFSA (simplified; CRA also allows a tax-free RRSP rollover).
  // Also reports the balance-sheet change that comes with it: `mortgage` is the
  // loan balance when it changes this year, `homeValue` the home's value in the
  // purchase year, `fhsaToRoth` the FHSA amount moving to the TFSA (the caller
  // then empties the FHSA); each is null when nothing changes. projectedExpense()
  // reads only `.housing`, from a `futureBuy` with no purchase cash, and passes no FHSA balance.
  // Months PR 1: `fullYear` (year 0 as a whole year: projectedExpense, the reserve sizing) reads the schedules' fullYear0; `share`
  // (below 1 only in a stub year 0) keeps that share of the rent, maintenance and property costs in the cash `housing`, with the
  // schedule's own (stub) payment and the whole purchase cash. The return's rentPaid and propertyTaxPaid stay a whole year's.
  // `homes`: the planned home moves (home-moves.js; null without one). From the first move on the moved-to home sets the costs, each
  // entered in today's dollars and grown like the same cost of today's home. The purchase itself is not here (homeYearTop).
  export function housingForYear(ctx, year, factor, schedule, futureBuy, fhsa = 0, fullYear = false, share = 1, homes = null) {
    const moved = homes === null ? null : homeInYear(homes, year);
    if (moved !== null) return movedHousing(ctx, moved, year, factor, fullYear, share);
    const ownsHome =
      ctx.inputs.tenure === 'own' || (ctx.inputs.tenure === 'rentThenBuy' && year >= futureBuy.buyYear);
    const propCosts = ownsHome
      ? ctx.inputs.propertyTax * Math.pow(1 + pct(ctx.inputs.propertyTaxGrowth), year) +
        ctx.inputs.homeInsurance * Math.pow(1 + pct(ctx.inputs.homeInsuranceGrowth), year)
      : 0;
    const rent = ctx.inputs.rent * 12 * Math.pow(1 + pct(ctx.inputs.rentGrowth), year);
    const propertyTaxPaid = ownsHome ? ctx.inputs.propertyTax * Math.pow(1 + pct(ctx.inputs.propertyTaxGrowth), year) : 0;
    if (ctx.inputs.tenure === 'own') {
      const annualPI = (year === 0 && fullYear ? schedule.fullYear0 : schedule.payments[year]) || 0;
      return {
        housing: share === 1 ? annualPI + ctx.inputs.maintenance * factor + propCosts : annualPI + (ctx.inputs.maintenance * factor + propCosts) * share,
        mortgage: schedule.balances[year] || 0,
        homeValue: null,
        fhsaToRoth: null,
        rentPaid: 0,
        propertyTaxPaid,
      };
    }
    if (ctx.inputs.tenure === 'rent' || year < futureBuy.buyYear)
      return { housing: share === 1 ? rent : rent * share, mortgage: null, homeValue: null, fhsaToRoth: null, rentPaid: rent, propertyTaxPaid: 0 };
    // Months PR 3: the purchase year with a buy month splits the year: rent before the cash month b, owning from it (the return
    // by the raw month b0). `from` is the first month the cash counts; fullYear (the whole-year figure) counts from January and b0.
    if (futureBuy.buyMonth !== 0 && year === futureBuy.buyYear) {
      const b = fullYear ? futureBuy.buyMonthRaw : futureBuy.buyMonth,
        b0 = futureBuy.buyMonthRaw,
        from = fullYear || year !== 0 ? 1 : Math.max(1, planStartMonthOf(ctx.inputs)),
        payment = (year === 0 && fullYear ? futureBuy.buySchedule.fullYear0 : futureBuy.buySchedule.payments[year]) || 0,
        fromFhsa = Math.min(fhsa, futureBuy.purchaseCash);
      return {
        housing: (rent * (b - from)) / 12 + payment + ((ctx.inputs.maintenance * factor + propCosts) * (13 - b)) / 12 + (futureBuy.purchaseCash - fromFhsa),
        mortgage: futureBuy.buySchedule.balances[year] || 0,
        homeValue: futureBuy.homeValueAtPurchase,
        fhsaToRoth: fhsa - fromFhsa,
        rentPaid: (rent * (b0 - 1)) / 12,
        propertyTaxPaid: (propertyTaxPaid * (13 - b0)) / 12,
      };
    }
    const buyAnnualPI = (year === 0 && fullYear ? futureBuy.buySchedule.fullYear0 : futureBuy.buySchedule.payments[year]) || 0;
    let purchaseCashNet = year === futureBuy.buyYear ? futureBuy.purchaseCash : 0;
    let fhsaToRoth = null;
    if (year === futureBuy.buyYear) {
      const fromFhsa = Math.min(fhsa, purchaseCashNet);
      purchaseCashNet -= fromFhsa;
      fhsaToRoth = fhsa - fromFhsa;
    }
    return {
      housing: share === 1
        ? buyAnnualPI + ctx.inputs.maintenance * factor + propCosts + purchaseCashNet
        : buyAnnualPI + (ctx.inputs.maintenance * factor + propCosts) * share + purchaseCashNet,
      mortgage: futureBuy.buySchedule.balances[year] || 0,
      homeValue: year === futureBuy.buyYear ? futureBuy.homeValueAtPurchase : null,
      fhsaToRoth,
      rentPaid: 0,
      propertyTaxPaid,
    };
  }
  function movedHousing(ctx, { row, buys, schedule }, year, factor, fullYear, share) {
    const { inputs } = ctx,
      none = { mortgage: 0, homeValue: null, fhsaToRoth: null, rentPaid: 0, propertyTaxPaid: 0 };
    if (!buys) {
      const rent = row.rent * 12 * Math.pow(1 + pct(inputs.rentGrowth), year);
      return { ...none, housing: rent * share, rentPaid: rent };
    }
    const propertyTax = row.propertyTax * Math.pow(1 + pct(inputs.propertyTaxGrowth), year),
      insurance = row.insurance * Math.pow(1 + pct(inputs.homeInsuranceGrowth), year);
    return {
      ...none,
      housing: ((year === 0 && fullYear ? schedule.fullYear0 : schedule.payments[year]) || 0) + (row.maintenance * factor + propertyTax + insurance) * share,
      mortgage: schedule.balances[year] || 0,
      propertyTaxPaid: propertyTax,
    };
  }
