// Builds dist/Help.html: one page that needs nothing else, from the text in docs/help/ and from the planners' own code (figures, input
// names, state rules, worked examples, example plans). How it fits together: docs/architecture/help.md.
const fs = require('fs');
const path = require('path');
const { load, RULE_YEAR, root } = require('./engine');
const markup = require('./markup');
const { render, inline, table, frontMatter, escapeHtml, slug } = require('./markdown');
const { readExamples, runExample, show } = require('./examples');
const { figures, figuresCa, tables, tablesCa } = require('./figures');
const { statePages } = require('./states');
const { provenance } = require('./provenance');
const register = require('./register');
const { longDate, updatedOn } = require('../build-info');
const { runPlans } = require('./plans');

const HELP = path.join(root, 'docs', 'help');
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const readJson = (name) => JSON.parse(read(path.join(HELP, name)));

const SEEN = {
  read: 'Read on the page itself',
  excerpt: 'Seen as a search excerpt',
  code: "Taken from another program's code or data",
  memory: 'From memory, not read',
  mixed: 'Partly read, partly from other sources',
};

// The look comes from the planner's stylesheet: its fonts and its colours, light and dark, so the help changes with it.
function sharedStyle() {
  const file = path.join(root, 'src', 'shared', 'styles', 'styles.css');
  const css = read(file);
  const rules = [...css.matchAll(/^\s*(@font-face\{[^}]*\}|:root(?:\[data-theme="dark"\])?\{[^}]*\})/gm)].map((m) => m[1]);
  return rules.join('\n').replace(/url\(((?:\.\/)?fonts\/[\w-]+\.woff2)\)/g, (_, f) =>
    `url(data:font/woff2;base64,${fs.readFileSync(path.join(path.dirname(file), f)).toString('base64')})`);
}
function brand() {
  const html = read(path.join(root, 'src', 'us', 'index.html'));
  const caHtml = read(path.join(root, 'src', 'canada', 'index.html'));
  const ver = (h) => /<h1>[\s\S]*?>(V\d+)</.exec(h)[1];
  return {
    name: /class="brand-name">([^<]+)</.exec(html)[1],
    mark: /<div class="mark"[^>]*>\s*(<svg[\s\S]*?<\/svg>)/.exec(html)?.[1] ?? '',
    icon: /<link rel="icon"[^>]*>/.exec(html)[0],
    us: ver(html),
    canada: ver(caHtml),
  };
}

