// Do the named causes explain the state tax gaps? Per state, the planner's own rules plus the rules it leaves out (or minus the one
// it has wrong), against PolicyEngine: node state-causes.mjs [state ...], in the folder with hh.json, pe_0.json, pe_1.json
// (policyengine_check.py 0 and 1) and the two _nopremium files. Prints per state how many of 24 households are within $5 before and
// after, and what is left over $5. Several corrections use PolicyEngine's own amounts (ar, dc, me, mt, ut, vt).
// It shows where a gap comes from, not who is right: that is in ../2026-12-28-state-tax-by-state.md.
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
import fs from 'node:fs';
ensureUsConditions();
const E = await loadEngine();
const { taxFor } = await E.src('us/core/tax/federal-tax.js');
const { stateIncomeTax, SOURCES_JOINT, SOURCES_SINGLE } = await E.src('us/core/tax/state-tax.js');
const { STATE_RULES } = await E.src('us/core/tax/state-rules.js');
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const hh = json('hh.json');
const answers = (suffix) => {
  const part = [0, 1].map((k) => json(`pe_${k}${suffix}.json`).state_income_tax), next = [0, 0];
  return hh.map((_, i) => part[Math.floor(i / 24) % 2][next[Math.floor(i / 24) % 2]++]);
};
const PE = answers(''), PE_NO_PREMIUM = answers('_nopremium');

// The planner's state tax of a household, with a changed rule row and `less` dollars more deducted from taxable income.
let made = 0;
function tax(h, less = 0, change = null) {
  const row = structuredClone(STATE_RULES[h.st]), col = h.joint ? 'mfj' : 'single';
  if (change) change(row, col);
  row.exemption[col] += less;
  const code = 'z' + made++;
  STATE_RULES[code] = row;
  const single = !h.joint, ctx = E.ctxOf(E.inputsOf({ stateTax: code, singlePerson: single })), filing = h.joint ? 'mfj' : 'single';
  const p = { singlePerson: single, filing, otherA: h.wageA + h.pensionA, otherB: h.wageB, wageA: h.wageA, wageB: h.wageB, pensionA: h.pensionA, pensionB: 0,
    rmdA: 0, rmdB: 0, ssA: h.ssA, ssB: h.ssB, ageA: h.ageA, ageB: h.ageB, year: 0, invOrd: h.int, invQual: h.qdiv, ownerShareA: 1, age: h.ageA };
  taxFor(ctx, p, h.gain, h.trad);
  const t = stateIncomeTax(ctx, h.joint ? SOURCES_JOINT : SOURCES_SINGLE, filing, 0);
  delete STATE_RULES[code];
  return t;
}
const taxable = (h, less) => tax(h, less, (r) => { r.tax = { kind: 'flat', rate: 1 }; r.credits = []; r.additions = []; });
const agi = (h) => h.wageA + h.wageB + h.pensionA + h.trad + h.gain + h.qdiv + h.int + h.fp_ss; // federal
const seniors = (h) => (h.ageA >= 65 ? 1 : 0) + (h.joint && h.ageB >= 65 ? 1 : 0);
const pick = (h, single, joint) => (h.joint ? joint : single);
const clamp = (x) => Math.min(1, Math.max(0, x));
const fica = (w) => Math.min(w, 184500) * 0.062 + w * 0.0145;
const low = (h) => Math.min(h.wageA, h.wageB);
const bands = (income, table) => table.reduce((t, [from, rate], i) => t + Math.max(0, Math.min(income, table[i + 1]?.[0] ?? Infinity) - from) * rate, 0);
const schedule = (st, income, col) => bands(income, STATE_RULES[st].tax.columns[col]);
// Not a test of the premium or of a state's limits on it, only of how much of the gap it is:
// PolicyEngine's tax with the Medicare Part B premium it charges everyone from 65, less its tax without it.
const premium = (h) => PE[h.i] - PE_NO_PREMIUM[h.i];

