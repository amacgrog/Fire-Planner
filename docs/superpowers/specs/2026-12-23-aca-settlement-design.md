# ACA settlement: take the under-the-line answer when it is valid (US, design)

Status: direction approved by the owner, 2026-12-23; plan:
[2026-12-23-aca-settlement.md](../plans/2026-12-23-aca-settlement.md). It comes from the follow-ups in
[2026-12-20-cliff-plan-validation.md](../../validation/2026-12-20-cliff-plan-validation.md). Findings: a scratch measurement on `4d4b3fc7`
and an independent assessment by a Fable agent, which also built a prototype on a patched copy of `src/`.

## The problem

In a year with a marketplace premium and the 400% cliff, spending has to cover the premium, and the premium depends on the
income the spending causes. Near the line both answers can be consistent. Validation household 1 (single, TX) at 55, converting nothing:

| | MAGI | premium | taxable sold |
|---|---:|---:|---:|
| under the line, credit kept | 57,207 | 5,698 | 92,138 |
| over the line, no credit | 63,377 | 18,000 | 104,440 |

The line is about 62,600. The person spends the same either way, so the first answer is simply cheaper. The engine keeps the second:

1. Year 0 seeds its estimates at 0 (`prevDiscTraditional`, `prevTaxableGainGross`, `run-projection.js`). The first pass's MAGI
   estimate is about 11,000, under 100% of the poverty line. TX has no Medicaid expansion, so that pass is charged the full premium.
2. Paying it realizes 63,377. The next pass agrees, and the year settles there.
3. In a conversion year the ACA probe then marks the year as over the line (`acaShown`) and lifts the conversion cap, so a 22%
   fill converts 119,199. Later years start from this year's amounts and stay over.

It is a jump: at spending x0.97 the year settles at 56,258 with a 5,603 premium, at x0.98 at 62,776 with 18,000.

