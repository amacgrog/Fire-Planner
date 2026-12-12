# Bond reserve, Step 4 (PR A): a household that retires now holds its reserve from day one

Status: design, 2026-12-12, for the owner's decisions (H1-H9, below). Revised the same day after an Opus review. Plan:
`docs/superpowers/plans/2026-12-12-bond-reserve-step-4-held-now.md`. Roadmap and earlier decisions (O1-O7):
`docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`. Step 2 (the glide, G1-G9):
`docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`. Baseline figures: `docs/reference.md`, "Bond reserve
Step 1 (PR D)" and "Bond reserve Step 2 (PR C)".

## Why

Today a US plan that retires in year 0 with the default `bondStart: 'build'` buys its retirement reserve over its first retired
years: `planBondLadder` gives it the window `0 … max(bondYears, bridgeYears) - 1`, and `rotateIntoBondLadder` moves stocks into
bonds a fraction each year, after that year's growth. So it buys the bonds whatever the market did, after a crash included,
and it holds them only after the years when a crash does the most damage. That is the second half of cause 2 in the bond-model
investigation (Steps 0-1 spec, "Why"). Step 2 made it visible: such a plan buys over years 0 to w-1 and only then glides (G8),
so a reserve meant as a tent around the retirement date is bought after it.

PR D's and Step 2's measurements show the cost. Of the 48 draw households, 16 retire now (each draw rate x renter/owner x
single/couple). With the build, a 5-year reserve that glides over 5 years still lost to no reserve in 11 of them (Step 2,
"5y N 5 against 0 years": 14 worse, 11 of them retiring now). Step 2's scratch run held their reserve from day one instead
(`bondStart: 'held'`) and both sizes then beat no reserve in 10 of the 16 and lost in none.

## Scope

- **US only.** The Canada engine, its render note and its default do not change (the Canada port is Step 6). The one shared module
  that holds the reserve code (`src/shared/core/withdrawals/bond-ladder.js`) does not change; only a comment in it does.
- **Not in this step:** the drawdown trigger (Step 3), sizing on the net draw (Step 5), new defaults and turning the bond search
  on (Step 6), and Part 2b's "buy now" for a plan that retires later (history-ranking spec, Part 2b; not built).

## Goals, non-goals, anti-goals

Goals:
- A US plan that retires in year 0 has its whole retirement reserve (and its bridge reserve) in bonds before year 0's returns,
  whatever `bondStart` says. Its user's setting stays as it is.
- With it, the glide starts at year 0 (`G0 = 0`): Step 2's G8 buy-then-sell is gone.
- A plan that retires in year 1 or later, a `'held'` plan, and a plan with no reserve and no bridge do not move, to the bit.
- A measurement on PR D's 48 households that reproduces Step 2's scratch figures for the 16 retire-now households.

Non-goals:
- A new input, a new `bondStart` value, or a change to the start buttons' choices.
- Changing what `'held'` does, or the build for a plan that retires in year 1 or later (its window is in its working years).
- Turning `HISTORY_BOND_SEARCH` on.

Anti-goals (a failure even if it works):
- **A saved plan changing silently.** This step must move saved plans (H4): every US save that retires now with `'build'` and a
  reserve or a bridge. So the move is shown where those households look (the note under the start buttons, which already
  shows for exactly them), and the owner OKs it. No save's state changes: `bondStart` keeps its value.
- A household outside the change moving. The engine change is one condition (`retirementYear < 1`), and the build tests it
  three ways: the scan (32 of the 48 households unchanged at every key), `golden.js` unchanged, and the US snapshot scenarios
  that retire later unchanged.
- A year-0 tax nobody asked for. Holding the reserve from day one is a relabel inside the accounts, as `'held'` is (H2); it adds
  no income, no MAGI and no tax in year 0.

## The design

### Which plans (H1)

The plans whose run has `retirementYear < 1`: the run's household retirement year, the same value and the same test `planBondLadder`
uses for its retire-now window (`bond-ladder.js` ~98: `retirementYear >= 1 ? ... : held ? -1 : ...`). It is `< 1`, not `=== 0`:
`normalizeState` does not round the retirement ages (a saved or MCP-set 55.5 gives a year of 0.5, which `planBondLadder` treats as
retiring now). It is the value `planBondLadder` reads
(`run-projection.js` ~348: `max(0, retireAgeA - ageA)`, and for a couple the later of the two partners, after the death clamp of
the retirement ages). These are exactly the plans whose build window today falls after retirement (`rotationEndYear =
max(0, ceil(window) - 1)` in `planBondLadder`).

