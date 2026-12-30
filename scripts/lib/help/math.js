// The help's formulas: a small LaTeX-like notation inside a ``` block, set as stacked fractions, powers and braces in plain HTML that wraps on
// a phone and needs no font or script. A screen reader, the search and a copy get the words ("a divided by b").
//   \frac{a}{b}   x^{n}   \paren{...} (tall brackets)   \smaller{a}{b}   \larger{a}{b}   \cases{value & when \\ value & when}
//   \rows{name & text \\ ...}   \head{a line above formulas}   \note{a limit or a remark}
const ARGS = { frac: 2, paren: 1, smaller: 2, larger: 2, cases: 1, rows: 1, head: 1, note: 1 };
const said = (s) => `<span class="sr">${s}</span>`;

// What is read out has no fraction bar, so a sum above or under one is said in brackets.
const grouped = (h) => (/ [−+×] |class="frac"/.test(h) ? said('(') + h + said(')') : h);

// `text(s)` turns plain words into HTML; `src` has its {{figures}} filled in already.
function setMath(src, text) {
  let i = 0;
  const group = (name) => {
    if (src[i] !== '{') throw new Error(`formula: \\${name} needs {...} in "${src}"`);
    i++;
    const html = run();
    if (src[i++] !== '}') throw new Error(`formula: a { is not closed in "${src}"`);
    return html;
  };
  // One group of cells: "a & b \\ c & d".
  const cells = (name) => {
    if (src[i] !== '{') throw new Error(`formula: \\${name} needs {...} in "${src}"`);
    const rows = [[]];
    do {
      i++;
      rows.at(-1).push(run(true).trim());
      if (src.startsWith('\\\\', i)) { rows.push([]); i++; }
    } while (src[i] === '&' || src[i] === '\\');
    if (src[i++] !== '}') throw new Error(`formula: a { is not closed in "${src}"`);
    if (rows.some((r) => r.length !== 2)) throw new Error(`formula: every row of \\${name} needs one & in "${src}"`);
    return rows;
  };
  function run(inCells = false) {
    let out = '', plain = '';
    const flush = () => { if (plain) out += /^\s*$/.test(plain) ? ' ' : `${/^\s/.test(plain) ? ' ' : ''}${text(plain.trim())}${/\s$/.test(plain) ? ' ' : ''}`; plain = ''; };
    while (i < src.length && src[i] !== '}') {
      if (inCells && (src[i] === '&' || src.startsWith('\\\\', i))) break;
      if (src[i] === '^') { flush(); i++; out += `${said(' to the power (')}<sup>${group('^')}</sup>${said(')')}`; continue; }
      const m = src[i] === '\\' ? /^\\([a-z]+)/.exec(src.slice(i)) : null;
      if (!m) {
        if (src[i] === '\\' || src[i] === '{') throw new Error(`formula: a stray ${src[i]} in "${src}"`);
        plain += src[i++];
        continue;
      }
      const name = m[1];
      if (!(name in ARGS)) throw new Error(`formula: \\${name} is not known in "${src}"`);
      flush();
      i += m[0].length;
      if (name === 'cases' || name === 'rows') {
        const rows = cells(name);
        out += `<span class="${name}">${rows.map(([a, b]) => `<span class="row"><span class="val">${a}</span>${said(name === 'cases' ? ', ' : ': ')}<span class="when">${b}</span>${said('; ')}</span>`).join('')}</span>`;
        continue;
      }
      const a = group(name), b = ARGS[name] === 2 ? group(name) : '';
      if (name === 'frac') out += `<span class="frac">${said('(')}<span class="over">${grouped(a)}</span>${said(' divided by ')}<span class="under">${grouped(b)}</span>${said(')')}</span>`;
      else if (name === 'paren') out += `<span class="paren">${said('(')}<span class="in">${a}</span>${said(')')}</span>`;
      else if (name === 'smaller' || name === 'larger') out += `<span class="pick"><span class="which">the ${name} of</span> <span class="of">${said('(')}<span class="alt">${a}</span>${said(', and ')}<span class="alt">${b}</span>${said(')')}</span></span>`;
      else out += `${name === 'note' ? said(', ') : ''}<span class="${name}">${a}</span>`;
    }
    flush();
    return out;
  }
  const html = run();
  if (i < src.length) throw new Error(`formula: a stray } in "${src}"`);
  return html;
}

// The lines of a block: one line, one formula, unless a { is still open or the next line is indented (a longer sum goes on there).
function formulaHtml(lines, text) {
  const whole = [];
  let open = 0;
  for (const l of lines) {
    if (open > 0) whole[whole.length - 1] += ` ${l.trim()}`;
    else whole.push(l);
    open += (l.match(/\{/g) ?? []).length - (l.match(/\}/g) ?? []).length;
  }
  return `<div class="eq">${whole.filter((l) => l.trim()).map((l) => {
    if (/[÷^](?!\{)/.test(l)) throw new Error(`formula: write \\frac{a}{b} and x^{n}, not ÷ or a bare ^, in "${l.trim()}"`);
    return `<p class="${/^\s/.test(l) ? 'more' : /^\\head\{/.test(l) ? 'title' : 'line'}">${setMath(l.trim(), text)}</p>`;
  }).join('\n')}</div>`;
}

module.exports = { formulaHtml };
