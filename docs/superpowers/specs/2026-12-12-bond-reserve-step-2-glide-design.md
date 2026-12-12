# Bond reserve, Step 2 (PR C): the retirement reserve glides to stocks over the first N retired years

Status: design, 2026-12-12. Awaiting the owner's decisions G1-G8 (below). Plan:
`docs/superpowers/plans/2026-12-12-bond-reserve-step-2-glide.md`. Roadmap and earlier decisions (O1-O7):
`docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`. Baseline figures: `docs/reference.md`, "Bond reserve Step 1
(PR D): failed years and the draw-rate households".

## Why

Today the retirement bond reserve is held for life. After the build, every year the engine trims it to `bondYears` years of
the year's spending and refills it from stocks (the standard projection every year, the bucket mode of the history and Monte
Carlo runs in up years). So it is a permanent bond holding of 15-20% of a typical portfolio, not a tent around the retirement
date. That is cause 2 of the three causes the bond-model investigation named (Steps 0-1 spec, "Why").

PR D measured the cost on the 48 draw-rate households. In the renters' own automatic plans a larger reserve never cut the years
short, and at 4.5-5% draws 5 bond years left fewer histories lasting than 0. The 5.0% single renter retiring now: 56/68 lasting
with 120 failed years at 0 bond years, 49/68 with 200 at 5. The owner's view (2026-12-12): the history goals exist to cut the
years short in the histories that fail.

The usual remedy in the retirement literature is the "bond tent" or rising equity glide path: hold the bonds through the first
retired years, when a crash does the most damage (sequence risk), then move them into stocks. Step 2 adds that and measures it.

## Scope

- **US only.** The Canada engine, its inputs and its default (`bondYears` 5) do not change; the Canada port is Step 6. The one
  shared module that changes (`src/shared/core/withdrawals/bond-ladder.js`) gains an argument only the US engine passes. Canada's
  `normalizeState` has no new field.
- **Not in this step:** a drawdown trigger (Step 3), a retire-now reserve held from day one (Step 4), sizing on the net draw
  (Step 5), new defaults and turning the bond search on (Step 6).

## Goals, non-goals, anti-goals

Goals:
- A new US input, `bondGlideYears` (whole years, 0-15, 0 = off): after the reserve is complete, its target falls evenly to 0
  over that many years. The excess moves to stocks, from the brokerage account's bonds first.
- With it off, every figure is the same to the bit.
- A measurement on PR D's 48 households that says whether the glide cuts the failed years (acceptance criteria below).
- The history search can try the glide when Step 6 turns the bond search on.

Non-goals:
- Changing the build (the ramp, `'build'` vs `'held'`), the bridge reserve, the down-year draw order, the refill's cap or the
  sizing.
- A taxed sale of brokerage bonds (G5).
- Turning `HISTORY_BOND_SEARCH` on.

Anti-goals (a failure even if it works):
- **A saved plan changing silently.** The default is 0 (off, G4). A save without the key reads 0, so every existing household's
  figures stay the same to the bit, applied plans included (the plan fingerprint adds the key only away from 0, as
  `bridgeBondYears` did).
- A glided reserve being bought back. Once the glide has converted a year's bonds, no refill, surplus or ladder step buys them
  again.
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
| Retires now, `'build'` | the end of its build window + 1 (`max(ceil(bondYears), ceil(bridgeYears))`) |

In year `y ≥ G0` the reserve's target is multiplied by

```
glideF(y) = max(0, 1 - (y - G0) / N)          (N = bondGlideYears > 0)
glideF(y) = 1                                 (N = 0, or y < G0)
```

So year G0 holds the full reserve, and N steps of `1/N` each move it into stocks in years G0+1 … G0+N. From year G0+N on the
target is 0: the reserve is gone, nothing refills it, and the rules that read the target do nothing.

**Even, not front-loaded (G1).** An even schedule is the literature's usual form, has one parameter, and reads plainly in the
copy ("moved into stocks over 5 years"). A front-loaded schedule (for example halving each year) converts most of the reserve
in the first two or three years, exactly the years the tent exists to protect. Not measured; the measurement below shows the
even schedule is not sensitive to N between 3 and 10, so a different shape is unlikely to change the answer.

**Start after the build (G8).** A retire-now `'build'` plan buys its reserve over its first retired years and only then glides.
With bondYears 2 and N 5 it buys in years 0-1 and sells in years 3-7. That is today's Step 4 problem (it buys after a crash) made
visible, not a new one: Step 4 makes such a household hold its reserve from day one, and then `G0` is 0. The alternative (glide
from the retirement year, while the build ramp is still buying) has two rules fighting over the same bonds.

### What reads the glided target

`glideF` is a `const` per year computed at the top of the year body next to `reserveSpend` (no MAGI snapshot entry: it depends
only on `year`). It multiplies the two targets the year loop already computes:

- `bondTarget` (bucket mode): `(expensesFull - lumpExpense) * bondYears * glideF`.
- `stdBondTarget` (standard mode): `reserveSpend * bondYears * glideF`.

Every reader of those two then follows the glide with no change of its own:

- **The trim** (`trimBondReserve`, before the withdrawal): moves the excess over the glided target to stocks. This is where the
  conversion happens.
- **The refills** (standard mode: `refillBondReserve` after `withdrawStandard`, both calls; the surplus-year reallocation; bucket
  mode: the up-year refill inside the bucket order, `wopts.bondTarget`): top up only to the glided target, so they never buy back
  what the glide converted.
- **The surplus** (`routeSurplus`, `surplusBondTarget`): fills only to the glided target; the rest goes to the brokerage account.
- **The ladder** (`rotateIntoBondLadder`) runs only up to `rotationEndYear`, so it never overlaps the glide.

With N = 0 the code takes today's expression (`glideF` is not multiplied in), so the off case is bit-identical by construction,
not by `x * 1 === x`.

### The trim runs every year while gliding, in both modes (G3)

Today the standard mode trims every year and the bucket mode trims in an up year only, the mirror of its up-year refill. With
the glide on, the bucket mode also trims in a down year. The glide is then a schedule: in glide year k the reserve holds at most
`(N - k)/N` of its size, whatever the market did. The alternative keeps the up-year rule, so the conversion pauses in a down year
and catches up in the next up year (holding more bonds through a crash).

The scratch measurement (below) favours the mechanical schedule: at 2 bond years and N 5, 2,994 histories lasting and 660 failed
years against 2,991 and 687 with the up-year rule; at 5 bond years and N 5, 2,980 and 796 against 2,970 and 912. One household of
48 is worse with it, by one failed year. In a down year the trim runs before the draw, so the year's draw sees the scheduled
reserve, not the larger unconverted one.

With the glide off the bucket mode keeps its up-year-only trim (nothing moves).

### Brokerage bonds first (roadmap; G5, G6)