- A plan that retires in year R >= 1 keeps its build window, even when the window is squeezed (R = 1 with a 5-year reserve buys
  the whole reserve in year 0, a working year). Those years are not retired years, so the reason for Step 4 does not apply.
  **(Recommendation.)** The alternative, "any plan whose build window is shorter than the reserve", would also move plans that
  retire in 1-4 years, which the measurement did not cover (the draw households retire now, in 3 or in 5 years; the 3- and 5-year
  ones keep their ramps of 3 and 5 years at 2 and 5 bond years).
- A couple where one partner retires now and the other later has `retirementYear` >= 1 (the household retires with the later
  partner): unchanged.
- A plan start month (a stub year 0) retiring now: held from day one, as a `'held'` plan with a stub is today (the placement is
  before the year loop).
- The death clamp: `retirementYear` is computed after the retirement ages are clamped to a death age (`run-projection.js` ~339), so
  a plan whose partner's death clamps the household retirement to year 0 holds from day one too. The build tests it.
- `ctx.test.retireNowBuild` is the test-only switch of H9 (default false; production never sets it).

### How the engine holds it (H2)

**The held path, unchanged.** `runProjection` (US) computes

```js
const heldStart = inputs.bondStart === 'held' || (retirementYear < 1 && ctx.test.retireNowBuild !== true),
```

