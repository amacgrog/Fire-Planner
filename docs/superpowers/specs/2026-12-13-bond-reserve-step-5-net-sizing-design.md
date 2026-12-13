# Bond reserve, Step 5 (PR B): size the reserve on the net draw, with a cap

Status: design, 2026-12-13. Decisions 1-10 are the owner's (recommendations below; not yet decided); nothing is built until the owner says go. Plan:
`docs/superpowers/plans/2026-12-13-bond-reserve-step-5-net-sizing.md`. Roadmap and earlier decisions: Steps 0-1
(`2026-12-10-bond-reserve-steps-0-1-design.md`, O1-O7), Step 2 (`2026-12-12-bond-reserve-step-2-glide-design.md`, G1-G9), Step 4
(`2026-12-12-bond-reserve-step-4-held-now-design.md`, H1-H17, N1-N6), Step 3 (`2026-12-13-bond-reserve-step-3-trigger-design.md`,
A-N). Baseline: `main` at `1a7c4267` (Step 3 as built, US V240), whose figures equal `docs/reference.md`, "Bond reserve Step 3 (PR N1)".

## Why

The retirement reserve is sized on the household's gross spending:

- **The build** (`planBondLadder`, `src/shared/core/withdrawals/bond-ladder.js`): the ladder target is the sum of the first
  `bondYears` retired years' projected spending (`projectedExpense`: spending, healthcare, LTC, housing, recurring extras, loan
  payments, other assets' carrying costs; no lump expenses, no purchase cash).
