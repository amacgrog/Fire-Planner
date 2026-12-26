// The figures the help quotes, by name ({{irmaa.single.1}}), and its larger tables, both read from the planner's rule tables, so a tax
// refresh changes every page that quotes them. Percentages of a law and dollar amounts only: results of plans come from plans.js.
const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(+(+n).toFixed(2)) ? 0 : 2 });
const pct = (r, d = 2) => +(r * 100).toFixed(d) + '%';

function figures(e, year, info) {
  const { rules: R, tax: T, irmaa: I, aca: A, medicaid: M, contrib: C, iraDed: D, ss: S } = e;
  const f = {
    year: String(year),
    'year+1': String(year + 1),
    brand: info.name,
    'version.us': info.us,
    'version.canada': info.canada,
    'salt.cap': usd(R.SALT_CAP_BY_YEAR[year]),
    'salt.floor': usd(R.SALT_CAP_FLOOR),
    'salt.last': String(Math.max(...Object.keys(R.SALT_CAP_BY_YEAR).map(Number))),
    'senior.amount': usd(R.SENIOR_DEDUCTION_AMOUNT),
    'senior.last': String(R.SENIOR_DEDUCTION_LAST_YEAR),
    'senior.start.single': usd(R.SENIOR_PHASE_START.single),
    'senior.start.joint': usd(R.SENIOR_PHASE_START.mfj),
    'wagebase': usd(R.SS_WAGE_BASE),
    'mortgage.limit': usd(R.MORTGAGE_DEBT_LIMIT),
    'medical.floor': pct(R.MEDICAL_FLOOR_PCT),
    'niit.single': usd(R.NIIT_THRESHOLD.single),
    'niit.joint': usd(R.NIIT_THRESHOLD.mfj),
    'child.credit': usd(T.CTC_PER_CHILD),
    'child.other': usd(T.ODC_PER_DEPENDENT),
    'qbi.single': usd(T.QBI_LIMITS.threshold.other),
    'qbi.joint': usd(T.QBI_LIMITS.threshold.joint),
    'child.refundable': usd(T.CTC_REFUNDABLE_CAP),
    'child.start.joint': usd(T.CTC_PHASE_START.mfj),
    'child.start.single': usd(T.CTC_PHASE_START.single),
    'qbi.end.joint': usd(T.QBI_LIMITS.threshold.joint + T.QBI_LIMITS.width.joint),
    'qbi.end.single': usd(T.QBI_LIMITS.threshold.other + T.QBI_LIMITS.width.other),
    'qbi.minimum': usd(T.QBI_LIMITS.minimum),
    'amt.start.joint': usd(R.AMT_PHASE_START.mfj),
    'amt.start.single': usd(R.AMT_PHASE_START.single),
    'amt.28': usd(R.AMT_28_START),
    'limit.deferral': usd(C.PLAN_LIMITS.deferral),
    'limit.catchup': usd(C.PLAN_LIMITS.catchUp50),
    'limit.catchup60': usd(C.PLAN_LIMITS.catchUp60to63),
    'limit.additions': usd(C.PLAN_LIMITS.annualAdditions),
    'limit.compensation': usd(C.PLAN_LIMITS.compensation),
    'limit.rothcatchup': usd(C.PLAN_LIMITS.rothCatchUpWages),
    'limit.ira': usd(C.PLAN_LIMITS.ira),
    'limit.ira50': usd(C.PLAN_LIMITS.ira + C.PLAN_LIMITS.iraCatchUp),
    'limit.iracatchup': usd(C.PLAN_LIMITS.iraCatchUp),
    'hsa.self': usd(e.hsa.HSA_LIMITS.self),
    'hsa.family': usd(e.hsa.HSA_LIMITS.family),
    'hsa.catchup': usd(e.hsa.HSA_LIMITS.catchUp55),
    'partb.month': usd(e.hsa.PART_B_MONTHLY),
    'fpl.1': usd(A.FPL[0]),
    'fpl.next': usd(A.FPL[1]),
    'fpl.2': usd(A.FPL[0] + A.FPL[1]),
    'aca.cliff.1': usd(4 * A.FPL[0]),
    'aca.cliff.2': usd(4 * (A.FPL[0] + A.FPL[1])),
    'aca.top': A.REGULAR_PTS.at(-1)[1] + '%',
    'medicaid.limit': pct(M.MEDICAID_RULES.expansionLimit, 0),
    'medicaid.states': String(M.MEDICAID_RULES.nonExpansion.length),
    'medicaid.work': String(M.MEDICAID_RULES.workRequirement.fromYear),
    'earnings.lower': usd(S.SS_EARNINGS_TEST_2026.lower),
    'hist.first': String(e.HIST[0][0]),
    'hist.last': String(e.HIST.at(-1)[0]),
    'states.count': String(Object.keys(e.STATE_RULES).length),
    'states.primary': String(Object.values(e.STATE_RULES).filter((r) => r.sourceKind === 'primary').length),
    'states.secondary': String(Object.values(e.STATE_RULES).filter((r) => r.sourceKind && r.sourceKind !== 'primary').length),
  };
  for (const [k, name] of [['mfj', 'joint'], ['single', 'single'], ['hoh', 'hoh']]) {
    f[`std.${name}`] = usd(R.STD_DEDUCTION[k]);
    f[`std65.${name}`] = usd(R.STD_EXTRA_65[k]);
    f[`amt.${name}`] = usd(R.AMT_EXEMPTION[k]);
    f[`gain0.${name}`] = usd(R.GAIN_BANDS[k][0]);
    f[`gain15.${name}`] = usd(R.GAIN_BANDS[k][1]);
    for (const [top, rate] of R.ORDINARY_BRACKETS[k]) f[`top${Math.round(rate * 100)}.${name}`] = usd(top);
    // The most ordinary income before a bracket ends, with the standard deduction on top: "gross" ceilings.
    for (const [top, rate] of R.ORDINARY_BRACKETS[k]) f[`gross${Math.round(rate * 100)}.${name}`] = usd(top + R.STD_DEDUCTION[k]);
  }
  for (const [k, name] of [['mfj', 'joint'], ['single', 'single']]) {
    I.IRMAA_TIERS[k].forEach(([top, monthly], i) => { f[`irmaa.${name}.${i + 1}`] = usd(top); f[`irmaa.month.${i}`] = usd(monthly); f[`irmaa.year.${i}`] = usd(Math.round(monthly * 12)); });
    const ira = D.IRA_PHASEOUT.covered[k];
    f[`ira.phase.${name}`] = `${usd(ira[0])} to ${usd(ira[1])}`;
  }
  f['roth.phase.single'] = D.rothIraRange('single', false, 1).map(usd).join(' to ');
  f['roth.phase.joint'] = D.rothIraRange('mfj', false, 1).map(usd).join(' to ');
  f['ira.phase.spouse'] = D.IRA_PHASEOUT.spouseCovered.mfj.map(usd).join(' to ');
  return f;
}

