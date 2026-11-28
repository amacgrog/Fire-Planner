# Withdrawal timing: when money leaves (and enters) the account (design)

Status: design for owner review, 2026-11-28. Plan: `docs/superpowers/plans/2026-11-28-withdrawal-timing.md`. Nothing is built from this
until the owner approves both. Starts from an uncommitted prototype (`withdrawalTiming` 'end' | 'mid').

## Why

`growBalances` (`src/us/core/projection/balances.js`) grows every account for the whole year, and the year's withdrawals come out
after it. The planner behaves as if every withdrawal leaves on December 31. Real spending is spread through the year (Boldin runs a
monthly engine, `(1+r)^(1/12)-1` a month, RMDs in December), so each dollar withdrawn misses about half a year of growth. The planner
is optimistic, more so at higher withdrawal rates (toy 40-year real model at 5.4%: ending balance 2.6% lower at a 3% rate, 5.0% at
4%, 11.7% at 5%, monthly vs end of year). A comparison against a Boldin test plan showed the same direction.

## The setting

`withdrawalTiming`, three values, one fraction `f` of a year of growth that a dollar misses (withdrawal) or earns (deposit):

| value | label | f | meaning |
|---|---|---|---|
| `end` | End of year | 0 | today's behavior |
| `mid` | Through the year | 0.5 | spread evenly; about what a monthly engine gives |
| `start` | Start of year | 1 | a January lump; conservative |

- A withdrawal W from an account growing at r leaves the account `W * r * f` lower at year end than `end` timing.
- A contribution C (own and employer match) ends `C * r * f` higher than today (today it is added after growth, no growth in its own
  year, i.e. f = 0). One convention for accumulation and retirement.
- The same `f` for both; one code path.

## Income

Income needs no separate haircut. The engine nets income against spending per year: what reaches an account is a deposit (the
surplus, contributions) and what leaves is the net draw `wd.*Withdrawn`. Income that arrives monthly and funds monthly spending is
already netted away before any account is touched, so only the net draw earns or misses growth. Earned income in accumulation years
reaches the accounts as contributions and surplus deposits, both covered by `f`. Not modelled: income and spending that are lumpy
inside the year (a bonus in March, a tuition bill in September); the annual netting ignores their order. One-time income lumps are
cash events with no known date and get no timing treatment.

## Decisions

1. **Default stays `end`; ship opt-in** (my recommendation on open question (a)). Changing the default moves every existing result,
   every snapshot baseline, the golden tests and every user's saved-plan figures in one commit with a feature. Ship opt-in, collect the
   Boldin comparison, then flip the default in its own PR (one-line default change plus an intended `snapshot:update`). `mid` is the
   better model, so its label says "(recommended)".
2. **Control**: advanced assumptions, a three-button choice like `bondStart`: "When money leaves the account": *Through the year
   (recommended)* / *Start of year* / *End of year (today)*, with an info bubble. `choice` field, `manual: true`, `mcp: true`,
   normalized with `values` / `fallback: 'end'`.
