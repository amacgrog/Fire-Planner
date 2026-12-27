// The page "Where each figure comes from": every figure of the yearly tables with its document, place and date, and the check that none
// is missing. The references are in docs/help/figure-sources.js; the amounts come from the planners' tables.
const { DOCS, US, CANADA, PROVINCES, BENEFITS, STATES } = require('../../../docs/help/figure-sources');
const { table, escapeHtml: h, slug } = require('./markdown');

const HOW = { read: 'read', worked: 'worked out', estimate: 'estimated, needs checking', second: 'second-hand', memory: 'from memory, not read' };
const MARK = 'Estimated, needs checking:';
// What a state's row for `year` estimates, in words (undefined: nothing).
const estimateOf = (r, year) => (r.schedule ?? []).find((s) => s.fromYear === year)?.estimated;
const outside = (title, url) => `<a href="${h(url)}" target="_blank" rel="noopener">${h(title)}</a>`;
const reference = ([doc, place, how = 'read'], problems) => {
  const d = DOCS[doc];
  if (!d) { problems.push(`figure-sources.js: no document is called ${doc}`); return ''; }
  if (!HOW[how]) problems.push(`figure-sources.js: "${how}" is not a way a figure was seen`);
  return `${outside(d[0], d[1])}, ${h(place)}. <span class="seen">${how === 'read' ? `Read ${h(d[2])}` : `<strong>${HOW[how].replace(/^./, (c) => c.toUpperCase())}</strong>`}.</span>`;
};
// Every leaf group of a year table: `limits` and the like by member, the rest by key.
const SPLIT = { limits: 1, amt: 1, qbi: 1, fpl: 1, qpp: 1, cpp: 1 };
const keysOf = (y) => Object.keys(y).filter((k) => k !== 'year').flatMap((k) => (SPLIT[k] ? Object.keys(y[k]).map((m) => `${k}.${m}`) : [k]));

