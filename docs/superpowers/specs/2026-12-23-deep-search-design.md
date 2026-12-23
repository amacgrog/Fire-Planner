# Deep search in the Plan optimizer (US): design

Date: 2026-12-23. Status: **draft, for the owner's decisions** (at the end). No code yet. Builds on
[2026-12-23-heirs-design.md](2026-12-23-heirs-design.md). Every figure here was measured with the
ACA settlement change (PR #198, merged).

## What the owner asked for

A more thorough optimizer option **in addition to** Thorough, to recover the better plans the December validation showed the search
misses.

## Recommendation

Add **"Search deeper"** to the Plan optimizer card, not a third level beside Quick and Thorough. It takes the plan Optimize finds today
and improves it a year or a few years at a time, then offers it only if it also holds up in market history.

- Quick / Thorough set how the automatic plan is found, and that plan is re-made on every edit. Deep takes seconds to tens of seconds, so
  each edit would stall.
- The card already has what Deep needs: a button, a progress line, Stop, Apply, and a saved plan that steps aside when it no longer
  beats the automatic one.
- Optimize is the better starting point: it already beats Thorough in about half the households.

## What was measured

A throwaway prototype on the engine in plain Node. "Better" is the planner's own rule: no earlier run-out or home draw, and later,
or an after-tax end value higher by more than 0.1%.

### Which ideas pay (117 households: 48 validation variants, 69 random)

| Idea | Better | By over 0.5% | Verdict |
|---|---:|---:|---|
| Optimize as it is, against Thorough | 59 | 44 | already shipped |
| Polish Optimize's plan (below), against Optimize | about 45% (88 of 160 in the next table) | 54 of 160 | **build** |
| A full plan from every bracket, the two best polished, against the polished plan | 9 of 69 converting | 1 | leave out: 5-7 s typical, up to 15 s and more |
| Stay-under years alone, from Thorough's plan (32 households) | 1 | 0 | only as part of the polish |
| Break near-ties by market history | not measured | - | already in the card as its two history goals |

The largest gains are in households that don't convert, and come from the withdrawal order, which the automatic plan only
chooses when "Tax-aware withdrawal order" is on. The first pitch for Deep (stay-under years, every bracket) would have found little.

### Does it hold up in market history? (160 random households, guardrails off, every start year, after tax)

| Changed plans | Typical (median) result | Worst-10% result | Histories survived |
|---|---|---|---|
| Optimize against Thorough, 87 | up 69, down 11; mean +2.3% | up 52, down 21 (of 76) | 1 more, 1 fewer |
| Polish against Optimize, 88 | up 57, down 18; mean +0.6% | up 40, down 15 (of 69) | 2 more, 1 fewer |

(Up or down by over 0.1%; the worst-10% column leaves out households where it is about zero.) So the gain is real more often than not, but not
always: the worst typical result fell 5.4%. With the check below, 57 of the 88 polished plans would be offered.

### Time

The polish alone, three processes on four cores: converting households 3.0 s typical, 10.5 s at the 90th percentile, 23 s at most;
others 1.2 / 4.3 / 6.1 s. Optimize adds about 1.5 s. Browsers and phones will be slower; the build measures them.

## Design

### The card

- A checkbox under the goals, off by default: **"Search deeper"**, with "Takes longer. Improves the plan a few years at a time, and checks it
  against market history."
- Shown for the "After-tax end value" goal only. The history goals keep their own search.
- With it on, the search runs in slices like the history search, with "Improving the plan: N tried" and Stop. Stop drops the job with no
  result, as today.
- The result shows the usual rates and gain. When the polish is refused by the history check, the card offers Optimize's plan and says
  "A deeper search found a plan worth more on your assumptions, but it did worse in market history."
- Apply, Clear, staleness and the guard against the automatic plan stay as they are. The stored plan's shape does not change: every move
  below is already expressible in it.

### The polish

It starts from the winner of `optimizePlan` and holds one current plan. Each trial changes that plan and measures it with one `apply` run.
A trial becomes the current plan by `greedyAccepts` (no earlier run-out or home draw, and later or more than $1 higher).

Moves, in ascending age:

1. **Stay-under years:** remove one, add one (the ACA 400% line in marketplace years, IRMAA tiers 1 and 2 from 63), then the same for two
   neighbouring years.
2. **Conversion targets, one year:** `refineTargets`, as the refinement sweep.
3. **Conversion targets, a run of 2, 3, 5 or 8 years** set together to none, 10, 12, 22 or 24%, or back to the plan's bracket.
4. **Withdrawal order:** traditional first, or not, for one year or a run of 3 or 6; for couples filing two returns, whose money first.

Three polishes run from the same start, as in the prototype: moves 1-3, move 4, and all four; the best by `bracketCandidateBetter` is
kept. Each makes at most 4 passes, 2,500 runs, and ends at a pass that changes nothing. A household that doesn't convert skips 2 and 3.

### Rules it must keep

- **Never worse than Optimize:** the polished plan replaces it only by `bracketCandidateBetter`, so it never runs out or draws on
  the home earlier than it, and Optimize's own rule holds that against the automatic plan.
- **No plan names a year it doesn't follow.** A trial is refused when a line target falls back (as `lineFell`) or an added stay-under
  is not met in its own row. The prototype checked only the first; the build re-measures with both.
- **The history check:** the polished plan is offered only when, against Optimize's plan over every start year, it survives at least as many, and
  neither its median nor its worst-10% result is lower by more than 0.1%. With a market scenario on, or no full run of start years, the
  check can't run, so Search deeper is disabled with a reason.
- Engine rules as always: a run context argument, no store import, no mutation of inputs.

### Where the code goes

- `src/us/core/optimizer/deep-search.js` (new): `deepSearchSteps(ctx, opts)`, a generator like `optimizePlanSteps`, calling it first.
- `src/us/ui/results/plan-optimizer.js`: the checkbox, the sliced job, the refusal line. `src/us/index.html`: markup.
- `history-rank.js` supplies the outcomes and stats; nothing new there.
- US only: Canada has no cliff plan.

## Tests and gates

- Vitest: the never-worse rule on a set of households; each kind of move finds a constructed gain; a refused history check returns Optimize's plan;
  budgets; the same result when sliced and when run to its end; stored-plan validity of every result.
- Playwright: the checkbox, progress, Stop, Apply and the phone width.
- A committed scan script repeats the tables above. **Build gate:** with both refusal rules on, at least a quarter of the 160
  random households still get a better plan that passes the history check (57 of 160, 36%, in the prototype). Below that, stop and ask.
- **Time gate:** 30 s at the 90th percentile in a desktop browser. Above it, cut the budget and report what gain is lost.

## Not in this change

- **Turning "Tax-aware withdrawal order" on by default.** A review measured it (2026-12-23; 600 random and 768 grid households) and
  advises against it: much of the gain depends on the heirs' tax rate (next section), it raises lifetime tax and healthcare in a third
  of the changed plans that don't convert and in over half of those that do, and it doesn't improve survival in market history.
- A history check on Optimize itself: 11 of the 87 plans it improves have a lower typical market result.

## Builds on "Plan for heirs"

The end value taxes the traditional money left at death on top of the household's own last year (31% at the median) and passes
brokerage money untaxed. So a plan can score higher by paying more tax in life to leave less traditional money. One household gains
13.4% from the withdrawal order that way: $112,728 more lifetime tax and healthcare, and $359,107 less tax at the end (36.0% down to 28.5%).

Plans found under today's pricing, then valued at a flat heirs' rate (65 random households; plans worth more / less than the one they replace):

| Heirs' rate | Optimize against Thorough, 37 | Polish against Optimize, 33 |
|---|---|---|
| 0% | 13 / 24 | 20 / 13 |
| 12% | 20 / 17 | 21 / 12 |
| 22% | 32 / 5 | 27 / 6 |
| 32% | 37 / 0 | 31 / 2 |

So "Plan for heirs" ([2026-12-23-heirs-design.md](2026-12-23-heirs-design.md)) goes first. With it, every search aims at the rate the family set, and
Search deeper needs no rate of its own: it, Optimize and the history check all read the same end value.

The same search with the heirs' rate set from the start (24%, 147 of the 160 random households of the history table; the run's
time cap dropped the other 13):

- The polish is better in 71 (35 by over 0.5%), typically by 0.5%. So the gains don't disappear when the heirs' rate is realistic.
- 56 of the 71 pass the history check: 38% of households, against 36% under today's pricing.
- The three polishes took 6.6 s typical, 28 s at the 90th percentile and 80 s at most, on a fully loaded four-core machine: slower than the
  figures under "Time" and close to the time gate, so the budget will likely need cutting.

## Limits of the measurements

One prototype, random households without guardrails, one set of default assumptions; the 48 validation variants come from four
households. The history check is on the same history it would be judged by, so it filters plans rather than proving them.

## Overlap with other work

The 2027 tax-year branches touch `index.html`, `plan-optimizer.js` (status lines) and the UI baseline. Build after they and "Plan for heirs" merge.

## Decisions for the owner

1. **Where:** in the Plan optimizer card as "Search deeper" (recommended), or as a third level beside Thorough that makes each edit wait?
2. **History check:** offer the deeper plan only when it does no worse than Optimize's in market history (recommended), or always offer it and show
   the comparison?
3. **Order of work:** "Plan for heirs" first, then this (recommended).
