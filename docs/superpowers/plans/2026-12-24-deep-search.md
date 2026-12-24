# Search deeper: implementation plan (US)

Spec: [2026-12-23-deep-search-design.md](../specs/2026-12-23-deep-search-design.md), approved 2026-12-24. Status: **reviewed 2026-12-24 (at the end); the owner gave the
go-ahead to build, and settled guardrails (below).** One branch, one PR, started on top of `claude/plan-for-heirs` ([2026-12-24-heirs.md](2026-12-24-heirs.md)); its PR opens against `main` once that one merges.

**Goal:** a "Search deeper" checkbox on the Plan optimizer card. It improves Optimize's plan a few years at a time and offers the result only if it does no worse in market
history. With the box off, the search finds today's plans exactly.

## How it works

`deepSearchSteps(ctx, opts)` in `src/us/core/optimizer/deep-search.js` is a generator the card drives in slices, in three phases:

1. **Optimize:** `optimizePlanSteps`, unchanged. Its result is handed out once (`{ kind: 'optimized', result }`), so Stop has something to offer.
2. **Polish:** the spec's four moves over one current plan, one `apply` run a trial, accepted by `greedyAccepts`. At most 4 passes and 2,500 runs. The final plan stands
   only by `bracketCandidateBetter` over Optimize's.
3. **History check:** `historyOutcomeSteps` for both plans, run only when the polish found something.

It returns `optimizePlan`'s result, with the plan, measure and gain replaced when the polish is offered, plus `deep`: runs, passes, whether the budget
ran out, and `outcome` (`'better'`, `'none'` or `'history'`, refused by the check). So the card's summary, rates, Apply and guard work as they do now.
When the polish stands, the result also gets `winner: 'search'`, `report: null` and the plan's own `mult`. Otherwise the card would offer nothing whenever Optimize alone found nothing, or an
applied plan was in use (8 of 22 improved households in the review's sample).

**Guardrails (settled by the owner, 2026-12-24: "Yes reject. The deep search shouldn't account for guardrails.").** A trial that wins by triggering spending cuts is refused. With Guyton-Klinger guardrails on, a plan that pays more tax in one year can trigger a lasting 10% spending cut, and the end value rises because the household
spends less. In the review's 40 households, 23 of 36 improved plans spent less (typically 2.5%, at most 15%), and only 6 of 40 were better, passed the check and kept spending. Optimize does
this today (20 of the 25 it improves). With guardrails off it never happened. So a trial whose lifetime spending is lower than Optimize's plan's is refused.

**Details that would go wrong silently:**

- **The gain** is against what runs today (the applied plan when in use, else the automatic plan), not against Optimize's plan. `optimizePlan` doesn't return that run, so it costs one
  more `apply` run, priced through `pricingContextFor`.
- **Refused trials.** A line target that fell back (`lineFell`, moved to where both can import it), or a stay-under the polish added or changed whose row doesn't show it met.
  What Optimize's plan already missed is not judged, but a stay-under it met may not become unmet (3 of 22 improved plans did this in the review's sample).
- **Unused orders and splits.** A row's `drawOrder` and `drawSplit` show the years that followed theirs. The others are dropped in one go, confirmed by one run with identical rows. This happens
  before the comparison with Optimize's plan and before the history check, as a market path could follow what the projection skipped.
- **Plan shape.** `orderPhases` is recomputed with `orderPhasesOf` whenever orders change, and an empty `orders`, `splits` or `conv` is null; otherwise Apply refuses the plan silently.
- **Guards in the generator itself,** not only on the card: under a market scenario, or with no full run of start years, it returns Optimize's result (an empty history check would pass).
- **The plan's sentence.** The report belongs to the automatic plan ("no other flat bracket does better", "Conversions: none"). A polished plan's summary is drawn
  without it, as those clauses would be untrue, but keeps the bracket when it isn't the user's. The line about multipliers is hidden.