const CAUSES = {
  al(h) { // Social Security and Medicare tax itemized instead of the standard deduction; the 3.8% investment tax counts as federal tax paid
    const over = pick(h, 200000, 250000), wages = h.wageA + h.wageB;
    const itemized = fica(h.wageA) + fica(h.wageB) + 0.009 * Math.max(0, wages - over);
    const niit = 0.038 * Math.min(h.gain + h.qdiv + h.int, Math.max(0, agi(h) - over));
    return tax(h, Math.max(0, itemized - alStandard(h)) + niit);
  },
  ar(h) { // the $60 credit; a second $29 from 65 for a spouse without retirement income (here always Partner B); PolicyEngine: this year's new amounts raised once more for inflation
    return tax(h, 0, (r) => {
      r.standardDeduction.single = 2520;
      r.standardDeduction.mfj = 5040;
      r.tax.columns.single = r.tax.columns.mfj = [[0, 0], [5800, 0.02], [11500, 0.03], [16500, 0.034], [27200, 0.037]];
      Object.assign(r.additions[0], { threshold: 97500, rate: 297 / 2900 });
      Object.assign(r.additions[1], { threshold: 100400, rate: -297 / 2900 });
    }) - arCredit(h) - (h.joint && h.ageB >= 65 ? 29 : 0);
  },
  ca(h) { // the exemption credits shrink by the federal AGI, not the state's
    const steps = (x) => Math.max(0, Math.ceil((x - pick(h, 260778, 521561)) / 2500)), credits = pick(h, 1, 2) + seniors(h);
    const left = (x) => credits * Math.max(0, 158 - 6 * steps(x));
    return tax(h) + left(agi(h) - h.fp_ss) - left(agi(h));
  },
  co: (h) => tax(h, agi(h) >= 300000 ? -(16100 * pick(h, 1, 2) + pick(h, 2050, 1650) * seniors(h) - pick(h, 1000, 2000)) : 0), // deductions over $1,000 a person added back
  dc(h) { // no standard deduction for whoever itemizes on the federal return (here: a District tax above the federal standard deduction);
    // PolicyEngine: no federal senior deduction, and its own estimate of the 2026 standard deduction ($15,300 and $30,650)
    const extra = pick(h, 2050, 1650) * seniors(h), itemizes = tax(h) > pick(h, 16100, 32200) + extra;
    return tax(h, itemizes ? -(pick(h, 15000, 30000) + extra) : pick(h, 300, 650), (r) => { r.federalConformity.seniorDeduction = false; });
  },
  hi(h) { // no more than 7.25% on long-term gains (PolicyEngine: of taxable income over $48,000 / $96,000; the 2025 form says $24,000 / $48,000); a second $1,144 from 65; the food credit
    const more = 1144 * seniors(h), g = Math.min(h.gain, Math.max(0, taxable(h, more) - pick(h, 48000, 96000)));
    const each = [[15000, 200], [20000, 170], [25000, 140], [30000, 110], [40000, pick(h, 0, 90)], [50000, pick(h, 0, 70)]].findLast(([from]) => agi(h) >= from)?.[1] ?? 220;
    return Math.min(tax(h, more), tax(h, more + g) + 0.0725 * g) - (agi(h) < pick(h, 40000, 60000) ? each * pick(h, 1, 2) : 0);
  },
  ia: (h) => (h.ageA >= 65 && !h.joint && h.wageA + h.gain + h.qdiv + h.int <= 24000 ? 0 : tax(h)), // no tax for a single person from 65 with $24,000 or less
  id: (h) => tax(h) + premium(h),
  il: (h) => tax(h, agi(h) > pick(h, 250000, 500000) ? -(2925 * pick(h, 1, 2) + 1000 * seniors(h)) : 0), // no exemptions over $250,000 / $500,000
  ks: (h) => tax(h, seniors(h) * pick(h, 850, 700)), // the larger standard deduction from 65
  ma: (h) => tax(h, Math.min(2000, fica(h.wageA)) + Math.min(2000, fica(h.wageB))), // Social Security and Medicare tax, $2,000 a person
  me(h) { // the pension and standard deductions shrink with income; PolicyEngine: exemption $5,250, here $5,300
    const std = pick(h, 15700, 31400) + pick(h, 2050, 1650) * seniors(h);
    const stateAgi = taxable(h, -1e6) - 1e6 + 5300 * pick(h, 1, 2) + std;
    const pension = Math.min(h.pensionA + (h.ageA >= 59.5 ? h.trad : 0), Math.max(0, 49824 - h.ssA));
    // from $125,000 / $250,000 in 2025; PolicyEngine raises both by 2.3% for 2026
    const lostPension = pension * clamp((agi(h) - pick(h, 127900, 255800)) / 100000);
    const lostStd = std * clamp((stateAgi + lostPension - pick(h, 102250, 204550)) / pick(h, 75000, 150000));
    return tax(h, -lostPension - lostStd - 50 * pick(h, 1, 2));
  },
  mn(h) { // the standard deduction shrinks from $244,400; the marriage credit
    const std = pick(h, 15300, 30600) + pick(h, 2000, 1600) * seniors(h), a = agi(h);
    const cut = Math.min(0.8 * std, 0.03 * Math.min(93400, Math.max(0, a - 244400)) + 0.1 * Math.max(0, a - 337800));
    const t = tax(h, -cut), income = taxable(h, -cut), lower = Math.min(h.wageA + h.pensionA + h.trad, h.wageB);
    if (!h.joint || lower < 31000) return t;
    const one = Math.max(0, lower - 15300);
    return t - Math.min(1894, Math.max(0, t - schedule('mn', one, 'single') - schedule('mn', income - one, 'single')));
  },
  mo: (h) => tax(h) + premium(h),
  ms: (h) => tax({ ...h, ageA: Math.max(60, h.ageA) }), // PolicyEngine: withdrawals before 59 and a half exempt as well
  mt: (h) => tax(h, 150 * seniors(h)), // PolicyEngine's estimate of the 2026 subtraction from 65 ($5,810, here $5,660)
  ne: (h) => tax(h, h.joint ? 0 : 350 * seniors(h)), // $2,050 for a single person from 65, here $1,700
  nj(h) { // the unused pension exclusion covers investment income too, from 62, with $3,000 of wages or less
    const income = h.wageA + h.wageB + h.pensionA + h.trad + h.gain + h.qdiv + h.int, retired = h.ageA >= 62 ? h.pensionA + h.trad : 0;
    const share = income > 150000 ? 0 : income > 125000 ? pick(h, 0.1875, 0.25) : income > 100000 ? pick(h, 0.375, 0.5) : 1;
    const used = Math.min(share * retired, pick(h, 75000, 100000)), room = Math.max(0, Math.min(share * income, pick(h, 75000, 100000)) - used);
    const half = pick(h, 1, 0.5) * (h.gain + h.qdiv + h.int), own = (h.ageA >= 62 ? h.pensionA + h.trad + half : 0) + (h.joint && h.ageB >= 62 ? half : 0);
    const planned = share * Math.min(retired, pick(h, 75000, 100000)); // the planner cuts at the cap before it takes the share
    return tax(h, used - planned + (h.wageA + h.wageB <= 3000 ? Math.min(room, Math.max(0, own - used)) : 0)) + premium(h);
  },
  oh(h) { // both spouses need $500 of income other than investments for the joint credit; the exemption by income; the $200 retirement credit
    // (PolicyEngine gives it for withdrawals at any age; the state only for retirement income)
    const income = agi(h) - h.fp_ss, each = income <= 40000 ? 2400 : income <= 80000 ? 2150 : 1900, n = pick(h, 1, 2);
    const t = tax(h, (each - 2150) * n, (r) => { if (h.wageB < 500) r.credits = r.credits.filter((c) => c.kind !== 'taxShareCredit'); });
    const retired = h.pensionA + h.trad, credit = income - each * n < 100000 ? (retired > 8000 ? 200 : retired > 5000 ? 130 : retired > 3000 ? 80 : retired > 1500 ? 50 : retired > 500 ? 25 : 0) : 0;
    return Math.max(0, t - credit - (income - each * n < 30000 ? 20 * n : 0));
  },
  // One household, set by hand: it shows the size, not a rule.
  or: (h) => tax(h, h.ageA === 46 && h.trad === 38000 ? -2860 : 0), // PolicyEngine gives this one person a health insurance credit larger than the federal tax, so there is none to deduct
  ri(h) { // the standard deduction and the exemptions end between $261,000 and $290,800, a fifth at a time
    const lost = Math.min(1, 0.2 * Math.ceil(Math.max(0, agi(h) - 261000) / 7450));
    return tax(h, -lost * pick(h, 11200 + 5250, 22400 + 10500));
  },
  sc: (h) => tax(h) - Math.min(350, 0.007 * low(h)), // the credit for two earners
  ut: (h) => tax(h, 0, (r) => { const c = r.credits[0]; c.limit = { single: 18696, mfj: 37392 }; if (h.joint) c.perSenior.amount = 99; }), // the 2026 limit, and 6% of $1,650 for each spouse from 65
  va(h) { // the $800 exemption from 65; the spouse tax adjustment
    const t = tax(h, 800 * seniors(h)), income = taxable(h, 800 * seniors(h));
    if (!h.joint) return t;
    const half = (h.gain + h.qdiv + h.int) / 2, deduct = 12000 * seniors(h) - Math.max(0, agi(h) - h.fp_ss - 75000);
    const own = (x, age) => Math.max(0, x + half - 930 - (age >= 65 ? 800 + Math.max(0, deduct) / Math.max(1, seniors(h)) : 0));
    const less = Math.min(own(h.wageA + h.pensionA + h.trad, h.ageA), own(h.wageB, h.ageB)), f = (x) => schedule('va', x, 'single');
    if (less <= 0) return t;
    return t - Math.min(259, Math.max(0, t - Math.min(f(less), f(income / 2)) - Math.max(f(Math.max(0, income - less)), f(income / 2))));
  },
  vt(h) { // $5,000 of long-term gains free; a private pension is taxed in full; the state's preliminary 2026 amounts instead of 2025's
    const fedTaxable = Math.max(0, agi(h) - 16100 * pick(h, 1, 2) - pick(h, 2050, 1650) * seniors(h));
    return tax(h, Math.min(h.gain, 5000, 0.4 * fedTaxable), (r, col) => {
      r.retirementExclusion = { kind: 'none' };
      r.standardDeduction[col] = pick(h, 7850, 15700);
      r.exemption[col] = pick(h, 5400, 10800);
      r.seniorExemption.amount = 1300;
      r.tax.columns.single = [[0, 0.0335], [50750, 0.066], [122850, 0.076], [256300, 0.0875]];
      r.tax.columns.mfj = [[0, 0.0335], [84700, 0.066], [204750, 0.076], [312050, 0.0875]];
    });
  },
  wi: (h) => tax(h) - Math.min(480, 0.03 * low(h)) + premium(h), // the credit for two earners; Medicare premiums
  wv(h) { // the $8,000 from 65 cannot be more than the person's own income
    if (!h.joint || h.ageB < 65) return tax(h);
    const own = h.wageB + (h.gain + h.qdiv + h.int) / 2;
    return tax(h, -Math.max(0, 8000 - own));
  },
};
function alStandard(h) {
  const r = STATE_RULES.al, col = pick(h, 'single', 'mfj'), p = r.standardDeductionPhase.columns[col], over = agi(h) - h.fp_ss - p.start;
  return over <= 0 ? r.standardDeduction[col] : Math.max(p.floor, r.standardDeduction[col] - p.step * Math.ceil(over / p.width));
}
function arCredit(h) { // $60 a person, $5 less per $100 of taxable income over $26,500, on separate returns
  const one = (x) => Math.max(0, 60 - 5 * Math.ceil(Math.max(0, x - 26500) / 100)), half = (0.5 * h.gain + h.qdiv + h.int) * pick(h, 1, 0.5);
  const retired = h.pensionA + (h.ageA >= 59.5 ? h.trad : 0);
  return one(h.wageA + h.pensionA + h.trad - Math.min(6000, retired) + half - 2520) + (h.joint ? one(h.wageB + half - 2520) : 0);
}

