# Bond reserve, Step 2 (PR C): the retirement reserve glides to stocks over the first N retired years

Status: approved, 2026-12-12, revised after an Opus review and a Fable review the same day. The owner took every recommendation
(G1-G9, below) and gave the OK for the `legacy_state.json` and `ui_us.json` baseline updates the same day. Plan:
`docs/superpowers/plans/2026-12-12-bond-reserve-step-2-glide.md`. Roadmap and earlier decisions (O1-O7):
`docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`. Baseline figures: `docs/reference.md`, "Bond reserve Step 1
(PR D): failed years and the draw-rate households".

## Why

Today the retirement bond reserve is held for life. After the build, every year the engine trims it to `bondYears` years of the
year's spending and refills it from stocks (the standard projection every year; the bucket mode of the history runs, Monte Carlo
and the default market-scenario order in up years). So it is a permanent bond holding (about 7-10% of the portfolio at the US default of 2 years and a 3-4% draw, 15-20% at
5 years), not a tent around the retirement date. That is cause 2 of the three causes the bond-model investigation named (Steps 0-1 spec, "Why").

PR D measured the cost on the 48 draw-rate households. In the renters' own automatic plans a larger reserve never cut the years
short, and at 4.5-5% draws 5 bond years left fewer histories lasting than 0. The 5.0% single renter retiring now: 56/68 lasting
with 120 failed years at 0 bond years, 49/68 with 200 at 5. The owner's view (2026-12-12): the history goals exist to cut the
years short in the histories that fail.

The usual remedy in the retirement literature is the "bond tent" or rising equity glide path: hold the bonds through the first
retired years, when a crash does the most damage (sequence risk), then move them into stocks. Step 2 adds that and measures it.

## Scope

- **US only.** The Canada engine, its inputs and its default (`bondYears` 5) do not change; the Canada port is Step 6. Canada's
  `normalizeState` gets no new field. Two shared modules change without changing Canada: `year-factors.js` gains
  `getBondGlideYears` (Canada inputs have no key, so it reads 0) and `simulate.js`'s seed leaves the key out by name. If the owner
  picks brokerage-first (G6), `bond-ladder.js`'s trim also gains an argument only the US engine passes.
- **Not in this step:** a drawdown trigger (Step 3), a retire-now reserve held from day one (Step 4), sizing on the net draw
  (Step 5), new defaults and turning the bond search on (Step 6).

## Goals, non-goals, anti-goals

Goals:
- A new US input, `bondGlideYears` (whole years, 0-15, 0 = off): after the reserve is complete, its target falls evenly to 0 over
  that many years, and the excess moves to stocks of the same account.
- With it off, every figure is the same to the bit.
- A measurement on PR D's 48 households that says whether the glide cuts the failed years (acceptance criteria below).
- The history search can try the glide when Step 6 turns the bond search on, and can find a glided reserve from today's settings.

Non-goals:
- Changing the build (the ramp, `'build'` vs `'held'`), the bridge reserve, the down-year draw order, the refill's cap or the
  sizing.
- A taxed sale of brokerage bonds (G5).
- Turning `HISTORY_BOND_SEARCH` on.

Anti-goals (a failure even if it works):
- **A saved plan changing silently.** The default is 0 (off, G4). A save without the key reads 0, so every existing household's
  figures stay the same to the bit, applied plans included (the plan fingerprint adds the key only away from 0, as
  `bridgeBondYears` did).
- The reserve being rebuilt above the glided target. Once the glide has lowered the target, no refill, surplus or ladder step
  buys bonds above it. (Below it, today's upkeep still applies: after a draw the refill tops the reserve back up to that year's
  glided target, at most one year of spending, and in the standard mode that can be a taxed brokerage sale, as today. G9 asks
  whether to stop refilling once the glide starts.)
- The glide spending the bridge reserve. The bridge is its own reserve with its own end (59 and a half), and every
  retirement-reserve total already leaves it out.

