// One help page per state, written from the planner's rule table (STATE_RULES): what is taxed, the rates, the exclusions, the source.
const { table, escapeHtml: h } = require('./markdown');
const { usd, pct } = require('./figures');
const { stateSources, estimateOf } = require('./provenance');

const COLUMN = { mfj: 'joint', single: 'single', hoh: 'head of household' };
const amounts = (v) => (typeof v === 'number' ? usd(v) : Object.entries(v).map(([k, x]) => `${usd(x)} ${COLUMN[k] ?? k}`).join(', '));
const list = (parts) => `<ul>${parts.map((p) => `<li>${p}</li>`).join('')}</ul>`;

function social(ss) {
  if (ss === 'exempt') return 'Social Security is not taxed.';
  if (ss === 'taxed') return 'The part of Social Security that the federal return taxes is taxed here too.';
  if (ss.kind === 'agiPhaseOut' || ss.kind === 'agiShare') return 'Social Security is left out of the tax below an income limit, and less of it is left out above that.';
  if (ss.kind === 'agiTested') return 'Social Security is not taxed below an income limit.';
  return 'Some or all of Social Security is left out of the tax, depending on age and income.';
}
// A deduction that falls in a straight line to nothing over `width` dollars of income (one width, or one per column).
const shrinks = ({ start, width }) => `shrinks as income rises, from ${amounts(start)}, and is gone ${amounts(width)} above that.`;
function exclusion(e) {
  if (e.kind === 'none') return 'There is no general exclusion for pensions or for withdrawals from retirement accounts in this estimate.';
  if (e.kind !== 'perPerson') return 'Retirement income can be left out of the tax, less of it as income rises.';
  const what = [e.applies.pension && 'pensions', e.applies.traditional && (e.applies.employerPlanOnly ? '401(k) withdrawals (not IRA withdrawals)' : 'withdrawals from traditional accounts'), e.applies.investment && 'investment income'].filter(Boolean).join(', ');
  const caps = e.tiers.map(([age, cap]) => `${cap === null ? 'no limit' : `up to ${amounts(cap)}`}${age > 0 ? ` from age ${age}` : ''}`).join('; ');
  return `Each person can leave out ${what || 'some retirement income'}: ${caps}.${e.reducedBy && e.reducedBy !== 'none' ? ' Social Security already left out counts against that limit.' : ''}${e.share ? ' The amount shrinks as income rises.' : ''}${e.phaseOut ? ` That amount ${shrinks(e.phaseOut)}` : ''}${e.applies.conversionTaxed ? ' A Roth conversion does not count.' : ''}`;
}

// A deduction that loses a fifth for each step of income (Rhode Island), in words.
const fifths = (p) => `loses a fifth for each ${usd(p.width)} of income, or part of it, over ${usd(p.start)}. Nothing is left over ${usd(p.start + 4 * p.width)}.`;

// The taxes on top of the rates (`additions`), in words. A rate that a later line takes back (Arkansas) is a step, not a tax of its own.
function extras(additions) {
  const over = additions.filter((a) => a.kind === 'threshold' || a.kind === 'agiExcess');
  return additions.flatMap((a) => {
    if (!over.includes(a)) return a.label ? [`${a.label}.`] : [];
    if (a.rate < 0) return [];
    const back = over.find((b) => b.rate === -a.rate);
    if (back) return [`Between ${amounts(a.threshold)} and ${amounts(back.threshold)} of taxable income the tax rises faster, until the lower rates of small incomes are paid back.`];
    return [`${pct(a.rate, 2)} more on ${a.kind === 'agiExcess' ? 'income' : 'taxable income'} over ${amounts(a.threshold)}.`];
  });
}

// The row a plan starting in `year` reads: the scheduled changes that have arrived, laid over it in order.
const rowFor = (r, year) => (r.schedule ?? []).filter((s) => s.fromYear <= year).reduce((row, { fromYear, baseYear, estimated, ...over }) => ({ ...row, ...over }), r);