function provenance(us, canada, year) {
  const problems = [];
  const section = (country, e, groups) => {
    const now = e.figuresFor(year), before = e.figuresFor(year - 1);
    const covered = new Set(groups.flatMap(([, rows]) => rows.flatMap((r) => r[1])));
    const have = new Set(keysOf(now));
    for (const k of have) if (!covered.has(k)) problems.push(`figure-sources.js: ${country} ${year}: ${k} has no source`);
    for (const k of covered) if (!have.has(k)) problems.push(`figure-sources.js: ${country}: ${k} is no longer in the year table`);
    if (now.year !== year) problems.push(`figure-sources.js: ${country} has no table for ${year}`);
    return groups.map(([title, rows]) => `<h3 id="figure-sources/${country}-${slug(title)}">${h(title)}</h3>${table(['Figure', `${year}, and where it stands`, `${year - 1}, and where it stands`],
      rows.map(([label, , text, a, b]) => [h(label), `<b>${h(text(now))}</b><br>${reference(a, problems)}`, `<b>${h(text(before))}</b><br>${reference(b, problems)}`]))}`).join('');
  };
  for (const [name, have, listed] of [['state', us.STATE_RULES, STATES], ['province', canada.PROVINCE_RULES, PROVINCES]]) {
    for (const k of Object.keys(have)) if (!listed[k]) problems.push(`figure-sources.js: the ${name} ${k} has no source`);
    for (const k of Object.keys(listed)) if (!have[k]) problems.push(`figure-sources.js: there is no ${name} ${k}`);
  }
  const rules = canada.benefitRules({ taxYear: year });
  for (const k of Object.keys(BENEFITS)) if (!rules[k]) problems.push(`figure-sources.js: there is no benefit ${k}`);
  const provinces = Object.keys(canada.PROVINCE_RULES).map((code) => {
    const r = canada.currentProvince({ inputs: { province: code }, taxYear: year }).rule;
    return [h(r.name), (PROVINCES[code] ?? []).map((x) => reference(x, problems)).join('<br>'), `<details class="ref"><summary>Notes</summary><p>${h(r.notes)}</p></details>`];
  });
  const benefits = Object.entries(rules).map(([id, r]) => {
    const weak = Object.entries(r.verified).filter(([, v]) => v !== 'primary').map(([k]) => k.replace(/([A-Z])/g, ' $1').toLowerCase());
    return [h(r.name), `${outside(new URL(r.source).hostname.replace(/^www\d?\./, ''), r.source)}, ${h(BENEFITS[id] ?? 'no page number recorded')}. <span class="seen">Read ${r.retrieved}.</span>`, r.asOf, r.estimated ? `<strong>Estimated, needs checking:</strong> ${h(r.estimated)}` : weak.length ? `<strong>Second-hand or worked out:</strong> ${h(weak.join(', '))}` : 'read'];
  });
  const states = Object.entries(us.STATE_RULES).map(([code, r]) => [`<a href="#state-${code}">${h(r.name)}</a>`, stateSources(code, r) + (estimateOf(r, year) ? `<br><strong>Estimated, needs checking:</strong> ${h(estimateOf(r, year))}` : '')]);
  // The page "Estimated amounts": everything a table marks as estimated, with the working from its notes.
  const why = (notes) => { const i = notes.lastIndexOf(MARK); if (i < 0) problems.push(`an estimated row's notes do not say "${MARK}": ${notes.slice(0, 60)}`); return h(notes.slice(i + MARK.length).trim().replace(/^./, (c) => c.toUpperCase())); };
  const provinceRules = Object.keys(canada.PROVINCE_RULES).map((code) => canada.currentProvince({ inputs: { province: code }, taxYear: year }).rule);
  const estimates = `<h2 id="estimates/us">United States: state income tax</h2>${table(['State', 'What is estimated', 'How it was worked out'], Object.entries(us.STATE_RULES).filter(([, r]) => estimateOf(r, year)).map(([code, r]) => [`<a href="#state-${code}">${h(r.name)}</a>`, h(estimateOf(r, year)), why(r.notes)]))}`
    + `<h2 id="estimates/canada">Canada: federal tax and CPP</h2>${table(['Figure', `Estimate for ${year}`, 'How it was worked out'], CANADA.flatMap(([, rows]) => rows).filter(([, , , a]) => a[2] === 'estimate').map(([label, , text, a]) => [h(label), h(text(canada.figuresFor(year))), reference(a, problems)]))}`
    + `<h2 id="estimates/provinces">Canada: provincial income tax</h2>${table(['Province', 'What is estimated', 'How it was worked out'], provinceRules.filter((r) => r.estimated).map((r) => [h(r.name), h(r.estimated), why(r.notes)]))}`
    + `<h2 id="estimates/benefits">Canada: benefits</h2>${table(['Benefit', 'What is estimated', 'How it was worked out', 'Official page'], Object.values(rules).filter((r) => r.estimated).map((r) => [h(r.name), h(r.estimated), why(r.notes), outside(new URL(r.source).hostname.replace(/^www\d?\./, ''), r.source)]))}`;
  const html = `<h2 id="figure-sources/us">United States: federal</h2>${section('us', us, US)}<h2 id="figure-sources/states">United States: states</h2><p>The page of each state lists its amounts and the planner’s notes, which say where a figure is second-hand.</p>${table(['State', 'Documents'], states)}`
    + `<h2 id="figure-sources/canada">Canada: federal, and Quebec’s yearly amounts</h2>${section('canada', canada, CANADA)}<h2 id="figure-sources/provinces">Canada: provincial income tax</h2>${table(['Province', `Documents for ${year}`, 'What the planner notes about them'], provinces)}`
    + `<h2 id="figure-sources/benefits">Canada: benefits</h2><p>A benefit whose new amount is not published yet has an <a href="#estimates">estimate</a> or keeps its latest amount. The last two columns say which.</p>${table(['Benefit', 'Document', 'Amounts from', 'How seen'], benefits)}`;
  return { html, estimates, problems };
}
function stateSources(code, r) {
  const [[title, place], ...more] = STATES[code] ?? [[r.source, '']];
  return [[title, r.source, place], ...more].map(([t, url, where]) => `${outside(t, url)}, ${h(where)}`).join('<br>');
}

module.exports = { provenance, stateSources, estimateOf };
