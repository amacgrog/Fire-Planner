#!/usr/bin/env node
// Generates docs/province-tax-rules.md, the review artifact for the Canadian provincial tax table, from the
// PROVINCE_RULES block in the planner source under src/canada/ (between the `PROVINCE_RULES:begin` / `end` comments, which
// holds pure literals). One row per province with every rule and its source.
//
//   node scripts/gen-province-rules.js           write docs/province-tax-rules.md
//   node scripts/gen-province-rules.js --check   exit 1 if the file is stale (run by `npm test`)
//
// Not needed to run the planner. Line endings are ignored when comparing (the working tree is CRLF).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const { findMarkerSource } = require('./lib/marker-source');
const SOURCE = findMarkerSource(root, 'canada', 'PROVINCE_RULES');
const OUT = path.join(root, 'docs', 'province-tax-rules.md');
const norm = (s) => s.replace(/\r\n/g, '\n');

function loadRules() {
  const html = norm(SOURCE.text);
  const a = html.indexOf('// PROVINCE_RULES:begin'),
    b = html.indexOf('// PROVINCE_RULES:end');
  if (a < 0 || b < a) throw new Error(`PROVINCE_RULES markers not found in ${SOURCE.file}`);
  return vm.runInNewContext(html.slice(a, b) + '\nPROVINCE_RULES;');
}
// The fields that change for 2027, per province (the second marker block).
function loadChanges() {
  const html = norm(SOURCE.text);
  const a = html.indexOf('// PROVINCE_CHANGES_2027:begin'),
    b = html.indexOf('// PROVINCE_CHANGES_2027:end');
  if (a < 0 || b < a) throw new Error(`PROVINCE_CHANGES_2027 markers not found in ${SOURCE.file}`);
  return vm.runInNewContext(html.slice(a, b) + '\nPROVINCE_CHANGES_2027;');
}
const T4127_2027 = 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/payroll-deductions-t4127-payroll-deductions-formulas/t4127-jan-124th-edition-effective-january-1-2027/t4127-jan-payroll-deductions-formulas-computer-programs.html';

const money = (n) => '$' + Number(n).toLocaleString('en-US');
const pct = (r) => +(r * 100).toFixed(4) + '%';
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function indexingText(ix) {
  const held = ix.pausedTo ? `; held still through ${ix.pausedTo}` : ix.capsFixedFrom < Infinity ? `; bracket tops from ${money(ix.capsFixedFrom)} up are fixed` : '';
  ix = Object.fromEntries(Object.entries(ix).filter(([k]) => k !== 'pausedTo' && k !== 'capsFixedFrom'));
  const on = Object.entries(ix).filter(([, v]) => v).map(([k]) => k.replace(/Indexed$/, ''));
  const off = Object.entries(ix).filter(([, v]) => !v).map(([k]) => k.replace(/Indexed$/, ''));
  if (!off.length) return 'all indexed' + held;
  if (!on.length) return 'none indexed';
  return `indexed: ${on.join(', ')}; not indexed: ${off.join(', ')}${held}`;
}
function bpaText(b) {
  return money(b.amount) + (b.phase ? ` (reduced to ${money(b.phase.floor)} between ${money(b.phase.start)} and ${money(b.phase.end)} net income)` : '');
}
// 7N N3: the amount, with the spouse (or dependant) income free up to a threshold; Saskatchewan also has a child amount.
function spouseText(r) {
  if (!r.spouse) return 'none (Quebec has no spouse amount)';
  const s = r.spouse;
  return money(s.amount) + (s.threshold ? `, nil at net income ${money(s.amount + s.threshold)} (free to ${money(s.threshold)})` : `, less the net income (nil at ${money(s.amount)})`) + (r.childAmount ? `; child amount ${money(r.childAmount.amount)} each (under ${r.childAmount.maxAge + 1})` : '');
}
// 7N N8: the probate fee schedule (estate value passing through probate).
function probateText(p) {
  if (!p.steps.length && !p.bands.length && !p.base) return 'none';
  const parts = p.steps.map(([limit, fee]) => `${fee ? money(fee) : 'nil'} up to ${money(limit)}`);
  if (p.bands.length || p.steps.length) {
    const bands = p.bands.map(([from, rate]) => `${money(rate)} per $1,000 over ${money(from)}`).join(', ');
    parts.push((p.base ? `${money(p.base)} then ` : '') + (bands || 'flat'));
  }
  return parts.join('; ');
}
// 7N N6: the low-income tax reduction, as the form states it.
function liText(l) {
  if (!l) return 'none';
  if (l.kind === 'perReturn') return `per return: ${l.multiplier} x (${money(l.basic)} + ${money(l.child)} per dependent child) less the tax, off the tax`;
  if (l.kind === 'income') return `${money(l.basic)} less ${pct(l.rate)} of net income over ${money(l.base)}, off the tax`;
  const parts = [`basic ${money(l.basic)}`, `spouse ${money(l.spouse)}`, `eligible dependant ${money(l.dependant)}`];
  if (l.child) parts.push(`${money(l.child)} per dependent child`);
  if (l.age) parts.push(`${money(l.age)} each at 65+`);
  return `family: ${parts.join(', ')} less ${pct(l.rate)} of adjusted family income over ${money(l.base)}${l.baseWithDependants ? ` (${money(l.baseWithDependants)} with a spouse or dependant)` : ''}, limited to the family's tax${l.eligibility ? `; only if single income under ${money(l.eligibility.singleBelow)} or family income under ${money(l.eligibility.familyBelow)}` : ''}${l.ageTaxCredit ? `; plus a ${money(l.ageTaxCredit.amount)} age tax credit at 65+ under ${money(l.ageTaxCredit.incomeBelow)}` : ''}`;
}
function ageText(a, pooled) {
  if (!a && pooled) return 'pooled with the retirement-income and living-alone amounts (see Quebec below)';
  if (!a) return 'not modeled';
  return `${money(a.amount)}, reduced ${pct(a.rate)} of net income over ${money(a.threshold)}` + (a.supplement ? `, plus ${money(a.supplement)} supplement (not reduced)` : '');
}
function verifiedText(v) {
  return Object.entries(v).map(([k, s]) => `${k}: ${s}`).join(', ');
}

