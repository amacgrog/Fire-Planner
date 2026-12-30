// The figures the help quotes, by name ({{irmaa.single.1}}), and its larger tables, both read from the planner's rule tables, so a tax
// refresh changes every page that quotes them. Percentages of a law and dollar amounts only: results of plans come from plans.js.
const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(+(+n).toFixed(2)) ? 0 : 2 });
const pct = (r, d = 2) => +(r * 100).toFixed(d) + '%';

function figures(e, year, info) {
  const { rules: R, tax: T, medicaid: M, iraDed: D } = e,
    Y = e.figuresFor(year);
  const f = {
    year: String(year),
    'year+1': String(year + 1),
    brand: info.name,
    'version.us': info.us,
    'version.canada': info.canada,
    'salt.cap': usd(R.SALT_CAP_BY_YEAR[year]),
    'salt.start': usd(R.saltFigures(year).start),
    'salt.floor': usd(R.SALT_CAP_FLOOR),
    'salt.last': String(Math.max(...Object.keys(R.SALT_CAP_BY_YEAR).map(Number))),
    'senior.amount': usd(R.SENIOR_DEDUCTION_AMOUNT),
    'senior.last': String(R.SENIOR_DEDUCTION_LAST_YEAR),
    'senior.start.single': usd(R.SENIOR_PHASE_START.single),
    'senior.start.joint': usd(R.SENIOR_PHASE_START.mfj),
    'wagebase': usd(Y.wageBase),
    'ss.bend1': usd(Y.bendPoints[0]),
    'ss.bend2': usd(Y.bendPoints[1]),
    'mortgage.limit': usd(R.MORTGAGE_DEBT_LIMIT),
    'medical.floor': pct(R.MEDICAL_FLOOR_PCT),
    'niit.single': usd(R.NIIT_THRESHOLD.single),
    'niit.joint': usd(R.NIIT_THRESHOLD.mfj),
    'child.credit': usd(Y.ctcPerChild),
    'child.other': usd(T.ODC_PER_DEPENDENT),
    'qbi.single': usd(Y.qbi.other),
    'qbi.joint': usd(Y.qbi.joint),
    'child.refundable': usd(Y.ctcRefundableCap),
    'child.start.joint': usd(T.CTC_PHASE_START.mfj),
    'child.start.single': usd(T.CTC_PHASE_START.single),
    'qbi.end.joint': usd(Y.qbi.joint + T.QBI_WIDTH.joint),
    'qbi.end.single': usd(Y.qbi.other + T.QBI_WIDTH.other),
    'qbi.minimum': usd(Y.qbi.minimum),
    'qbi.minimum.income': usd(Y.qbi.minimumQbi),
    'amt.start.joint': usd(Y.amt.phaseStart.mfj),
    'amt.start.single': usd(Y.amt.phaseStart.single),
    'amt.28': usd(Y.amt.start28),
    'limit.deferral': usd(Y.limits.deferral),
    'limit.deferral.tenth': usd(Y.limits.deferral / 10),
    'limit.catchup': usd(Y.limits.catchUp50),
    'limit.catchup60': usd(Y.limits.catchUp60to63),
    'limit.additions': usd(Y.limits.annualAdditions),
    'limit.compensation': usd(Y.limits.compensation),
    'limit.rothcatchup': usd(Y.limits.rothCatchUpWages),
    'limit.ira': usd(Y.limits.ira),
    'limit.ira50': usd(Y.limits.ira + Y.limits.iraCatchUp),
    'limit.iracatchup': usd(Y.limits.iraCatchUp),
    'hsa.self': usd(Y.hsa.self),
    'hsa.family': usd(Y.hsa.family),
    'hsa.catchup': usd(e.hsa.HSA_CATCH_UP_55),
    'partb.month': usd(Y.partB),
    'typical.pre65': usd(e.SETUP_ITEMS.find((item) => item.id === 'healthcare').typical),
    'typical.medicare': usd(e.SETUP_ITEMS.find((item) => item.id === 'medicareYearly').typical),
    'fpl.1': usd(Y.fpl.states[0]),
    'fpl.next': usd(Y.fpl.states[1]),
    'fpl.2': usd(Y.fpl.states[0] + Y.fpl.states[1]),
    'aca.cliff.1': usd(4 * Y.fpl.states[0]),
    'aca.cliff.2': usd(4 * (Y.fpl.states[0] + Y.fpl.states[1])),
    'aca.top': Y.acaPct.at(-1)[1] + '%',
    'medicaid.limit': pct(M.MEDICAID_RULES.expansionLimit, 0),
    'medicaid.states': String(M.MEDICAID_RULES.nonExpansion.length),
    'medicaid.work': String(M.MEDICAID_RULES.workRequirement.fromYear),
    'earnings.lower': usd(Y.earningsTest.lower),
    'hist.first': String(e.HIST[0][0]),
    'hist.last': String(e.HIST.at(-1)[0]),
    'states.count': String(Object.keys(e.STATE_RULES).length),
    'states.primary': String(Object.values(e.STATE_RULES).filter((r) => r.sourceKind === 'primary').length),
    'states.secondary': String(Object.values(e.STATE_RULES).filter((r) => r.sourceKind && r.sourceKind !== 'primary').length),
  };
  for (const [k, name] of [['mfj', 'joint'], ['single', 'single'], ['hoh', 'hoh']]) {
    f[`std.${name}`] = usd(Y.stdDeduction[k]);
    f[`std65.${name}`] = usd(Y.stdExtra65[k]);
    f[`amt.${name}`] = usd(Y.amt.exemption[k]);
    f[`gain0.${name}`] = usd(Y.gainBands[k][0]);
    f[`gain15.${name}`] = usd(Y.gainBands[k][1]);
    for (const [top, rate] of Y.brackets[k]) f[`top${Math.round(rate * 100)}.${name}`] = usd(top);
    // The most ordinary income before a bracket ends, with the standard deduction on top: "gross" ceilings.
    for (const [top, rate] of Y.brackets[k]) f[`gross${Math.round(rate * 100)}.${name}`] = usd(top + Y.stdDeduction[k]);
  }
  for (const [k, name] of [['mfj', 'joint'], ['single', 'single']]) {
    Y.irmaa[k].forEach(([top, monthly], i) => { f[`irmaa.${name}.${i + 1}`] = usd(top); f[`irmaa.month.${i}`] = usd(monthly); f[`irmaa.year.${i}`] = usd(Math.round(monthly * 12)); });
    const ira = Y.iraCovered[k];
    f[`ira.phase.${name}`] = `${usd(ira[0])} to ${usd(ira[1])}`;
  }
  f['roth.phase.single'] = D.rothIraRange({ taxYear: year }, 'single', false, 1).map(usd).join(' to ');
  f['roth.phase.joint'] = D.rothIraRange({ taxYear: year }, 'mfj', false, 1).map(usd).join(' to ');
  f['ira.phase.spouse'] = Y.iraSpouseCovered.map(usd).join(' to ');
  return f;
}