- **Staleness.** The result is made for both `searchKey` and `historyKey`; a change in either makes it stale, for the job and for Apply.
- **Slices.** A planning runs alone (0.2 to 7 s), so Stop waits for it; "Finishing…" is painted before the rates. The box and the goals are disabled during a job.
- The engine rules: context first, no store import, `newRunContext` for every context, no write to `ctx.inputs`.

## Tasks

Each task is one commit and ends green on its own tests.

### Task 0. Record "before"
- Commit the prototype's exact moves as a table in this plan (from the measuring script): which lines, the pairs, the run lengths and steps, and which filters are new.
- A worktree of the start commit; `npm test` output; Optimize's plan, gain and time on the 160 households of `tests/helpers/random-households.mjs`.

### Task 1. The polish
- Tests first, `tests/unit/us/deep-search.test.js`: one household per kind of move (picked from the prototype's output, with a test-only `moves` option), where that move alone finds a gain; the
  polish standing when Optimize's winner is the automatic plan, and when it is an applied plan in use; the result is never worse than Optimize's
  on a small set; a fallen line target and an unmet stay-under are refused; an unused order is dropped; the pass and run budgets hold; a household with no conversions
  runs no conversion trial; every result passes `isValidStoredPlan`; with the cliff plan off it returns Optimize's empty result.
- `deep-search.js`, phases 1 and 2. `greedyAccepts`, `bracketCandidateBetter` and `refineTargets` are used as they are.

### Task 2. The history check
- The comparison is a pure function of two sets of stats. Tests: each of the three limits (survived, median, worst 10%) refuses on its own; a household refused by a wide margin gets
  Optimize's plan with `outcome: 'history'`; no full start year, and a market scenario; the same result in slices and run to the end.

### Task 3. The scan script, before any screen work
- `tests/deep_search_scan.mjs` (not in `npm test`), sharded, about a minute a shard: the 160 households at today's pricing, 24% and 12%, box-default Quick start ages, guardrails
  off and on. Better, passed the check, typical gain, runs, time by phase, lifetime tax plus healthcare, and lifetime spending against Optimize's plan.
- The prototype had Thorough start ages, no guardrails and older bond settings, so these numbers can differ.

**Checkpoint A, with the owner:** the table against the quarter gate. Below it, stop: the feature may not be worth its place on the card.

### Task 4. The card
- `src/us/index.html`: the checkbox under "After-tax end value" with the spec's text; shown for "After-tax end value" only; disabled with a reason under a market scenario or when the plan is too
  long for one full run of start years.
- `src/us/ui/results/plan-optimizer.js`: the history job becomes one job driver with two kinds. First a commit that only reshapes it, with `test_plan_optimizer_history.js` untouched
  and green; then the deep kind: "Improving the plan: N tried", then "Checking market history…".
- Stop: before Optimize has finished it drops the job; after, it shows Optimize's plan with "Search stopped; this is the plan found before the deeper search." An unfinished polish
  is never offered.
- Refused by the check: Optimize's plan, with the spec's sentence. Nothing better: "The deeper search found nothing better."
- The test hooks flush and step it as they do a history search.
- `test_plan_optimizer.js` grows: the box shows and hides with the goal, and is off after a reload; progress; Stop in each phase; an edit during the search drops it; Apply shows where Optimize alone finds nothing; an edit after makes Apply
  ask for a new search; Apply, reload and Clear; the scenario reason; no sideways scroll at 390 x 844.

### Task 5. Time in a browser
- The built file in desktop Chromium on 32 households, and a sample with the processor slowed 4x as a stand-in for a phone. Whole wait: Optimize, polish, check, rates.
- Over 45 s at the 90th percentile: cut the run budget, and report the gain that is lost.

### Task 6. Docs and the full run
- README, the methodology card, `cliff-plan.md`, `inputs-and-ui.md`, `test-inventory.md`, the module map, the US version badge. `docs/reference.md` is not edited.
- `npm test`, `npm run test:ui`, and the new suite alone, shuffled, on Node 22 and 24. Only the UI baseline may move.

### Task 7. Review
- An independent review by a fresh agent, given the diff and spec without conclusions, then fixes.

**Checkpoint B, with the owner:** the final table, the browser times, the review's result, and a built file to try. The PR opens when the owner says so; the owner merges.

## Gates

| Gate | Limit |
|---|---|
| Better plan that passes the history check, at today's pricing and at 24%, guardrails off | at least 40 of 160 each (12% and guardrails on are reported) |
| Offered plans that run out or draw on the home earlier than Optimize's | 0 |
| Whole wait in a desktop browser, 90th percentile | 45 s |
| Search with the box off: plan, gain, time | same plan and gain; time within noise |
| Offered plans that spend less over life than Optimize's | 0 |
| Number snapshots | no change |

## Stop and ask

If any gate fails, if the polish needs a change to the engine's year loop, or if the stored plan's shape has to change.

## Risks

| Risk | What catches it |
|---|---|
| Quick start ages or guardrails find less than the prototype | Task 3, before any screen work |
| The job reshaping breaks the history search | a commit of its own, its tests untouched |
| A plan names years it doesn't follow | the refusal tests; the scan counts them |
| Phones wait much longer | Task 5's slowed sample; Stop keeps Optimize's plan |

## Not in this plan

A third start-age level, a full plan from every bracket, a history check on Optimize itself, "Tax-aware withdrawal order" on by default, Canada.

## The review (2026-12-24)

Verdict: ready with changes; its changes are in the text above. It measured 40 of the 160 households at 24% with Quick start ages:

| | Polish better | Also passes the history check |
|---|---:|---:|
| Quick, guardrails off | 22 | 17 (42.5%) |
| Thorough, guardrails off, the same 40 | 22 | 15 (37.5%) |
| Quick, guardrails on | 36 | 24, but 18 of them by spending less |

So Quick start ages are not a risk to the quarter gate. The whole wait without the rates was 7.9 s typical, 28.7 s at the 90th percentile and 51.8 s at most (plain Node, shared machine).
Not measured: the shipped bond settings, a browser, today's pricing at Quick.

## Task 0: the prototype's moves, and "before" (2026-12-24)

The moves as `deep/proto4.mjs` on `claude/deep-search-prototype` ran them (the all-moves polish, `icpbo`), in this order within a pass. "Years" is
every age of Partner A from today to the plan's end.

| Move | Years and steps | What it tries | Filter |
|---|---|---|---|
| `i` one stay-under | every year, ascending | remove the year's intent; then each line below that isn't already its stay-under | ACA 400% while either person is under 65 and ACA is on; IRMAA tiers 1 and 2 when either is 63 or older; always the household's line (`ret: 'H'`) |
| `p` two stay-unders | every neighbouring pair, step 1 | both named: remove both; neither named: add the first line above to both | as `i`, by the first year |
| `c` one conversion target | every conversion year, ascending | `refineTargets` of the year's target, the plan's bracket and the line targets the plan holds | conversions on |
| `b` a run of targets | runs of 2, 3, 5, then 8 years, step 1 | none, 10, 12, 22, 24%, then back to the plan's bracket | conversions on |
| `o` order and split | single years (step 1), then runs of 3 and 6 (step 2) | `traditional`, then none; for a couple, single years only: A first, B first, neither | only a value that differs |

At most 4 passes and 2,500 runs; a pass that changes nothing ends it; a trial replaces the plan at once by `greedyAccepts`. The prototype refused a trial with
any fallen line target and nothing else.

New in the build:
- **Filters:** orders only when some year of the run sells stock or draws Roth and converts nothing (or is reordered already); splits only in a two-return year
  that draws traditional money beyond the required part and converts nothing; conversion targets only where no override sets the year; a pair needs its second
  year inside the plan.
- **Refusals:** an unmet stay-under, lower lifetime spending, both judged against Optimize's plan (above).
- **No trial twice.** The current plan only gets better, so a refused trial stays refused; running it again changes nothing but the time.

**Before**, at the start commit (`c878252`), 160 households, guardrails off, shipped bond settings, Quick, two processes on a 4-core machine. A copy of each result's
hash is compared after the build:

| | Optimize finds a better plan | Typical gain when it does | Seconds: typical / 90th percentile / most |
|---|---:|---:|---:|
| Today's pricing | 96 | $85,641 | 1.3 / 4.3 / 12.1 |
| Heirs' rate 24% | 86 | $52,472 | 1.4 / 4.5 / 13.1 |

## Task 3: the scan (2026-12-24)

`node tests/deep_search_scan.mjs`, 160 households, Quick start ages, the shipped bond settings. "Offered" passes the history check. Every offered plan was measured again by its
own runs.

| | Polish better | **Offered** | Typical gain over Optimize | 90th percentile | Offered, by over 0.5% |
|---|---:|---:|---:|---:|---:|
| Today's pricing, guardrails off | 88 | **55** | 0.57% | 3.8% | 29 |
| 24%, guardrails off | 84 | **66** | 0.53% | 3.3% | 35 |
| 12%, guardrails off | 63 | 37 | 0.32% | 2.3% | 8 |
| Today's pricing, guardrails on | 113 | 73 | 0.83% | 7.7% | 53 |
| 24%, guardrails on | 111 | 66 | 0.88% | 6.5% | 45 |
| 12%, guardrails on | 94 | 47 | 0.91% | 12.1% | 28 |

In all six: 0 offered plans run out or draw on the home earlier, 0 spend less, 0 name a year they don't follow, 0 can't be saved, 0 gain figures are off. With guardrails
11 to 14 of the offered plans spend more than Optimize's.

Offered plans' lifetime tax plus healthcare rises about as often as it falls (today's pricing, guardrails off: up in 24, down in 31, typically $6,073 lower; at 24% up in 36,
down in 30, typically $1,749 higher).