## The design

### The glide schedule

Let `G0 = ladder.rotationEndYear + 1`, the first year the maintained-reserve rules apply today (`year > ladder.rotationEndYear`).
That is:

| Plan | `G0` |
|---|---|
| Retires in year R ≥ 1 (build or held) | R, the first retired year |
| Retires now, `'held'` | 0 |
| Retires now, `'build'` | the end of its build window + 1. The window is `max(ceil(bondYears), ceil(bridgeYears))`, so with a bridge longer than the reserve the glide waits for the bridge's window (bonds 2, bridge 6: G0 is 6) |

In year `y ≥ G0` the reserve's target is multiplied by

```
glideF(y) = max(0, 1 - (y - G0) / N)          (N = bondGlideYears > 0)
glideF(y) = 1                                 (N = 0, or y < G0)
```

So year G0 holds the full reserve, and N steps of `1/N` each move it into stocks in years G0+1 … G0+N. From year G0+N on the target
is 0: the reserve is gone, nothing refills it, and the rules that read the target do nothing.

**An example.** A household spending $80,000 with 2 bond years and N 5 holds $160,000 of bonds in its first retired year. In
year 2 the target is 4/5 of 2 years of that year's spending: at 2.5% inflation about 0.8 × 2 × $82,000 = $131,000. Then 3/5,
2/5, 1/5 of two years' spending, and nothing from year 6 on. The target follows each year's spending, so "evenly" means in years
of spending, not in dollars.

A year-0 stub (a plan start month) counts as a whole glide year when G0 is 0, as it counts as a whole year for the reserve today.

When a bridge longer than the reserve widens a retire-now `'build'` window, the glide waits for the window's end; in the bucket mode
the up-year refill fills the reserve within a year or two whatever the ramp, so the reserve can sit full for a few years before
the glide starts. Step 4 (held from day one) removes this case too.

**Even, not front-loaded (G1).** An even schedule is the literature's usual form, has one parameter, and reads plainly in the copy
("moved into stocks over 5 years"). A front-loaded schedule (for example halving each year) converts most of the reserve in the
first two or three years, exactly the years the tent exists to protect. Not measured.

**Start after the build (G8).** A retire-now `'build'` plan buys its reserve over its first retired years and only then glides.
With bondYears 2 and N 5 it buys in years 0-1 and sells in years 3-7. That is today's Step 4 problem (it buys after a crash) made
visible, not a new one: Step 4 makes such a household hold its reserve from day one, and then `G0` is 0. The measurement already
shows what that is worth: the same 16 retire-now households with `bondStart: 'held'` gain clearly from the glide (below). The alternative (glide
from the retirement year, while the build ramp is still buying) has two rules fighting over the same bonds.

### What reads the glided target

`glideF` is a `const` per year at the top of the year body next to `reserveSpend` (no MAGI snapshot entry: it depends only on
`year`). It multiplies the two targets the year loop already computes:

- `bondTarget` (bucket mode): `(expensesFull - lumpExpense) * bondYears * glideF`.
- `stdBondTarget` (standard mode): `reserveSpend * bondYears * glideF`.

Every reader of those two then follows the glide with no change of its own:

- **The trim** (`trimBondReserve`, before the withdrawal): moves the excess over the glided target to stocks. This is where the
  conversion happens.
- **The refills:** standard mode, `refillBondReserve` after `withdrawStandard` (both calls, run-projection.js ~1774 and ~1819) and
  the surplus-year reallocation; bucket mode, the up-year refill through `wopts.bondTarget` in both bucket orders
  (`bucket-order.js` and the penalty-aware order in `src/us/core/withdrawals/strategies.js` ~134). They top up only to the glided
  target.
- **The surplus** (`routeSurplus`, `surplusBondTarget`): fills only to the glided target; the rest goes to the brokerage account.
- **The ladder** (`rotateIntoBondLadder`) runs only up to `rotationEndYear`, so it never overlaps the glide.

