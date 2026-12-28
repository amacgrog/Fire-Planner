// Reads the planners' own markup for the help build and its coverage test: a small parser for the HTML in src/ (our own, always
// well formed), the input reference of each panel group, and the inventory of everything a user can see or press.
const fs = require('fs');
const path = require('path');
const { assembleHtml } = require('../assemble-html');

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', times: '×', middot: '·', rarr: '→', hellip: '…', ndash: '–', mdash: '—', minus: '−' };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m),
  );

function parse(html) {
  const doc = { tag: '#root', attrs: {}, children: [], parent: null };
  let at = doc;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(style|script)\b[^>]*>[\s\S]*?<\/\1>|<\/([a-z0-9-]+)\s*>|<([a-z0-9-]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/gi;
  for (const m of html.matchAll(re)) {
    if (m[6] !== undefined) at.children.push({ text: decode(m[6]) });
    else if (m[2]) {
      let n = at;
      while (n && n.tag !== m[2].toLowerCase()) n = n.parent;
      if (n) at = n.parent;
    } else if (m[3]) {
      const attrs = {};
      for (const a of m[4].matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1]] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      const node = { tag: m[3].toLowerCase(), attrs, children: [], parent: at };
      at.children.push(node);
      if (!VOID.has(node.tag) && !m[5]) at = node;
    }
  }
  return doc;
}
const classes = (n) => (n.attrs?.class ?? '').split(/\s+/);
const hasClass = (n, c) => classes(n).includes(c);
function find(n, test, out = []) {
  for (const c of n.children ?? []) {
    if (c.tag === undefined) continue;
    if (test(c)) out.push(c);
    find(c, test, out);
  }
  return out;
}
function textOf(n, skip = () => false) {
  if (n.text !== undefined) return n.text;
  if (skip(n)) return '';
  return (n.children ?? []).map((c) => textOf(c, skip)).join('');
}
const squash = (s) => s.replace(/\s+/g, ' ').trim();

function readPage(root, country) {
  const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const dir = path.join(root, 'src', 'shared', 'partials');
  const partials = Object.fromEntries(
    fs.readdirSync(dir).filter((f) => f.endsWith('.html')).map((f) => [f.slice(0, -5), read(path.join(dir, f))]),
  );
  return parse(assembleHtml({ shell: read(path.join(root, 'src', country, 'index.html')), css: '', js: '', partials }));
}

const groupTitle = (g) => {
  const sum = g.children.find((c) => c.tag === 'summary');
  const title = find(sum, (n) => hasClass(n, 'group-title'))[0];
  return squash(textOf(title ?? sum));
};
const LABEL_SKIP = (n) => n.tag === 'small' || n.tag === 'select' || hasClass(n, 'info-tip') || hasClass(n, 'choice');

// One entry of the reference: { id, label, short, tip, options, both } ("both": the same input for each partner, shown once).
function fieldEntry(field) {
  const control = find(field, (n) => (n.tag === 'input' || n.tag === 'select') && n.attrs.id)[0];
  const choice = hasClass(field, 'choice') ? field : find(field, (n) => hasClass(n, 'choice'))[0];
  const button = find(field, (n) => n.tag === 'button' && n.attrs.id && !hasClass(n, 'info-tip'))[0];
  const id = control?.attrs.id ?? button?.attrs.id;
  const labelNode = find(field, (n) => n.tag === 'label')[0] ?? (hasClass(field, 'choice') ? { children: [{ text: field.attrs['aria-label'] ?? '' }] } : null);
  if (!id || !labelNode) return null;
  const small = find(labelNode, (n) => n.tag === 'small')[0];
  const tip = find(field, (n) => hasClass(n, 'info-tip'))[0];
  let options = [];
  if (choice) options = find(choice, (n) => n.tag === 'button').map((b) => squash(textOf(b)));
  else if (control?.tag === 'select' && !['stateTax', 'province'].includes(id)) options = find(control, (n) => n.tag === 'option').map((o) => squash(textOf(o)));
  if (/^January|January/.test(options.join()) && /December/.test(options.join())) options = [];
  return {
    id,
    ids: find(field, (n) => n.attrs.id && ['input', 'select', 'button'].includes(n.tag) && !hasClass(n, 'info-tip')).map((n) => n.attrs.id),
    label: squash(textOf(labelNode, LABEL_SKIP)),
    short: small ? squash(textOf(small)) : '',
    tip: tip?.attrs['data-tip'] ?? '',
    options,
  };
}
const neutral = (s) => s.replace(/^incomeKind[AB]/, 'incomeKind').replace(/[AB]$/, '');