function generate(rules, changes) {
  const codes = Object.keys(rules);
  const L = [];
  L.push('# Provincial income tax rules (generated)');
  L.push('');
  L.push('Generated by `node scripts/gen-province-rules.js` from `PROVINCE_RULES` in `' + SOURCE.file + '`; do not edit by hand.');
  L.push('`npm test` fails if this file is stale. Amounts are 2026 dollars; the last section lists what changes for 2027. Each row says, per family, whether its figures were read on a');
  L.push('primary page (a province or CRA page) or only on a secondary one (TaxTips and similar); see the Batch 7 notes in docs/next-batches-plan.md.');
  L.push('');
  L.push(`${codes.length} provinces (the three territories are out of scope).`);
  L.push('');
  L.push('**Credits.** Every non-refundable amount is worth the province\'s lowest bracket rate (`creditRate`) and comes off the tax, floored at zero.');
  L.push('Provincial credits never reduce federal tax and the reverse. **Not modeled (documented gaps):** non-eligible Canadian dividends (taxed like interest),');
  L.push('Quebec\'s own transfer of a spouse\'s unused credits (every other province\'s, and the federal one, are modeled), paid benefits (7L), and territorial taxes.');
  L.push('');
  L.push('## Rules');
  L.push('');
  L.push('| Code | Province | Credit rate | Basic personal amount | Age amount | Pension amount | Spouse / eligible dependant amount | Eligible dividend credit | Surtax / premium | Employee pension plan contribution | EI premium | Home buyers amount | Medical expenses | Low-income tax reduction | Health contributions | Probate fee | Indexing | Sources |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const c of codes) {
    const r = rules[c];
    const extra = [r.surtax ? `surtax ${pct(r.surtax.firstRate)} over ${money(r.surtax.first)}, ${pct(r.surtax.secondRate)} over ${money(r.surtax.second)}` : '', r.healthPremium ? 'income-tested health premium (up to $900)' : ''].filter(Boolean).join('; ') || 'none';
    L.push(
      '| ' +
        [
          c.toUpperCase(),
          r.name,
          pct(r.creditRate),
          bpaText(r.bpa),
          ageText(r.age, r.pooled),
          r.pension ? money(r.pension.amount) : r.pooled ? `retirement income ${money(r.pooled.retirementAmount)} (pooled)` : 'not modeled',
          spouseText(r),
          pct(r.dividend.eligible) + ' of the grossed-up dividend',
          extra,
          (r.pooled ? 'QPP ' : 'CPP ') + pct(r.payroll.pensionRate) + ' on earnings from $3,500 to $74,600, then 4% to $85,000' + (r.payroll.premium ? `; QPIP ${pct(r.payroll.premium.rate)} on earnings up to ${money(r.payroll.premium.max)} (its own ceiling)` : ''),
          pct(r.payroll.eiRate) + ' to $68,900 (a credit; Quebec: federal credit only)',
          r.homeBuyer ? money(r.homeBuyer.amount) + ' (first-time buyer, purchase year)' : 'none',
          r.medical.familyIncome ? 'expenses over 3% of family income (no dollar floor)' : 'expenses over the lesser of 3% of net income and ' + money(r.medical.threshold) + (r.careAtHome ? '; refundable Seniors Care at Home credit: ' + pct(r.careAtHome.rate) + ' of up to ' + money(r.careAtHome.maxExpenses) + ' (age ' + r.careAtHome.age + '+), less ' + pct(r.careAtHome.reductionRate) + ' of family net income over ' + money(r.careAtHome.startIncome) : ''),
          liText(r.lowIncomeReduction),
          r.healthContributions ? `Health Services Fund ${pct(r.healthContributions.hsf.rate)} of non-employment income over ${money(r.healthContributions.hsf.t1)} (to ${money(r.healthContributions.hsf.cap1)}, then over ${money(r.healthContributions.hsf.t2)} to ${money(r.healthContributions.hsf.cap2)}); RAMQ drug premium for each retired adult, up to ${money(r.healthContributions.ramq.max)}` : 'none',
          probateText(r.probate),
          indexingText(r.indexing),
          `[${r.asOf}, retrieved ${r.retrieved}](${r.source})${r.amountsSource !== r.source ? `; amounts: [${r.amountsSource}](${r.amountsSource})` : ''}; ${verifiedText(r.verified)}`,
        ]
          .map(cell)
          .join(' | ') +
        ' |',
    );
  }
  L.push('');
  L.push('## Quebec pooled amounts');
  L.push('');
  for (const c of codes) if (rules[c].pooled) { const p = rules[c].pooled; L.push(`- **${c.toUpperCase()}**: age ${money(p.ageAmount)} (65+), retirement income the lesser of ${money(p.retirementAmount)} and ${p.retirementMultiplier} times the qualifying retirement income, living alone ${money(p.livingAlone)} (single filers and survivors); the total is reduced by ${pct(p.reductionRate)} of family net income over ${money(p.reductionThreshold)} (for a couple the two spouses' amounts are added and reduced once), then taken at the credit rate.`); }
  L.push('');
  L.push('## Notes');
  L.push('');
  for (const c of codes) if (rules[c].notes) L.push(`- **${c.toUpperCase()}**: ${rules[c].notes}`);
  L.push('');
  L.push('## Brackets');
  L.push('');
  L.push('Upper limit of each bracket and its rate; the last bracket is open-ended.');
  L.push('');
  for (const c of codes) {
    const r = rules[c];
    L.push(`- **${c.toUpperCase()}** ${r.name}: ` + r.brackets.map(([cap, rate]) => `${cap === Infinity ? 'above' : 'to ' + money(cap)} ${pct(rate)}`).join('; '));
  }
  L.push('');
  L.push('## Changes for 2027');
  L.push('');
  L.push('The fields a plan that starts in 2027 or later reads in place of the ones above (`PROVINCE_CHANGES_2027`); every other field keeps its 2026');
  L.push(`value. Source unless a row names another: [CRA T4127, 124th edition](${T4127_2027}) and the 2027 TD1 forms, read 2026-12-23.`);
  L.push('');
  for (const c of codes) {
    const { notes, source, amountsSource, estimated, ...fields } = changes[c];
    L.push(`- **${c.toUpperCase()}** ${rules[c].name}${estimated ? ` (**estimated, needs checking:** ${estimated})` : ''}: ${notes}${source ? ` Source: ${source}` : ''}`);
    for (const [k, v] of Object.entries(fields)) L.push(`  - ${k}: \`${JSON.stringify(v, (key, x) => (x === Infinity ? 'above' : x))}\``);
  }
  L.push('');
  return L.join('\n');
}

const text = generate(loadRules(), loadChanges());
if (process.argv.includes('--check')) {
  const have = fs.existsSync(OUT) ? norm(fs.readFileSync(OUT, 'utf8')) : '';
  if (have !== text) {
    console.error('docs/province-tax-rules.md is stale. Run: node scripts/gen-province-rules.js');
    process.exit(1);
  }
  console.log('province tax rules doc is current');
} else {
  fs.writeFileSync(OUT, text);
  console.log('wrote ' + path.relative(root, OUT));
}
