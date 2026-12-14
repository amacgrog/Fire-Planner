// The claiming card's text (SS claiming optimizer PR 4; couples, PR 5): a choice's name, the headline, a cell's label and tooltip, the longevity sentence and the fixed-axis lines

import { compact, money } from '../../../shared/core/format/numbers.js';
import { HISTORY_OBJECTIVE_IDS } from '../cliff-plan/plan-shape.js';
import { claimPairGridPick, claimPick } from '../optimizer/claim-rank.js';

// Every function reads a claiming search's result (claim-search.js, "The result" in the PR 3 plan) as plain data; `i` is a
// cell's index, or -1 for the current choice when it is outside the grid.

  const MINUS = '−';
  const OWN_FIXED = {
    atClaim: 'your own benefit is entered as paid at its start age; enter it at full retirement age to compare both',
    collecting: 'you already collect your own benefit',
    past: 'your own benefit has started (you are past 70)',
    none: 'no own benefit is entered',
  };
  // Why a couple's partner's axis is fixed (PR 5), by the other partner's letter.
  const COUPLE_FIXED = {
    atClaim: (x) => `Partner ${x}'s benefit is entered as paid at its start age; enter it at full retirement age to compare both`,
    collecting: (x) => `Partner ${x} already collects`,
    past: (x) => `Partner ${x}'s benefit has started (past 70)`,
    none: (x) => `Partner ${x} has no benefit entered`,
    deceased: (x) => `Partner ${x} dies before a benefit could start`,
  };

  // The late partner's death on a couple's axes (couple PR A), or null; a result or axes without `death` read as null.
  function deathOf(axes) {
    return axes.death ?? null;
  }
  // The late partner's key ('a' / 'b') when the axis is folded (a start at or after the death is one choice), else null.
  function foldedKey(axes) {
    const d = deathOf(axes);
    return d !== null && d.unclaimed !== null ? d.partner.toLowerCase() : null;
  }
  // Whether a choice's `key` age is the folded "not claiming" one.
  function unclaimedAt(r, key, x) {
    return x !== null && foldedKey(r.axes) === key && x === r.axes.death.unclaimed;
  }
  // Whether a couple's cell is a real "same age for both" pair: equal ages, neither of them the folded "not claiming" one.
  function sameAgePair(r, c) {
    return c.a === c.b && !unclaimedAt(r, 'a', c.a) && !unclaimedAt(r, 'b', c.b);
  }

  // A couple's survivor start axis when it is searched (couple survivor PR B, Decision 5), else null.
  function coupleSurvivorAxis(r) {
    const s = r.kind === 'couple' ? (r.axes.survivor ?? null) : null;
    return s !== null && s.fixed === null ? s : null;
  }
  // The partner a couple's survivor benefit is paid to (the one who does not die).
  function survivorWho(r) {
    return r.axes.death.partner === 'A' ? 'B' : 'A';
  }
  // A widowed person's survivor axis's last age (the survivor full retirement age rounded up to a whole year), or null with no
  // survivor axis searched (and for a couple): the cell Apply writes as the null "at full retirement age" start (it pays the same).
  export function claimSurvivorFull(r) {
    const s = r.axes.survivor;
    return r.kind === 'widowed' && s !== null && s.fixed === null ? s.ages[s.ages.length - 1] : null;
  }
  // A couple's survivor axis's first age (couple survivor PR B, Decision 8), else null: the "as soon as it can start" cell, which
  // Apply writes as the key's null when null resolves to it.
  export function claimSurvivorFirst(r) {
    const s = coupleSurvivorAxis(r);
    return s === null ? null : s.ages[0];
  }
  // Whether the grid is reduced per (a, b) pair (Decision 7a): a couple's survivor axis with both own axes varied.
  function pairReduced(r) {
    return coupleSurvivorAxis(r) !== null && r.axes.a.fixed === null && r.axes.b.fixed === null;
  }
  // The cell an (a, b) pair shows (Decision 7b): the best cell when it is in the pair, else the pair's grid pick
  // (claimPairGridPick: the claimPick winner over the pair's grid measures, the current cell first, then by survivor start).
  // Without a couple's survivor axis, the pair's one cell.
  export function claimPairCell(r, a, b) {
    if (coupleSurvivorAxis(r) === null) return r.cells.findIndex((c) => c.a === a && c.b === b);
    const k = r.best.cell;
    if (k >= 0 && r.cells[k].a === a && r.cells[k].b === b) return k;
    return claimPairGridPick(r.cells, r.current.cell, a, b);
  }
  // The grid's layout (Decision 7a): the cells' keys of its rows and columns, its corner head and whether each (a, b) pair shows one
  // cell (claimPairCell). Survivor start (rows) by own start (columns) for a widowed person; one row for a single person; Partner
  // A's start by Partner B's for a couple, one row with one axis fixed (the varied partner's ages). A couple's survivor axis: A by
  // B with both own axes varied (one cell a pair), survivor start by the varied partner's start, or one column of survivor starts.
  export function claimGridLayout(r) {
    const c0 = r.cells[0];
    if (r.kind === 'couple' && coupleSurvivorAxis(r) !== null) {
      if (pairReduced(r)) return { rowKey: 'a', colKey: 'b', head: 'A ↓<br>B →', pairs: true };
      if (c0.a === null && c0.b === null) return { rowKey: 'survivor', colKey: 'b', head: 'Survivor at', pairs: false };
      const colKey = c0.a === null ? 'b' : 'a';
      return { rowKey: 'survivor', colKey, head: `Survivor ↓<br>${colKey.toUpperCase()} →`, pairs: false };
    }
    if (r.kind === 'couple') {
      const [rowKey, colKey] = c0.b === null ? ['b', 'a'] : ['a', 'b'];
      return { rowKey, colKey, head: c0[rowKey] === null ? `${colKey.toUpperCase()} at` : 'A ↓<br>B →', pairs: false };
    }
    if (r.kind === 'widowed') return { rowKey: 'survivor', colKey: 'a', head: c0.a === null ? 'Survivor at' : c0.survivor === null ? 'Own at' : 'Survivor ↓<br>own →', pairs: false };
    return { rowKey: 'survivor', colKey: 'a', head: 'Claim at', pairs: false };
  }
  // The shade of each cell of `idx` (the cells the grid shows): never running out on a green scale by the shown value, running out
  // on a red one by the run-out age (earlier is stronger); one distinct value gives the middle shade. Scaled over `idx` only, so a
  // pair-reduced grid's hidden cells set no end of the scale.
  export function claimShades(r, idx) {
    const ms = idx.map((i) => claimShownMeasure(r, i)),
      lasting = ms.filter((m) => m.depletedAge === null).map((m) => m.today),
      outs = ms.filter((m) => m.depletedAge !== null).map((m) => m.depletedAge);
    const scale = (lo, hi, x) => (hi > lo ? 8 + (37 * (x - lo)) / (hi - lo) : 26);
    const [vLo, vHi] = [Math.min(...lasting), Math.max(...lasting)],
      [aLo, aHi] = [Math.min(...outs), Math.max(...outs)];
    return ms.map((m) =>
      m.depletedAge === null
        ? `color-mix(in srgb, var(--green) ${scale(vLo, vHi, m.today).toFixed(0)}%, transparent)`
        : `color-mix(in srgb, var(--red) ${scale(aLo, aHi, aHi + aLo - m.depletedAge).toFixed(0)}%, transparent)`,
    );
  }
  // The varied ages of a cell, or of the current choice (-1); a fixed axis's age is null.
  export function claimChoice(r, i) {
    const c = i === -1 ? r.current : r.cells[i];
    return { survivor: c.survivor, a: c.a, b: c.b };
  }
  // A choice's name: "claim at 70"; "survivor benefit at 60, then your own at 70" (by start order); "both at 64"; one axis
  // only: "survivor benefit at 62" / "your own benefit at 66"; a couple: "Partner A at 70, Partner B at 62", "both at 67",
  // "Partner A at 70"; not claiming (a death inside the claiming ages): "Partner A not claiming (dies at 66), Partner B at 62".
  // `short`: "70", "60 / 70" (survivor / own), "70 / 62" (A / B), "none / 62" (A not claiming / B).
  export function claimChoiceText(r, i, { short = false } = {}) {
    const { survivor: s, a, b } = claimChoice(r, i);
    if (r.kind === 'couple') {
      const noA = unclaimedAt(r, 'a', a),
        noB = unclaimedAt(r, 'b', b),
        sv = coupleSurvivorAxis(r) !== null;
      if (short) {
        const sa = noA ? 'none' : `${a}`,
          sb = noB ? 'none' : `${b}`,
          own = a === null ? (b === null ? '' : sb) : b === null ? sa : `${sa} / ${sb}`;
        return sv ? (own === '' ? `s${s}` : `${own} / s${s}`) : own;
      }
      const dies = ` not claiming (dies at ${noA || noB ? r.axes.death.age : ''})`,
        pa = noA ? `Partner A${dies}` : `Partner A at ${a}`,
        pb = noB ? `Partner B${dies}` : `Partner B at ${b}`,
        own = a === null ? (b === null ? '' : pb) : b === null ? pa : a === b && !noA && !noB ? `both at ${a}` : `${pa}, ${pb}`;
      if (!sv) return own;
      // A couple's survivor start (PR B, Decision 7): "Partner B's survivor benefit at 66", "(as soon as it can start)" for the
      // axis's first age.
      const sp = `Partner ${survivorWho(r)}'s survivor benefit at ${s}${s === claimSurvivorFirst(r) ? ' (as soon as it can start)' : ''}`;
      return own === '' ? sp : `${own}; ${sp}`;
    }
    if (r.kind !== 'widowed') return short ? `${a}` : `claim at ${a}`;
    if (short) return s === null ? `${a}` : a === null ? `${s}` : `${s} / ${a}`;
    const full = claimSurvivorFull(r),
      sv = s === full ? `${s} (the full survivor amount)` : `${s}`;
    if (a === null) return `survivor benefit at ${sv}`;
    if (s === null) return `your own benefit at ${a}`;
    if (s === a) return `both at ${a}`;
    return s < a ? `survivor benefit at ${sv}, then your own at ${a}` : `your own benefit at ${a}, then the survivor benefit at ${sv}`;
  }
  // A choice as the tooltips and the Apply button name it: "Claim at 70", "Survivor at 60, own at 70", "A at 70, B at 62"; a
  // couple's survivor start (PR B): "A at 67, B at 62, survivor at 66", "B at 62, survivor at 66", "Survivor at 67".
  function choiceWho(r, i) {
    const { survivor: s, a, b } = claimChoice(r, i);
    if (r.kind === 'couple') {
      const wa = unclaimedAt(r, 'a', a) ? 'A not claiming' : `A at ${a}`,
        wb = unclaimedAt(r, 'b', b) ? 'B not claiming' : `B at ${b}`,
        own = a === null ? (b === null ? '' : wb) : b === null ? wa : `${wa}, ${wb}`;
      if (coupleSurvivorAxis(r) === null) return own;
      return own === '' ? `Survivor at ${s}` : `${own}, survivor at ${s}`;
    }
    if (r.kind !== 'widowed') return `Claim at ${a}`;
    if (s === null) return `Own at ${a}`;
    return a === null ? `Survivor at ${s}` : `Survivor at ${s}, own at ${a}`;
  }
  // choiceWho inside a sentence: lower case, except a couple's partner letters (PR 5).
  function whoInline(r, i) {
    if (r.kind !== 'couple') return choiceWho(r, i).toLowerCase();
    const w = choiceWho(r, i);
    return w.startsWith('Survivor') ? 's' + w.slice(1) : w;
  }
  // The Apply button's label.
  export function claimApplyLabel(r) {
    return `Apply: ${whoInline(r, r.best.cell)}`;
  }

  // The headline (spec 8), on the re-measured best and current choice (own-plan measures); for a couple, then the best same age
  // for both (PR 5).
  export function claimHeadline(r) {
    return headlineBest(r) + sameAgeTail(r);
  }
  function headlineBest(r) {
    const b = r.best,
      name = claimChoiceText(r, b.cell);
    if (b.isCurrent) return `Best: your current choice, ${name}.`;
    const m = b.measure,
      cur = r.top[0].measure,
      curName = claimChoiceText(r, r.current.cell);
    if (m.depletedAge === null && cur.depletedAge === null)
      return `Best: ${name}. After-tax end value ${money(b.gain)} more than your current choice (${curName}), in today's dollars.`;
    if (m.depletedAge === null)
      return `Best: ${name}. Your money lasts the whole plan; with your current choice (${curName}) it runs out at ${cur.depletedAge}.`;
    return `Best: ${name}. Your money runs out at ${m.depletedAge} instead of ${cur.depletedAge}.`;
  }
  // The best "same age for both" pair of a couple whose two axes both vary (spec 8, PR 5 Decision 12), or null: the claimPick
  // winner of the diagonal cells (the current choice's first when it is one, then by age), each measured as the grid shows it
  // (claimShownMeasure). `cell` names it ("both at 67"); `canon` is its canonical cell, compared with the best's.
  export function claimSameAge(r) {
    if (r.kind !== 'couple' || r.axes.a.fixed !== null || r.axes.b.fixed !== null) return null;
    // Each diagonal pair once, as the grid shows it (claimPairCell: one cell a pair with a couple's survivor axis, PR B).
    const diag = [],
      seen = new Set();
    r.cells.forEach((c) => {
      if (!sameAgePair(r, c) || seen.has(c.a)) return;
      seen.add(c.a);
      diag.push(claimPairCell(r, c.a, c.b));
    });
    if (diag.length === 0) return null;
    diag.sort((i, j) => (i === r.current.cell ? -1 : j === r.current.cell ? 1 : r.cells[i].a - r.cells[j].a));
    const cell = diag[claimPick(diag.map((i) => claimShownMeasure(r, i)))];
    return { cell, canon: r.cells[cell].sameAs ?? cell, measure: claimShownMeasure(r, cell) };
  }
  // The couple's same-age sentence after the headline (PR 5 Decision 13), '' otherwise.
  function sameAgeTail(r) {
    const s = claimSameAge(r);
    if (s === null) return '';
    const b = r.best,
      bCanon = b.cell === -1 ? currentCanon(r) : (r.cells[b.cell].sameAs ?? b.cell),
      sv = coupleSurvivorAxis(r) === null ? '' : ` with Partner ${survivorWho(r)}'s survivor benefit at ${r.cells[s.cell].survivor}`,
      age = r.cells[s.cell].a + sv;
    if (s.canon === bCanon) {
      if (b.cell === s.cell || (b.cell >= 0 && sameAgePair(r, r.cells[b.cell]))) return ' It is also the best age for both of you to share.';
      return ` Same age for both: best at ${age}, which pays the same.`;
    }
    const m = b.measure,
      sm = s.measure,
      lead = ` Same age for both: best at ${age}, `;
    if (m.depletedAge === null && sm.depletedAge === null) {
      const g = m.today - sm.today;
      return lead + (g > 1 ? `${money(g)} less than the best.` : 'about the same as the best.');
    }
    if (m.depletedAge === null) return lead + `which runs out at ${sm.depletedAge}.`;
    if (sm.depletedAge === null) return lead + 'which lasts the whole plan on the current cliff plan.';
    return lead + (sm.depletedAge < m.depletedAge ? `running out at ${sm.depletedAge} instead of ${m.depletedAge}.` : 'about the same as the best.');
  }

  // The cell the current choice's stream is canonical in (its own cell, the cell it is a twin of), or null for an extra run
  // that shares no stream.
  function currentCanon(r) {
    const k = r.current.cell;
    return k >= 0 ? (r.cells[k].sameAs ?? k) : r.current.sameAs;
  }
  // Where a cell's figures come from: 'current' (the current choice's own-plan measure, top[0]), a re-measured top entry's
  // index, or 'grid' (the kept-plan measure). A twin resolves to its canonical cell first, so it always shows its twin's figures.
  function shownSource(r, i) {
    if (i === -1 || i === r.current.cell) return 'current';
    const j = r.cells[i].sameAs ?? i;
    if (j === currentCanon(r)) return 'current';
    // A top entry may itself be a twin (a pair's grid pick, PR B): compared by canonical cell.
    for (let k = 1; k < r.top.length; k++) {
      const t = r.top[k].cell;
      if ((r.cells[t].sameAs ?? t) === j) return k;
    }
    return 'grid';
  }
  // The measure a cell shows (Decision 8): the current choice's own-plan one for the current cell and its twins, a re-measured
  // cell's own-plan one (for its twins too), else the canonical cell's grid measure.
  export function claimShownMeasure(r, i) {
    const src = shownSource(r, i);
    if (src === 'current') return r.top[0].measure;
    if (src !== 'grid') return r.top[src].measure;
    return r.cells[r.cells[i].sameAs ?? i].measure;
  }
  // Whether a cell's shown measure was re-checked with its own cliff plan (none were when nothing was planned).
  export function claimRechecked(r, i) {
    return r.plannings > 0 && shownSource(r, i) !== 'grid';
  }
  // Whether a cell carries the grid's "re-checked" dot: re-checked, not the current cell, and either not a twin (a twin of a
  // re-checked cell reads "same as") or itself a re-measured top entry (a pair's grid pick that is a twin, couple survivor PR B).
  export function claimMarkRechecked(r, i) {
    if (i === r.current.cell || !claimRechecked(r, i)) return false;
    return r.cells[i].sameAs === null || r.top.some((t, k) => k > 0 && t.cell === i);
  }
  // A difference in today's dollars: "+$12.3K", "−$8K" (a true minus), "$0" within the ranking's $1.
  export function claimDiffText(d) {
    if (Math.abs(d) <= 1) return '$0';
    return (d > 0 ? '+' : MINUS) + compact(Math.abs(d));
  }
  // A cell's text: "current", "same as 60 / 62" ("same as current" for a cell that pays as the current choice does), "out at 84", "lasts" (when the current choice runs out), else the difference
  // from the current choice.
  export function claimCellLabel(r, i) {
    if (i === r.current.cell) return 'current';
    const twin = r.cells[i].sameAs;
    if (twin !== null) return `same as ${twin === r.current.cell ? 'current' : claimChoiceText(r, twin, { short: true })}`;
    if (shownSource(r, i) === 'current') return 'same as current';
    const m = claimShownMeasure(r, i),
      cur = r.top[0].measure;
    if (m.depletedAge !== null) return `out at ${m.depletedAge}`;
    if (cur.depletedAge !== null) return 'lasts';
    return claimDiffText(m.today - cur.today);
  }
  // A cell's tooltip (spec 8): the hover box's heading and lines. The after-tax end value in today's dollars when the money
  // lasts (a run-out plan ends at about nothing, so its value says nothing), else the run-out age; the comparison with the
  // current choice; whose twin it is (and why that means the same result), or that it was re-checked with its own cliff plan.
  export function claimCellTip(r, i) {
    const m = claimShownMeasure(r, i),
      cur = r.top[0].measure,
      isCur = i === r.current.cell,
      lines = [];
    if (i === r.best.cell) lines.push('Best choice');
    if (isCur) lines.push('Your current choice');
    lines.push(m.depletedAge === null ? `After-tax end value: ${money(m.today)} (today's dollars)` : `Money runs out at ${m.depletedAge}`);
    if (!isCur && shownSource(r, i) !== 'current') {
      if (m.depletedAge === null && cur.depletedAge === null) lines.push(`${claimDiffText(m.today - cur.today)} compared with your current choice`);
      else if (m.depletedAge === null) lines.push(`Lasts the whole plan; your current choice runs out at ${cur.depletedAge}`);
      else if (cur.depletedAge === null) lines.push('Your current choice never runs out');
      else {
        const y = m.depletedAge - cur.depletedAge,
          yrs = (n) => `${n} year${n === 1 ? '' : 's'}`;
        lines.push(y === 0 ? 'The same age as your current choice' : y > 0 ? `${yrs(y)} later than your current choice` : `${yrs(-y)} earlier than your current choice`);
      }
    }
    const twin = i >= 0 ? r.cells[i].sameAs : null;
    if (twin !== null) lines.push(`Pays the same Social Security every year as ${whoInline(r, twin)}, so the result is the same`);
    else if (!isCur && shownSource(r, i) === 'current') lines.push('Pays the same Social Security every year as your current choice');
    else if (claimRechecked(r, i) && !isCur) lines.push('Re-checked with its own cliff plan');
    return { head: choiceWho(r, i), lines };
  }
  // The tooltip as one sentence (the cell's aria-label and the tap note under the grid).
  export function claimCellTitle(r, i) {
    const { head, lines } = claimCellTip(r, i);
    return `${head}: ${lines.map((l) => l.charAt(0).toLowerCase() + l.slice(1)).join('; ')}.`;
  }
  // The legend under the grid: what the rows and columns are and what each kind of cell means.
  export function claimLegend(r) {
    if (coupleSurvivorAxis(r) !== null) return legendText(survivorAxesText(r), survivorTwinText(r));
    const couple = r.kind === 'couple',
      both = (r.kind === 'widowed' && r.cells[0].survivor !== null && r.cells[0].a !== null) || (couple && r.cells[0].a !== null && r.cells[0].b !== null),
      axes = couple
        ? both
          ? "Rows: the age Partner A's benefit starts. Columns: the age Partner B's benefit starts. "
          : `Columns: the age Partner ${r.cells[0].a === null ? 'B' : 'A'} claims at. `
        : both
          ? 'Rows: the age the survivor benefit starts. Columns: the age your own benefit starts. '
          : r.kind === 'widowed' && r.cells[0].a === null
            ? 'Rows: the age the survivor benefit starts. '
            : 'Columns: the age you claim at. ',
      twin = couple && both ? '"same as 67 / 62" (A / B)' : both ? '"same as 60 / 62" (survivor / own)' : '"same as 62"';
    return legendText(axes, twin);
  }
  // A couple's survivor axis's legend part (PR B, Decision 7a): A by B, each pair showing one survivor start; or survivor start rows,
  // by the varied partner's columns.
  function survivorAxesText(r) {
    const S = survivorWho(r),
      rows = `Rows: the age Partner ${S}'s survivor benefit starts at. `;
    if (pairReduced(r))
      return `Rows: the age Partner A's benefit starts. Columns: the age Partner B's benefit starts. Each cell shows the pair with the best start for Partner ${S}'s survivor benefit. `;
    const c0 = r.cells[0];
    if (c0.a === null && c0.b === null) return rows;
    return `${rows}Columns: the age Partner ${c0.a === null ? 'B' : 'A'} claims at. `;
  }
  function survivorTwinText(r) {
    if (pairReduced(r)) return '"same as 67 / 62 / s64" (A / B / survivor)';
    const c0 = r.cells[0];
    return c0.a === null && c0.b === null ? '"same as s64"' : `"same as 62 / s64" (${c0.a === null ? 'B' : 'A'} / survivor)`;
  }
  function legendText(axes, twin) {
    return `${axes}Each cell: the after-tax end value compared with your current choice (today's dollars); "out at 68" when the money runs out at 68; ${twin} when that choice pays exactly the same Social Security every year, so its result is the same. ★ best, • re-checked with its own cliff plan, outlined: your current choice. Hover or tap a cell for its figures.`;
  }
  // The line for a current choice outside the grid (a start of 71-75, a survivor start of 68-70), else ''.
  export function claimCurrentLine(r) {
    if (r.current.cell !== -1) return '';
    const m = r.top[0].measure,
      out = m.depletedAge === null ? '' : `; it runs out at ${m.depletedAge}`,
      twin = r.current.sameAs === null ? '' : `; it pays the same as ${whoInline(r, r.current.sameAs)}`,
      d = r.kind === 'couple' ? deathOf(r.axes) : null,
      // Under the late-start switch, a death at 71-75 is not folded (unclaimed null): a current start at or after it is the extra run, never paid.
      // A folded axis holds the current choice, so nothing is added there.
      lateStart = d === null || d.unclaimed !== null ? null : r.current[d.partner.toLowerCase()],
      never = lateStart !== null && lateStart !== undefined && lateStart >= Math.ceil(d.age) ? ` (never paid: Partner ${d.partner} dies at ${d.age})` : '';
    return `Your current choice (${claimChoiceText(r, -1)}) is outside the ages searched${never}: after-tax end value ${money(m.today)} in today's dollars${out}${twin}.`;
  }
  // The line under the fixed line for a folded axis (couple PR A, Decision 2), else ''.
  export function claimDeathLine(r) {
    if (r.kind !== 'couple' || foldedKey(r.axes) === null) return '';
    const d = r.axes.death;
    return `Partner ${d.partner} dies at ${d.age} in this plan: a start at ${Math.ceil(d.age)} or later is never paid, so those ages are one choice.`;
  }
  // A grid header for the `key` axis ('a', 'b', 'survivor') at `age`: "66+" for the folded "not claiming" age of the late
  // partner's axis (the first age never paid, and on), else the age.
  export function claimAxisHeader(r, key, age) {
    return r.kind === 'couple' && unclaimedAt(r, key, age) ? `${Math.ceil(r.axes.death.age)}+` : `${age}`;
  }

  // "80", "80 or 85", "80, 85 or 90".
  function orList(xs) {
    return xs.length === 1 ? `${xs[0]}` : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`;
  }
  // The longevity row's sentence (spec 6): the choice that wins from some end age on, then the earlier end ages' choices
  // (consecutive equal ones joined). Entries compare by cell.
  export function longevitySentence(r) {
    const L = r.longevity;
    if (!L || L.length === 0) return '';
    const name = (e) => claimChoiceText(r, e.cell);
    if (L.length === 1) return `If the plan ends at ${L[0].endAge}, ${name(L[0])} wins.`;
    const last = L[L.length - 1].cell;
    let k = L.length - 1;
    while (k > 0 && L[k - 1].cell === last) k--;
    if (k === 0) return `Whatever the plan's end age from ${L[0].endAge} to ${L[L.length - 1].endAge}, ${name(L[0])} wins.`;
    const parts = [];
    for (let i = 0; i < k; ) {
      let j = i;
      while (j + 1 < k && L[j + 1].cell === L[i].cell) j++;
      parts.push(`to ${orList(L.slice(i, j + 1).map((e) => e.endAge))}, ${name(L[i])}`);
      i = j + 1;
    }
    return `If you live to ${L[k].endAge} or longer, ${name(L[k])} wins; ${parts.join('; ')}.`;
  }

  // Why a widowed search (Decision 11) or a couple's (PR 5) varies one axis only, else ''.
  export function claimFixedLine(r) {
    if (r.kind === 'couple') {
      const fa = r.axes.a.fixed,
        fb = r.axes.b.fixed;
      if (fa === null && fb === null) return '';
      // A couple's survivor axis (PR B, Decision 7a): the survivor start is searched beside the varied partner's start, or alone.
      if (coupleSurvivorAxis(r) !== null) {
        const S = survivorWho(r);
        if (fa !== null && fb !== null) {
          const late = r.axes.death.partner;
          return `Only Partner ${S}'s survivor benefit start is searched: ${COUPLE_FIXED[r.axes[late.toLowerCase()].fixed](late)} and ${COUPLE_FIXED[r.axes[S.toLowerCase()].fixed](S)}.`;
        }
        // The varied partner's start, and the survivor's benefit start, named when the survivor is the other partner.
        const V = fa !== null ? 'B' : 'A',
          sv = V === S ? 'survivor benefit start' : `Partner ${S}'s survivor benefit start`;
        return `Only Partner ${V}'s start and ${sv} are searched: ${fa !== null ? COUPLE_FIXED[fa]('A') : COUPLE_FIXED[fb]('B')}.`;
      }
      return fa !== null ? `Only Partner B's start is searched: ${COUPLE_FIXED[fa]('A')}.` : `Only Partner A's start is searched: ${COUPLE_FIXED[fb]('B')}.`;
    }
    if (r.kind !== 'widowed') return '';
    if (r.ownFixed !== null) return `Only the survivor start is searched: ${OWN_FIXED[r.ownFixed]}.`;
    const s = r.axes.survivor.fixed;
    if (s === 'collecting') return 'Only your own start is searched: you already collect the survivor benefit.';
    if (s === 'past') return 'Only your own start is searched: the survivor benefit has reached its full amount.';
    return '';
  }
  // The note on a bond reserve sized net of benefits (bond reserve Step 5, decision 15).
  export const CLAIM_BOND_NET = 'Your bond reserve stays sized on expenses less Social Security and pensions in every choice: a later claim holds a larger reserve in the years before its benefits start.';
  // The lines under the grid (spec 7.2, 8): what was measured, a couple's missing end-age row (PR 5), the Plan search reminder
  // when a stored plan exists, and (`bondNet`: bondSizing 'net' with bondYears > 0, bond reserve Step 5, decision 15) that every
  // choice is run with the reserve sized net of benefits, so each choice's reserve follows its own benefits.
  export function claimLines(r, { lifeExpectancy, lifeExpectancyB = null, survivorEnabled = false, storedPlan, bondNet = false }) {
    const couple = r.kind === 'couple',
      lines = [`Uses standard projections with guardrails off and your current plan settings; depends on life expectancy (${couple ? `A: ${lifeExpectancy}, B: ${lifeExpectancyB}` : `yours: ${lifeExpectancy}`}).`];
    if (couple)
      lines.push(survivorEnabled ? 'No end-age row for a couple: survivor modeling covers the first death.' : 'No end-age row for a couple: turn on survivor modeling to see a death mid-plan.');
    if (r.plannings > 0)
      lines.push(couple ? 'The best cells and your current choice were re-checked with their own cliff plan; the other cells use the current plan.' : 'The best cells and your current choice were re-checked with their own cliff plan; the other cells and the end-age row use the current plan.');
    // D17: a plan checked against market history is dropped by every other-ages planning, so say what happens after applying.
    if (storedPlan) lines.push(HISTORY_OBJECTIVE_IDS.includes(storedPlan.objective) ? 'Applying other ages stops using your plan checked against market history; search again after applying.' : 'Re-run Plan search after applying.');
    if (bondNet) lines.push(CLAIM_BOND_NET);
    return lines;
  }
  // The one line of a search that did not run (spec 7.4), else ''; for a couple (`axes` given) it names the partners whose amount is
  // entered as paid at the start age (PR 5).
  export function claimStatusLine(status, axes = null) {
    if (status === 'atClaim' && axes !== null && axes.kind === 'couple') {
      const who = ['A', 'B'].filter((p) => axes[p.toLowerCase()].fixed === 'atClaim').map((p) => `Partner ${p}'s`);
      return `Enter ${who.join(' and ')} ${who.length > 1 ? 'benefits' : 'benefit'} at full retirement age (set “amount entered is” to “At full retirement age”) to compare claiming ages.`;
    }
    if (status === 'atClaim') return 'Enter your benefit at full retirement age (set “amount entered is” to “At full retirement age”) to compare claiming ages.';
    if (status === 'nothing' && axes !== null && axes.kind === 'couple') {
      // A late partner who dies before a benefit could start (couple PR A): the other partner's own reason follows.
      const late = axes.a.fixed === 'deceased' ? 'A' : axes.b.fixed === 'deceased' ? 'B' : null,
        other = late === 'A' ? 'B' : 'A',
        why = late === null ? null : COUPLE_FIXED[axes[other.toLowerCase()].fixed];
      if (why) return `Nothing to choose: ${COUPLE_FIXED.deceased(late)} and ${why(other)}.`;
    }
    if (status === 'nothing') return 'Nothing to choose: your claiming ages are already set (already collecting, or past the last claiming age).';
    return '';
  }