With N = 0 the code takes today's expression (`glideF` is not multiplied in), so the off case is bit-identical by construction.

### The trim runs every year while gliding, in both modes (G3)

Today the standard mode trims every year and the bucket mode trims in an up year only, the mirror of its up-year refill. With the
glide on, the bucket mode also trims in a down year, from G0 on (in year G0 itself `glideF` is 1, so a down-year trim there only
removes excess from another cause, such as a conversion of reserve money). The glide is then a schedule: in glide year k the
reserve holds at most `(N - k)/N` of its size, whatever the market did. The alternative keeps the up-year rule, so the conversion
pauses in a down year and catches up in the next up year. The trim runs after the year's growth and before the draw. So in a down
year the every-year rule moves bonds into stocks after that year's fall (buying stocks low) and leaves the draw the scheduled
reserve; the up-year rule keeps more bonds to spend in that year and buys the stocks back later, after the recovery. That is the
likely reason the schedule measures better.

The scratch measurement (below) favours the schedule: at 2 bond years and N 5, 2,994 histories lasting and 660 failed years
against 2,991 and 687 with the up-year rule (one household worse, by one failed year); at 5 bond years and N 5, 2,980 and 796
against 2,970 and 912 (two households worse; one of them, the 5.0% renter single retiring in 5, loses a lasting history, 51/63
against 52/63).

With the glide off the bucket mode keeps its up-year-only trim (nothing moves).

### Which bonds move: the account order (G6) and the tax (G5)

**The roadmap said brokerage bonds first. The measurement says the order makes no difference here, and this spec recommends
keeping today's pro-rata trim (G6).**

