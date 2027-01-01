// The register of checks (docs/validation/README.md) for the "What has been checked" page: its tables, row by row, beside a plain-language
// text per row from docs/help/register.json. A row without a text, or a text without a row, is a problem the help test reports.
const LEVELS = {
  A: { short: 'Checked against an official example or page', long: 'An official worked example, form or page, or a person with the relevant training.' },
  B: { short: 'Checked against outside software or data', long: 'Software or data written by other people.' },
  C: { short: 'Checked by a second calculation', long: 'A second calculation written for the check, by the same kind of AI that wrote the planner. It finds slips, not a misunderstanding both share.' },
  D: { short: "Covered by the planner's own tests", long: "The planner's own automatic tests." },
};
const { longDate } = require('../build-info');
const clean = (s) => s.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`([^`]+)`/g, '$1').trim();
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function tableAfter(text, heading) {
  const at = text.indexOf(`\n## ${heading}\n`);
  if (at < 0) return null;
  const rows = [];
  for (const line of text.slice(at + heading.length + 5).split('\n')) {
    if (/^\|/.test(line)) rows.push(line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
    else if (rows.length) break;
    else if (/^## /.test(line)) break;
  }
  return rows.slice(2);
}

function read(text, plain) {
  const problems = [];
  const rowsOf = (country, name) => {
    const table = tableAfter(text, `What has been checked (${name})`);
    if (!table) throw new Error(`docs/validation/README.md: the table "What has been checked (${name})" is missing`);
    return table.map((cells) => [country, ...cells]);
  };
  const rows = [...rowsOf('us', 'US'), ...rowsOf('canada', 'Canada')].map(([country, area, against, level, version, result, weak, date]) => {
    const key = clean(area);
    if (!plain.rows[key]) problems.push(`docs/help/register.json has no plain text for the register's row "${key}"`);
    const dates = (date ?? '').split(/,\s*/);
    for (const d of dates) if (!/^\d{4}-\d\d-\d\d$/.test(d) || d > new Date(Date.now() + 864e5).toISOString().slice(0, 10)) problems.push(`the register's row "${key}" has no date, or one in the future ("${d}")`);
    return { key, country, dates, id: slug(key).slice(0, 60), against: clean(against), level, version, result: clean(result), weak: clean(weak ?? ''), plain: plain.rows[key] ?? { title: key, what: '', result: clean(result), weak: clean(weak ?? '') } };
  });
  for (const key of Object.keys(plain.rows)) if (!rows.some((r) => r.key === key)) problems.push(`docs/help/register.json describes "${key}", which is not in the register`);
  for (const r of rows) if (!LEVELS[r.level]) problems.push(`the register's row "${r.key}" has the unknown level "${r.level}"`);
  const official = (tableAfter(text, 'Read on the official page') ?? []).map(([rule, page, level, result]) => ({ rule: clean(rule), page: clean(page), url: /\((https?:[^)]+)\)/.exec(page)?.[1] ?? '', level, result: clean(result) }));
  const todo = (tableAfter(text, 'Still to do, in order') ?? []).map(([n, check, why, who]) => ({ n, check: clean(check), why: clean(why), who: clean(who) }));
  for (const t of todo) if (!plain.todo[t.n]) problems.push(`docs/help/register.json has no plain text for the register's to-do ${t.n} ("${t.check.slice(0, 50)}")`);
  for (const n of Object.keys(plain.todo)) if (!todo.some((t) => t.n === n)) problems.push(`docs/help/register.json describes the to-do ${n}, which is not in the register`);
  // The newest check of each planner: what the trust page calls the most recent one.
  const newest = (country) => rows.filter((r) => r.country === country).flatMap((r) => r.dates).sort().pop();
  const dates = { us: newest('us'), canada: newest('canada') };
  const heading = /\((\d{4}-\d\d-\d\d), US V\d+\)/.exec(text)?.[1];
  if (heading !== dates.us) problems.push(`docs/validation/README.md: the heading says ${heading}, the newest US check is of ${dates.us}`);
  return { rows, official, todo, problems, dates, plain };
}

const html = (reg, { escapeHtml: h, country = 'us' }) => reg.rows.filter((r) => r.country === country).map((r) => `<section class="check" id="checks/${r.id}"><h3>${h(r.plain.title)}</h3><p>${h(r.plain.what)}</p><dl class="facts"><dt>Compared with</dt><dd>${h(r.against)}</dd><dt>Kind of check</dt><dd>${h(LEVELS[r.level]?.long ?? r.level)}</dd><dt>When</dt><dd>${country === 'us' ? 'US' : 'Canadian'} planner ${h(r.version)}, ${h(r.dates.map(longDate).join(' and '))}</dd><dt>Result</dt><dd>${h(r.plain.result)}</dd><dt>Weak point</dt><dd>${h(r.plain.weak)}</dd></dl></section>`).join('')
  + (country === 'us' && reg.official.length ? `<h2 id="checks/official">Rules read on the official page</h2>${reg.official.map((o) => `<p><strong>${h(o.rule)}.</strong> <a href="${h(o.url)}" target="_blank" rel="noopener">${h(o.page.split(',')[0])}</a>. ${h(o.result)}.</p>`).join('')}` : '');
const todoHtml = (reg, { escapeHtml: h }) => `<ol>${reg.todo.map((t) => `<li>${h(reg.plain.todo[t.n] ?? t.check)} <span class="who">Who could do it: ${h(t.who.replace(/, or allow the host$/, ''))}.</span></li>`).join('')}</ol>`;
// Some of them by their number in the register ("14,4,3"), for another page: the texts alone.
const todoSome = (reg, only, { escapeHtml: h }) => {
  const wanted = only.split(',').map((n) => reg.todo.find((t) => t.n === n.trim()) ?? n.trim());
  for (const t of wanted) if (typeof t === 'string') reg.problems.push(`register-todo: the register has no to-do ${t}`);
  return `<ul>${wanted.filter((t) => t.n).map((t) => `<li>${h(reg.plain.todo[t.n] ?? t.check)}</li>`).join('')}</ul>`;
};

module.exports = { read, html, todoHtml, todoSome, LEVELS };
