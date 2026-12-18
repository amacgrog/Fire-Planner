# No fallen line targets in a returned plan (US cliff plan)

Base: `claude/conversion-refine-sweep` (head 932d5cac, V250), not merged yet. Branch `claude/no-fallen-line-targets`.

## The problem

The sized pass's walk (`walk` in `computeCliffPlan`, used by `sizePass` and the conversion start search's `startPass`) can
accept a trial whose `conv` holds a line target (`{ id, ret, side }`) that its year cannot carry in the trial's own run:
`resolveConvTarget` gives -1 on the kept pass, the year converts the plain bracket fill under the ceiling, and the row's
`convChoice` is `CONV_FELL_CHOICE`. The plan then keeps the line, the summary names it, and a historical or Monte Carlo path
where the line exists that year follows the line instead of the measured fill. Every start-search mode, Quick and `'off'`
included. The refinement sweep's `trialAt` refused only lines it set itself (an unchanged line that falls back once another age
changes was a known gap).

Made-up household N (household R, `tests/unit/helpers/refine-household.json`, with NY, 401(k) A $700,000, spending $70,000,
conversions from 45): every start-search mode, with the mix on and off, keeps `{ medicaid, H, over }` at 58, whose row fell back.

## Drop vs replace (measured before choosing)

A fallen sized year is **not** the plain year: the conversion is the same amount (0 at 58 here), but the per-pass resolution
(the line resolved on some passes, not on the kept one) converges at another MAGI point. On household N (mix off, search off),
against the returned plan's run (end value 9,516,995.08):

| conv at 58                | end value delta | rows that differ |
|---------------------------|-----------------|------------------|
| dropped (plain fill)      | -100.33         | 35 (58 on)       |
| `'b10'` (the user's bracket, sized) | -100.33 | 35 (58 on)      |
| `{ medicaid, H, under }`  | -634.43 (falls back too) | 35       |

So dropping or replacing after planning changes the deterministic run and the measure: a post-processing step would need one
more `apply` run per planning, re-measured, possibly repeated (another line could fall once one is dropped), and every keep rule
already applied (`greedyAccepts`, `bracketCandidateBetter` over the base, `leverPassStands`, the start chain) compared the old,
unreachable measure. Worse, the walk accepted the line *because* of that artifact: the fallen run beat cur by more than $1.

## The fix (more than post-processing, so this plan)

Refuse at the source: a trial whose measured run leaves **any** line entry of its `conv` fallen back is never accepted.

1. `lineFell(conv, sim)` (inside `computeCliffPlan`, next to `measure`): true when some row's age holds a line object in `conv`
   and the row's `convChoice` is `CONV_FELL_CHOICE`. No new run: it reads the trial's rows.
2. `walk`'s `trialMeasure` returns null when `lineFell`; `attempt` and the all-none candidate skip a null (it still counts as
   `tried` in `attempt`: the run happened).
3. `trialAt` (the refinement sweep) uses the same `lineFell`, so every line counts, not only one it set: closes the sweep's gap.

Every plan the planning can return is then a base with no line (the automatic best: no `conv`; the start search's seed: `'none'`
only; the no-conversion candidate: `'none'` only) or an accepted trial, and no accepted trial has a fallen line in its own measured
run. The stored plan (`inputs.storedPlan`, when used) is the user's applied plan and is not re-planned: out of scope.

Result on household N: the walk refuses the age-58 trial, and the plan equals the "dropped" row above (9,516,894.74), in every
mode. Over a 24-variant scan (R with NY / MA / IL, starts 43 / 45, Quick / off, spending 70k / 46k, refine false), only the two
NY-45-70k rows changed. Cost: none (a scan of the trial's rows).

## Effect on the refinement sweep's fixtures (measured after the fix)

Household R's refined plan with the mix on (`conversion-refine.test.js` (c-kept)) held `{ medicaid, H, over }` at 55, the start's
own line, fallen back after the sweep set `'none'` at 53: the gap the sweep's old rule left. With every line counted, the sweeps
take another greedy path: RM (mix off) now keeps +0.133% (it kept nothing, +0.064% under the margin), and R with the mix on ends
on toggle off's refined plan (`via: 'off'`, 25,782,868.56, was 25,792,411.32 with the fallen line). Tests (c), (c-kept) and (n) move
to households that keep their old shapes: (c) the first scan-grid household with the mix off (runs, keeps nothing), (c-kept) and
(n) R45 (R with conversions from 45: two sweeps, toggle on's kept via 'on', toggle off's kept nothing).

## Tests and docs

- Vitest `tests/unit/us/conversion-line-fell.test.js`: household N with the start search off, the mix off and the mix on, and
  Quick: no line entry of the returned plan falls back in its `apply` run, and the kept candidate's measure is that run's.
  Fails before the fix (58 falls back).
- `conversion-refine.test.js`: (q)'s comment (the rule now covers every line); (c), (c-kept), (n) re-housed (above); 277 checks.
- `docs/architecture/cliff-plan.md`: the pass, the start search's walk, the sweep, and the row paragraph (a fallen year is not
  the plain year, measured above).
- US badge V251. Quick plans change in their recorded `conv` (and their run, by the table above) only where a line fell; any
  golden or snapshot move is named in the commit.
