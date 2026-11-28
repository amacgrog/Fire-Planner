# Withdrawal timing: implementation plan

Spec: `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md`. US planner. One branch
(`claude/withdrawal-timing-chat-8d3866`, from main 62730312 plus the spec commits), one commit per task, PR at the end (not merged).
Vitest tasks are test-first. Review subagents run on model opus. Owner decisions (2026-11-28): default `end`, opt-in; a three-button
control that must sit inside the form at 1280 and 390 px; surplus deposits get the same credit as contributions; the four design
points as the spec's review recommends.

Line numbers below are against `src/us/core/projection/run-projection.js` at 62730312 plus the prototype.

## The arithmetic (one function, one place)

`f = withdrawalTimingFraction(inputs.withdrawalTiming)`: `end` 0, `mid` 0.5, `start` 1, anything else 0. Computed once per run
(`const timingF`, beside `hysa` at line 226). At `f === 0` nothing below runs (one comparison a year; every existing number is the
same double).

After the year has converged (the prototype's spot, line ~2989, after the IRMAA history and before `bal.mortgage = Math.max(...)`),
`if (timingF !== 0) timingGrowth = applyWithdrawalTiming(bal, ...)`, a new export of `src/us/core/projection/balances.js`, pure on
`bal`, allocating nothing, returning the signed change it made (credits minus losses). It reads the kept pass's realized values,
which are the values every other post-convergence reader (the row) already reads.

Withdrawals (each a loss of `d * rate * f`, taken from the pool's stock and bond buckets pro rata to their balances at that point,
rate the pool's blended rate on those balances `(S * stockReturn + B * bondReturn) / (S + B)`; a pool with `S + B === 0` takes
nothing):

| pool | drawn `d` | buckets |
|---|---|---|
| traditional | `wd.traditionalWithdrawn - rmd - wd.inheritedGrossA - wd.inheritedGrossB`, floored at 0 (`rmd` includes 72(t) SEPP; the inherited last-resort draws come out of the inherited ledger, not the pool) | `traditional`, `bondTraditional` |
| taxable | `wd.taxableWithdrawn` | `taxable`, `bondTaxable` (the bridge counter `bridgeBonds` scaled by the same factor as `bondTaxable`, so it never exceeds it) |
| Roth | `wd.rothWithdrawn - wd.inheritedRothWithdrawn` (new field, below), floored at 0 | `roth`, `bondRoth` |
| cash | `wd.cashWithdrawn`, at `hysa` | `cash` |

Deposits (each a credit of `amount * rate * f`, added to the account the money went into):

| deposit | amount | credited to, rate |
|---|---|---|
| contributions | `traditionalContrib + employerMatch`; `rothContrib` (both branches) | `traditional`, `roth`; `stockReturn` |
| surplus to cash | `cfCashTopUp` (surplus year) | `cash`; `hysa` |
| surplus to bonds | `cfToBonds` (surplus year; reserve and bridge) | `bondTaxable`; `bondReturn` |
| surplus to taxable | `cfReinvested - cfToBonds` (surplus year) | `taxable`; `stockReturn` |
| the fill's kept proceeds | `wd.cashKept` (deficit year; the draw itself is in the traditional row above) | `cash`; `hysa` |

Then every touched balance is floored at 0, `taxableBasis = min(taxable, taxableBasis)` and the same for `bondTaxableBasis`. The
credit is growth, so no basis is added.

Not timed (stated in engine.md): RMDs and SEPP (late in the year), Roth conversions and the backdoor (one-time moves, in
`traditionalGross` not `*Withdrawn`), the ladder build, trims and refills (internal moves, not in `*Withdrawn`), one-time cash and the
inherited Roth payout (cash events with no date), scheduled inherited draws (`inheritedApply`, an RMD-like schedule), the inherited
accounts' own growth, home equity draws, the forced pass's cash credit (a correction, not a deposit).

**Deviation from the spec, for review:** the spec multiplies the contributions at their two sites (`* (1 + stockReturn * f)`). The
plan puts the contribution credit in the post-convergence function instead: one code path, nothing inside the MAGI snapshot changes,
and the share ledger (`accts.trad` / `accts.roth`) needs no change because a credit added to the pool is spread pro rata like any
growth (the same-allocation assumption). The cost: the half year of growth on Partner A's contribution is shared by both partners'
accounts by their shares (a small attribution error in RMD and 72(t) sizing in later years, zero for a single person). The Roth
basis ledger (`rothAccts`) takes no credit (it is earnings, not contributions), which is right either way.

`wd.inheritedRothWithdrawn`: a new field of `newWithdrawal` (`src/us/core/withdrawals/draws.js`), 0, after `inheritedGrossB`;
`takeInherited` adds its Roth draws to it beside `wd.rothWithdrawn += x`. Read in the year loop behind `inh === null ? 0 : ...`
(the E1e rule).

Row: `timingGrowth` (the function's return, 0 at `end`), on every row (one row shape), appended after `shortfall`. It is a growth
adjustment, not a cash flow, so `cashFlowParts` and the chart's balance check do not read it.

## Tasks

**T1. Shared fraction and engine.** Tests first.
- `src/shared/core/projection/withdrawal-timing.js`: line-1 purpose comment, `withdrawalTimingFraction(v)`.
- `balances.js`: `applyWithdrawalTiming(bal, f, rates, draws, deposits)` with the arguments passed as plain numbers (no object
  literal per call: `applyWithdrawalTiming(bal, f, stockReturn, bondReturn, hysa, dT, dX, dR, dC, cT, cR, cCash, cBond, cTaxable)`).
- `run-projection.js`: `timingF`, the call, `let timingGrowth = 0` per year, the row field; remove the prototype block.
- `draws.js`: `inheritedRothWithdrawn`.
- `defaults.js`: the prototype's comment rewritten; `fields.js`: `values: ['end', 'mid', 'start']`.
- Tests, `tests/unit/us/withdrawal-timing.test.js` (counter, rule 3):
  - `withdrawalTimingFraction`: the three values, `undefined`, a junk string.
  - `applyWithdrawalTiming` on hand-built `bal` objects (hand-computed literals): each pool alone at f 0.5 and 1; a mixed
    stock/bond pool (the pro-rata split and the blended rate, hand-computed); a negative return (a credit back); a pool emptied by
    a large loss (floor 0, basis clamp); each deposit kind; the bridge counter scaled; f 0 returns 0 and changes nothing.
  - Engine (world, `w.ctx()`), comparisons of runs in one process (rule 6): `end` gives rows identical (`toStrictEqual`) to a state
    with no `withdrawalTiming` key; at `mid` and `start` year 0 of a retired taxable-only plan has the same tax, MAGI, draws as
    `end` and an end balance lower by exactly `timingGrowth`'s magnitude (`rowEnd.taxable - rowMid.taxable === -rowMid.timingGrowth`
    within the one floating op, written out as a tolerance); `start`'s loss is twice `mid`'s in year 0; a working year with
    contributions has `timingGrowth > 0` at `mid`; an RMD-only year (surplus, no discretionary draw) times nothing from the RMD;
    a Roth conversion year times nothing from the conversion; normalization maps a junk value to `end`.
  - Run alone and with `--sequence.shuffle`.

**T2. Plumbing.** Seed exclusion (`simulate.js`, prototype, comment rewritten) and fingerprint (`plan-optimizer.js`, prototype:
counts away from `end`). MCP: the FIELDS entry has `mcp: true`; check `mcp-tools.js` describes a `choice` field's values (as
`bondStart`). Save / load / undo go through FIELDS: a Vitest case that `normalizeState({ withdrawalTiming: 'mid' })` keeps it and
`'later'` falls back. Tests: the seed is the same at `end` / `mid` / `start`; the fingerprint is unchanged at `end` and changes at
`mid` (extend the existing fingerprint / seed suites if they list keys by name).

