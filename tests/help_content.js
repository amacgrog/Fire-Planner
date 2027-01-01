// The help (docs/help/, built into dist/Help.html): nothing in it may be broken, missing or out of step with the planners.
//   node tests/help_content.js
// It fails when a link leads nowhere, a quoted button name is not on the page, a worked example's hand figure and the planner's answer
// differ, a claim about an example plan is untrue, a register row has no plain text, a new input, list, control or result card is on no
// help page (list its id in the `covers` line of the page that explains it), an abbreviation is not in the glossary, or Help.html loads
// anything from outside. `npm test` runs it after the build.
const fs = require('fs');
const path = require('path');
const { buildHelp } = require('../scripts/lib/help/index.js');
const { formulaHtml } = require('../scripts/lib/help/math.js');
const { abbreviations } = require('../scripts/lib/help/abbreviations.js');
const { readPage } = require('../scripts/lib/help/markup.js');

const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
// Controls that need no line of their own, with the reason.
const NO_ENTRY = [[/^wizard/, 'the set-up window repeats the sidebar\'s boxes: page "start"']];
// Capitals that are no term: codes, names spelled out where they stand, and words in capitals.
const NOT_TERMS = new Set('AL FL KS SC TN WY BC PEI NYU README'.split(' '));

(async () => {
  const { model, html } = await buildHelp();
  const errors = [...model.problems];
  const excused = (id) => NO_ENTRY.some(([re]) => re.test(id));
  for (const country of ['us', 'canada']) {
    const has = (id) => model.covers[country].has(id) || (country === 'canada' && model.covers.us.has(id));
    const wanted = new Set();
    for (const g of model.groups[country]) for (const item of g.items) for (const id of item.list ? [`list:${item.list}`] : item.ids ?? []) wanted.add(id);
    for (const c of model.controls[country]) wanted.add(c.id);
    for (const id of wanted) if (!has(id) && !excused(id)) errors.push(`${country}: ${id} is on no help page (add it to a page's covers line)`);
  }
  const cards = [...read('src/shared/ui/layout/card-layout.js').matchAll(/\{ id: '(\w+Card)', title:/g)].map((m) => m[1]);
  if (cards.length < 10) errors.push('the result cards could not be read from card-layout.js');
  for (const id of cards) if (!model.covers.us.has(id)) errors.push(`the result card ${id} is on no help page`);
  for (const m of read('src/shared/ui/layout/help-links.js').matchAll(/: '([a-z0-9-]+)'/g)) if (!model.pages.some((p) => p.id === m[1])) errors.push(`help-links.js names the page ${m[1]}, which does not exist`);
  for (const f of ['index.html', 'src/us/index.html', 'src/canada/index.html']) for (const m of read(f).matchAll(/Help\.html#([\w/-]+)/g)) if (!html.includes(` id="${m[1]}"`)) errors.push(`${f} links to Help.html#${m[1]}, which does not exist`);

  // The "Checked" line of each verdict and of the landing page claims nothing the register of checks does not say: each of its figures is in the plain text of a row.
  const plain = JSON.parse(read('docs/help/register.json')).rows;
  for (const [f, keys] of [['index.html', ['Federal income tax, 2026 and 2027']], ['src/us/index.html', ['Federal income tax, 2026 and 2027']], ['src/canada/index.html', ['Canada: income tax']]]) {
    const line = (f === 'index.html' ? /<b>Checked:<\/b>(.*?)<a / : /id="planVerdictChecked">(.*?)<a /).exec(read(f))?.[1] ?? '', said = keys.map((k) => `${plain[k]?.what} ${plain[k]?.result}`).join(' ');
    const figures = line.match(/\$?\d[\d,]*/g) ?? [];
    if (!figures.length) errors.push(`${f}: the "Checked" line was not found or has no figure`);
    for (const n of figures) if (!new RegExp(`(?<![\\d,])${n.replace('$', '\\$')}(?![\\d]|,\\d)`).test(said)) errors.push(`${f}: the "Checked" line says ${n}, which is not in the register's row`);
  }

  // The formulas' notation: a division is a fraction, never ÷ in a line of text, and a slip stops the build.
  const f = (l) => formulaHtml([l], (t) => t), words = (l) => f(l).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  for (const [src, said] of [
    ['a × \\frac{b + c}{35 × 12} − d', 'a × ((b + c) divided by (35 × 12)) − d'],
    ['x = \\smaller{years}{\\frac{a}{b}}', 'x = the smaller of (years, and (a divided by b))'],
    ['(1 + r)^{n + 1}', '(1 + r) to the power (n + 1)'],
    ['y = \\cases{1 & if a \\\\ 2 & if b}', 'y = 1, if a; 2, if b;'],
  ]) if (words(src) !== said) errors.push(`formula notation: "${src}" says "${words(src)}", not "${said}"`);
  for (const bad of ['a ÷ b', 'a^2', '\\frac{a}', '\\frac{a}{b', '\\farc{a}{b}', 'a } b', 'a { b }', '\\cases{a \\\\ b & c}']) {
    let threw = false;
    try { f(bad); } catch { threw = true; }
    if (!threw) errors.push(`formula notation: "${bad}" was accepted`);
  }
  if ((html.match(/<div class="eq">[^]*?<\/div>/g) ?? []).some((e) => /÷|\\[a-z]|\{\{/.test(e))) errors.push('a formula shows ÷ or raw notation');

  // A page about a top bar button uses the button's own name.
  const topbar = ['src/us/index.html', ...fs.readdirSync(path.join(ROOT, 'src/shared/partials')).map((f) => `src/shared/partials/${f}`)].map(read).join('\n');
  for (const id of ['wizardBtn', 'exampleBtn', 'resetBtn', 'printReportBtn', 'exportCsvBtn', 'undoBtn']) {
    const name = new RegExp(`id="${id}"[^>]*>[^<\\p{L}]*([^<]+)<`, 'u').exec(topbar)?.[1].trim();
    const page = model.pages.find((p) => p.covers.includes(id));
    if (!name || !page) errors.push(`the button ${id} or the page about it was not found`);
    else if (!page.body.includes(`[[${name}]]`)) errors.push(`${page.id}: covers ${id} and does not name [[${name}]]`);
  }

  const known = new Set(model.glossary.flatMap((g) => `${g.term} ${g.full ?? ''}`.split(/[\s/,()]+/)).concat(model.glossary.map((g) => g.term)));
  for (const country of ['us', 'canada']) {
    for (const [word, n] of abbreviations(readPage(ROOT, country), model.dyn[country])) {
      if (!known.has(word) && !NOT_TERMS.has(word) && !/^V\d+$/.test(word)) errors.push(`${country}: ${word} (${n} times on the page) is not in docs/help/glossary.md`);
    }
  }

  // Maine's page says in its visible part (before the folded notes) what shrinks with income and what a Roth conversion does not get.
  const maine = html.slice(html.indexOf(' id="state-me"')).split('<details')[0];
  for (const words of ['A Roth conversion does not count.', 'That amount shrinks as income rises, from $131,700', 'The standard deduction shrinks as income rises, from $105,350', 'The personal exemption shrinks as income rises, from $351,350']) if (!maine.includes(words)) errors.push(`state-me: does not say "${words}"`);

  if (/<(?:script|link|img|iframe)[^>]*(?:src|href)=["']?(?!data:)https?:/i.test(html) || /@import|url\(["']?https?:/i.test(html)) errors.push('Help.html loads something from outside');
  // The date of the commit is left out of the comparison: a build made before a local commit is not stale for that.
  const undated = (s) => s.replace(/Last updated [^.<]*\./g, '');
  if (fs.existsSync(path.join(ROOT, '.git')) && !/Last updated \w+ \d+, \d{4}\./.test(html)) errors.push('the trust page has no date');
  if (undated(fs.readFileSync(path.join(ROOT, 'dist', 'Help.html'), 'utf8')) !== undated(html)) errors.push('dist/Help.html is not the current help (run npm run build)');

  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`help content: ${errors.length} problems`);
    process.exit(1);
  }
  console.log(`help content OK: ${model.pages.length} pages, ${model.glossary.length} terms, ${model.formulas.length} formulas, ${model.gaps.length} marked gaps`);
})().catch((e) => { console.error(e); process.exit(1); });