function tables(e, year) {
  const { rules: R, irmaa: I, aca: A, contrib: C } = e;
  const top = (n) => (n === Infinity ? 'no top' : usd(n));
  const stock = e.HIST.map((h) => h[1]);
  const mean = (i) => (e.HIST.reduce((t, h) => t + h[i], 0) / e.HIST.length).toFixed(1) + '%';
  const at = (v) => String(e.HIST.find((h) => h[1] === v)[0]);
  return {
    brackets: {
      caption: `Federal income tax brackets, ${year}: taxable income up to each amount`,
      head: ['Rate', 'Married filing jointly', 'Single', 'Head of household'],
      rows: R.ORDINARY_BRACKETS.mfj.map(([t, r], i) => [pct(r), top(t), top(R.ORDINARY_BRACKETS.single[i][0]), top(R.ORDINARY_BRACKETS.hoh[i][0])]),
    },
    gains: {
      caption: `Long-term gains and qualified dividends, ${year}: taxable income up to each amount`,
      head: ['Rate', 'Married filing jointly', 'Single', 'Head of household'],
      rows: [0, 1].map((i) => [i ? '15%' : '0%', usd(R.GAIN_BANDS.mfj[i]), usd(R.GAIN_BANDS.single[i]), usd(R.GAIN_BANDS.hoh[i])]).concat([['20%', 'no top', 'no top', 'no top']]),
    },
    deductions: {
      caption: `Standard deduction, ${year}`,
      head: ['', 'Married filing jointly', 'Single', 'Head of household'],
      rows: [['Standard deduction', R.STD_DEDUCTION], ['Added for each person 65 or older', R.STD_EXTRA_65]].map(([l, v]) => [l, usd(v.mfj), usd(v.single), usd(v.hoh)]),
    },
    irmaa: {
      caption: `Medicare surcharge for ${year}, by the income of ${year - 2}`,
      head: ['Income, single', 'Income, joint', 'Added each month, per person', 'Added each year, per person'],
      rows: I.IRMAA_TIERS.single.map(([t, m], i) => [t === Infinity ? 'above' : `up to ${usd(t)}`, I.IRMAA_TIERS.mfj[i][0] === Infinity ? 'above' : `up to ${usd(I.IRMAA_TIERS.mfj[i][0])}`, usd(m), usd(Math.round(m * 12 * 100) / 100)]),
    },
    aca: {
      caption: `Share of income you are expected to pay for the benchmark plan, ${year}`,
      head: ['Income as a share of the poverty line', `Law in ${year}`, 'If the larger credits returned'],
      rows: [1.33, 1.5, 2, 2.5, 3, 4].map((x) => [pct(x, 0), `${+e.aca.acaExpectedPct(x, false).toFixed(2)}%`, `${+e.aca.acaExpectedPct(x, true).toFixed(2)}%`]),
    },
    limits: {
      caption: `Contribution limits, ${year}`,
      head: ['Limit', 'Amount'],
      rows: [['401(k) from your own pay', C.PLAN_LIMITS.deferral], ['More from age 50', C.PLAN_LIMITS.catchUp50], ['More at ages 60 to 63, instead', C.PLAN_LIMITS.catchUp60to63], ['Everything into one employer’s plan, catch-up aside', C.PLAN_LIMITS.annualAdditions], ['Pay that counts for a match', C.PLAN_LIMITS.compensation], ['IRA, traditional and Roth together', C.PLAN_LIMITS.ira], ['IRA, more from age 50', C.PLAN_LIMITS.iraCatchUp]].map(([l, v]) => [l, usd(v)]),
    },
    claim: {
      caption: 'Social Security as a share of the full amount, by claiming age (full retirement age 67)',
      head: ['Claimed at', 'Your own benefit', 'Spousal part'],
      rows: [62, 63, 64, 65, 66, 67, 68, 69, 70].map((a) => [String(a), pct(e.ss.ssClaimFactor(67 * 12, a), 1), pct(e.ss.ssSpousalFactor(67 * 12, a), 1)]),
    },
    history: {
      caption: `The market history, ${e.HIST[0][0]} to ${e.HIST.at(-1)[0]} (${e.HIST.length} years)`,
      head: ['', 'Average year', 'Worst year', 'Best year'],
      rows: [['US large stocks, dividends included', 1], ['10-year US Treasury bonds', 3], ['Inflation', 2]].map(([l, i]) => {
        const v = e.HIST.map((h) => h[i]), lo = Math.min(...v), hi = Math.max(...v), yr = (x) => e.HIST.find((h) => h[i] === x)[0];
        return [l, mean(i), `${lo}% (${yr(lo)})`, `${hi}% (${yr(hi)})`];
      }),
    },
  };
}