function tables(e, year) {
  const Y = e.figuresFor(year);
  const top = (n) => (n === Infinity ? 'no top' : usd(n));
  const stock = e.HIST.map((h) => h[1]);
  const mean = (i) => (e.HIST.reduce((t, h) => t + h[i], 0) / e.HIST.length).toFixed(1) + '%';
  const at = (v) => String(e.HIST.find((h) => h[1] === v)[0]);
  return {
    brackets: {
      caption: `Federal income tax brackets, ${year}: taxable income up to each amount`,
      head: ['Rate', 'Married filing jointly', 'Single', 'Head of household'],
      rows: Y.brackets.mfj.map(([t, r], i) => [pct(r), top(t), top(Y.brackets.single[i][0]), top(Y.brackets.hoh[i][0])]),
    },
    gains: {
      caption: `Long-term gains and qualified dividends, ${year}: taxable income up to each amount`,
      head: ['Rate', 'Married filing jointly', 'Single', 'Head of household'],
      rows: [0, 1].map((i) => [i ? '15%' : '0%', usd(Y.gainBands.mfj[i]), usd(Y.gainBands.single[i]), usd(Y.gainBands.hoh[i])]).concat([['20%', 'no top', 'no top', 'no top']]),
    },
    deductions: {
      caption: `Standard deduction, ${year}`,
      head: ['', 'Married filing jointly', 'Single', 'Head of household'],
      rows: [['Standard deduction', Y.stdDeduction], ['Added for each person 65 or older', Y.stdExtra65]].map(([l, v]) => [l, usd(v.mfj), usd(v.single), usd(v.hoh)]),
    },
    irmaa: {
      caption: `Medicare surcharge for ${year}, by the income of ${year - 2}`,
      head: ['Income, single', 'Income, joint', 'Added each month, per person', 'Added each year, per person'],
      rows: Y.irmaa.single.map(([t, m], i) => [t === Infinity ? 'above' : `up to ${usd(t)}`, Y.irmaa.mfj[i][0] === Infinity ? 'above' : `up to ${usd(Y.irmaa.mfj[i][0])}`, usd(m), usd(Math.round(m * 12 * 100) / 100)]),
    },
    aca: {
      caption: `Share of income you are expected to pay for the benchmark plan, ${year}`,
      head: ['Income as a share of the poverty line', `Law in ${year}`, 'If the larger credits returned'],
      rows: [1.33, 1.5, 2, 2.5, 3, 4].map((x) => [pct(x, 0), `${+e.aca.acaExpectedPct(x, false).toFixed(2)}%`, `${+e.aca.acaExpectedPct(x, true).toFixed(2)}%`]),
    },
    limits: {
      caption: `Contribution limits, ${year}`,
      head: ['Limit', 'Amount'],
      rows: [['401(k) from your own pay', Y.limits.deferral], ['More from age 50', Y.limits.catchUp50], ['More at ages 60 to 63, instead', Y.limits.catchUp60to63], ['Everything into one employer’s plan, catch-up aside', Y.limits.annualAdditions], ['Pay that counts for a match', Y.limits.compensation], ['IRA, traditional and Roth together', Y.limits.ira], ['IRA, more from age 50', Y.limits.iraCatchUp]].map(([l, v]) => [l, usd(v)]),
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
function figuresCa(e, year) {
  const { rules: R, locked: L, resp: E, cppOas: P } = e, Y = e.figuresFor(year);
  const W = e.benefitRules({ taxYear: year }).cwb;
  const f = {
    'ca.cwb.alone': usd(W.other.alone.max), 'ca.cwb.family': usd(W.other.couple.max), 'ca.cwb.from': usd(W.other.alone.from), 'ca.cwb.from.family': usd(W.other.couple.from), 'ca.cwb.second': usd(W.secondEarner),
    'ca.oas.line': usd(Y.oasRecoveryThreshold), 'ca.oas.month': usd(e.benefitRules({ taxYear: year }).oas.recommendedMonthly), 'ca.bpa': usd(Y.bpaMin + Y.bpaEnhanced), 'ca.bpa.min': usd(Y.bpaMin),
    'ca.bpa.from': usd(Y.bpaPhaseStart), 'ca.bpa.to': usd(Y.bpaPhaseEnd), 'ca.age.amount': usd(Y.ageAmount), 'ca.age.line': usd(Y.ageThreshold), 'ca.pension.amount': usd(R.PENSION_INCOME_AMOUNT),
    'ca.amt.exemption': usd(Y.amtExemption), 'ca.qc.amt': usd(Y.qcAmtExemption), 'ca.cpp.flat': usd(Y.cpp.flat), 'ca.cpp.max': usd(Y.cpp.baseMax), 'ca.lif.rate': pct(Y.lifRate), 'ca.lif.small': usd(Y.ympe / 2),
    'ca.lif.60': pct(L.lifMaxShare(60, Y.lifRate), 1), 'ca.lif.70': pct(L.lifMaxShare(70, Y.lifRate), 1), 'ca.resp.contrib': usd(E.RESP.lifeContribMax), 'ca.resp.life': usd(E.RESP.lifeGrantMax), 'ca.resp.year': usd(E.RESP.yearRoom), 'ca.resp.catchup': usd(E.RESP.yearGrantMax),
  };
  Y.fedCaps.forEach((cap, i) => { if (cap !== Infinity) f[`ca.top${+(R.FED_RATES[i] * 100).toFixed(1)}`] = usd(cap); });
  return f;
}
// One line per pension law: the yearly maximum at 60 and 70, the unlocking and the small balance (LIF_LAWS).
function lifLaws(e, year) {
  const Y = e.figuresFor(year), L = e.locked;
  const NAME = { federal: 'Federal', on: 'Ontario', qc: 'Quebec', bc: 'British Columbia', ab: 'Alberta', sk: 'Saskatchewan', mb: 'Manitoba', ns: 'Nova Scotia', nb: 'New Brunswick', nl: 'Newfoundland and Labrador' };
  const most = (law, age) => (age >= law.free ? 'no limit' : pct(L.lawMaxShare(law, age, Y.lifRate, Y.qcLifRate), 1));
  const from = (age) => (age <= 0 ? 'at any age' : `from ${age === 54 ? 55 : age}`);
  return {
    caption: `What each pension law allows, ${year}`, head: ['Law', 'Most at 60', 'Most at 70', 'Or last year’s return', 'Unlocked once', 'Small balance'],
    rows: Object.entries(L.LIF_LAWS).map(([k, law]) => [NAME[k], most(law, 60), most(law, 70), law.earned ? 'yes' : 'no', law.unlock ? `${law.unlock[1]}%, ${from(law.unlock[0])}` : 'none',
      law.small.map(([age, share]) => `${usd(share * Y.ympe)} ${from(age)}`).join(', ')]),
  };
}
function tablesCa(e, year) {
  const { FED_RATES } = e.rules, FED_CAPS = e.figuresFor(year).fedCaps, top = (n) => (n === Infinity ? 'no top' : usd(n));
  return {
    'ca-brackets': { caption: `Federal income tax brackets in Canada, ${year}: each person's income up to each amount`, head: ['Rate', 'Up to'], rows: FED_CAPS.map((c, i) => [pct(FED_RATES[i]), top(c)]) },
    'ca-provinces': {
      caption: `Provincial income tax, ${year}`, head: ['Province', 'Rates, and the income each goes up to', 'Basic amount', 'Credit rate'],
      rows: Object.keys(e.PROVINCE_RULES).map((province) => e.currentProvince({ inputs: { province }, taxYear: year }).rule).map((r) => [r.name, r.brackets.map(([t, x]) => `${pct(x)} ${t === Infinity ? 'above' : `to ${usd(t)}`}`).join(', '), usd(r.bpa.amount), pct(r.creditRate)]),
    },
    'ca-rrif': { caption: 'RRIF minimum as a share of the balance on January 1, by age on that day', head: ['Age', 'Share'], rows: [71, 72, 75, 80, 85, 90, 95].map((a) => [a === 95 ? '95 and over' : String(a), pct(e.rrifMinPct(a))]) },
    'ca-lif-laws': lifLaws(e, year),
    'ca-start': { caption: 'CPP, QPP and OAS as a share of the amount at 65, by start age', head: ['Started at', 'CPP', 'QPP, largest pension', 'QPP, very small pension', 'OAS'], rows: [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72].map((a) => [String(a), a > 70 ? 'as at 70' : pct(e.cppOas.cppStartFactor(a), 1), pct(e.cppOas.qppStartFactor(a, 1), 1), pct(e.cppOas.qppStartFactor(a, 0), 1), a < 65 ? 'not yet' : a > 70 ? 'as at 70' : pct(e.cppOas.oasStartFactor(a), 1)]) },
  };
}

module.exports = { figures, figuresCa, tables, tablesCa, usd, pct };