Runs: about 400 typical, 1,000 to 1,200 at the 90th percentile. The 2,500 limit stopped 1 of 160 at each rate with guardrails off, none with them on. Seconds for Optimize, polish and check
together, plain Node with other work on the machine: 2.6 to 6.9 typical, 9.5 to 19.9 at the 90th percentile, 52 at most. The browser wait is Task 5's.

**Optimize with the box off:** the same result, to the last digit, in all 320 runs of Task 0's table (today's pricing and 24%). Time, both trees side by side on 80 of them: 210.6 s
before, 204.3 s after; the median run took 1.1% longer.

## Task 5: the wait in a browser (2026-12-24)

The built page in desktop Chromium, guardrails off, today's pricing, from the click on Search to the drawn rates.

| | Households | Typical | 90th percentile | Most |
|---|---:|---:|---:|---:|
| Desktop | 32 | 2.9 s | **8.1 s** (limit 45 s) | 13.3 s |
| Processor slowed 4x, 390 px | 16 | 19.7 s | 54.6 s | 70.6 s |

The run budget stays at 2,500. The longest single pause of the page was 0.6 s on desktop and 2.7 s slowed.

## Task 7: the independent review of the build (2026-12-24)

Verdict: nothing serious. Fixed after it:
- With conversions off, the card could name a conversion bracket for the plan found (seed 300026, after applying a plan made with another bracket).
- "Did no worse in market history" claimed more than the check looks at. The card, the methodology text and the README now name the three figures it compares.
- Two of the four untested guards now have a household each (a fallen line target, a gain under 0.1%). The other two, the exemption for a target Optimize's own plan
  misses and the check after unused orders are dropped, decided nothing in the households scanned; they stay as safeguards.

Left as they are:
- **Years short** can rise in an offered plan: 6 of the 55 at today's pricing, 5 of the 66 at 24%. As many histories last or more, but those that run out may run
  out a little earlier (seed 300148: 46 to 51 years over all histories). Refusing those is the owner's choice.
- "Never spends less" is judged on the plan's own assumptions. In 3 of 11 offered plans measured with guardrails on, average spending over market history was 0.05% to 0.75% lower,
  and single start years can differ a lot.
- The box unticks itself if a typed age briefly makes the plan longer than the market data.