The glide's trim takes the excess from the retirement reserve's brokerage bonds (`bondTaxable` less the bridge's dollars) first,
then from `bondTraditional` and `bondRoth` pro rata. Today's trim is pro rata across all three.

Why brokerage first: bond interest in the brokerage account is taxed every year as ordinary income, and the brokerage account is
the one where a stock holding's growth is taxed at the lower capital gains rates (and only when sold). So when the reserve shrinks,
the bonds to keep are those in the retirement accounts. Most reserves hold no brokerage bonds at all: the build fills traditional,
then Roth, and uses the brokerage account only as a last resort. The order matters for a household with little in its retirement
accounts, a `'held'` plan whose placement reached the brokerage, and a surplus year's top-up (which lands in `bondTaxable`).

**How the brokerage move is taxed (G5): not a sale in the model.** It is a relabel of `bondTaxable` into `taxable` carrying its
share of `bondTaxableBasis`, as today's trim and `endBridge` do. No gain enters `wd`, no MAGI, no tax. This is near exact: the
bonds' basis tracks their interest (`balances.js:20`, `basis = min(value, basis + interest)`), so the unrealized gain is only a
bond price rise, and a price fall is already absorbed into the basis. The gain that is there is not lost: it moves into the
stocks' basis gap and is taxed when they are sold. `takeStockTaxable` (the capped stock sale) is not involved, since nothing sells
stocks. A taxed sale (the alternative) would add the gain to `wd.taxableGainGross` the way `ladderGain` does, a new MAGI input in
every glide year of every brokerage-bond household, for a gain the basis rule makes small.

**After brokerage, pro rata between traditional and Roth (G6).** That keeps the split the user chose (`bondTradPct`) and the fills
made, as today's trim does. The asset-location alternative (Roth bonds next, traditional last, so Roth holds growth) is what
`bondTradPct` already lets the user say.

The order applies to every trim while `bondGlideYears > 0` (including a trim of excess from another cause, such as a conversion
of reserve money, in the glide years). With the glide off the trim is today's.

Implementation: `trimBondReserve(bal, target, taxableFirst = false)`. A boolean, not an options object: the trim is on the
hot path (no allocation per year). The pro-rata branch is today's code unchanged.

### Interactions

- **`'held'` vs `'build'`:** only through `G0` (the table above). A held plan retiring later holds the reserve untouched through
  its working years, as today, and glides from retirement.
- **The bridge reserve:** untouched. The trim already leaves the bridge's dollars and their basis share in `bondTaxable`; the
  brokerage-first branch takes only `bondTaxable - bridgeHeld(bal)`, with the basis share of that part. The bridge still ends
  at 59 and a half (`endBridge`) and is still spent first in a down year.
- **Draw order:** unchanged. A down year's draw still spends cash and bonds before stocks (bucket mode), or the bridge before
  brokerage stocks (standard mode); there are simply fewer bonds as the glide proceeds.
- **The cliff plan and the MAGI iteration:** the trim is before `newWithdrawal`, a relabel with no income; `bal` is rewound by the
  snapshot automatically; `glideF` is a per-year `const`. Nothing new for `scalarSnapshot`, the estimate sites or the ledgers. The
  cliff plan's valuation counts all bonds, as today.
- **Survivor years:** the glide runs on its schedule through a death; nothing reads the partner.
- **Results and readouts:** `bondSplitHeld`, `bridgeFilled`, `bridgeAtRetirement` and the funded-years readout read the reserve at
  or before retirement, before the first glide step, so they do not move.
- **Market scenarios:** a scenario runs the standard mode on its own year source (`runSourceFor`), so the standard trim applies.

### The input

- `bondGlideYears`: whole years, 0-15; 0 = off (today's lifelong reserve). Default **0** (G4).
- `getBondGlideYears(inputs)` in `src/shared/core/projection/year-factors.js` beside `getBridgeYears`: `Math.round` then clamp to
  0-15; a value that is not a finite number reads 0. (Shared because `getBridgeYears` is; Canada inputs have no key, so it reads 0.)
- `normalizeState` (US): a `FIELDS` entry, and the same rounding and clamp as `bondTradPct`'s line, so a save holds a whole number.
- Plan fingerprint: appended only when not 0, after `bridgeBondYears` (no applied plan goes stale).
- `monteCarloSeed`: left out by name, as `bridgeBondYears` (the new key would change every US seed; the same seed then runs the same
  market paths, so a difference is the glide's alone).
- The sidebar field (`src/us/index.html`, under "Retirement bonds" and above the bridge): label "Move the bonds to stocks over
  (years)", `<small>` "0 keeps the reserve for life", an info tip: "After the reserve is complete (at retirement, or after a
  retire-now plan has bought it), its size falls evenly to 0 over this many years, every year whatever the market does. The bonds
  move to stocks of the same account, brokerage bonds first, with no tax. Nothing buys them back. The bridge bonds are not
  affected." `type="number" min="0" max="15" step="1"`. MCP: `mcp: true` (as `bondTradPct`), so the assistant can set it. The final
  copy is the builder's, within these facts.
- Not an estimate (no "generic example value" marker), not in the wizard, not in the guidance moves.

### The history search (G7)

`HISTORY_BOND_SEARCH` stays false. Behind it, the search learns the glide so Step 6 turns it on with the rest:
- `bondGlideYears` joins `SETTINGS` (after `bondYears`), `settingsOf`, `SEARCH_VALUES` (`[0, 5, 10]`) and the card's `from` record
  and wording ("bonds moved to stocks over 0 → 5 years").
- `searchedFields`: added when `bonds` is true (and not `'held'`, as the others), and skipped per candidate while the incumbent's
  `bondYears` is 0 (as `bondTradPct` is), since a glide of no reserve changes nothing.
- Tests pass `bonds: true` as today.

## The measurement

### Scratch figures (2026-12-12, not committed)

To recommend N, the engine was patched in the worktree (reverted, not committed) with the design above: `glideF` on both targets,
the brokerage-first trim while gliding, and the bucket trim either in up years only ("up") or every year ("every"). Each figure
is the household's automatic plan run on every start year (the plain view of `history_draw_scan.mjs`: `historyOutcomeSteps` with
`computeCliffPlan`'s plan, no search), summed over the 48 households. `0y` and `Ny lifetime` reproduce PR D's plain table.

| Reserve | Glide | Trim | Histories lasting (of 3,064) | Failed years |
|---|---|---|---|---|
| 0 years | - | - | 2,985 | 699 |
| 2 years | lifetime (today) | - | 2,958 | 944 |
| 2 years | 3 | every | 2,991 | 668 |
| 2 years | 5 | up | 2,991 | 687 |
| 2 years | 5 | every | **2,994** | **660** |
| 2 years | 10 | every | 2,993 | 654 |
| 3 years | 5 | every | 2,991 | 685 |
| 5 years | lifetime (today) | - | 2,878 | 1,787 |
| 5 years | 3 | every | 2,980 | 801 |
| 5 years | 5 | up | 2,970 | 912 |
| 5 years | 5 | every | 2,980 | 796 |
| 5 years | 10 | every | 2,974 | 838 |

Per household (lasting first, then failed years):
- 2 years, glide 5, every year, against the 2-year lifetime reserve: better in 27, worse in 1 (5.0% renter couple retiring now:
  63/65 both, 31 failed years against 30).
- The same against no reserve: better in 15, worse in 8. The 8: 3.5% renter single in 5 (8 vs 3 failed years), 4.0% renter
  single in 5 (15 vs 13), 4.5% owner single in 3 (63 vs 64 lasting), 4.5% owner single in 5 (5 vs 1), 5.0% renter single now (121
  vs 120), 5.0% renter couple now (31 vs 29), 5.0% renter single in 3 (56 vs 57 lasting), 5.0% renter single in 5 (55 vs 56
  lasting).
- 5 years, glide 5, every year, against the 5-year lifetime reserve: better in 35, worse in 0. Against no reserve: better in 11,
  worse in 14, 10 of the 14 retiring now (the `'build'` reserve is bought over the first retired years: Step 4).
- The motivating household (5.0% renter single, now): 0 years 56/68 and 120; 5 years lifetime 49/68 and 200; 5 years glide 5
  56/68 and 138; 2 years glide 5 56/68 and 121.

Reading: the glide removes almost all of the lifetime reserve's harm, and a 2-year reserve that glides over 3-10 years is a little
better than no reserve in total (9 more histories lasting, 39 fewer failed years over 48 households). A 5-year reserve that
glides is still worse than none, mostly for the retire-now households, which Step 4 addresses. N between 3 and 10 changes little;
5 is in the middle of that range.

### Acceptance criteria for PR C (measured on the build)

The build's scan (`node --conditions=us tests/history_draw_scan.mjs`, extended to the glide, see the plan) must show:

- **AC1, nothing moves when off.** With `bondGlideYears` 0: `golden.js`, `tests/snapshots/us.json`, every Vitest suite (none
  re-recorded) and the PR D plain figures (`0y/2y/5y`) unchanged. Only `legacy_state.json` (every US hash: the normalized state
  gains a key) and `ui_us.json` (the new field) move, with the owner's OK.
- **AC2, the glide does what the lifelong reserve did not.** At 2 bond years with the chosen N, summed over the 48 households:
  histories lasting at least the lifetime reserve's (2,958) and at least no reserve's (2,985); failed years below the lifetime
  reserve's by at least the material margin (O3: max(1, 3%) of 944, so 915 or fewer) and no more than no reserve's (699). Per
  household against the 2-year lifetime reserve: no household has fewer histories lasting.
- **AC3, the larger reserve.** At 5 bond years with the chosen N: failed years at most half the lifetime reserve's (893 or fewer).
  The comparison with no reserve is reported, not a criterion (Step 4).
- **AC4, reproduce the scratch.** The build's figures equal the scratch "every" rows above for N 5 at 2 and 5 bond years. A
  difference is explained in the PR (the scratch is the design; a difference means one of them is not).

If AC2 or AC3 fails, the builder stops and reports to the owner with the figures; nothing is tuned to pass.

The scan also runs the search with `bonds: true` (the glide included) and reports the winners' `bondYears` and `bondGlideYears`
counts against PR D's table (41 of 48 at 0 years under `histSurvive`). No criterion: whether the search brings the reserve back is
the input to Step 6.

## Owner decisions

| # | Question | Recommendation |
|---|---|---|
| G1 | The schedule: even, or front-loaded? | **Even** (one parameter, reads plainly; not sensitive to N in the measurement). |
| G2 | Which N to offer, and which the search tries (when Step 6 turns it on)? | **The field takes 0-15 whole years; the search tries `[0, 5, 10]`.** 3, 5 and 10 measured within 14 failed years of each other at 2 bond years. |
| G3 | The bucket mode (history, Monte Carlo): glide every year, or pause in a down year? | **Every year** (2,994 / 660 against 2,991 / 687 at 2 years; 2,980 / 796 against 2,970 / 912 at 5). |
| G4 | The default N, and do existing saves move? | **Default 0 (off): nothing moves**, a save without the key included. A non-zero default (with 0b-style pins) is for Step 6, after Steps 3-5 have changed the reserve again. |
| G5 | The brokerage bonds' move: a relabel carrying basis (no tax), or a taxed sale? | **Relabel**, as the trim and the bridge's end do today; the bonds' basis tracks their interest, so the gain is small and is deferred, not lost. |
| G6 | After the brokerage bonds: traditional and Roth pro rata, or Roth first? | **Pro rata**, keeping the user's `bondTradPct` split. |
| G7 | Add the glide to the (switched-off) history search now? | **Yes, behind `HISTORY_BOND_SEARCH` (still off)**, so Step 6 changes one constant. |
| G8 | A retire-now `'build'` plan: glide after its build window, or from year 0? | **After the build window** (`G0 = rotationEndYear + 1`); Step 4 removes the buy-then-sell. |

Also needed at build time (not a design choice): the owner's OK for the `legacy_state.json` and `ui_us.json` baseline updates (AC1).

## What's left to the builder

- The exact copy of the label, descriptor and tip, within the facts above.
- The scan script's output format for the glide.
- US badge: the next free number when built (V238 if nothing lands first).