function readGlossary(text) {
  const entries = [];
  for (const part of text.split(/^### /m).slice(1)) {
    const [head, ...rest] = part.split('\n');
    const [term, full] = head.split(' = ').map((s) => s.trim());
    const body = rest.join('\n');
    const see = /^see: (.*)$/m.exec(body)?.[1].split(/,\s*/) ?? [];
    entries.push({ term, full: full ?? '', id: slug(term), see, body: body.replace(/^see: .*$/m, '').trim() });
  }
  const key = (e) => e.term.toLowerCase().replace(/^[^a-z0-9]+/, '');
  return entries.sort((a, b) => (key(a) < key(b) ? -1 : 1));
}

// Everything the help says, as data: the build writes it, the tests check it.
async function buildHelp({ check = false } = {}) {
  const [us, canada] = [await load('us'), await load('canada')];
  const pageUs = markup.readPage(root, 'us'), pageCa = markup.readPage(root, 'canada');
  const groups = { us: markup.inputGroups(pageUs, us.DYN), canada: markup.inputGroups(pageCa, canada.DYN) };
  const info = brand();
  const contents = readJson('contents.json'), questions = readJson('questions.json');
  const sources = readJson('sources.json');
  const reg = register.read(read(path.join(root, 'docs', 'validation', 'README.md')), readJson('register.json'));
  const examples = readExamples(path.join(HELP, 'examples'));
  const plans = runPlans(require(path.join(HELP, 'examples', 'plans.js')), us), plansCa = runPlans(require(path.join(HELP, 'examples', 'plans-canada.js')), canada);
  for (const [id, p] of plansCa.byId) plans.byId.has(id) ? plans.problems.push(`two example plans are called ${id}`) : plans.byId.set(id, { ...p, canada: true });
  const glossary = readGlossary(read(path.join(HELP, 'glossary.md')));
  const fig = { ...figures(us, RULE_YEAR, info), ...figuresCa(canada, RULE_YEAR), updated: updatedOn() ? `Last updated ${updatedOn()}. ` : '', 'checked.us': longDate(reg.dates.us), 'checked.canada': longDate(reg.dates.canada) };
  const tab = { ...tables(us, RULE_YEAR), ...tablesCa(canada, RULE_YEAR) };
  const origins = provenance(us, canada, RULE_YEAR);
  const problems = [...origins.problems, ...reg.problems, ...plans.problems, ...plansCa.problems];
  const gaps = [], limits = [], formulas = [], used = { examples: new Set(), plans: new Set(), figures: new Set(), sources: new Map(), groups: new Set(), rows: new Set() };
  const links = [], covers = { us: new Set(), canada: new Set() };

  const pages = new Map();
  const add = (page) => {
    if (pages.has(page.id)) problems.push(`two pages are called ${page.id}`);
    pages.set(page.id, page);
  };
  for (const section of contents) {
    for (const id of section.pages) {
      const file = path.join(HELP, 'pages', section.id, `${id}.md`);
      if (!fs.existsSync(file)) { problems.push(`${section.id}/${id}.md is in contents.json but does not exist`); continue; }
      const { meta, body } = frontMatter(read(file));
      add({ id, section: section.id, title: meta.title, summary: meta.summary ?? '', related: meta.related ?? [], covers: meta.covers ?? [], coversCanada: meta.coversCanada ?? [], body });
    }
    const dir = path.join(HELP, 'pages', section.id);
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      if (f.endsWith('.md') && !section.pages.includes(f.slice(0, -3))) problems.push(`${section.id}/${f} is missing from contents.json`);
    }
  }
  for (const st of statePages(us.STATE_RULES, RULE_YEAR)) add({ ...st, section: 'validation', hidden: true, related: ['state-tax'], covers: [], coversCanada: [] });

  const wording = markup.wording(root, [pageUs, pageCa], [us.DYN, canada.DYN]);
  const makeCtx = (page) => {
    const ctx = {
      page: page.id,
      figure(name) {
        used.figures.add(name);
        if (!(name in fig)) { problems.push(`${page.id}: no figure is called {{${name}}}`); return `{{${name}}}`; }
        return fig[name];
      },
      link(href) {
        if (/^(https?:|mailto:)/.test(href)) { links.push({ page: page.id, href }); return href; }
        if (/^Planner_\w+\.html/.test(href)) return href;
        const to = href.startsWith('term:') ? `glossary/${href.slice(5)}` : href.replace(/^#/, '');
        links.push({ page: page.id, to });
        return `#${to}`;
      },
      // [[Label]]: the planner's own words for a control. Words it no longer shows are a problem, so an instruction cannot go stale.
      label(text) {
        if (!wording.has(text)) problems.push(`${page.id}: the planner shows no "${text}"`);
        return `<b class="ui">${text}</b>`;
      },
      block: (name, attrs, body, md) => {
        const fn = blocks[name];
        if (!fn) throw new Error(`${page.id}: no block is called "${name}"`);
        return fn(attrs, body, md, ctx, page);
      },
    };
    return ctx;
  };
  const text = (s, ctx) => inline(s, ctx);
  const who = { person: 'a person', session: 'an AI session', either: 'a person or an AI session' };

  const sourceLine = (ids, page) =>
    ids.map((id) => {
      const s = sources.find((x) => x.id === id);
      if (!s) { problems.push(`${page.id}: no source is called ${id}`); return id; }
      used.sources.set(id, [...(used.sources.get(id) ?? []), page.id]);
      return `<a href="#sources/${id}">${escapeHtml(s.title)}</a> (${escapeHtml(SEEN[s.seen].toLowerCase())})`;
    }).join('; ');
  const statusHtml = (row, page) => {
    const r = reg.rows.find((x) => x.key === row);
    if (!r) { problems.push(`${page.id}: the register has no row "${row}"`); return ''; }
    used.rows.add(row);
    return `<p class="status"><strong>${escapeHtml(register.LEVELS[r.level].short)}.</strong> ${escapeHtml(r.plain.result)} <a href="#checks/${r.id}">What this check covers</a></p>`;
  };
  // Something has been checked, but not all of it. That is not a gap: the page "Not checked yet" lists it on its own.
  const limitHtml = ({ id, what }, page, ctx) => {
    limits.push({ page: page.id, title: page.title, id, what });
    return `<p class="status"><strong>What this check leaves out.</strong> ${text(what, ctx)}</p>`;
  };
  const gapHtml = ({ id, what, by }, page, ctx, extra = '') => {
    if (!who[by]) problems.push(`${page.id}: a "not checked yet" mark needs who="person", "session" or "either"`);
    const gid = `gap-${id}`;
    if (gaps.some((g) => g.page === page.id && g.id === gid)) problems.push(`${page.id}: two gaps are called ${id}`);
    gaps.push({ page: page.id, title: page.title, id: gid, what, who: by });
    return `<div class="gap" id="${page.id}/${gid}"><p><strong>Not checked yet.</strong> ${text(what, ctx)} <span class="who">Who could do it: ${who[by]}.</span></p>${extra}</div>`;
  };

  const inputDef = (f, country, page) => {
    for (const x of f.ids) covers[country].add(x);
    const label = f.both ? f.label.replace(/\bPartner A\b:?\s*/, '').replace(/^./, (c) => c.toUpperCase()) : f.label;
    return `<dt id="${page.id}/field-${f.id}">${escapeHtml(label)}${f.both ? ' <span class="each">one for each partner</span>' : ''}</dt><dd>${f.short ? `<p>${escapeHtml(f.short.replace(/([^.])$/, '$1.'))}</p>` : ''}${f.options.length ? `<p>Choices: ${escapeHtml(f.options.join('; '))}.</p>` : ''}${f.tip ? `<p>${escapeHtml(f.tip)}</p>` : ''}</dd>`;
  };
  const listDefs = (key, country) => {
    const d = (country === 'us' ? us : canada).DYN[key];
    covers[country].add(`list:${key}`);
    return `${d.tip ? `<p>${escapeHtml(d.tip)}</p>` : ''}<dl class="inputs">${d.fields.filter((f) => f.kind !== 'note').map((f) => {
      let label = f.label;
      if (typeof label === 'function') label = [...new Set([label({ owned: true }), label({ owned: false })])].join(' / ');
      const short = typeof f.short === 'function' ? f.short({ owned: false }) : f.short;
      const opts = Array.isArray(f.options) && f.options.length < 12 ? f.options.map((o) => o[1]) : [];
      return `<dt>${escapeHtml(label)}</dt><dd>${short ? `<p>${escapeHtml(short.replace(/([^.])$/, '$1.'))}</p>` : ''}${opts.length ? `<p>Choices: ${escapeHtml(opts.join('; '))}.</p>` : ''}${typeof f.tip === 'string' ? `<p>${escapeHtml(f.tip)}</p>` : ''}</dd>`;
    }).join('')}</dl>`;
  };

  const blocks = {
    inputs(a, _b, _md, ctx, page) {
      const country = a.country ?? 'us';
      const g = groups[country].find((x) => x.title === a.group);
      if (!g) { problems.push(`${page.id}: no inputs group is called "${a.group}"`); return ''; }
      used.groups.add(`${country}:${a.group}`);
      if (g.id) covers[country].add(g.id);
      let html = '', open = false;
      const close = () => { if (open) html += '</dl>'; open = false; };
      for (const it of g.items) {
        if (it.subhead) { close(); if (!/^Partner [AB]$/.test(it.subhead)) html += `<h4>${escapeHtml(it.subhead)}</h4>`; continue; }
        if (it.list) { close(); html += `<h4 id="${page.id}/list-${it.list}">The list: ${escapeHtml((country === 'us' ? us : canada).DYN[it.list].noun)}s</h4>${listDefs(it.list, country)}`; continue; }
        if (!open) { html += '<dl class="inputs">'; open = true; }
        html += inputDef(it, country, page);
      }
      close();
      return `<details class="ref" id="${page.id}/inputs-${slug(a.group)}${country === 'canada' ? '-canada' : ''}"><summary>Every input in “${escapeHtml(a.group)}”${country === 'canada' ? ' (Canada)' : ''}</summary>${html}</details>`;
    },
    // The boxes of the Canadian planner that the US one does not have, by group.
    'canada-inputs': (_a, _b, _md, _ctx, page) => {
      const usIds = new Set(groups.us.flatMap((g) => g.items.flatMap((it) => it.ids ?? [])));
      return groups.canada.map((g) => {
        if (g.id) covers.canada.add(g.id);
        const own = g.items.filter((it) => it.ids && !it.ids.every((id) => usIds.has(id)));
        return own.length ? `<details class="ref" id="${page.id}/inputs-${slug(g.title)}"><summary>${escapeHtml(g.title)}</summary><dl class="inputs">${own.map((it) => inputDef(it, 'canada', page)).join('')}</dl></details>` : '';
      }).join('');
    },
    note: (a, body, md) => `<div class="note">${md(body)}</div>`,
    fits: (a, body, md) => `<div class="fits"><h3>${escapeHtml(a.title)}</h3>${md(body)}</div>`,
    notchecked: (a, body, md, ctx, page) => gapHtml({ id: a.id, what: a.what, by: a.who }, page, ctx, body.trim() ? md(body) : ''),
    status: (a, _b, _md, _ctx, page) => statusHtml(a.row, page),
    formula(a, body, md, ctx, page) {
      const id = a.id;
      formulas.push({ id, title: a.title, page: page.id, row: a.row, gap: a.gap });
      if (!a.source) problems.push(`${page.id}: the formula "${a.title}" names no source`);
      if (!a.row && !a.gap) problems.push(`${page.id}: the formula "${a.title}" says neither how it was checked nor that it was not`);
      if (a.row && a.gap) problems.push(`${page.id}: the formula "${a.title}" has a check and says "not checked yet": write what the check leaves out as limit="..."`);
      if (a.limit && !a.row) problems.push(`${page.id}: the formula "${a.title}" says what a check leaves out and names no check`);
      return `<section class="formula" id="${page.id}/${id}"><h3>${text(a.title, ctx)}</h3>${md(body)}<p class="src"><strong>Source:</strong> ${sourceLine((a.source ?? '').split(/\s+/).filter(Boolean), page)}.</p>${a.row ? statusHtml(a.row, page) : ''}${a.limit ? limitHtml({ id, what: a.limit }, page, ctx) : ''}${a.gap ? gapHtml({ id, what: a.gap, by: a.who }, page, ctx) : ''}</section>`;
    },
    example(a, _b, _md, ctx, page) {
      const ex = examples.get(a.id);
      if (!ex) { problems.push(`${page.id}: no worked example is called ${a.id}`); return ''; }
      used.examples.add(a.id);
      const run = runExample(ex, ex.country === 'canada' ? canada : us);
      problems.push(...run.problems);
      const steps = ex.steps.map((s) => `<li>${text(s.text, ctx)}${s.calc ? `<span class="calc">${escapeHtml(calcText(s.calc))} = <b>${escapeHtml(show(s.value, s.unit))}</b></span>` : s.value !== undefined ? `<span class="calc"><b>${escapeHtml(show(s.value, s.unit))}</b></span>` : ''}</li>`).join('');
      const rows = run.results.map((r) => [text(r.label, ctx), show(r.hand, r.unit), show(typeof r.planner === 'number' && isTiny(r) ? r.hand : r.planner, r.unit), diffText(r)]);
      return `<section class="example" id="${page.id}/ex-${ex.id}"><h4>Worked example: ${text(ex.title, ctx)}</h4><p>${text(ex.given, ctx)}</p><ol class="steps">${steps}</ol>${table(['Result', 'By hand', 'The planner', 'Difference'], rows)}</section>`;
    },
    plan(a, _b, _md, ctx, page) {
      const p = plans.byId.get(a.id);
      if (!p) { problems.push(`${page.id}: no example plan is called ${a.id}`); return ''; }
      used.plans.add(a.id);
      return `<section class="plan" id="${page.id}/plan-${a.id}"><p>${text(p.who, ctx)}</p>${table(p.head, p.rows)}${p.claims.length ? `<ul>${p.claims.map((c) => `<li>${text(c, ctx)}</li>`).join('')}</ul>` : ''}<p class="made">These figures come from the planner itself, ${p.canada ? `Canada ${info.canada}` : info.us}, run when these help pages were built. ${escapeHtml(p.basis)}</p></section>`;
    },
    table(a, _b, _md, _ctx, page) {
      if (!tab[a.name]) { problems.push(`${page.id}: no table is called ${a.name}`); return ''; }
      const t = tab[a.name];
      return table(t.head, t.rows, { caption: t.caption ?? '' });
    },
    gloss: () => '',
    glossary: (_a, _b, _md, ctx) => {
      const letters = [...new Set(glossary.map((e) => (/[a-z]/i.test(e.term[0]) ? e.term[0].toUpperCase() : '0–9')))];
      let last = '';
      const items = glossary.map((e) => {
        const letter = /[a-z]/i.test(e.term[0]) ? e.term[0].toUpperCase() : '0–9';
        const head = letter === last ? '' : `${last ? '</dl>' : ''}<h2 id="glossary/letter-${slug(letter)}">${letter}</h2><dl class="terms">`;
        last = letter;
        const see = e.see.map((id) => { ctx.link(id); const p = pages.get(id.split('/')[0]); if (!p) return id; return `<a href="#${id}">${escapeHtml(id.includes('/') && id.startsWith('glossary/') ? glossary.find((g) => g.id === id.slice(9))?.term ?? id : p.title)}</a>`; });
        return `${head}<dt id="glossary/${e.id}">${escapeHtml(e.term)}${e.full ? ` <span class="full">${escapeHtml(e.full)}</span>` : ''}</dt><dd>${render(e.body, ctx)}${see.length ? `<p class="see">See ${see.join(', ')}.</p>` : ''}</dd>`;
      }).join('');
      return `<p class="letters">${letters.map((l) => `<a href="#glossary/letter-${slug(l)}">${l}</a>`).join(' ')}</p>${items}</dl>`;
    },
    'state-list': () => `<ul class="columns">${[...pages.values()].filter((p) => p.hidden).map((p) => `<li><a href="#${p.id}">${escapeHtml(p.title.replace(/ income tax$/, ''))}</a></li>`).join('')}</ul>`,
    register: (a) => register.html(reg, { escapeHtml, country: a.country }),
    'register-todo': (a, _b, _md, _ctx, page) => {
      if (!a.only) return register.todoHtml(reg, { escapeHtml });
      const some = { ...reg, problems: [] }, out = register.todoSome(some, a.only, { escapeHtml });
      problems.push(...some.problems.map((p) => `${page.id}: ${p}`));
      return out;
    },
    'planner-list': (a, _b, _md, _ctx, page) => {
      // A list of the planner's own method text, word for word, so the help can't tell another story.
      const country = a.country ?? 'us', at = read(path.join(root, 'src', country, 'index.html')).match(new RegExp(`<h3>${a.heading}</h3>\\s*(<ul>[\\s\\S]*?</ul>)`));
      if (!at) { problems.push(`${page.id}: the ${country} planner has no list called "${a.heading}"`); return ''; }
      return at[1].replace(/ (?:class|hidden|id)(?:="[^"]*")?/g, '');
    },
    'formula-list': () => {
      const by = new Map();
      for (const f of formulas) by.set(f.page, [...(by.get(f.page) ?? []), f]);
      return [...by].map(([id, list]) => `<h3><a href="#${id}">${escapeHtml(pages.get(id).title)}</a></h3><ul>${list.map((f) => `<li><a href="#${f.page}/${f.id}">${escapeHtml(f.title)}</a>${f.gap ? ' <span class="tag">not checked yet</span>' : ''}</li>`).join('')}</ul>`).join('');
    },
    'gap-list': () => `<p>There are ${gaps.length} of these marks in these help pages.</p>${['person', 'session', 'either'].map((w) => {
      const list = gaps.filter((g) => g.who === w);
      return list.length ? `<h3>For ${who[w]}</h3><ul>${list.map((g) => `<li><a href="#${g.page}/${g.id}">${escapeHtml(g.title)}</a>: ${text(g.what, makeCtx(pages.get('not-checked')))}</li>`).join('')}</ul>` : '';
    }).join('')}`,
    'limit-list': () => `<ul>${limits.map((g) => `<li><a href="#${g.page}/${g.id}">${escapeHtml(formulas.find((f) => f.page === g.page && f.id === g.id).title)}</a>: ${text(g.what, makeCtx(pages.get('not-checked')))}</li>`).join('')}</ul>`,
    'figure-sources': () => origins.html,
    'estimate-list': () => origins.estimates,
    'source-list': (a) => {
      const kinds = [...new Set(sources.map((s) => s.group))];
      const out = kinds.map((k) => `<h2 id="sources/${slug(k)}">${escapeHtml(k)}</h2><dl class="terms">${sources.filter((s) => s.group === k).map((s) => `<dt id="sources/${s.id}">${s.url ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.title)}</a>` : escapeHtml(s.title)}</dt><dd><p>Used for: ${escapeHtml(s.used)}</p><p class="seen">${['arithmetic', 'planner-rule'].includes(s.id) ? 'No outside source needed' : escapeHtml(SEEN[s.seen] ?? '')}${s.when ? `, ${escapeHtml(s.when)}` : ''}. ${linkState(s)}</p></dd>`).join('')}</dl>`);
      const states = Object.entries(us.STATE_RULES).map(([code, r]) => [`<a href="#state-${code}">${escapeHtml(r.name)}</a>`, r.source ? `<a href="${escapeHtml(r.source)}" target="_blank" rel="noopener">${escapeHtml(new URL(r.source).hostname.replace(/^www\./, ''))}</a>` : 'none recorded', escapeHtml(r.sourceKind ?? '–'), String(r.asOf ?? '–'), r.source ? visited(r.source) : '–']);
      const provinces = Object.entries(canada.PROVINCE_RULES).map(([, r]) => [escapeHtml(r.name), r.source ? `<a href="${escapeHtml(r.source)}" target="_blank" rel="noopener">${escapeHtml(new URL(r.source).hostname.replace(/^www\./, ''))}</a>` : 'none recorded', escapeHtml(r.sourceKind ?? '–'), String(r.asOf ?? '–'), r.source ? visited(r.source) : '–']);
      return `${out.join('')}<h2 id="sources/states">State income tax</h2><p>One main source per state, from the planner's rule table. “Primary” means the state's own page or form; “secondary” means the figures came through someone else's summary of it.</p>${table(['State', 'Source', 'Kind', 'As of', 'Link'], states)}<h2 id="sources/provinces">Provincial income tax (Canada)</h2>${table(['Province', 'Source', 'Kind', 'As of', 'Link'], provinces)}`;
    },
  };
  const visits = JSON.parse(read(path.join(HELP, 'links.json')));
  const VISIT = { ok: 'opened', refused: 'the site refused an automated visit', unreachable: "couldn't be tried from the project's network", gone: 'page not found' };
  const visited = (url) => VISIT[visits.links[url.split('#')[0]]] ?? 'not tried yet';
  const linkState = (s) => (s.url ? `Link on ${visits.tried}: ${visited(s.url)}.` : ['arithmetic', 'planner-rule'].includes(s.id) ? '' : 'No link recorded.');
  const isTiny = (r) => Math.abs(r.difference) < 0.005;
  const diffText = (r) => (typeof r.hand === 'string' ? (r.hand === r.planner ? 'none' : 'differs') : isTiny(r) ? 'none' : show(r.difference, r.unit));
  const calcText = (c) => c.replace(/ \*\* -/g, '^−').replace(/(?<![\d.])\d{4,}(\.\d+)?/g, (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 6 })).replace(/\*/g, '×').replace(/ - /g, ' − ').replace(/ \/ /g, ' ÷ ');

  // Two passes: the list pages (formulas, gaps, sources) are written last, from what the others hold.
  const order = [...pages.values()];
  const late = new Set(['formulas', 'not-checked', 'sources']);
  for (const p of [...order.filter((x) => !late.has(x.id)), ...order.filter((x) => late.has(x.id))]) {
    for (const c of p.covers) covers.us.add(c);
    for (const c of [...p.covers, ...p.coversCanada]) covers.canada.add(c);
    if (p.html) continue;
    p.html = render(p.body, makeCtx(p));
  }
  const anchors = new Set(order.map((p) => p.id));
  for (const p of order) for (const m of p.html.matchAll(/ id="([^"]+)"/g)) { if (anchors.has(m[1])) problems.push(`two places are called #${m[1]}`); anchors.add(m[1]); }
  for (const p of order) for (const r of p.related) if (!pages.has(r)) problems.push(`${p.id}: related page ${r} does not exist`);
  for (const l of links) if (l.to !== undefined && !anchors.has(l.to)) problems.push(`${l.page}: the link #${l.to} leads nowhere`);
  for (const { q, to } of questions) if (!anchors.has(to)) problems.push(`questions.json: "${q}" leads to #${to}, which does not exist`);
  for (const p of order) if (/\{\{/.test(p.html)) problems.push(`${p.id}: an unfilled {{...}} is left in the text`);
  for (const id of examples.keys()) if (!used.examples.has(id)) problems.push(`the worked example ${id} is on no page`);
  for (const id of plans.byId.keys()) if (!used.plans.has(id)) problems.push(`the example plan ${id} is on no page`);
  for (const f of formulas) if (formulas.filter((x) => x.page === f.page && x.id === f.id).length > 1) problems.push(`${f.page}: two formulas are called ${f.id}`);

  const model = { pages: order, contents, questions, gaps, formulas, covers, links, glossary, sources, reg, groups, problems: [...new Set(problems)], controls: { us: markup.controls(pageUs), canada: markup.controls(pageCa) }, dyn: { us: us.DYN, canada: canada.DYN }, info };
  return { model, html: assemble(model) };
}

function assemble({ pages, contents, questions, info }) {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const nav = contents.map((s) => `<li><details data-section="${s.id}"><summary>${escapeHtml(s.title)}</summary><ul>${s.pages.filter((id) => byId.has(id)).map((id) => `<li><a href="#${id}">${escapeHtml(byId.get(id).title)}</a></li>`).join('')}</ul></details></li>`).join('');
  const index = contents.map((s) => `<h2 id="index/${s.id}">${escapeHtml(s.title)}</h2><p>${escapeHtml(s.intro)}</p><ul class="toc">${s.pages.filter((id) => byId.has(id)).map((id) => `<li><a href="#${id}">${escapeHtml(byId.get(id).title)}</a>${byId.get(id).summary ? ` <span>${escapeHtml(byId.get(id).summary)}</span>` : ''}</li>`).join('')}</ul>`).join('');
  const ask = questions.map(({ q, to }) => `<li><a href="#${to}">${escapeHtml(q)}</a></li>`).join('');
  const sectionTitle = Object.fromEntries(contents.map((s) => [s.id, s.title]));
  const articles = pages.map((p) => `<article id="${p.id}" data-section="${p.section}"><p class="crumb"><a href="#index/${p.section}">${escapeHtml(sectionTitle[p.section])}</a></p><h1 tabindex="-1">${escapeHtml(p.title)}</h1>${p.summary ? `<p class="lead">${escapeHtml(p.summary)}</p>` : ''}
${p.html}${p.related.length ? `<p class="related"><strong>Related:</strong> ${p.related.map((r) => (byId.has(r) ? `<a href="#${r}">${escapeHtml(byId.get(r).title)}</a>` : r)).join(', ')}</p>` : ''}</article>`).join('\n');
  const fill = { style: sharedStyle(), css: read(path.join(HELP, 'assets', 'help.css')), js: read(path.join(HELP, 'assets', 'page.js')), icon: info.icon, brand: escapeHtml(info.name), mark: info.mark, nav, ask, index, articles, us: info.us, canada: info.canada, year: String(RULE_YEAR) };
  return read(path.join(HELP, 'assets', 'shell.html')).replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in fill)) throw new Error(`shell.html: nothing fills {{${k}}}`);
    return fill[k];
  });
}

module.exports = { buildHelp, HELP };