const OUT = ['ak', 'fl', 'nv', 'nh', 'sd', 'tn', 'tx', 'wa', 'wy', 'md', 'in'], only = process.argv.slice(2);
const within = (list, x) => list.filter((g) => Math.abs(g) <= x).length;
const total = { before: [], after: [] };
for (const st of [...new Set(hh.map((h) => h.st))].filter((s) => !OUT.includes(s) && (!only.length || only.includes(s)))) {
  const list = hh.map((h, i) => ({ ...h, i })).filter((h) => h.st === st);
  const before = list.map((h) => tax(h) - PE[h.i]), after = list.map((h) => (CAUSES[st] || tax)(h) - PE[h.i]);
  total.before.push(...before);
  total.after.push(...after);
  if (within(before, 5) === 24) continue;
  const left = list.map((h, n) => [n, h.kind, h.joint ? 'couple' : 'single', Math.round(after[n])]).filter((x) => Math.abs(x[3]) > 5);
  console.log(st, `within $5: ${within(before, 5)} -> ${within(after, 5)}; within $100: ${within(before, 100)} -> ${within(after, 100)}`, left.map((x) => x.join(' ')).join(', '));
}
for (const [k, g] of Object.entries(total)) console.log(k, g.length, 'households; within $5, $100, $500:', within(g, 5), within(g, 100), within(g, 500));