// The groups of the inputs panel in page order: { title, id, cat, items }, an item being { subhead }, { list } or a field entry.
function inputGroups(page, DYN) {
  const panel = find(page, (n) => n.attrs.id === 'inputPanel')[0];
  const lists = Object.fromEntries(Object.entries(DYN).map(([key, d]) => [d.container ?? key, key]));
  const groups = [];
  const walk = (n, group) => {
    for (const c of n.children ?? []) {
      if (c.tag === undefined) continue;
      if (c.tag === 'details' && hasClass(c, 'group')) {
        const inner = { title: groupTitle(c), id: c.attrs.id ?? null, cat: c.attrs['data-cat'] ?? group?.cat ?? null, items: [] };
        groups.push(inner);
        walk(c, inner);
        continue;
      }
      if (group && hasClass(c, 'group-subhead')) group.items.push({ subhead: squash(textOf(c)) });
      if (group && c.attrs.id && lists[c.attrs.id]) group.items.push({ list: lists[c.attrs.id] });
      if (group && (hasClass(c, 'field') || hasClass(c, 'range-field') || hasClass(c, 'choice'))) {
        const e = fieldEntry(c);
        if (e) {
          const twin = /\bPartner B\b/.test(e.label) || /B$/.test(e.id) ? group.items.find((x) => x.id && x.id !== e.id && neutral(x.id) === neutral(e.id)) : null;
          if (twin) Object.assign(twin, { both: true, ids: [...twin.ids, ...e.ids] });
          else group.items.push(e);
          continue;
        }
      }
      walk(c, group);
    }
  };
  walk(panel, null);
  return groups;
}

// Everything outside the input fields that a user can press, open or read as its own card: the coverage test holds each to an entry.
function controls(page) {
  const out = [];
  for (const n of find(page, (x) => x.attrs.id !== undefined)) {
    let kind = null;
    if (hasClass(n, 'result-card')) kind = 'card';
    else if (n.tag === 'dialog' || n.attrs.role === 'dialog') kind = 'dialog';
    else if (['button', 'input', 'select', 'textarea'].includes(n.tag) && !hasClass(n, 'info-tip')) kind = n.tag;
    else if (hasClass(n, 'callout')) kind = 'callout';
    if (kind) out.push({ id: n.attrs.id, kind, text: squash(textOf(n)).slice(0, 90) || n.attrs['aria-label'] || n.attrs.placeholder || '' });
  }
  return out;
}

// Every word the planners can show: the pages, the lists, and the text inside the UI's own code and the shared text helpers. `has(label)` compares letters and
// digits only as printed (quotes straightened, icons and extra spaces ignored).
function wording(root, pages, dyns) {
  const plain = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/<\/?[a-z][^<>]*>/g, ' ').replace(/[^\p{L}\p{N}\p{P}$%+<>=|±]+/gu, ' ').trim();
  const parts = [], tips = [];
  const walk = (n) => {
    if (n.text !== undefined) parts.push(n.text);
    if (hasClass(n, 'info-tip')) { tips.push(n.attrs['data-tip'] ?? '', '|'); return; }
    for (const [k, v] of Object.entries(n.attrs ?? {})) if (/^(title|aria-label|placeholder|data-)/.test(k) && k !== 'data-search' && typeof v === 'string') parts.push(v, '|');
    for (const c of n.children ?? []) walk(c);
    if (n.tag && !['span', 'b', 'strong', 'em', 'i'].includes(n.tag)) parts.push('|');
  };
  pages.forEach(walk);
  for (const d of dyns.flatMap((x) => Object.values(x))) {
    parts.push('|', String(d.addLabel ?? ''), '|');
    for (const f of d.fields) parts.push('|', typeof f.label === 'string' ? f.label : '', '|', ...(Array.isArray(f.options) ? f.options.flatMap((o) => [o[1], '|']) : []));
  }
  const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));
  for (const d of ['us/ui', 'shared/ui', 'canada/ui', 'us/core/inputs', 'shared/core/inputs', 'shared/core/format']) for (const f of files(path.join(root, 'src', d))) parts.push(fs.readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  const all = plain([...parts, '|', ...tips].join(' ')).toLowerCase();
  return { has: (label) => all.includes(plain(label).toLowerCase()) };
}

module.exports = { parse, find, textOf, squash, hasClass, readPage, inputGroups, controls, wording };