// The Canadian planner's: {{ca.…}}, and its two tables.
function figuresCa(e) {
  const { rules: R, amt: M, locked: L, resp: E, cppOas: P } = e;
  const f = {
    'ca.oas.line': usd(R.OAS_RECOVERY_THRESHOLD), 'ca.oas.month': usd(e.BENEFIT_RULES.oas.recommendedMonthly), 'ca.bpa': usd(R.FED_BPA_MIN + R.FED_BPA_ENHANCED), 'ca.bpa.min': usd(R.FED_BPA_MIN),
    'ca.bpa.from': usd(R.FED_BPA_PHASE_START), 'ca.bpa.to': usd(R.FED_BPA_PHASE_END), 'ca.age.amount': usd(R.AGE_AMOUNT), 'ca.age.line': usd(R.AGE_AMOUNT_THRESHOLD), 'ca.pension.amount': usd(R.PENSION_INCOME_AMOUNT),
    'ca.amt.exemption': usd(M.AMT_EXEMPTION), 'ca.cpp.flat': usd(P.CPP_SURVIVOR.flat), 'ca.cpp.max': usd(P.CPP_SURVIVOR.baseMax), 'ca.lif.rate': pct(L.LIF_RATE), 'ca.lif.small': usd(L.SMALL_BALANCE),
    'ca.lif.60': pct(L.lifMaxShare(60), 1), 'ca.lif.70': pct(L.lifMaxShare(70), 1), 'ca.resp.contrib': usd(E.RESP.lifeContribMax), 'ca.resp.life': usd(E.RESP.lifeGrantMax), 'ca.resp.year': usd(E.RESP.yearRoom), 'ca.resp.catchup': usd(E.RESP.yearGrantMax),
  };
  R.FED_CAPS.forEach((cap, i) => { if (cap !== Infinity) f[`ca.top${+(R.FED_RATES[i] * 100).toFixed(1)}`] = usd(cap); });
  return f;
}
function tablesCa(e, year) {
  const { FED_CAPS, FED_RATES } = e.rules, top = (n) => (n === Infinity ? 'no top' : usd(n));
  return {
    'ca-brackets': { caption: `Federal income tax brackets in Canada, ${year}: each person's income up to each amount`, head: ['Rate', 'Up to'], rows: FED_CAPS.map((c, i) => [pct(FED_RATES[i]), top(c)]) },
    'ca-provinces': {
      caption: `Provincial income tax, ${year}`, head: ['Province', 'Rates, and the income each goes up to', 'Basic amount', 'Credit rate'],
      rows: Object.values(e.PROVINCE_RULES).map((r) => [r.name, r.brackets.map(([t, x]) => `${pct(x)} ${t === Infinity ? 'above' : `to ${usd(t)}`}`).join(', '), usd(r.bpa.amount), pct(r.creditRate)]),
    },
    'ca-rrif': { caption: 'RRIF minimum as a share of the balance on January 1, by age on that day', head: ['Age', 'Share'], rows: [71, 72, 75, 80, 85, 90, 95].map((a) => [a === 95 ? '95 and over' : String(a), pct(e.rrifMinPct(a))]) },
    'ca-start': { caption: 'CPP and OAS as a share of the amount at 65, by start age', head: ['Started at', 'CPP', 'OAS'], rows: [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70].map((a) => [String(a), pct(e.cppOas.cppStartFactor(a), 1), a < 65 ? 'not yet' : pct(e.cppOas.oasStartFactor(a), 1)]) },
  };
}

module.exports = { figures, figuresCa, tables, tablesCa, usd, pct };