- **The maintained target** (`run-projection.js`, the year body): the bucket mode's `bondTarget = (expensesFull - lumpExpense) ×
  bondYears` and the standard mode's `stdBondTarget = reserveSpend × bondYears` (× the glide's `glideF` while gliding).

Neither counts Social Security or pensions. Two faults follow (bond-model findings S2, roadmap Step 5):

1. **The reserve is too large once guaranteed income starts.** It is meant to carry N years of what the portfolio must pay out. A
   couple spending $90,000 with $43,200 of Social Security from 65 draws $46,800 from the portfolio, yet "5 years" holds $450,000:
   9.6 years of that draw. Across 12 grid households the findings measured a median of 6.6 years of net draw once Social Security
   starts. For the measuring set below (Social Security from retirement) the gross reserve at 5 years is 23-36% of the portfolio.
2. **The target is a dollar figure with no limit against the portfolio.** In a long decline the target stays while the portfolio
   shrinks, so the reserve becomes an ever larger share (findings: some year above 50% bonds in 38% of cycles at 5 years, mostly near
   depletion), and the refill keeps selling stocks at low prices to hold it.

The roadmap's remedy: size the target on the year's spending less guaranteed income, floored at 0, with an optional cap at a share
of the investable portfolio. The toy model (4% draw) put a 20% cap alone at 0.913 → 0.986 success.

## Scope

- **US only.** Canada's engine, inputs and figures do not change (Canada port: Step 6). One shared function changes without changing
  Canada: `planBondLadder` takes an optional reserve-expense reader for the ladder's tranches (Canada passes none).
- **Every run mode reads it:** the standard projection, history, Monte Carlo and market scenarios (unlike the trigger: sizing is not a
  market rule). So with it set the main chart, the dashboard and the cliff plan move.
- **Not in this step:** defaults (Step 6: this step adds two settings, both off); the bond settings in the history search (Step 6);
  the bridge reserve's sizing (decision 6); the Canada port.

## Goals, non-goals, anti-goals

Goals:
- **Net sizing** (`bondSizing: 'gross' | 'net'`, default `'gross'`): the retirement reserve covers N years of the portfolio's draw,
  the spending less the Social Security and pensions paid in each of those years.
- **A cap** (`bondCapPct`, whole percent 0-50, 0 = off, default 0): the maintained target never exceeds that share of the investable
  portfolio at the start of the year.
- With both off, every figure is the same to the bit.
- A measurement on the 48 draw households and a second set whose Social Security starts at retirement (below), at both timings, with
  Monte Carlo, against Step 3 as built.

Non-goals:
- Changing when the reserve is spent or refilled (the orders, the trigger, the glide's schedule, H11's no-brokerage rule). Only how
  large the target is changes.
- Counting other income as guaranteed (wages, self-employment, the income-stream list, RMDs, inherited draws; decision 1).
- Capping the build (the ramp, the held placement, the day-one purchase; decision 5).

Anti-goals (a failure even if it works):
- **A saved plan changing silently.** Both settings default off; a save without the keys reads them off; both fingerprints count each
  key only away from its default.
- **The bridge changing.** Its target stays gross (decision 6), and the cap reads the retirement reserve only.
- **A survivor's reserve sized on a dead partner's benefits.** The net window reads the engine's own survivor-aware benefit
  functions (below).

## The design

### Guaranteed income in a year (decision 1)

`G(y)` = the household's Social Security plus pensions in year `y`, as the engine pays them:
- Social Security through `socialSecurityIncome` (`src/us/core/income/social-security.js`): each living partner's
  `paidBenefitYearly` (own plus any spousal excess, a widowed single person's higher of own and survivor), from the death year on the
  survivor's `survivorBenefitYearly`; times `ssPaidShare` (the benefit cut from its start year). CLAUDE.md's rule holds: no copy of
  the formula.
- Pensions through `pensionIncome` (`src/shared/core/income/pension-income.js`): each covered partner's from the start age, the late
  partner's dropping out in the survivor period.
- **At the price level of the year the target is computed** (`factor`), with each partner's age in year `y`. Both benefits are
  indexed in the engine (the factor), so a future year's benefit in this year's prices is the benefit as entered, like the spending.
- A stub year (a plan start month) uses the whole year's amounts, as `expensesFull` does (the reserve is sized on whole years).

Not counted (decision 1): wages and self-employment (the reserve is a retirement holding; a partner still working is before
`retirementYear`, see "Working years" below), not-earned income streams (they can be anything: rent, an annuity, a part-time job;
the user cannot mark one guaranteed), RMDs and inherited-account draws (portfolio money), unemployment benefits.

### The net draw over the reserve's years: the forward window (decision 2)

In a year `t`, with this year's reserve spending `S` (the same `S` as today: `expensesFull - lumpExpense` in the bucket mode,
`reserveSpend` in the standard mode) and `N = bondYears`:

```
netTarget(t) = Σ_{k=0}^{⌊N⌋-1} max(0, S - G(t + k))  +  (N - ⌊N⌋) × max(0, S - G(t + ⌊N⌋))
```

with every `G(t + k)` at year `t`'s price level. It is the gross target's own shape (`S × N` is the same sum with `G = 0`). A sum of N terms is not always the same double as
`S × N`, so when every `G` in the window is 0 the engine takes `S × N` itself: with no benefit in the window the target is the gross
target to the bit, and a household without Social Security or a pension (the 24 singles of the draw set) is unchanged by
construction (AC2). Then, as today, × `glideF` while gliding.

**The build** (the ladder target) takes the same tranches: `planBondLadder`'s ladder sums `max(0, projectedExpense(R + i) - G(R + i))`
(the projected benefit at the plan's inflation, `(1 + inflation)^(R + i)`, as the projected spending), the fractional tranche likewise.
The bridge's tranches stay gross (decision 6).

**Before Social Security starts, the net draw is larger, and the window holds it.** A couple retiring at 62 with Social Security at 67
and 5 bond years holds five gross years at 62 (the same reserve as today), at 65 two gross and three net years, and from 67 five net
years. The alternative measured, the roadmap's literal "this year's net draw × N", holds five gross years until 67 and then drops at
once; it measured within noise of the window (tables below). The window is recommended on principle: it is what the reserve is for
(the next N years' draws), it is the ladder's own shape at the build, and it has no step down when a benefit starts.

### The cap (decision 3)

```
target(t) = min(netTarget(t) × glideF, c × P(t))            (from the first maintained year; c = bondCapPct / 100)
```

`P(t)` is the investable portfolio at the start of year `t`, before the year's draw: stocks, bonds and cash in every account
(traditional, Roth, brokerage, the bridge's bonds, cash) and the open inherited accounts, as the row's `investable`; not the home or
other assets. It is read where the targets are computed (the balances inside the passes are the year's opening ones: the passes
rewind `bal`), so it needs no snapshot entry.

- It caps the **maintained** target only: the trims, the refills (both modes), the surplus routing and `wopts.bondTarget` all read
  the capped target. Because the trim already runs on the target, a capped year moves the excess bonds to stocks in the same account
  (a relabel, no tax), in the years the trim runs today (every standard year; the bucket mode's untriggered years, every year while
  gliding).
- The **build** is not capped (decision 5): the ramp buys toward the (net) ladder target, the held and day-one placements place it,
  and the first maintained year trims to the cap. Measured: capping the day-one purchase as well moved nothing material (below).
- The cap applies whether sizing is gross or net (it is independent: a household with no benefits gains only from the cap).
- The bridge is outside it (its own target and the cap's figure never include it).

### Working years

The targets are computed before retirement too (the bucket mode's working-year surplus routing and refill read `bondTarget`, the
standard mode's maintained rules start after the build window). The window there reads the benefits of the next N years, which are
normally 0, so it is gross, as today; the cap reads `P(t)` from the first maintained year on only (`year > ladder.rotationEndYear`),
so the build window is never capped.

### What it does not touch (decision 4)

- **The glide (Step 2):** multiplies the net target, as it multiplies today's; the schedule is unchanged.
- **The trigger (Step 3):** says when the reserve is spent and refilled; sizing says how much. Unchanged.
- **Held, Build, the day-one purchase, the bonds owned now (Step 4):** they read the ladder target, so under net sizing they place
  or buy the net ladder. The owned sliders' cap (N1) and the readout's unit `reserveYearToday` (`ladderTarget / defl / N`) become an
  average net year. H11 unchanged.
- **The refill's yearly limit** (`refillCap` / `maxMove`: one year of gross spending): unchanged (author's call: it only limits how
  fast a shortfall is bought back).
- **The cliff plan:** `bridgeNeed` (the conversion bridge check) reads the bridge's gross spending, unchanged. The plan is computed on
  the standard run, which now reads the settings, so a plan made with them set differs; the fingerprints cover it.
- **The MAGI iteration:** `G` depends only on the year and the inputs (not on the pass), and the targets are per-pass consts as today.
  No `scalarSnapshot` entry, no estimate site. The window's benefits are computed once per year at the year top into a module
  scratch array (registered in `engine-purity.json`), so the passes add a loop of at most 16 subtractions.

### What the user sees

- **Two fields** under "Retirement bonds (years of expenses)", before the glide:
  - "Size the bonds on" — a two-button choice like "Bond reserve start": "Your full expenses" (`'gross'`) / "Expenses less Social Security and pensions" (`'net'`).
    `<small>`: "Net: years of what your savings pay". Tip: what counts (Social Security and pensions as the plan pays them,
    survivor benefits after a death), what does not (wages, the income list, RMDs), and the window ("each of the reserve's years less
    that year's benefits, so before your benefits start it holds full years"). The bridge is not affected.
  - "Cap the bonds at (% of savings)" — number 0-50, step 5. `<small>`: "0: no cap". Tip: the reserve never grows past this share of
    your investable savings at the start of the year; the excess moves to stocks in the same account, with no tax; the bridge is
    separate.
  The final copy is the builder's, within these facts.
- **The readout** ("N years of projected costs funded", `bondLadderSub`): under net, "years of projected net costs" (the unit is the
  net ladder's average year). When the net ladder is 0 (benefits cover the spending in every reserve year): "Your Social Security and
  pensions cover your spending in these years: no reserve is bought."
- The `bondYears` tip's "sized in years of expenses" gains "(or, with the setting below, of what your savings pay)". README's bond
  reserve lines and the printed report's key assumptions (a row "Bonds sized on: net of benefits" / "Bond cap: X%" when set).
- US badge: the next free number (V241 if nothing lands first).

### The inputs

- `bondSizing`: `'gross' | 'net'`, default `'gross'`; `normalizeState` maps anything but `'net'` to `'gross'` (a `FIELDS` choice:
  `values` / `fallback`, as `bondStart`).
- `bondCapPct`: whole percent 0-50, default 0; `normalizeState` rounds and clamps, a non-number reads 0; `FIELDS`
  `{ key: 'bondCapPct', type: 'number', min: 0, max: 50 }`. A getter `getBondCapPct(inputs)` in `year-factors.js` (shared, as
  `getBondDrawdownPct`; Canada inputs have no key, so it reads 0).
- **Fingerprints** (`plan-fingerprint.js`): each key only away from its default and only with a retirement reserve (`bondYears > 0`),
  in both the end-value and the history fingerprint (the standard run reads them), appended after `bondDrawdownPct`, so no saved plan
  goes stale.
- `monteCarloSeed`: both left out by name (the same paths then run, so a difference is the setting's alone).
- Not estimates, not in the wizard, not in the guidance moves, not searched (decision 9). MCP offers both (`FIELDS`).

## The measurement

### How (scratch, 2026-12-13)

A patched copy of `src/` (the scan's `loadEngine({ patches })`, `src/` untouched; the script `tests/_scratch_net_scan.mjs`, kept in the
session notes, not committed) with the window, "this year's net × N", the cap, and the cap on the day-one purchase behind scratch
input keys. The plain view (each household's automatic plan on every start year, no search) as in Steps 2-4. The gross, uncapped key
reproduces Step 3's recorded figures exactly at every key (for example `2g0` 2,960 / 880 / $498.3M, `5g0` X 10 2,980 / 638 / $447.8M).

**The sets:**
- **The 48 draw households** (`tests/unit/helpers/draw-households.mjs`): the 24 singles have no Social Security, so net sizing is
  exactly gross for them (a check that held: identical figures); the 24 couples retire at 62 with Social Security at 67, so the
  window starts netting at 63 and holds net years only from 67.
- **The 48 income households** (scratch, the same grid): Social Security from retirement, so net sizing applies from day one. The
  single retires at 67 with $2,000 a month from 67, spending $60,000; the couple retires at 65 with $2,200 (A, from 65) and $1,400
  (B, from 67) a month, spending $90,000; otherwise the draw template. Calibrated (bisection on the scale, rounded to $1,000) so the
  **net** draw in the first year all Social Security is paid is 3.5, 4, 4.5 or 5%; their gross year-0 draws are 4.6-7.2%. The
  balances are in the session notes (`income_cal.json`); Task 6 commits them as a helper.

Keys are `<bondYears>g<glide>t<X>` with the sizing and the cap: `gross` / `win` (the window) / `year` (this year's × N), `c<cap %>`.
Figures: histories lasting / failed years / sum of the medians (real, after tax); in brackets households better / worse than the same
key gross and uncapped (lasting first, then failed years).

### The draw set, `'end'` timing (the record comparable with Steps 1-4)

| Key | Gross (Step 3) | Net (window) | Net (this year's × N) | Gross, cap 20 | Gross, cap 25 | Net, cap 20 | Net, cap 25 |
|---|---|---|---|---|---|---|---|
| `2g0t0` | 2,960 / 880 / $498.3M | 2,961 / 869 / $505.5M (5/2) | 2,961 / 867 / $505.2M (8/5) | 2,972 / 741 (28/0) | 2,970 / 776 (27/0) | 2,971 / 755 (27/0) | 2,969 / 792 (25/0) |
| `2g5t0` | 2,993 / 622 / $522.3M | 2,993 / 624 / $522.4M (0/2) | 2,993 / 623 (1/2) | 2,993 / 617 (3/0) | 2,993 / 622 (0/0) | 2,993 / 619 (3/1) | 2,993 / 623 (0/1) |
| `5g0t0` | 2,905 / 1,396 / $420.8M | 2,915 / 1,294 / $443.5M (9/0) | 2,915 / 1,284 (19/2) | 2,987 / 602 / $431.1M (29/0) | 2,984 / 635 (29/0) | 2,987 / 603 / $448.7M (29/0) | 2,983 / 640 / $444.5M (29/0) |
| `5g5t0` | 3,001 / 482 / $490.3M | 3,000 / 486 / $491.5M (0/1) | 3,002 / 486 (1/4) | 3,004 / 448 (12/4) | 3,008 / 448 (10/0) | 3,004 / 448 (12/4) | 3,007 / 454 (10/1) |
| `2g0t10` | 2,998 / 592 / $512.2M | 2,999 / 587 / $515.6M (2/1) | 3,000 / 583 (5/1) | 3,001 / 558 (14/0) | 3,001 / 559 (14/0) | 3,001 / 558 (14/0) | 3,001 / 559 (14/0) |
| `2g5t10` | 3,002 / 530 / $525.0M | 3,002 / 531 / $525.1M (0/1) | 3,002 / 531 (0/1) | 3,003 / 527 (3/0) | 3,002 / 530 (0/0) | 3,003 / 527 (3/0) | 3,002 / 531 (0/1) |
| `5g0t10` | 2,980 / 638 / $447.8M | 2,984 / 624 / $464.9M (4/0) | 2,985 / 608 (13/3) | 2,995 / 595 (13/9) | 3,000 / 561 (15/5) | 2,995 / 595 / $467.5M (13/9) | 3,000 / 562 / $465.2M (15/5) |
| `5g5t10` | 3,012 / 426 / $494.9M | 3,012 / 426 / $495.7M (0/0) | 3,012 / 423 (4/4) | 3,018 / 381 (10/2) | 3,017 / 380 (10/0) | 3,018 / 381 (10/2) | 3,017 / 380 / $495.9M (10/0) |

The couples alone, failed years gross → net (window): `2g0t0` 104 → 93, `5g0t0` 206 → 104, `5g0t10` 42 → 28, `5g5t0` 0 → 4. The
medians rise under net (window) in 12-24 households per key and fall in at most 7 (mostly at glide 5).

### The income set, `'end'` timing

| Key | Gross | Net (window) | Net (this year's × N) | Gross, cap 20 | Gross, cap 25 | Net, cap 20 | Net, cap 25 |
|---|---|---|---|---|---|---|---|
| `2g0t0` | 2,981 / 1,595 / $328.9M | 3,014 / 1,417 / $341.8M (35/9) | 3,012 / 1,423 (34/9) | 3,035 / 1,209 (43/0) | 3,017 / 1,288 (43/0) | 3,031 / 1,247 (36/6) | 3,024 / 1,298 (36/7) |
| `2g5t0` | 3,056 / 1,044 / $353.8M | 3,053 / 1,056 / $357.7M (16/20) | 3,053 / 1,060 (16/20) | 3,056 / 1,030 (13/1) | 3,056 / 1,038 (6/0) | 3,053 / 1,053 (17/20) | 3,053 / 1,056 (16/20) |
| `5g0t0` | 2,784 / 3,178 / $248.8M | 2,910 / 2,185 / $289.3M (42/2) | 2,908 / 2,207 (42/0) | 3,038 / 1,125 / $279.4M (44/0) | 3,024 / 1,184 (44/0) | 3,049 / 1,060 / $295.5M (44/0) | 3,038 / 1,116 / $290.9M (44/0) |
| `5g5t0` | 3,065 / 931 / $317.9M | 3,066 / 881 / $331.8M (17/14) | 3,067 / 882 (17/13) | 3,074 / 795 (20/12) | 3,076 / 779 (21/7) | 3,079 / 776 (23/9) | 3,076 / 791 (22/10) |
| `2g0t10` | 3,054 / 979 / $340.3M | 3,060 / 931 / $348.3M (27/9) | 3,061 / 930 (27/10) | 3,071 / 887 (26/0) | 3,069 / 899 (25/0) | 3,071 / 870 (31/5) | 3,069 / 888 (30/5) |
| `2g5t10` | 3,078 / 801 / $356.0M | 3,079 / 829 / $359.5M (17/16) | 3,078 / 829 (16/17) | 3,079 / 782 (13/0) | 3,078 / 797 (4/0) | 3,079 / 825 (17/15) | 3,079 / 829 (17/16) |
| `5g0t10` | 2,987 / 1,409 / $267.6M | 3,037 / 1,027 / $301.7M (31/6) | 3,039 / 1,021 (31/5) | 3,042 / 1,212 (22/14) | 3,043 / 1,155 (24/13) | 3,067 / 945 / $303.8M (28/6) | 3,067 / 902 / $301.8M (31/6) |
| `5g5t10` | 3,084 / 737 / $320.0M | 3,092 / 671 / $334.3M (20/7) | 3,090 / 670 (19/6) | 3,097 / 626 (21/8) | 3,096 / 606 (22/5) | 3,103 / 581 / $336.1M (23/6) | 3,103 / 581 / $334.9M (24/5) |

Under net sizing the medians rise in 45-48 of the 48 at every key (the standard projection's summed real end value too: `5g0t0`
$59.1M → $70.5M).

### The cap's level (`'end'`, failed years; net window unless marked)

| Set, key | cap 0 | 15 | 20 | 25 | 30 |
|---|---|---|---|---|---|
| Draw `2g0t0` | 869 | 692 | 755 | 792 | 817 |
| Draw `5g0t0` | 1,294 | 570 | 603 | 640 | 706 |
| Draw `5g5t0` | 486 | 460 | 448 | 454 | 462 |
| Draw `2g0t10` | 587 | 550 | 558 | 559 | 568 |
| Draw `5g0t10` | 624 | 632 | 595 | 562 | 546 |
| Draw `5g5t10` | 426 | 388 | 381 | 380 | 391 |
| Income `2g0t0` | 1,417 | 1,176 | 1,247 | 1,298 | 1,332 |
| Income `5g0t0` | 2,185 | 1,021 | 1,060 | 1,116 | 1,217 |
| Income `5g5t0` | 881 | 802 | 776 | 791 | 823 |
| Income `2g0t10` | 931 | 856 | 870 | 888 | 900 |
| Income `5g0t10` | 1,027 | 982 | 945 | 902 | 873 |
| Income `5g5t10` | 671 | 607 | 581 | 581 | 602 |

Capping the day-one purchase too (retire-now plans, cap 25, net): `5g0t0` 640 → 644 (draw), 1,116 → 1,125 (income); `5g5t10` 380 →
381, 581 → 585; the other keys equal. So the build stays uncapped (decision 5).

### `'mid'` timing and Monte Carlo

The US default timing (set by the scan on every household; the balances as calibrated), with Monte Carlo (500 paths, seed 1000 +
household index, the same paths for every key: the seed leaves the settings out). Lasting / failed years / Monte Carlo mean success of
the 48. The gross, uncapped column equals Step 3's recorded `'mid'` figures (for example `2g0t0` 2,923 / 1,282 / 91.17%, `5g0t10`
2,956 / 826 / 93.22%).

| Set, key | Gross (Step 3) | Net | Gross, cap 25 | Net, cap 20 | Net, cap 25 |
|---|---|---|---|---|---|
| draw `2g0t0` | 2,923 / 1,282 / 91.17% | 2,925 / 1,266 / 91.24% | 2,931 / 1,184 / 91.45% | 2,935 / 1,139 / 91.50% | 2,930 / 1,192 / 91.38% |
| draw `2g5t0` | 2,963 / 917 / 92.04% | 2,963 / 918 / 92.05% | 2,963 / 917 / 92.05% | 2,963 / 915 / 92.06% | 2,963 / 918 / 92.05% |
| draw `5g0t0` | 2,835 / 1,942 / 90.43% | 2,851 / 1,821 / 90.66% | 2,927 / 1,116 / 92.29% | 2,937 / 1,035 / 92.45% | 2,927 / 1,116 / 92.18% |
| draw `5g5t0` | 2,965 / 797 / 92.40% | 2,966 / 794 / 92.40% | 2,971 / 727 / 92.45% | 2,975 / 711 / 92.41% | 2,971 / 728 / 92.42% |
| draw `2g0t10` | 2,967 / 788 / 92.59% | 2,967 / 774 / 92.60% | 2,970 / 752 / 92.66% | 2,975 / 738 / 92.68% | 2,971 / 751 / 92.65% |
| draw `2g5t10` | 2,978 / 719 / 92.50% | 2,978 / 719 / 92.50% | 2,978 / 719 / 92.50% | 2,978 / 718 / 92.50% | 2,978 / 719 / 92.50% |
| draw `5g0t10` | 2,956 / 826 / 93.22% | 2,957 / 814 / 93.11% | 2,974 / 747 / 93.59% | 2,969 / 776 / 93.50% | 2,974 / 748 / 93.46% |
| draw `5g5t10` | 2,988 / 589 / 92.83% | 2,988 / 587 / 92.80% | 2,995 / 532 / 92.89% | 2,998 / 521 / 92.90% | 2,995 / 532 / 92.86% |
| income `2g0t0` | 2,901 / 2,326 / 86.21% | 2,932 / 2,107 / 86.71% | 2,932 / 2,026 / 86.90% | 2,945 / 1,923 / 86.95% | 2,940 / 1,980 / 86.85% |
| income `2g5t0` | 3,002 / 1,517 / 87.87% | 2,998 / 1,521 / 87.87% | 3,002 / 1,511 / 87.87% | 2,998 / 1,517 / 87.88% | 2,998 / 1,521 / 87.88% |
| income `5g0t0` | 2,678 / 4,197 / 83.39% | 2,805 / 3,049 / 85.10% | 2,935 / 1,938 / 87.90% | 2,952 / 1,786 / 87.93% | 2,940 / 1,881 / 87.64% |
| income `5g5t0` | 2,990 / 1,498 / 88.14% | 2,996 / 1,427 / 88.15% | 3,015 / 1,277 / 88.38% | 3,010 / 1,278 / 88.28% | 3,006 / 1,309 / 88.30% |
| income `2g0t10` | 3,015 / 1,246 / 88.82% | 3,020 / 1,228 / 88.63% | 3,031 / 1,164 / 88.95% | 3,027 / 1,167 / 88.82% | 3,026 / 1,179 / 88.74% |
| income `2g5t10` | 3,032 / 1,124 / 88.66% | 3,023 / 1,168 / 88.52% | 3,032 / 1,119 / 88.66% | 3,023 / 1,164 / 88.53% | 3,023 / 1,168 / 88.52% |
| income `5g0t10` | 2,949 / 1,696 / 88.19% | 2,991 / 1,323 / 88.93% | 2,997 / 1,480 / 89.65% | 3,025 / 1,220 / 89.58% | 3,027 / 1,191 / 89.55% |
| income `5g5t10` | 3,040 / 1,040 / 88.93% | 3,043 / 972 / 88.91% | 3,056 / 884 / 89.15% | 3,055 / 859 / 89.07% | 3,052 / 865 / 89.01% |

Per household (better / worse than gross, uncapped; lasting, then failed years), income set at X 10: net `2g0` 23 / 14, `2g5` 9 / 23,
`5g0` 30 / 8, `5g5` 20 / 11; gross with cap 25: 28 / 0, 5 / 0, 25 / 10, 23 / 6; net with cap 25: 29 / 10, 9 / 23, 32 / 5, 23 / 9.

### Net sizing is mostly a smaller reserve: the sizes compared (income set, X 10, glide 5 unless marked; failed years)

Net sizing at the same N holds fewer dollars (for these households about 60% of the gross reserve). So the fair comparison is at a
similar dollar size:

| N | Gross `'mid'` | Net `'mid'` | Gross, cap 25 `'mid'` | Net, cap 25 `'mid'` | Gross `'end'` | Net `'end'` |
|---|---|---|---|---|---|---|
| 1 | 1,253 | 1,282 (6 / 19) | 1,253 | 1,282 | 904 | 937 (3 / 19) |
| 2 | 1,124 | 1,168 (9 / 23) | 1,119 | 1,168 | 801 | 829 (17 / 16) |
| 3 | 1,029 | 1,051 (17 / 18) | 977 | 1,040 | 744 | 737 (18 / 12) |
| 4 | 1,042 | 1,025 (20 / 12) | 910 | 968 | 750 | 719 (20 / 10) |
| 5 | 1,040 | 972 (20 / 11) | 884 | 865 | 737 | 671 (20 / 7) |
| 3, lifelong | 1,283 | 1,191 (26 / 12) | 1,151 | 1,107 | 988 | 936 (23 / 12) |

- With a glide, failed years fall as the reserve grows to about 3 gross years and then flatten. Net at 5 years (about 3 gross years
  of dollars) has fewer failed years than gross at 3 or 4 (972 against 1,029 and 1,042 at `'mid'`; 671 against 744 and 750 at
  `'end'`). Net at 2 years (about 1.2 gross years) sits between gross 1 and 2. So at a similar dollar size net is level or better;
  at the same N it is smaller, which costs at small N and helps at large N.
- With the cap the picture changes: gross with cap 25 beats net with cap 25 at 3-4 years (977 / 910 against 1,040 / 968), and net
  wins only at 5 years. The cap and net sizing both trim the reserve in the same households (the large gross reserves), so they
  overlap.


### Reading

- **The cap is the clear gain.** At 25% it never raises failed years in total, at any key, in either set, at either timing, and
  raises Monte Carlo success at every key but three where it is flat (2 years with a glide). Its gain is largest for the lifelong reserve (`5g0`, `'mid'`: 1,942 →
  1,116 failed years on the draw set, 4,197 → 1,938 on the income set; Monte Carlo +1.9 and +4.5 points) and still clear with the
  trigger (income `5g0t10` 1,696 → 1,480, Monte Carlo 88.19% → 89.65%). With a glide it adds nothing at 2 years and 9-15% at 5. It is not just a smaller reserve:
  5 years lifelong with a 20% cap (draw, `'end'`: 602) beats 2 years lifelong with none (880). It binds in the paths where the portfolio
  has fallen, so it moves bonds back to stocks exactly when the gross target would have kept selling stocks to hold them.
- **The cap's level is flat between 15 and 30%,** and the best level depends on the trigger: without it the lowest cap wins (15%),
  with it 25-30% is best for the lifelong reserve and 15-25% are level with a glide. 25% is the robust choice alongside the trigger
  (which Step 6 is expected to default), and 20% is within a few percent everywhere.
- **Net sizing works as designed but its gain is mostly the size.** On the draw set it changes only the couples (the singles are a
  fixed point), and helps the lifelong reserve (couples' `5g0` failed years halve). On the income set it helps every lifelong reserve
  (`5g0t10` 1,696 → 1,323; Monte Carlo 88.19% → 88.93%) and the 5-year glide (1,040 → 972), and costs at 1-2 years with a glide
  (`2g5t10` 1,124 → 1,168; 23 households worse). The size table shows why: at the same N it holds about 60% of the dollars.
- **Net and the cap overlap.** With a cap of 25, net adds history gains only at 5 years (income `5g5t10` 884 → 865, `5g0t10` 1,480 →
  1,191) and costs at 2-4 years with a glide, and Monte Carlo prefers gross with the cap at most keys (income `2g0t10` 88.95% against
  88.74%, `5g0t10` 89.65% against 89.55%). So the measurement does not show that net sizing beats gross once a cap is in place; it
  shows that the size, in whichever unit, is what Step 6 must choose.
- **Why build net sizing anyway (decision 1's recommendation).** It is what "N years of bonds" should mean to a user: the years the
  savings must pay. Under gross sizing two households with the same savings and spending but different Social Security get the same
  reserve, and Step 6's search and default (in years) would treat a household whose benefits pay 60% of its spending as needing as
  many bonds as one with none. Step 6 measures the default size in net years against gross years with the cap, and chooses; with both
  settings built and measured that is a default change, not a new build.
- **The window against "this year's net × N".** Within noise of each other everywhere (draw `5g0t0` 1,294 against 1,284; income
  `5g0t10` 1,027 against 1,021; `5g5t10` 671 against 670). The window is chosen on principle (decision 2).
- **Capping the build does not matter** (above): decision 5 keeps the build uncapped.
- **The standard projection moves** under both settings (the reserve is smaller, so the end value rises: income `5g0t0` $59.1M →
  $70.5M net, $66.8M with the cap alone), which is why both are opt-in until Step 6 (decision 4).
- **What it cannot show.** The same caveats as Step 3: about 64 overlapping start years hold a few independent bad eras; the income
  set is one shape of benefits (from retirement, or two years after it); pensions, a benefit cut and survivor years are tested by the
  rules (AC6), not measured. Other countries' history and the stress grid were not run for this step (the trigger's spec ran them);
  Step 6 runs them on its candidate defaults.


## Acceptance criteria (measured on the build)

The scan gains `--sizing gross,net` and `--cap 0,25` (keys gain `-net` / `-c<X>`; the trigger axis composes), `--set income` (the
committed income helper), and with `--std-mc` the standard end value and Monte Carlo per key. Base `main` (Step 3 as built), head the
branch; then `--compare`.

- **AC1, nothing moves when off.** With `bondSizing` `'gross'` and `bondCapPct` 0: `golden.js`, `tests/snapshots/us.json`, every
  engine-figure Vitest suite (none edited), Canada's snapshot and suites, and the scan's plain figures (both sets, both timings, every
  key, Monte Carlo included) identical to the base. The planned baselines move: `legacy_state.json` (every US hash: two new keys)
  and `ui_us.json` (two fields, the MCP schema), with the owner's OK.
- **AC2, the singles are a fixed point.** Net sizing with no benefit in the window equals gross: the draw set's 24 singles at every key
  under `'net'` (cap 0) equal `'gross'` to the bit (rows `toStrictEqual` in Vitest on one of them; the scan's figures for all 24).
- **AC3, the governing check: the scratch reproduced.** The build's plain figures, at the owner's choice of window and cap, equal the
  scratch tables above for every household (both sets, `'end'` and `'mid'`, X 0 and 10, keys `2g0`, `2g5`, `5g0`, `5g5`), and the
  Monte Carlo figures equal the scratch's. A difference is explained in the PR.
- **AC4, the floor if AC3 misses** (against Step 3 as built, X 10, `'mid'`, net with the chosen cap): on the income set failed years
  lower by at least the material margin (O3) at `5g0` and `5g5` and histories lasting not lower at every key; on the draw set no key's
  failed years higher by more than the margin.
- **AC5, end value.** The sum of the history medians and the standard end value at the chosen settings at least Step 3's at every key
  of the income set; Monte Carlo (`'mid'`, 500 paths, seed 1000 + household index) mean success not lower at `5g0` and `5g5`; the
  rest reported.
- **AC6, the rules, exactly** (Vitest, hand-computed): the window on a hand-built household (a couple with Social Security starting
  inside the window, a fractional N, a pension, a benefit cut in a later year, a modeled death inside the window: the survivor's
  benefit and the late partner's pension gone); the build's tranches; the floor at 0 (benefits above spending: target 0, nothing
  bought, the readout's sentence); the cap at a hand-computed portfolio (binding and not), its trim a relabel in the same account,
  the bridge outside it, the build not capped, the cap off before the first maintained year; the glide × the net target; the bucket
  and standard modes; a stub year.
- **AC7, the bridge and the early set (reported):** the 24 brokerage-heavy early retirees at bridge 0, 3, 5 under net and the cap:
  the bridge's figures equal gross (its target is untouched); the reserve's change reported.

If AC3 and AC4 both fail, the builder stops and reports to the owner with the figures; nothing is tuned to pass.

## Owner decisions (numbered; recommendations in bold)

| # | Question | Recommendation |
|---|---|---|
| 1 | Build net sizing at all, given that its measured gain is mostly a size change and overlaps the cap? | **Yes, as an opt-in setting.** It makes "years" mean the years the savings pay, so Step 6's size and search compare households fairly; it helps every lifelong reserve and the 5-year glide, and at a similar dollar size it is level or better. Alternative: build only the cap now, and leave net sizing to Step 6 if its measurement asks for it. |
| 2 | What counts as guaranteed income? | **Social Security and pensions, as the engine pays them** (spousal, survivor after a modeled death, the benefit cut; a pension from its start age, gone with its partner). Not wages, self-employment, the income-stream list (a "guaranteed" flag per stream is a later option), RMDs or inherited draws. |
| 3 | From which year: a forward window (each of the reserve's N years net of that year's benefits), or this year's net draw × N? | **The window.** Before benefits start it holds full years and moves smoothly to net years; it is the build ladder's own shape. Measured within noise of "this year's × N". |
| 4 | A new setting, or a change of behaviour for every plan? And do saved plans move? | **Two new settings, both off** (`bondSizing` 'gross', `bondCapPct` 0), as Steps 2 and 3; Step 6 sets the defaults with the others. **Nothing moves**; a save without the keys reads them off; both fingerprints add a key only away from its default (and only with a reserve). |
| 5 | The cap: what level, relative to what, and on what? | **A share of the investable portfolio at the start of the year** (every account's stocks, bonds and cash, the bridge's bonds and the open inherited accounts; not the home), on the **maintained target only** (the build uncapped: capping the day-one purchase measured no change), applied after the glide. The field takes 0-50 in steps of 5 (0 = off); **25%** is the level the measurement supports with the trigger (20% is close; 15% is best without the trigger). The level itself is Step 6's default to set. |
| 6 | The bridge: net it, or cap it with the reserve? | **Neither.** It covers the years before 59 and a half, before Social Security can start; its own target and fill rules stay as built (H13). |
| 7 | With the glide (Step 2), the trigger (Step 3), held / day-one / owned bonds (Step 4)? | **Compose without change:** the glide multiplies the net target and the cap applies after it; the trigger still decides when bonds are spent and refilled; held, the day-one purchase and the owned sliders take the net ladder (their unit, `reserveYearToday`, becomes an average net year); H11 unchanged. The refill's one-year limit stays gross. |
| 8 | The readout and the copy under net sizing. | **The readout counts net years**, and says when benefits cover the reserve years so nothing is bought. The two fields sit under "Retirement bonds"; `bondYears`' own label stays "years of expenses" with a clause for net. |
| 9 | Search either setting now? | **No.** The bond search is off until Step 6, which decides between defaults and searched values for the size, the sizing, the cap and the trigger together. |
| 10 | Baselines. | **The owner's OK asked for with the go:** `legacy_state.json` (every US hash: two new keys) and `ui_us.json` (two fields, the MCP schema). `us.json` and golden must not move. The income households become a committed helper (Task 5) so Step 6 can measure on them. |


## What's left to the builder

- The exact copy of the two fields, their tips, the readout sentence and the report rows, within the facts above.
- The scan's output format for the new axes.
- US badge: the next free number when built (V241 if nothing lands first).