3. **Fingerprint and Monte Carlo seed**: key left out of the seed (same market paths, so the difference is the timing's alone) and
   counted in the stored-plan fingerprint only away from `end`, as `bondStart` and its siblings (done in the prototype).
4. **US first; Canada a recorded follow-up.** The Canada year loop is separate with its own `growBalances`, with RRSP / TFSA / FHSA
   accounts and different withdrawal records, so the haircut cannot be shared as code. Shared: the `f` lookup
   (`withdrawalTimingFraction`, `src/shared/core/projection/`), so Canada's PR reuses it. A roadmap line records the follow-up.

## Engine placement

The haircut is applied once per year, **after the MAGI iteration has converged** and the year's withdrawals are final (the
prototype's spot, just before `bal.mortgage = Math.max(0, bal.mortgage)`). It is not income, tax or MAGI and never feeds back into the
convergence, the estimates or the snapshot. A test checks the passes' estimates are identical across the three values in a year-0
plan. Contributions are added where they are today (`bal.traditional += traditionalContrib + employerMatch`, `bal.roth += rothContrib`),
now `* (1 + stockReturn * f)`.

Handled gaps:

- **RMDs and 72(t) SEPP**: excluded (taken late in the year; `wd.traditionalWithdrawn` starts at the `rmd`, subtracted as in the prototype).
- **Roth conversions**: a one-time move (`traditionalGross` carries it, not `traditionalWithdrawn`): no haircut. A stated approximation.
- **Bond-reserve buckets** (`bondTraditional`, `bondTaxable`, `bondRoth`, `bridgeBonds`): `wd.*Withdrawn` folds bucket draws into their
  parent status, so the loss is priced at the pool's blended rate, `(stock * stockReturn + bond * bondReturn) / (stock + bond)` of the
  post-growth balances, and taken from the two buckets pro rata to their balances. Exact when a pool is all stock or all bonds, a
  pro-rata approximation otherwise (reserve draws cluster in down years). Bridge bonds: the plan task checks whether the draw code
  reports them separately.
- **Floor at zero** for every account; taxable basis clamped to the balance (`min(taxable, basis)`).
- **Negative returns**: a down year makes the haircut negative (withdrawn money avoided part of the loss). **Intended**: a monthly
  withdrawal does sell before later declines. Documented in engine.md. Historical and Monte Carlo runs use the same code with each
  year's drawn return.
- **First, last, survivor and death years**: same code, no special case. The death year counts as a full year (a small simplification).
- **Lump one-time expenses** are inside `wd` and get the same haircut as spending. Home-equity draws and inheritances are not account
  growth: no haircut.
- **Surplus deposits** (accumulation years: reinvested surplus to taxable / cash / bond reserve): same `f`, for the same reason
  contributions mirror. Flagged for the owner (question 3 of my message).
- **Cliff plan, rows, chart**: the plan's lookahead runs `runProjection`, so it prices the timing like any run. The haircut is not in
  `flow`, so the cash-flow chart's per-year reconciliation gets a `timingLoss` row field (0 at `end`). `window.fireProjectionRows` end
  balances include the haircut.

## Goals / non-goals / anti-goals

- Goals: one honest timing convention for accumulation and retirement; baseline-exact at the default; a validated approximation of a monthly engine.
- Non-goals: a monthly engine; tuning to match Boldin (the late-year residual is not explained and is reported, not fit); Canada in
  this PR; changing the default in this PR.
- Anti-goals: any existing number moves at `end`; the setting leaking into taxes or MAGI.

## Validation

- Vitest: the haircut at `end` / `mid` / `start` (hand-computed, exact), contributions mirroring, `end` leaves every existing number
  unchanged, fingerprint and seed stability, the bucket pro-rata case, a negative return, the depleted floor, RMD and conversion excluded.
- Reference model test: a monthly engine inside the test; the closed form `r / (12 i)`, `i = (1+r)^(1/12)-1`, against `1 + r/2`
  (5.4%: 1.0253 vs 1.027); the tolerance is stated in the test.
- Playwright `test_withdrawal_timing.js`: switching the control changes `fireProjectionRows`, `end` equals the default, 390x844 no overflow.
- `npm test`, the root UI scripts, goldens at `end`; Monte Carlo and historical smoke runs at `mid`.
- Boldin comparison (fixture `tests/fixtures/boldin-compare-us.json`, round test numbers): `end`, `mid`, `start` side by side in the PR.

## Approaches considered

1. **Post-convergence haircut plus a contribution factor** (chosen): the smallest engine change, outside the MAGI snapshot, one code
   path for three values, one comparison per year at `end`.
2. Grow each account on `(opening - f * withdrawal)`: needs the final draw before growth, but the draw depends on the grown balance
   (the MAGI iteration prices `grownPool`); invasive and breaks the convergence structure. Rejected.
3. A true monthly engine: faithful but a rewrite of the year loop and tax timing. Rejected for this feature.