function statePages(rules, year) {
  return Object.entries(rules).map(([code, base]) => {
    const r = rowFor(base, year), later = (base.schedule ?? []).filter((s) => s.fromYear > year).map((s) => s.fromYear);
    const amountsOf = r === base ? r.asOf : year;
    const none = r.tax.kind === 'none';
    const parts = [], estimate = estimateOf(base, year);
    if (estimate) parts.push(`<div class="note"><p><strong>Estimated, needs checking.</strong> ${h(r.name)} had not published these amounts for ${year} on December 26, 2026: ${h(estimate)}. The planner worked them out from the state’s own rule for raising them. The notes at the end of the page show how. <a href="#estimates">All the estimates</a>.</p></div>`);
    if (none) parts.push('<p>This state has no income tax on pay, pensions or withdrawals, so the planner charges none for them.</p>');
    else if (r.tax.kind === 'flat') parts.push(`<p>One rate for everyone: <strong>${pct(r.tax.rate, 4)}</strong>.</p>`);
    else {
      const cols = Object.entries(r.tax.columns);
      for (const [k, b] of cols) parts.push(table([cols.length > 1 ? `Income above, ${COLUMN[k] ?? k}` : 'Income above', 'Rate'], b.map(([from, rate]) => [usd(from), pct(rate, 4)])));
    }
    if (!none) {
      parts.push('<h2>What is taxed and what is not</h2>');
      const facts = [social(r.base.socialSecurity), exclusion(r.retirementExclusion)];
      if (r.base.gainsRate !== null) facts.push('Long-term gains have a rate of their own.');
      else facts.push(r.base.gainsIncluded === 1 ? 'Long-term gains are taxed like other income.' : `${pct(r.base.gainsIncluded)} of long-term gains is taxed.`);
      if (r.base.spouses) facts.push('A couple can be taxed separately on one return; the planner does that when it costs less.');
      const ded = Object.entries(r.standardDeduction).filter(([, v]) => v > 0), ex = Object.entries(r.exemption).filter(([, v]) => v > 0);
      if (r.federalConformity.standardDeduction) facts.push('It uses the federal standard deduction.');
      else if (ded.length) facts.push(`Standard deduction: ${ded.map(([k, v]) => `${usd(v)} ${COLUMN[k] ?? k}`).join(', ')}.`);
      if (r.standardDeductionPhase.kind === 'fraction') facts.push(`The standard deduction ${shrinks(r.standardDeductionPhase)}`);
      if (r.standardDeductionPhase.kind === 'fifths') facts.push(`The standard deduction ${fifths(r.standardDeductionPhase)}`);
      if (r.standardDeductionPhase.kind === 'limit') facts.push(`With federal income over ${usd(r.standardDeductionPhase.over)} the deduction is at most ${amounts(r.standardDeductionPhase.limit)}.`);
      if (ex.length) facts.push(`Personal exemption: ${ex.map(([k, v]) => `${usd(v)} ${COLUMN[k] ?? k}`).join(', ')}.`);
      if (r.exemptionPhaseOut.kind === 'fraction') facts.push(`The personal exemption ${shrinks(r.exemptionPhaseOut)}`);
      if (r.exemptionPhaseOut.kind === 'fifths') facts.push(`Each personal exemption ${fifths(r.exemptionPhaseOut)}`);
      facts.push(...extras(r.additions).map(h));
      for (const c of r.credits) facts.push(`Credit: ${h(c.label)}${c.refundable ? ' (paid out even if you owe no tax)' : ''}.`);
      if (typeof r.localTax === 'object') facts.push(`An average local income tax of ${pct(r.localTax.rate)} is added.`);
      else facts.push('City and county income taxes are not included.');
      parts.push(list(facts));
    } else if (r.additions.length) parts.push(`<p>It does tax some other income: ${r.additions.map((a) => (a.rate ? pct(a.rate) : 'see the notes')).join(', ')}. The notes below say on what.</p>`);
    const weak = /secondary|memory|not confirmed|unconfirmed|excerpt/i.test(r.notes ?? '');
    parts.push(`<h2>Where this comes from</h2><p>${stateSources(code, r)}</p><p>Amounts of ${amountsOf}${estimate ? ', the estimated ones above included' : ''}.${later.length ? ` The planner also has changes already set by law for ${later.join(', ')}.` : ''}${weak ? ' <strong>Some of the figures came from a second-hand source, a search excerpt or memory</strong>; the notes say which.' : ''}</p>`);
    if (r.notes) parts.push(`<details class="ref"><summary>The planner's own notes on ${h(r.name)}</summary><p>${h(r.notes)}</p></details>`);
    return { id: `state-${code}`, title: `${r.name} income tax`, summary: none ? 'No tax on ordinary income.' : `How the planner estimates it, ${amountsOf} amounts${estimate ? ', some of them estimated' : ''}. A simplified estimate, not a return.`, html: parts.join('\n') };
  });
}

module.exports = { statePages };