- *Brokerage first (the roadmap).* The glide's trim would take the excess from the retirement reserve's brokerage bonds
  (`bondTaxable` less the bridge's dollars) first, then from `bondTraditional` and `bondRoth` pro rata. The case for it: bond
  interest in the brokerage account is taxed every year as ordinary income, while a stock holding there is taxed at the lower
  capital gains rates and only when sold.
- *Pro rata (today's trim).* The same fraction from each bucket. The case for it: brokerage bonds are the cheapest money to spend
  in a down year (the bucket order spends cash, then `bondTaxable`, then `bondTraditional`, then `bondRoth`, `bucket-order.js:7`):
  no income, and no early-withdrawal penalty before 59 and a half. Converting them first makes an early retiree's later down-year
  draws reach the traditional bonds sooner. It also keeps the split the user chose (`bondTradPct`) and needs no new code.
- *Measured on the 48 households* (scratch, every-year trim, N 5): the same histories lasting and failed years in all 48, at 2 and
  5 bond years (2,994 / 660 and 2,980 / 796). That is not a test of the order: their reserves fit in the traditional accounts, so
  there are almost no brokerage bonds to move first.
- *Measured where the order can matter* (scratch, the 24 single households re-balanced to 10% traditional, 10% Roth, 80% brokerage,
  so the reserve reaches the brokerage account; N 5; lasting / failed years summed, brokerage first → pro rata):

  | Variant | 2 years | 5 years |
  |---|---|---|
  | `'build'` | 1,520 / 413 → 1,520 / 411 | 1,514 / 501 → 1,515 / 498 |
  | `'held'` | 1,535 / 275 → same | 1,543 / 153 → 1,544 / 150 |
  | `'held'`, retiring at 52 (penalty years) | 1,133 / 1,890 → same | 1,132 / 1,678 → 1,135 / 1,642 |

  Pro rata is equal or slightly better in each (at 5 years, retiring at 52: better in 10 households, worse in 6, by 1-3 failed
  years each). The early retiree is where the penalty argument applies, and it is where pro rata gains most.
- *If G6 is brokerage first:* the trim gains a boolean `taxableFirst` (the plan's "If the owner decides otherwise" table), on the
  hot path without allocation, and the pro-rata code stays as it is for every other call.

**The tax on a brokerage move (G5): not a sale in the model.** It is a relabel of `bondTaxable` into `taxable` carrying its share
of `bondTaxableBasis`, as today's trim and `endBridge` do. No gain enters `wd`, no MAGI, no tax. The bonds' basis grows by their
interest and is clamped to their value (`balances.js:20`), so the unrealized gain is a bond price rise only; a price fall's
capital loss is discarded by the clamp rather than realized. In the standard projection that makes the relabel close to exact. In
a history run a bond rally (1982-86, for example) can leave a real unrealized gain, which the relabel carries into the stocks'
basis gap: deferred until those stocks are sold, not lost. `takeStockTaxable` (the capped stock sale) is not involved, since
nothing sells stocks. A taxed sale (the alternative) would add the gain to `wd.taxableGainGross` the way `ladderGain` is, a new
MAGI input in every glide year of every brokerage-bond household.

### Interactions

- **`'held'` vs `'build'`:** only through `G0` (the table above). A held plan retiring later holds the reserve untouched through
  its working years, as today, and glides from retirement.
- **The bridge reserve:** untouched. The trim already leaves the bridge's dollars and their basis share in `bondTaxable`. The
  bridge still ends at 59 and a half (`endBridge`) and is still spent first in a down year.
- **Draw order:** unchanged. A down year's draw still spends cash and bonds before stocks (bucket mode), or the bridge before
  brokerage stocks (standard mode); there are fewer bonds as the glide proceeds.
- **The cliff plan and the MAGI iteration:** the trim is before `newWithdrawal`, a relabel with no income; `bal` is rewound by the
  snapshot automatically; `glideF` is a per-year `const`. Nothing new for `scalarSnapshot`, the estimate sites or the ledgers. The
  cliff plan's valuation counts all bonds, as today.
- **Survivor years:** the glide runs on its schedule through a death; nothing reads the partner.
- **Market scenarios:** a scenario runs the bucket mode unless its order is `'standard'` (`run-source.js:18`; "bonds first" is the
  scenario card's default order). So a crash scenario gets the bucket glide, including the down-year trim before the draw; a
  scenario in the standard order gets the standard trim. Both are tested.
- **The engine's results:** `bondSplitHeld`, `bridgeFilled`, `bridgeAtRetirement` and the funded-years readout read the reserve at
  or before retirement, before the first glide step, so they do not move.

### The copy that must change when the glide is on

Text that describes a lifelong reserve becomes false with the glide on. The default (0) keeps every one of them true, so the
changes are additions or conditional sentences, not rewrites:
- The `bondYears` info tip (`src/us/index.html:124`): "The main projection then keeps it at that size each year" and "The
  historical backtest and Monte Carlo bucket strategy hold it the same way in up-market years" gain "unless you move it to stocks
  over the years below (then every year, in down years too)".
- The method and assumptions panel (`src/shared/partials/methodAssumptions.html:4` and `:6`: the reserve kept at its size, "No
  rebalancing and no glide path"). It is shared with Canada, so the US sentence goes in through a US-only element (a partial
  include in the US shell, or a sentence the US render shows only while the glide is on). The author's call at build time; the
  Canada text stays as it is.
- The printed report (`src/us/ui/plans/print-report.js:135`): a row "Bonds moved to stocks over: N years" only when N > 0, so the
  default report does not change.
- The history and Monte Carlo chart notes (`src/us/ui/charts/chart-view.js` ~80, ~115) say the reserve is refilled: a clause "(or
  moved to stocks over N years)" while the glide is on.
- `src/us/index.html` ~360 ("kept at that size afterwards") and ~390 (the historical method note): the same clause, shown while the
  glide is on.
- The retire-now build note (`src/us/ui/results/render.js` ~113, `#bondStartNote`): with the glide on it adds that the bought
  reserve then moves to stocks over N years.
- `README.md` ~68 and ~136 ("no rebalancing or glide path"): the glide as an option.

### The input

- `bondGlideYears`: whole years, 0-15; 0 = off (today's lifelong reserve). Default **0** (G4).
- `getBondGlideYears(inputs)` in `src/shared/core/projection/year-factors.js` beside `getBridgeYears`: `Math.round` then clamp to
  0-15; a value that is not a finite number reads 0. (Shared because `getBridgeYears` is; Canada inputs have no key, so it reads 0.)
- `normalizeState` (US): a `FIELDS` entry, and the same rounding and clamp as `bondTradPct`'s line (FIELDS `min`/`max` only gate
  the MCP input, `src/us/core/inputs/field-meta.js:43`). Displays read `getBondGlideYears(state)`, since a typed value stays raw in
  the state until the next load.
- MCP: a `type: 'number'` field is offered to the assistant automatically (`mcp-tools.js:19`); the `FIELDS` entry's `min: 0,
  max: 15` make it refuse an out-of-range value.
- Plan fingerprint: appended only when not 0 **and** `bondYears > 0`, after `bridgeBondYears` (no applied plan goes stale, and a glide
  of no reserve, which the engine ignores, does not mark one stale either).
- `monteCarloSeed`: left out by name, as `bridgeBondYears` (the new key would change every US seed; the same seed then runs the same
  market paths, so a difference is the glide's alone).
- The sidebar field (`src/us/index.html`, right under "Retirement bonds", above the bridge): label "Move the bonds to stocks over
  (years)", `<small>` "0 keeps the reserve for life", and an info tip: "After the reserve is complete (at retirement, or after a
  retire-now plan has bought it), its size falls evenly to 0 over this many years, every year whatever the market does. The bonds
  move to stocks in the same account, with no tax, and are refilled only up to the shrinking size. The bridge bonds are not
  affected." (If G9 stops the refill: "Once the move starts, nothing buys them back.")
  `type="number" min="0" max="15" step="1"`. The final copy is the builder's, within these facts.
- Not an estimate (no "generic example value" marker), not in the wizard, not in the guidance moves.

### The history search (G7)

`HISTORY_BOND_SEARCH` stays false. Behind it, the search learns the glide so Step 6 turns it on with the rest.

**The size and the glide are one coordinate.** The search is a coordinate search that starts from the user's settings: one
setting at a time, the others held (`history-search.js` ~185-205). If the glide were its own coordinate, the search would fail to
find a glided reserve from today's settings. It would try the sizes first at glide 0, where 0 wins against the lifetime reserve
(41 of 48 households under `histSurvive` in PR D). After that a glide of a 0-year reserve is meaningless, and passes 2-3 retry the
sizes at glide 0 again. So `bondYears` and `bondGlideYears` are searched together, as pairs:
- The pair's values are `(0, the user's glide)` and `(s, g)` for every size `s` above 0 in `SEARCH_VALUES.bondYears` (plus the
  inputs' own) and every glide `g` in `SEARCH_VALUES.bondGlideYears = [0, 5]` (plus the inputs' own), ascending by size then
  glide, without the incumbent's pair (an incumbent at 0 years counts as `(0, its glide)`, so no identical trial). A 0-year reserve
  keeps the user's (the inputs') glide, so a win at 0 years changes and reports only the size, and Apply leaves the user's glide alone
  (revised in the build, 2026-12-12: the incumbent's glide could apply a glide the user never set).
- `searchedFields` lists `'bondYears'` as today and `'bondGlideYears'` right after it (both with `bonds` and not `'held'`); the
  search treats them as one step. `changed` names each that moved. The card says each ("retirement bonds 2 → 3 years; bonds moved to
  stocks over 0 → 5 years") and the `from` record keeps both.
- Cost: with on-list values a pass tries 10 pairs instead of 5 sizes; the worst case (the user's own size and glide both off the
  lists) is 6 × 3 + 1 - 1 = 18 pairs, so a pass is at most 18 + 3 + 4 + 1 = 26 trials and three passes plus candidates 0 and 1
  about 80, under `HISTORY_BUDGET` 100. (With `[0, 5, 10]` the worst case is 24 pairs and about 98: why G2 drops 10.) Pass 2's pairs
  are memo hits only if nothing else changed. The build measures the cost and reports it.
- **The outcome depends on the trial order, and the search will often not bring a reserve back.** From the default (2, 0) the first
  pair tried is (0, 0); it usually wins against the lifetime reserve and becomes the incumbent, so every glided pair then needs a
  material win over no reserve. The Fable review replayed the search on the scratch counts (survived, then failed years; worst 10% not
  available; sizes 0/2/3/5, glides 0/5/10) from (2, 0): 17 of 48 end on a glided pair, 12 on (0, 0), 19 stay at (2, 0), and in 36 of 48 some candidates tie on both counts, so the
  worst 10%, which favours fewer bonds, decides. That is the input Step 6 needs; Steps 3-5 change it again.
- A test that exercises the pair: "4.5% renter retires now single" (draw household 24) at 2 years and glide 0: (0, 0) wins first
  (62/68 lasting against 59/68), then (2, 5) wins over it (63/68). A separate glide coordinate would stop at (0, 0).

## The measurement

### Scratch figures (2026-12-12, not committed)

To recommend N, the engine was patched in the worktree (reverted, not committed) with the design above: `glideF` on both targets
and the brokerage-first trim while gliding (a second run used today's pro-rata trim). The bucket trim ran either in up years only
("up") or every year ("every"). Each figure is the household's automatic plan run on every start year (the plain view of
`history_draw_scan.mjs`: `historyOutcomeSteps` with `computeCliffPlan`'s plan, no search), summed over the 48 households. The `0 years`
and `lifetime` rows reproduce PR D's plain table.

| Reserve | Glide | Trim | Histories lasting (of 3,064) | Failed years |
|---|---|---|---|---|
| 0 years | - | - | 2,985 | 699 |
| 2 years | lifetime (today) | - | 2,958 | 944 |
| 2 years | 3 | every | 2,991 | 668 |
| 2 years | 5 | up | 2,991 | 687 |
| 2 years | 5 | every | **2,994** | **660** |
| 2 years | 5 | every, pro rata | 2,994 | 660 |
| 2 years | 10 | every | 2,993 | 654 |
| 3 years | 5 | every | 2,991 | 685 |
| 5 years | lifetime (today) | - | 2,878 | 1,787 |
| 5 years | 3 | every | 2,980 | 801 |
| 5 years | 5 | up | 2,970 | 912 |
| 5 years | 5 | every | 2,980 | 796 |
| 5 years | 5 | every, pro rata | 2,980 | 796 |
| 5 years | 10 | every | 2,974 | 838 |

Per household (lasting first, then failed years), N 5, every year:
- 2 years against the 2-year lifetime reserve: better in 27, worse in 1 (5.0% renter couple retiring now: 63/65 both, 31 failed years
  against 30).
- 2 years against no reserve: better in 15, worse in 8. The 8: 3.5% renter single in 5 (8 vs 3 failed years), 4.0% renter single
  in 5 (15 vs 13), 4.5% owner single in 3 (63 vs 64 lasting), 4.5% owner single in 5 (5 vs 1), 5.0% renter single now (121 vs 120),
  5.0% renter couple now (31 vs 29), 5.0% renter single in 3 (56 vs 57 lasting), 5.0% renter single in 5 (55 vs 56 lasting).
- 5 years against the 5-year lifetime reserve: better in 35, worse in 0. Against no reserve: better in 11, worse in 14, 11 of the 14
  retiring now (the `'build'` reserve is bought over the first retired years: Step 4).
- The motivating household (5.0% renter single, now): 0 years 56/68 and 120; 5 years lifetime 49/68 and 200; 5 years glide 5 56/68
  and 138; 2 years glide 5 56/68 and 121.

**The retire-now households holding the reserve from day one** (scratch, the 16 retire-now households with `bondStart: 'held'`,
pro-rata trim, N 5; lasting of 1,064 / failed years / sum of the medians):

| Reserve | Lasting | Failed years | Medians |
|---|---|---|---|
| 0 years | 1,028 | 331 | $161.9M |
| 2 years, lifetime | 1,023 | 317 | $149.1M |
| 2 years, glide 5 | 1,032 | 267 | $159.2M |
| 5 years, lifetime | 1,016 | 342 | $127.0M |
| 5 years, glide 5 | **1,043** | **158** | $151.4M |

Held and gliding, both sizes beat no reserve in 10 of the 16 households and lose in none; 5 years halves the failed years. The
built (`'build'`) 5-year reserve's loss against no reserve is the retire-now build, not the glide (Step 4). The medians fall
(about 6% at 5 years): the price of the bonds held early.

**No refill once gliding** (G9; scratch, all 48, pro rata, N 5): 2 years 2,993 / 655 against 2,994 / 660 with the refill (6 better,
5 worse); 5 years 2,981 / 793 against 2,980 / 796 (2 better, 0 worse). No material difference.

Reading: the glide removes almost all of the lifetime reserve's harm, and a 2-year reserve that glides is a little better than no
reserve in total (9 more histories lasting, 39 fewer failed years over 48 households). At 2 years N hardly matters (668, 660 and
654 failed years at N 3, 5 and 10). At 5 years N 10 is worse (838 against 796-801; 4.5% renter single retiring now: 61/68 and 69
at N 5, 59/68 and 80 at N 10, every-year trim). A 5-year reserve that glides is still worse than none, mostly for the retire-now households, which
Step 4 addresses. N 5 is the best or near it at both sizes.

### Acceptance criteria for PR C (measured on the build, at N 5; N 3 and 10 reported)

AC4 is the governing check (it implies AC2 and AC3); AC2 and AC3 are the floor that must hold if AC4 misses and the difference is
explained. The 48-household baselines (0 years, 2 and 5 years lifetime) are the scratch's; the build's base run on `main` records them
for all 48 in the PR (PR D's table has the renters only).

The build's scan (`node --conditions=us tests/history_draw_scan.mjs`, extended to the glide, see the plan) must show:

- **AC1, nothing moves when off.** With `bondGlideYears` 0: `golden.js`, `tests/snapshots/us.json`, every engine-figure Vitest suite
  (none edited) and the PR D plain figures (`0`, `2` and `5` years, lifetime) unchanged for every household. The planned edits are
  the switched-off search's expectations in `history-search.test.js` (the searched lists, the settings objects) and the two
  baselines `legacy_state.json` (every US hash: the normalized state gains a key) and `ui_us.json` (the new field), the baselines
  with the owner's OK.
- **AC2, the glide does what the lifelong reserve did not.** At 2 bond years, N 5, summed over the 48 households: histories lasting
  at least the lifetime reserve's (2,958); failed years below it by at least the material margin (O3: max(1, 3%) of 944, so 915 or
  fewer). Per household against the 2-year lifetime reserve: no household has fewer histories lasting. Against no reserve (2,985 /
  699) the figures are **reported, not a criterion**: the scratch's margin (9 histories of 3,064, 39 failed years, 8 households
  worse) is too small to be a pass/fail bar.
- **AC3, the larger reserve.** At 5 bond years, N 5: failed years at most half the lifetime reserve's (893 or fewer). The comparison
  with no reserve is reported, not a criterion (Step 4).
- **AC4, reproduce the scratch.** The build's figures equal the scratch rows above for N 5 at 2 and 5 bond years (2,994 / 660;
  2,980 / 796). A difference is explained in the PR (the scratch is the design; a difference means one of them is not). AC4 tells the
  every-year trim from the up-year one (660 against 687) but not the trim order (the same counts here).
- **AC5, independent of the scratch.** The build and the scratch share the formula, so exact engine tests check the schedule on
  their own: in the standard mode the reserve equals the glided target each glide year, and in the bucket mode, after an up year
  with no draw from bonds, the year-end reserve equals the glided target (the year's growth runs before the trim; corrected
  2026-12-12 in the build, which first wrote "grown at that year's bond return").

If AC2 or AC3 fails, the builder stops and reports to the owner with the figures; nothing is tuned to pass.

The scan also reports the worst 10% and the median beside the counts (the search ranks on them next, and the glide's point is the
bond drag), runs the search with `bonds: true` (the pair coordinate included), and reports the winners' `bondYears` and
`bondGlideYears` counts against PR D's table (41 of 48 at 0 years under `histSurvive`) and the search's cost. No criterion: whether
the search brings the reserve back is the input to Step 6.

## Owner decisions

| # | Question | Recommendation |
|---|---|---|
| G1 | The schedule: even, or front-loaded? | **Even** (one parameter, reads plainly). Arguably the author's call; listed because it shapes the copy. |
| G2 | Which N does the search try when Step 6 turns it on? | **`[0, 5]`.** N 5 is the best or near it at 2 and 5 years; 3 and 10 are no better (10 is worse at 5 years), and 10 would push the search's worst case to the budget. (The field takes 0-15 whole years: the author's call.) |
| G3 | The bucket mode (history, Monte Carlo, scenarios): glide every year, or pause in a down year? | **Every year** (2,994 / 660 against 2,991 / 687 at 2 years; 2,980 / 796 against 2,970 / 912 at 5; one household loses a lasting history at 5). In a down year it moves bonds to stocks after the fall. |
| G4 | The default N, and do existing saves move? | **Default 0 (off): nothing moves**, a save without the key included. A non-zero default (with 0b-style pins) is for Step 6, after Steps 3-5 have changed the reserve again. |
| G5 | A brokerage bond's move: a relabel carrying its basis (no tax), or a taxed sale? | **Relabel**, as the trim and the bridge's end do today; the gain is a bond price rise only, and it is deferred into the stocks' basis, not lost. |
| G6 | Which bonds move first: brokerage (the roadmap), or the same fraction from each account (today's trim)? This departs from the roadmap's wording. | **Today's pro-rata trim.** On brokerage-heavy households it is equal or slightly better (most at retirement at 52, where brokerage bonds are the penalty-free money to spend in a crash); it keeps the `bondTradPct` split and adds no code. |
| G7 | Teach the (switched-off) history search the glide now, as a pair with the size? | **Yes, behind `HISTORY_BOND_SEARCH` (still off)**, as one (size, glide) coordinate so it can find a glided reserve from today's settings. |
| G8 | A retire-now `'build'` plan: glide after its build window, or from year 0? | **After the build window** (`G0 = rotationEndYear + 1`); Step 4 removes the buy-then-sell (held from day one, the glide measured clearly better than no reserve). |
| G9 | While gliding, refill a reserve a draw has spent (up to the shrinking size, as now), or stop refilling once the glide starts (the classic bond tent)? | **Keep the refill up to the shrinking size.** Measured: no material difference (2,993 / 655 without against 2,994 / 660 with at 2 years); keeping it needs no new rule, and the standard projection then shows exactly the schedule. |

Decided 2026-12-12: the owner took every recommendation above, and gave the OK for the `legacy_state.json` and `ui_us.json`
baseline updates (AC1).

## What's left to the builder

- The exact copy of the label, descriptor, tips and report row, within the facts above; how the US-only method sentence is shown.
- The scan script's output format for the glide.
- US badge: the next free number when built (V238 if nothing lands first).