This is the residual of ruling 11 ([magi-iteration.md](../../architecture/magi-iteration.md), "The residual"), accepted on 2026-11-02 as
9 scan-grid years at about $9,900 each. Two things are new: it compounds (most of the report's 19% "knife edge", finding 2), and
it also hits years with no conversion, which the "ambiguity band" noted there does not cover.

## Owner decisions

| # | Question | Decision |
|---|---|---|
| D1 | Which follow-up gets a spec now? | The ACA fix only (2026-12-23). |
| D2 | May existing plans and snapshots move? | Yes (2026-12-23), under the gates below. |
| D3 | Are the effects re-checked afterwards? | Yes (owner, 2026-12-23): "The re-check", part of this work, not a later item. |

## The rule

> When a year that converts nothing settles over the household's ACA 400% line, and the same year also settles at or under the
> line at the credit price, keep the answer under the line.

"Converts nothing" includes the probe's no-conversion pass. So in a conversion year the rule decides whether the cap stays: if the
year settles under without a conversion, the line keeps its cap and the fill stops at the line.

Not changed: a year that is over the line at both prices; a year the plan takes over the line with a sized conversion target; the
Medicaid and 100% lines; enhanced-credit mode (no cliff there).

## Design

**Where.** The pass loop in `src/us/core/projection/run-projection.js`, just before the ACA probe's `acaShown` test. No change to
`conversionMagiCeiling` is expected.

**The retry.** Once per phase, where the engine would accept the over-the-line answer (the probe about to set `acaShown`, or the
phase about to end), a pass that converted nothing, whose estimate and realized MAGI are both over the household line, by
less than a bound, starts a fresh phase seeded $2 under the line. The bound only says whether a retry is worth its cost; the
retry's own result decides. The prototype used 2x the premium charged.

- *Under:* the phase converges at or under the line, or runs out of passes there and goes through the ordinary forced pick. Keep it.
- *Not under:* restore the state from before the retry and go on as today. The year must then give **today's doubles exactly**.

**What the build must get right.**

1. *Its own pass budget.* A first prototype shared the phase's budget: it hit the 8-pass cap under damping, and the forced pick
   chose the over pass. The retry needs a phase of its own, and the forced pick must not choose across the two.
2. *Carried state.* The new estimate sites (the seed, the restore, the saved record) go into the site table in `magi-iteration.md`
   and `tests/estimate_sites.js`. The "tried" flag itself is not carried: a record holds the kept pass's estimates and `acaShown`, a
   replay never retries, and every phase starts with the flag clear (the plan, "How it works").
3. *Every phase.* Natural, order, split and trial phases each start with the flag clear.
4. *All the estimates.* The prototype lowered only the gains and traditional estimates. Self-employment and inherited draws need a
   rule: either lower them as well, or skip the retry when those two cannot reach the seed.
5. *The hot path.* No allocation in a year that does not retry.

**Scope of the first version.** Household line, cliff guard on: what the prototype covered. Two cases are measured in the
build and reported to the owner before being added or left out:

- *Two separate returns*, each with its own line.
- *Guard off.* The rule is about pricing a year, not steering, so it probably belongs there too. But the guard-off run is
  deliberately held at its old behaviour (the brake, rulings 25-27).

**Alternatives not taken.**

- *Seed year 0 better.* It fixes household 1's first year, but not a year whose previous year was over the line.
- *The ambiguity band alone* (keep the cap while the year is over by less than the premium difference's draw). It misses years
  without a conversion, and it guesses where the retry measures.
- *A warning on the plan card.* It describes the jump instead of removing it.

## What the prototype showed

Fable's measurement; not a gate, and the build repeats it. "Moved" is any change in the after-tax end value.

| set | moved | up | down | worst | best |
|---|---:|---:|---:|---:|---:|
| 4 validation households x 11 input sets, plans | 14 of 44 | 12 | 2 | -0.02% | +2.5% |
| scan grid, plans (a quarter of the conversion households) | 8 of 128 | 5 | 3 | -0.54% | +37% |
| scan grid, plain runs | 28 of 768 | 24 | 4 | -0.06% | +9.4% |

- Household 1's 22% ladder on the base inputs: -19.39% against its plan before, -0.14% after.
- Money runs out later in 3 grid runs, earlier in none.
- The two plan losses over 0.1% (-0.54%, -0.11%) are search misses: the old plan run on the new engine gives its old value.
- Search misses over 0.1% in the 44 plannings: 9 before, 5 after.
- Historical success unchanged for households 1 and 2, the only two checked. Plain-run time unchanged.

## Tests (Vitest, `tests/unit/us/aca-settlement.test.js`)

Written first, failing on today's engine where marked (F).

1. (F) Household 1 at 55, no conversions: MAGI at or under the line, and the premium equals `acaNetCost` at that MAGI.
2. (F) No jump: spending x0.95 to x1.05 in steps of 0.5%, the year stays under the line at every step.
3. (F) Household 1, 22% fill: the first year's conversion stops at the line.
4. A year over the line at both prices: every row identical to a run with the retry off (a test-only switch, as `acaProbeOff`).
5. A year where the retry fails to settle: the same identity.
6. A state with Medicaid expansion, and a household with self-employment income: the kept pass is converged and its premium matches its MAGI.
7. The replay check passes with a retried year in the natural phase, an order phase, a split phase and a trial.
8. A historical path with a retried year, checked as in 1.

## The re-check

Record the "before" figures on the commit the branch starts from, then compare. The scratch comparison becomes a committed script,
`tests/aca_settlement_scan.mjs` (not in `npm test`), which runs both engines through the test-only switch.

| # | What is compared | Gate |
|---|---|---|
| R1 | Four households x 11 input sets, and the **whole** scan grid: plans and plain runs | No run depletes or first draws on the home earlier. Every plan that falls by more than 0.1% is explained: run the old plan on the new engine; if it holds, a search miss; if it also falls, the rule's own cost, reported to the owner |
| R2 | Historical success and worst-10% end value, four households and a grid sample | No success rate falls, or the paths that fail are explained to the owner |
| R3 | Monte Carlo success, same households, same seed | Reported; a fall of more than 1 point is explained |
| R4 | US snapshots and golden tests | Every mover is listed with its cause before `npm run snapshot:update`; Canada does not move |
| R5 | MAGI iteration: unresolved years, forced picks, passes per year | No new unresolved year |
| R6 | Speed: `tests/bench_runs_interleaved.js --warm-analysis` and `tests/bench_planning.js` | Engine overhead, on output-identical runs, within 5%; planning time reported |
| R7 | `node tests/cliff_plan_validation.mjs` | Test 1's check passes; the report gets a dated "after the ACA fix" section |

R7 matters because the report's comparison strategies were hurt by this problem too: household 1's +6.5% lead over the best fixed
fill should shrink. Then the other follow-ups are judged again on the new figures:

- **Knife edge (finding 2):** is any household still far worse on a nudged plan? If not, close it without a card warning.
- **Search misses (finding 3):** recount. If household 2's two largest (0.95% and 1.49% in the prototype) remain, look at them
  before deciding whether Quick gets the refinement sweep.
- **This year's conversion:** a new check. For each household, how far does the first year's conversion move across the 11 input
  sets? Before the fix, household 2's runs from $0 to about $131,000 while its end value mostly differs by about 2% or less.

The owner gets one before / after table and decides on the merge.

## Order and overlap

1. **This goes first (owner, 2026-12-23);** `claude/tax-year-2027` rebases onto it. That branch edits 4 lines of
   `run-projection.js`, plus `solver.js`, `roth-conversion.js`, `aca.js`, `src/us/index.html` and the US snapshots. So the figures here are
   2026 law's, and after the rebase its session re-records the snapshots and reruns the scan (R1) once.
2. The tests, then the retry, then the re-check, in one PR.
3. The PR also updates `magi-iteration.md` (the residual paragraph and the site table), `docs/next-batches-plan.md` (the ambiguity band item),
   `test-inventory.md`, the README if its text changes, and the US version badge.

## Not in this spec

Recommended on 2026-12-23, not yet approved by the owner:

- **Summary (findings 4 and 5):** leave out the years the run did not follow. Do not delete them from the plan: 47 of household 2's
  66 historical runs do follow the stay-under at 63. Cause: each stay-under is tested on its own, then the plan combines them;
  using Roth at 60 leaves too little at 63. Small; no spec needed; does not depend on this fix.
- **Methodology text (finding 8):** how the balance left at the end is taxed. It edits `src/us/index.html`, as the 2027 branch does.
- **Heirs' tax rate:** an optional field, blank for today's method. It must reach `lambdaEstimate`, the objectives and
  `history-rank.js`, not only `endTaxUS`, so it needs its own spec.
- **Seeding a planning with the previous plan:** rejected in both assessments. The same inputs would give different plans
  depending on the edit history.

## Limits

Four made-up households and a synthetic grid, mostly on steady returns. How common such a year is in real plans is not measured.