**T3. Control.** Placement: the "Market assumptions" group (`src/us/index.html` line 128), after the HYSA rate (it is a growth
assumption; the spec's "advanced assumptions" meant this kind of group).
- Markup: `<div class="field" style="display:block">`, label "When money leaves the account" with the info bubble (the
  `info-nw` span), `<small>` "Spending is drawn through the year (recommended) or at one end", then
  `<div class="choice choice-3" role="radiogroup" aria-label="Withdrawal timing">` with `wtMidBtn` "Through the year", `wtStartBtn`
  "Start of year", `wtEndBtn` "End of year". Info bubble copy, from what the engine does: each dollar drawn misses (or, for a
  contribution or a saved surplus, earns) half a year of its account's return through the year, a full year at the start of the
  year, none at the end of the year (the planner's default until now); RMDs, Roth conversions and one-time amounts are not timed;
  "withdrawals taken earlier in the year miss growth in good years and avoid losses in bad ones".
- CSS (`styles.css`): `.choice-3{grid-template-columns:repeat(3,1fr)}`.
- `src/us/ui/inputs/withdrawal-timing-buttons.js` (purpose comment; `wireWithdrawalTimingButtons`, as `bond-start-buttons.js`),
  called from `src/us/main.js` beside `wireBondStartButtons()`; `sync-controls.js` toggles `active` / `aria-checked`.
- Check `#marketGroupState` and the field search (`mainLabelText`) pick the label up sensibly.
- `test_withdrawal_timing.js` (root): each button sets `state.withdrawalTiming` and changes `fireProjectionRows` (mid and start
  end balances below end's in a positive-return plan, `timingGrowth` non-zero); End restores the default rows exactly; the setting
  survives a reload (autosave); every button's right edge is inside `#marketGroup...`'s details element and the viewport at 1280 and
  390x844, and `scrollWidth > clientWidth` is false at 390. Use `__test_flushRender()` after each click.
- Separate commit in the same PR (the spec's offer, taken because the owner raised it): `style="display:block"` on the bond-reserve
  start field and the pension-coverage field, and the same bounds check for their buttons in the new script. If the UI snapshot
  baseline moves, `npm run snapshot:update` in that commit, said in its message.

**T4. Reference-model test.** `tests/unit/us/withdrawal-timing-monthly.test.js`: a monthly engine inside the test (one account,
annual return r, monthly rate `i = (1+r)^(1/12) - 1`, W/12 drawn at each month start or end) against the planner's year rule
`B(1+r) - W - W r f`. Cases r = 5.4% and 8%, W/B = 4%: mid within 0.05% of the balance of the month-start / month-end average over 30
years (the stated tolerance, written out); start below mid below end. Pure arithmetic, no engine (so no Node-version drift).

**T5. Invariant checks.** A test (in T1's file) that the passes' estimates agree across the three values: year 0's row `magiProxy`,
`tax`, `traditionalWithdrawn`, `taxableWithdrawn` identical (`toBe`) at `end`, `mid`, `start` for a plan with a conversion and the
cliff plan on. Grep the year body from the haircut to the row for readers of `bal.*` that decide anything (expected: only the row,
`bridgeAtRetirement` and the investable sums, all of which should see the post-timing balances; record the result in engine.md).
Historical and Monte Carlo smoke at `mid` (`runHistoricalCycles`, `monteCarloSummary` finite and below `end`'s success-or-equal in a
plain plan). `node tests/engine_purity.js`, `npm run analyze`.

**T6. Docs and badge.** engine.md "Balances": the convention, the placement, the table above, the buckets approximation and its
bound, negative years, the contribution attribution note. inputs-and-ui.md: the field. README feature list (US). The "What's fixed"
/ method list in `src/us/index.html`: one line on withdrawal timing. test-inventory.md: the two Vitest files and the UI script.
`docs/roadmap.md`: the Canada follow-up and the default flip. US badge V205 to V206. No snapshot update expected for the feature
commit at `end`.

**T7. Verify and PR.** `npm test`, `npm run test:ui`. Boldin table: the fixture at `end` / `mid` / `start`, 5.4% and 5.2%, run
from the scratchpad (the fixture is not committed until the owner confirms its figures are test figures, not theirs: spending
$80,004 and a $1.3M 401(k) are not round). Opus code review of the branch, fix wave, then open the PR (not merged), bind it with the
ccd_pr tools.

## Plan review (Opus, 2026-11-28) and what changed

The review checked the placement (inside the pass loop after every `continue`: the kept pass's values), the draw table, the
subtractions and the deposits as right, and found these. Each one supersedes the text above where they differ.

1. **Row field only when on** (blocker): `tests/snapshot.js` and `tests/se_health.js` hash whole rows, so `timingGrowth` is
   added as `if (timingF !== 0) row.timingGrowth = timingGrowth;` (the `row.iraDeducted` pattern). `ui_us.json` still moves (the new
   markup, the default key, the MCP schema), so T6 runs `npm run snapshot:update` and the commit says that only the UI baseline moved.
2. **Bond buckets, exact** (supersedes the blended rate and the spec's design point 1): the bucket strategy draws bonds first in a
   down year, so a blended rate on the year-end mix would credit a stock-sized loss back on bond money in historical and Monte Carlo
   crash years. `newWithdrawal` gets `bondTraditionalWithdrawn`, `bondTaxableWithdrawn`, `bondRothWithdrawn` (0), added at the draw
   sites that know the bucket: `takeTraditional`, `takeTraditionalSplit`, `fillTraditional`, `fillTraditionalSplit`, `takeRoth`
   (`if (bucket === 'bond...') ...`), and in the US-only shared wrappers `takeBondTaxable`, `takeRetirementBonds`, `takeBridgeOnly`
   (Canada calls `takeTaxable` directly and is untouched). Each pool's stock draw is the total less the bond draw (and less the RMD
   and the inherited draws); each bucket loses `d_i * r_i * f` at its own rate. The bridge counter falls in proportion to
   `bondTaxable`. A pool emptied by its loss floors at 0 (asserted).
3. **The RMD's share of a surplus earns nothing**: the surplus credits are scaled by `max(0, flow - rmd - inhDraw) / flow` (the
   RMD and the scheduled inherited draw are December money).
4. **Contributions per slot**: the credit goes through `accountsContribute(accts.trad, pool, slotCredit)` and the same for Roth
   (exact attribution; it allocates as `accountsContribute` already does, only when the setting is on). The Roth basis ledger takes
   nothing (earnings). The draw-side loss is pro rata across accounts (the same-allocation assumption): documented.
5. **The backdoor's IRA dollars** (`bdA` / `bdB`, moved to Roth right after they land) take no credit, like a conversion.
6. **Bridge top-up**: credited to `bondTaxable` only (`SURPLUS_OUT` does not separate it); documented.
7. **Untimed, documented**: the tax part of the refill and ladder sales; one-time cash and the inherited Roth payout are not
   credited, though cash later drawn from them is timed (a hysa-sized asymmetry).
8. **UI**: the label also gets `style="display:block;margin-bottom:8px"` (index.html 55, 65); the Market assumptions details is
   found from `#marketGroupState`; the pension field from `#pensionNoneBtn` (index.html 184, four buttons in two columns).
   The new wiring module is US-only and imports `render` / `syncControls` directly.
9. **T4 tolerance**: the review measured -0.035% (5.4%) and -0.043% (8%) at W/B 4% with a fixed nominal W; the test keeps 4% and
   0.05%, and says it assumes a fixed W.
10. **`start` for a saver** (owner to confirm): deposits earn a full year at `start`, so for someone still contributing `start` is
    the more optimistic setting. One convention for both directions is kept (the owner's answer 3); the label and bubble say "all of
    the year's money moves on January 1", not "conservative".