so a retire-now `'build'` plan takes every `'held'` branch that exists today, with no new code in them:
- `planBondLadder({ ..., held: heldStart })` gives it the empty window (`rotationStartYear` 0, `rotationEndYear` -1), so the
  maintained rules (the trims, the refills, the surplus routing, the bridge's surplus top-up) run from year 0 and the glide's
  `glideStart = rotationEndYear + 1` is 0.
- `placeHeldReserve` before the year loop (before year 0's investment income, `balSnapshot` and `growBalances`; no MAGI snapshot
  entry): the retirement reserve relabels traditional, then Roth (split by `bondTradPct` through `fillSplit`), then the brokerage
  account as the last resort, carrying its basis share; the bridge reserve relabels the brokerage account, then the cash above
  `cashReserve`, into `bondTaxable` and `bal.bridgeBonds`.
- `rotateIntoBondLadder` is skipped (`ladderGain` 0, `cfLadderTax` 0).
- `bondSplitHeld`, `bridgeFilled` and `bridgeShortfall` are set right after the placement, as for `'held'`.

So for a plan that retires now, `'build'` and `'held'` give the same run to the bit (the review confirmed `heldStart` is the US
engine's only reader of `bondStart`). That holds by construction, so the Vitest `toStrictEqual` of the two runs is a regression
guard, not evidence; the evidence is the scan (AC2) and the switch case with a hand-derived anchor (the plan, Task 2a). Two things
still differ between the buttons outside the run: the plan fingerprint counts `bondStart` away from `'build'` (`plan-fingerprint.js:42`),
so switching to Held makes an applied plan read stale although its run is the same; and `searchedFields` reads the setting (H7).
A plan with no reserve and no bridge does not move: its `rotationEndYear` becomes -1 instead of 0, but every reader of it is gated
on `bondYears > 0`, `bridgeYears > 0` or `bridgeTarget > 0` (`run-projection.js` ~1660, ~1724-1736, ~1744, ~1767).

**The tax: a relabel, not a sale (recommendation).** A `'build'` user does not own the bonds yet. Inside traditional and Roth the
purchase is a reallocation with no tax either way, so only the brokerage part is in question: the retirement reserve's last
resort (when traditional and Roth cannot hold it) and the whole bridge reserve (brokerage only, by design). Today's build sells
brokerage stocks for them with a taxed sale (`drawTaxable`, the gain into `wd.taxableGainGross`) spread over the window. The held
path relabels them instead, carrying the basis share: the unrealized gain moves into the bonds and is realized when those bonds
are spent (`takeBondTaxable` draws at the bonds' basis ratio) or, after the glide or the bridge's end, carried into the stocks'
basis gap. It is deferred, not lost: the argument the owner took for Step 2's glide trim (G5). The alternatives:
- *A taxed sale in year 0.* The relabelled brokerage dollars get full basis, and the gain (`moved - basisMoved`) is added to year
  0's `wd.taxableGainGross` as `ladderGain` is today, its tax paid from the year's flow. It is the honest figure for a user who must
  sell, but it puts the whole purchase's gain in one year's MAGI: for an early retiree on the ACA that can cross a premium-credit
  line in year 0, which the ramp spread over several years. It needs new code on the year-0 path (the surplus branch's
  `taxFor` recompute, the cash-flow chart's sale tax). The history-ranking spec's Part 2b ("buy now") ruled out a surprise tax
  bill the same way (owner, 2026-12-08).
- *Retirement accounts from day one, the brokerage part still bought by the ramp.* Keeps the taxed sale for the brokerage part,
  but then the window stays (for the bridge), `G0` stays after it, and a retire-now `'build'` plan differs from `'held'` in a third
  way. More code and a mixed result.

Who it affects: on the 48 draw households (60% traditional, no bridge) the reserve fits in traditional, so the relabel and a sale
give the same figures; the difference appears only for a retire-now `'build'` plan with a bridge, or with a reserve larger than its
traditional and Roth accounts.

### Interactions

- **The bridge reserve (H3):** held too (the same flag; the window is shared). A retire-now plan with a bridge longer than its
  reserve no longer waits for the bridge's window before the glide (Step 2's "a longer bridge delays the glide" case is gone for
  it). The bridge's end at 59 and a half, its down-year first draw and its surplus top-up are unchanged. A bridge already over
  at retirement is read as 0 (`bridgeYearsEff`), as today.
- **The glide:** `G0 = 0` follows from the empty window; no glide code changes. With the glide off (the default), the reserve is
  held for life from year 0.
- **The refill and the trim:** unchanged code. They now run from year 0 instead of from the window's end. In the bucket mode an
  up-year refill can no longer fill the reserve "early" during a window, since there is none.
- **The cliff plan and the MAGI iteration:** nothing new. The placement is before the year loop (no snapshot entry), the skipped
  ramp leaves `ladderGain` 0, and every plan and replay runs the same held path. The cliff plan's valuation counts all bonds as
  today. Its plans for these households change because the run changes (the history and the standard projection both).
- **The history search:** unchanged, and `HISTORY_BOND_SEARCH` stays false. `searchedFields` still reads the user's `bondStart`:
  a retire-now `'build'` plan still searches its size and glide (when the switch is on), since how much to hold from today is a
  choice; a `'held'` plan's bond fields stay unsearched (they describe the accounts). With `G0 = 0` the pair coordinate needs no
  change. **(Recommendation, H7.)**
- **Market scenarios:** a scenario run goes through the same `runProjection`, so it holds from day one in either mode.
- **Survivor years:** unchanged. The flag is set once, from the run's `retirementYear`.
- **Retirement-age variants cross the boundary.** Every run at another retirement age (the moves card's `retireShiftRange`, whose
  low end can reach "retire now"; the goal answers' `retireAnswerSteps` and `retireShift(-1)`; the snapshot's `shift` scenarios)
  gets the held reserve when the shifted age lands on year 0, and the build otherwise. So "retire one year earlier" that lands on
  year 0 compares a held run with a built one. That is the point of the step (retiring now means holding from today), so nothing
  is special-cased; the change in those answers is part of H4's move.
- **The results readout:** for a retire-now plan the bond row is year 0's (`retirementYear - 1` does not exist), as for `'held'`;
  the funded-years figure now reads the held reserve, not the first ramp step.

### Saved plans move (H4)

Every US save that retires now with `bondStart: 'build'` and a reserve or a bridge changes figures; the default `bondStart` is
`'build'` and the US default reserve is 2 years, so that is most retire-now saves. The state does not change, so nothing reads it
as an edit, and the plan fingerprint (which hashes inputs) does not change either.

**What moves, measured (scratch, below).** In the history and Monte Carlo views these households improve. In the main
(standard) projection, with its fixed returns where stocks always beat bonds, a lifelong reserve held from year 0 costs more than
one bought over the first years:

| 16 retire-now households, standard projection | built (today) | held (Step 4) |
|---|---|---|
| 2 years, lifelong: real end value, summed | $50.7M | $50.3M (-0.8%; lower in all 16) |
| 2 years, glide 5 | $53.9M | $54.0M (+0.1%; lower in none) |
| 5 years, lifelong | $44.7M | $42.8M (-4.2%; lower in 15) |
| 5 years, glide 5 | $51.7M | $52.4M (+1.4%; lower in none) |
| Monte Carlo success, mean (500 paths): 2y lifelong / 2y g5 / 5y lifelong / 5y g5 | 0.931 / 0.935 / 0.917 / 0.933 | 0.934 / 0.936 / 0.933 / 0.941 |

(No reserve: $55.0M, 0.930.) One depletion age moves (5.0% renter single, 5 years lifelong: 95 to 94). A heavier draw moves more:
the US snapshot's "R" base (a couple retired at 52 and 50, $90,000 spending, a 5-year reserve) depletes two years earlier in its
standard projection (86 to 84). The lifelong reserve's cost was always there; the build hid part of it by holding fewer bonds in
the first years.

**How it is shown (recommendation).** The note under the start buttons (`#bondStartNote`) already shows for exactly these
households (today `retirementYear === 0 && bondStart === 'build'` with a reserve or a bridge). Its text changes from "the reserve is built
over your first N years. Choose held if you already own these bonds." to say the reserve is held from today (H6). The README,
the info tips and `docs/reference.md` say it too, and the README and `docs/reference.md` also say the main projection is a little
lower with a lifelong reserve (the H4 table; the "R" snapshot household depletes at 84 instead of 86). An applied plan stays applied and fresh: the engine replays its per-year targets
on the held reserve, as it does after any engine change that keeps the inputs.

The alternatives:
- *Mark applied plans stale.* Add a term to `fingerprintBody` for a retire-now `'build'` plan, so its applied plan reads "computed
  for different inputs" once (the withdrawal-timing default flip did this deliberately, `plan-fingerprint.js` comment). But the
  inputs did not change, so the message would be wrong, and the fingerprint would have to compute `retirementYear` (the ages and
  the death clamp). Not recommended.
- *Hold from day one only while the glide is on.* No save made before V238 moves (the glide shipped today, default off). But a
  default retire-now plan (2 years, lifelong) would keep buying after a crash, and held is better for it in history (2 years: 2
  more histories lasting, 64 fewer failed years over the 16) and in Monte Carlo. The flaw is the build after retirement, not the
  glide. Not recommended.

### Copy (H6)

Text that says a retire-now plan builds its reserve over its first retired years becomes false. Each changes in this PR (the
exact copy is the builder's, within these facts):
- `#bondStartNote` (`src/us/ui/results/render.js` ~113, the condition changed to `retirementYear < 1`, as the engine's): "You retire
  this year, so the planner counts the reserve as moved into bonds today (traditional first, then Roth, then brokerage; the bridge
  from brokerage, then spare cash), with no tax now: a brokerage gain stays with those bonds until they are spent. Build and held
  give the same projection when you retire this year." With the glide on it adds "It then moves to stocks over N years." The
  wording must not say "nothing sold" (review: a Build user's brokerage part is a modelled relabel; in reality it is a sale whose
  gain the model defers). Both buttons stay enabled and keep the user's choice (it matters again if the retirement age moves later;
  switching to Held still counts in the plan fingerprint and the search, see "How the engine holds it").
- The start buttons' info tip (`src/us/index.html:127`): "(a plan that retires this year builds it over its first retired years)"
  becomes "(a plan that retires this year holds it from today either way)".
- The bridge tip (`:126`): "a plan that retires now builds it over its first retired years" becomes "a plan that retires now holds
  it from today".
- The glide tip (`:125`): "(at retirement, or after a retire-now plan has bought it)" becomes "(at retirement; for a plan that
  retires now, from today)".
- The method note (`:362`): "It is built over the years before retirement" gains "(a plan that retires this year holds it from
  today)".
- The `bondYears` tip (`:124`, "built up before retirement, or held from the start"): checked; still true (a retire-now plan is held
  from the start). Changed only if the builder finds a sentence that is not.
- README `:70` (the held bullet) is shared by both planners: it keeps Canada's "over its first retired years" and gains a "US:"
  clause for the held-from-today rule; the bridge bullet (US only) the same facts. US badge V238 to V239 (the next free number at build time).
- Canada's note and tips are not touched (its engine still builds).

### US only (H8)

The Canada engine keeps its retire-now build (`src/canada/core/projection/run-projection.js` sets its own `heldStart`). The
port waits for Step 6, with the glide.

## The measurement

### Scratch figures (2026-12-12, not committed)

The one line above was patched into the worktree (reverted after) and the plain view of `tests/history_draw_scan.mjs` run on all
48 households (`--glide 0,3,5,10 --plain-only`, the household's automatic plan on every start year, no search). The base is
Step 2's merged scan (`cf840862`, `.superpowers/sdd/2026-12-12-bond-reserve-step-2-glide/scan/head.json`), reproduced on this
branch's base (`d0d65fd9`) for the 16 retire-now households at glides 0 and 5: identical.

- **Only the 16 retire-now households move:** the compare against Step 2's scan shows 16 of 48 households with different plain
  figures, all "retires now"; the other 32 are identical at every key.
- **The 16 equal Step 2's `'held'` scratch exactly** (`i2_held.txt` in the Step 2 notes): 2 years lifelong 1,023 / 317, glide 5
  1,032 / 267; 5 years lifelong 1,016 / 342, glide 5 1,043 / 158 (histories lasting of 1,064 / failed years), and the same sums of
  medians ($149.1M, $159.2M, $127.0M, $151.4M).

**The 16 retire-now households** (lasting of 1,064 / failed years / sum of the medians):

| Reserve | Built (today) | Held (Step 4) |
|---|---|---|
| 0 years | 1,028 / 331 / $161.8M | the same |
| 2 years, lifelong | 1,021 / 381 / $147.9M | 1,023 / 317 / $149.1M |
| 2 years, glide 3 | 1,032 / 303 / $156.6M | 1,033 / 274 / $160.4M |
| 2 years, glide 5 | 1,033 / 305 / $156.3M | 1,032 / 267 / $159.2M |
| 2 years, glide 10 | 1,033 / 299 / $155.3M | 1,033 / 261 / $157.7M |
| 5 years, lifelong | 989 / 733 / $133.7M | 1,016 / 342 / $127.0M |
| 5 years, glide 3 | 1,020 / 473 / $146.5M | 1,038 / 183 / $154.8M |
| 5 years, glide 5 | 1,022 / 472 / $145.5M | **1,043 / 158 / $151.4M** |
| 5 years, glide 10 | 1,017 / 480 / $142.0M | 1,043 / 152 / $147.1M |

Per household, held against built (lasting first, then failed years):
- 5 years: better in 15 / 13 / 13 / 12 (lifelong, glide 3, 5, 10), worse in none.
- 2 years lifelong: better in 8, worse in 2 (5.0% renter single 56/68 and 136 failed years to 55/68 and 126; 5.0% owner couple 64/65,
  1 to 2).
- 2 years gliding: better in 4-5, worse in 3 at each glide, each losing one lasting history. At glide 5: 4.0% renter single (66/68,
  27 to 65/68, 30), 4.5% renter single (63/68, 51 to 62/68, 52), 5.0% owner single (64/68, 25 to 63/68, 23). The built reserve
  glides from year 2 to year 7, the held one from year 0 to year 5: the built one holds bonds two years longer, which these three
  histories needed.

Held against no reserve, within the 16: 2 years glide 5 and 5 years glide 5 are each better in 10 and worse in none (Step 2's
reading). Lifelong: 2 years better in 7, worse in 5; 5 years better in 6, worse in 5.

**All 48 households** (lasting of 3,064 / failed years):

| Key | Step 2 (today) | Step 4 |
|---|---|---|
| 0 years | 2,985 / 699 | the same |
| 2 years, lifelong | 2,958 / 944 | 2,960 / 880 |
| 2 years, glide 3 | 2,991 / 668 | 2,992 / 639 |
| 2 years, glide 5 | 2,994 / 660 | 2,993 / 622 |
| 2 years, glide 10 | 2,993 / 654 | 2,993 / 616 |
| 5 years, lifelong | 2,878 / 1,787 | 2,905 / 1,396 |
| 5 years, glide 3 | 2,980 / 801 | 2,998 / 511 |
| 5 years, glide 5 | 2,980 / 796 | **3,001 / 482** |
| 5 years, glide 10 | 2,974 / 838 | 3,000 / 510 |

Renters (24, of 1,532): 2 years glide 5 1,478 / 539 (Step 2: 1,478 / 571); 5 years glide 5 1,481 / 436 (Step 2: 1,469 / 653). The
4.5-5% renters (12, of 766): 721 / 440 and 722 / 372 (Step 2: 721 / 470 and 715 / 521).

Against no reserve, all 48, per household: 2 years glide 5 better in 18, worse in 6 (Step 2: 15 and 8); 5 years glide 5 better in
19, worse in 3 (Step 2: 11 and 14). None of the worse households retires now; they are singles retiring in 3 or 5 years.

Reading: holding from day one removes the retire-now loss that remained after Step 2. With it, a 5-year reserve that glides over 5
years beats no reserve over the 48 households (16 more histories lasting, 217 fewer failed years) where with the build it lost (5
fewer, 97 more). The 2-year gliding reserve hardly moves in lasting histories (one fewer) and loses 38 failed years. That is the
input Step 6 needs for its defaults.

### Acceptance criteria for PR A (measured on the build)

The build's scan (`node --conditions=us tests/history_draw_scan.mjs --jobs 4 --glide 0,3,5,10 --plain-only`, base `main` and head,
then `--compare`) must show:

- **AC1, nothing else moves.** 32 of the 48 households (every one that does not retire now) have the same plain figures at every
  key; the 16 retire-now households the same at `0g0`. `golden.js` unchanged (the trial run passed unchanged). The US snapshot
  (`tests/snapshots/us.json`): no scenario whose **run** retires in year 1 or later, or is `'held'`, or has no reserve and no bridge,
  moves. The run's retirement year is the scenario's ages after its `shift` (`tests/snapshot.js:204` runs `std` scenarios at
  `retireAgeA + shift`): "std R shift+1/+3" must not move, "std R shift-1/-3" may, and a base retiring 1-3 years out may move at a
  negative shift (the plan's check computes `max(0, retireAgeA + shift - ageA, retireAgeB + shift - ageB)`, with the survivor clamp). Canada's snapshot, its Vitest suites and `legacy_state.json`
  (no state change): unchanged.
- **AC2, the governing check: the scratch reproduced.** The 16 retire-now households equal the scratch figures above at every key
  (in particular 1,023 / 317, 1,032 / 267, 1,016 / 342, 1,043 / 158), and the 48 totals equal the table's Step 4 column. A
  difference is explained in the PR. Together with AC1 this is the scratch's design, built.
- **AC3, built equals held.** A Vitest suite runs a retire-now plan with `'build'` and with `'held'` and finds the two runs
  `toStrictEqual`, in the standard mode and on a historical start year, with a bridge and with the glide on; and a plan that
  retires in year 3 with `'build'` still ramps (its year-0 bonds below the held run's).
- **AC4, the floor if AC2 misses.** AC2 is exact, so AC4 adds nothing while AC2 holds; it is the bar a build that differs from the
  scratch (and explains why) must still clear. On the 16 retire-now households, held against built: at 5 years (lifelong and glide 5)
  no household worse; at every key but `0g0`, failed years lower by at least the material margin (O3: max(1, 3%)). Lasting
  histories at 2 years glide 5 are reported, not a criterion (one fewer in the scratch).

If AC2 or AC4 fails, the builder stops and reports to the owner with the figures; nothing is tuned to pass.

The scan also reports the history search's winners with the search on (`bonds: true`, as Step 2's measurement did), against
Step 2's table, and its cost. No criterion: it is the input to Step 6.

### Baselines that move

From a trial run of the one-line patch (2026-12-12, reverted):
- `tests/snapshots/us.json`: **420 of 564 US scenarios move** (O7, "pin them all; `us.json` does not move", was 0b's rule for a
  default change; here no pin can keep the old figures, so H5 departs from it explicitly): the snapshot's "R" base retires now with a 5-year reserve, and most
  US scenarios are built on it (for example "std R" depletes at 84, not 86). Canada: 399 of 399 unchanged. Re-recorded with
  the owner's OK, after the build's check that every moved scenario retires now (AC1).
- `tests/snapshots/ui_us.json`: the "std R" and "std R everything" pages (retire-now households) move, and the start-button note's
  text with them. The default household (48, retiring at 55) does not move. The owner's OK.
- `tests/snapshots/legacy_state.json`: unchanged (no field, no normalization change).
- `golden.js`: unchanged (trial run).
- Vitest: **59 US cases in 22 files** fail on the trial, and four plain-Node checks (`cliff_plan`, `conversion_sizing`,
  `survivor_symmetry`'s self-employed precondition, `se_health`'s rows hash); the plan lists them. Most are households picked for
  another property (a forced year, a cap pick, a split, a kept stay-under) that happen to retire now with the default build.

**How the moved tests keep their meaning (H9).** Step 0b's rule was "pin the input the household was picked at" (`bondYears: 5`).
Here no input gives back the old run: the retire-now build no longer exists in the US engine. So:
- **A test-only switch (recommendation):** `ctx.test.retireNowBuild` (default false; `assignRetireNowBuild` in `test-hooks.js`,
  `window.__test_setRetireNowBuild` for the Playwright checks) restores the build for a retire-now plan, as `ctx.test.acaBrakeOff`
  restored S3's planless run for the guard-off cases picked under it. A suite whose household was picked for another property sets
  it, with a one-line comment, and keeps its figures exactly. The cases about the retire-now build itself (in `bond-held`,
  `bond-glide`, `bridge`, `maintained-reserve`) are rewritten for Step 4 instead. Cost: one key in `NO_TEST` (one context shape),
  one read at run setup (not a hot path). It also lets the measuring scan run built and held in one tree.
- *Re-pick:* every moved case finds a new household where its property holds on the held run, or its figure is re-derived by hand.
  Every test then runs shipped behaviour, but it is about 60 cases of picking work, each a chance to weaken what the case checks.
Either way no expected value is re-recorded from the engine (CLAUDE.md, Vitest rule 6).

## Owner decisions

| # | Question | Recommendation |
|---|---|---|
| H1 | Which plans hold from day one: retiring in year 0 only (`retirementYear < 1`, `planBondLadder`'s own test), or any plan whose build window is shorter than its reserve? | **Year 0 only** (`retirementYear < 1`): the only plans whose window falls after retirement; the measurement covers them. |
| H2 | How: the held path as it is (relabel, brokerage last, its basis carried; the bridge from brokerage and spare cash), a taxed sale of the brokerage part in year 0, or retirement accounts now and the brokerage part by the ramp? | **The held path as it is.** One condition, built and held give the same run, no year-0 tax or MAGI jump; the brokerage gain is deferred into the bonds, not lost (G5's argument). It matters only with a bridge or a reserve larger than the retirement accounts. |
| H3 | The bridge reserve of a retire-now `'build'` plan: held too, or still built? | **Held too** (the window is shared; holding only the retirement reserve would keep the window, and `G0` after it, for the bridge). |
| H4 | Existing saves move (every US retire-now `'build'` save with a reserve or bridge). OK, shown by the rewritten note? Or only while the glide is on (no pre-V238 save moves)? Mark applied plans stale? | **Move them, shown by the note, README and tips; applied plans stay fresh.** The main projection's figures fall a little with a lifelong reserve (-0.8% end value at 2 years, -4.2% at 5, on the 16) while history and Monte Carlo improve; the owner's OK is needed for this and for the `us.json` / `ui_us.json` baselines. |
| H5 | `us.json`: re-record the 420 moved scenarios (a departure from O7's "pin them all"), or keep the old figures (the snapshot runner sets the test switch)? | **Re-record** with the owner's OK. Pinning would change what "R" covers (a retire-now early retiree, every withdrawal path from year 0); "R held" already covers the held path, and the build path for a later retirement is covered by the scenarios that retire later. |
| H6 | The note and the start buttons for a retire-now plan: keep both buttons enabled with the note saying they give the same projection, or disable Build? | **Both enabled, note says so** (without "nothing sold": the brokerage gain is deferred). The setting is kept, and it matters again if the retirement age moves later; switching still marks an applied plan stale (fingerprint) and changes the search's fields, which the note does not claim otherwise. |
| H7 | The history search: keep searching a retire-now `'build'` plan's size and glide (behind the still-off switch)? | **Yes, unchanged.** How much to hold from today is a choice; `'held'` stays unsearched. |
| H8 | Canada: now or with Step 6? | **Step 6**, with the glide. |
| H9 | The ~60 tests picked at the retire-now build: a test-only switch that restores it (`ctx.test.retireNowBuild`), or re-pick each household? | **The switch** for households picked for another property; the reserve's own cases rewritten for Step 4. Follows `acaBrakeOff`; keeps every figure exact. |

## What's left to the builder

- The exact copy of the note, tips, method line and README, within the facts above.
- Where each moved Vitest or check case gets a pin or a re-derived figure, by the rule above (the plan lists the trial's failures).
- US badge: the next free number when built (V239 if nothing lands first).
