// The help's text format: a small part of Markdown (headings, paragraphs, lists, tables, bold, italics, code, links) plus blocks
// written "::: name key="value"" ... ":::" that the help build fills (inputs, examples, formulas, "not checked yet" marks, ...).
const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/<[^>]*>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ctx.link(href) resolves a link to a page or a section of one; ctx.figure(name) gives the text of {{name}};
// ctx.label(text) shows [[a button or box as the planner names it]].
function inline(text, ctx) {
  const code = [];
  let s = text.replace(/\{\{([^}]+)\}\}/g, (_, name) => ctx.figure(name.trim()));
  s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${code.push(escapeHtml(c)) - 1}\u0000`);
  s = escapeHtml(s).replace(/&quot;/g, '"');
  s = s.replace(/\[\[(.+?)\]\](?!\])/g, (_, label) => ctx.label(label));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const to = ctx.link(href);
    return /^https?:/.test(to) ? `<a href="${escapeHtml(to)}" target="_blank" rel="noopener">${label}</a>` : `<a href="${escapeHtml(to)}">${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(>])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
}

const attrsOf = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

// Markdown to HTML. ctx.block(name, attrs, innerText, render) returns a block's HTML; ids of headings are `<page>/<slug>`.
function render(text, ctx) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  const isBreak = (l) => l === undefined || /^\s*$/.test(l) || /^(#{2,4} |:::|```|- |\d+\. |\|)/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*$/.test(line)) { i++; continue; }
    let m = /^:::\s+([\w-]+)\s*(.*)$/.exec(line);
    if (m) {
      const body = [], single = / \/$/.test(line);
      i++;
      if (!single) {
        for (let depth = 1; ; i++) {
          if (i >= lines.length) throw new Error(`block "${m[1]}" is not closed`);
          if (/^:::\s*$/.test(lines[i])) { if (--depth === 0) break; } else if (/^:::\s+[\w-]/.test(lines[i]) && !/ \/$/.test(lines[i])) depth++;
          body.push(lines[i]);
        }
        i++;
      }
      out.push(ctx.block(m[1], attrsOf(m[2]), body.join('\n'), (t) => render(t, ctx)));
      continue;
    }
    if (/^```/.test(line)) {
      const eq = [];
      for (i++; !/^```/.test(lines[i] ?? '```'); i++) eq.push(lines[i]);
      i++;
      out.push(`<pre class="eq">${eq.map((l) => { const pad = /^ */.exec(l)[0].length; return `<span${pad ? ` style="margin-left:${Math.min(pad, 6) / 2}em"` : ''}>${inline(l.trim(), ctx) || ' '}</span>`; }).join('\n')}</pre>`);
      continue;
    }
    if ((m = /^(#{2,4}) (.+?)(?:\s+\{#([\w-]+)\})?$/.exec(line))) {
      const level = m[1].length, html = inline(m[2], ctx);
      out.push(`<h${level} id="${ctx.page}/${m[3] ?? slug(html)}">${html}</h${level}>`);
      i++;
      continue;
    }
    if ((m = /^(- |\d+\. )/.exec(line))) {
      const ordered = m[1] !== '- ', items = [];
      const mark = ordered ? /^\d+\. / : /^- /;
      while (i < lines.length && mark.test(lines[i])) {
        let item = lines[i++].replace(mark, '');
        while (i < lines.length && /^ {2,}\S/.test(lines[i])) item += ' ' + lines[i++].trim();
        items.push(`<li>${inline(item, ctx)}</li>`);
        if (/^\s*$/.test(lines[i] ?? '') && mark.test(lines[i + 1] ?? '')) i++;
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    if (/^\|/.test(line)) {
      const rows = [];
      while (/^\|/.test(lines[i] ?? '')) rows.push(lines[i++].trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|')));
      const [head, , ...body] = rows;
      out.push(table(head.map((c) => inline(c, ctx)), body.map((r) => r.map((c) => inline(c, ctx)))));
      continue;
    }
    let para = lines[i++].trim();
    while (!isBreak(lines[i])) para += ' ' + lines[i++].trim();
    out.push(`<p>${inline(para, ctx)}</p>`);
  }
  return out.join('\n');
}

// A table that becomes stacked rows on a phone: every cell carries its column's name. A column of amounts lines up on the right.
const NUMERIC = /^(?:<[^>]+>)*[-−+]?\$?[\d,.]+(?:%|M|K)?(?:<[^>]+>)*$/;
function table(head, body, { wide = false, caption = '' } = {}) {
  const plain = head.map((h) => h.replace(/<[^>]*>/g, ''));
  const num = head.map((_, c) => body.length > 0 && c > 0 && body.every((r) => NUMERIC.test(r[c] ?? '') || r[c] === '' || r[c] === '–'));
  const cls = (c) => (num[c] ? ' class="num"' : '');
  return `<div class="table-wrap"><table${wide || head.length > 3 ? ' class="stack"' : ''}>${caption ? `<caption>${caption}</caption>` : ''}<thead><tr>${head.map((h, c) => `<th scope="col"${cls(c)}>${h}</th>`).join('')}</tr></thead><tbody>${body
    .map((r) => `<tr>${r.map((v, c) => `<td${cls(c)} data-th="${escapeHtml(plain[c] ?? '')}">${v}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
}

function frontMatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n'));
  if (!m) throw new Error('a help page starts with a --- block');
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = /^(covers|related|coversCanada)$/.test(kv[1]) ? kv[2].split(/[\s,]+/).filter(Boolean) : kv[2].trim();
  }
  return { meta, body: m[2] };
}

module.exports = { render, inline, table, frontMatter, escapeHtml, slug };
