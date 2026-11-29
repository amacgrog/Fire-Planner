# Withdrawal timing follow-up C: the spent part of the RMD is timed (US) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** At `withdrawalTiming` `'mid'` / `'start'`, the part of the year's December money (the RMD, the 72(t) payments folded into
it, and the scheduled inherited-IRA draw) that pays for the year's spending misses `f` of a year of growth, as every other spent
dollar does; only the part reinvested as surplus stays untimed.

**Architecture:** Two post-convergence adjustments next to the existing one: `applyWithdrawalTiming` (`balances.js`) takes the spent
RMD dollars by bucket, and a new `inheritedTimingLoss` (`inherited.js`) charges the spent scheduled inherited draw to each inherited
account. Both run inside the existing `if (timingF !== 0)` block of `run-projection.js`, so `'end'` is bit-identical and nothing
reaches tax, MAGI or the snapshot.

**Tech Stack:** plain ESM in `src/`, Vitest, the Playwright/Node chain of `npm test`.

**Spec:** `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md` (its "Handled gaps: RMDs and 72(t) SEPP: excluded" point is
superseded by this plan's Decisions). Found in the 2026-11-29 timing audit (owner asked "are there inaccuracies in the calculations
... beginning or end of the year ... or throughout").

## Why

`applyWithdrawalTiming` subtracts `rmd` (and the run passes the scheduled inherited draw `inhDraw` only into `surplusScale`) before it
prices the traditional draw: RMD dollars never miss growth. That is right for the part of the RMD that is **reinvested** (it lands in
December; `surplusScale` already credits nothing for it). It is wrong for the part that **pays for spending**: spending happens through
the year whether the RMD is taken monthly (then the draw itself is spread) or in December (then January to November was paid from other
money first, which left the portfolio early). Once the RMD covers most of the spending (from the mid-70s for a large traditional
balance), `'mid'` today does almost nothing.

A toy model (ages 73 to 95, 7% nominal, 2.5% inflation, no tax, RMD drawn first; scratch script, not committed) gives the age-95
balance against `'end'`:

| household | `'mid'` today | `'mid'` with the spent RMD timed |
|---|---|---|
| traditional 1.5M, taxable 0.2M, need 60k (RMD covers most) | -0.0% | -3.4% |
| traditional 0.8M, taxable 0.8M, need 70k | -2.1% | -5.5% |
| traditional 3M, taxable 0.3M, need 60k (RMD exceeds need) | 0.0% | -1.2% |

This is in the direction of the unexplained late-life gap against Boldin (memory: "a large late-life gap (age 92, success rate)
remains"): Boldin takes RMDs in December and spends monthly from the accounts.

## Decisions

1. **Which December dollars are spent.** `D = rmd + inhDraw` (`rmd` includes the 72(t) payments). `spentD = D - min(D, max(0, flow))`,
   `share = D > 0 ? spentD / D : 0`, with the same `flow` the existing `surplusScale` reads (carry included). This is the ordering the
   surplus already uses: monthly income (wages, Social Security, pensions) pays spending first, and a surplus is December money first.
   A deficit year spends all of `D` (`share` 1); a year with `flow >= D` spends none (`share` 0). `rmd` and `inhDraw` share the spent
   part pro rata (`share` on each). It reads `flow`, not `flowOwn`: the `flowOwn` rule covers the guardrail, `firstWithdrawal` and
   lambda records, and this is the complement of `surplusScale`, which reads `flow` with the carry (a comment says so). One-time cash
   and the inherited Roth payout are outside `flow` (they go to `bal.cash`); when they pay for spending they leave as `cashWithdrawn`,
   already timed, so nothing is counted twice.
2. **Where the RMD's loss lands.** On the traditional pool by bucket, at that bucket's rate: `withdrawRequiredDistributions` returns how
   much of the RMD came from stock traditional (`rmdFromStock`); the spent RMD is `rmd * share`, split as
   `rmdFromStock * share` at `stockReturn * f` and `(rmd - rmdFromStock) * share` at `bondReturn * f`. The stock loss comes out of
   `bal.traditional` first and any part that does not fit out of `bal.bondTraditional` (an RMD reaches the bond bucket only after
   stock traditional is empty, so without the carry the stock part would vanish in the floor); a credit (down year) goes to its own
   bucket. `rmd - rmdFromStock` is what the bond bucket paid: an RMD (the opening pool over a divisor of 2 or more) cannot exceed the
   pool, so the floor in `withdrawRequiredDistributions` never cuts it. The loss falls on the pool's
   accounts pro rata (the existing draw-side approximation; the RMD owner's slot is not singled out). Under the December reading the
   bridging money came from another account; charging it to the traditional pool at the same stock rate gives the same household total
   (stated approximation, engine.md).
3. **Where the inherited draw's loss lands.** On the inherited ledger, per account: each account `i` with `!inh.roth[i]` (a boolean
   array, as `draws.js:445` reads it), `inh.open[i] === 1` and `inh.draw[i] > 0` loses `inh.draw[i] * share * stockReturn * f`
   (inherited accounts grow at `stockReturn`, `inheritedApply`), floored at 0; `bal.inheritedTrad` moves by the change actually
   applied, which the function returns. An account that closed this year (its deadline year, when the draw is the whole grown
   balance, or drawn to 0) cannot take its part; that is most of a deadline year's loss, so it is not dropped: the caller computes the
   intended total `inhDraw * share * stockReturn * f`, and the part not placed (intended + returned) comes out of `bal.taxable`
   (where the lump's surplus went), floored at 0 with the basis clamped; only what even that cannot hold is dropped (stated). Both
   changes are added to `timingGrowth` (the row's `investable` includes the inherited accounts). This changes `inh.bal` once, on the
   kept pass, after convergence: not in the snapshot; next year's `inheritedClone` and draw read the reduced balance.
4. **Unchanged:** the reinvested part of `D` (no credit, as today); the inherited last-resort draws (`wd.inheritedGrossA/B`; they need a
   per-year, per-account record of what was drawn: `inh.lastResort` is a counter for the decedent cap, not this year's draw; recorded
   as a follow-up line in engine.md, not built); the inherited Roth payout; conversions, the backdoor, trims, refills, home equity.
5. **`'end'` stays bit-identical** (all new code sits inside `if (timingF !== 0)`); `'start'` is twice `'mid'`'s adjustment as before.
   No new input, no fingerprint or seed change. A stored cliff plan keeps reading current (as after any engine fix: its intents still
   apply; the next refresh re-plans).
6. **Copy:** "RMDs ... are not timed" becomes "the part of an RMD you reinvest is not timed" in the info bubble, the "How this was
   checked" line (`src/us/index.html:328`), README and engine.md. US badge V207 -> V208. Canada unchanged; its on-hold plan
   (`2026-11-28-withdrawal-timing-canada.md`) gets the same rule for the RRIF minimum (doc edit only).

## Global Constraints

- Exact comparisons only (`toBe`, `toStrictEqual`); hand-computed expected values with rates 1/8, 1/16, 1/32 as the existing suite.
- Hot path: no allocation; the new `const`s live in the pass body (recomputed each pass, nothing to snapshot); `inheritedTimingLoss`
  loops over the typed arrays, allocates nothing, and keeps no module-level state (no `engine-purity.json` entry).
- `inheritedTimingLoss` is called only behind `inh !== null` (E1e rule).
- Never reformat a module in the commit that changes it; two-space indentation.
- This is an intended behavior change at the default: `npm run snapshot:update` (and `node tests/legacy_state.js --update` only if it
  fails), said so in the commit. A test whose subject is not the timing pins `withdrawalTiming: 'end'` (the follow-up A rule).

## Review Focus

1. **A year where `flow` lies between 0 and `D`** (part reinvested, part spent): the loss is on `D - flow` exactly, the credit on none.
   Pinned in Task 1 (hand-built) and Task 2 (engine: the rewritten "RMD-funded surplus year" case).
2. **A survivor or single year with both the RMD and a scheduled inherited draw**: both take `share`; `timingGrowth` equals the drop in
   `investable` against `'end'`'s year-0 balances. Pinned in Task 2.
3. **An inherited account in its deadline year** (closed by `inheritedApply`): no loss on it, no negative balance, its part of the
   loss lands on `bal.taxable` instead. Pinned in Task 1 (the ledger) and Task 2 (the carry to taxable).
4. **A down year** (`stockReturn < 0`): the spent RMD's "loss" is a credit, as for every other draw (no clamp). Pinned in Task 1.
5. **An RMD taken partly from the bond bucket** (stock traditional emptied by the RMD): the stock part's loss carries to the bond
   bucket, the bond part at the bond rate. Pinned in Task 1 (`traditional: 0` after the RMD).

---

### Task 1: The arithmetic (balances.js, inherited.js)

**Files:**
- Modify: `src/us/core/projection/balances.js` (`withdrawRequiredDistributions`, `applyWithdrawalTiming` and its comment block)
- Modify: `src/us/core/income/inherited.js` (new export after `inheritedApply`)
- Test: `tests/unit/us/withdrawal-timing.test.js`

**Interfaces:**
- Produces: `withdrawRequiredDistributions(bal, rmd) -> number` (the dollars taken from `bal.traditional`, i.e. `rmdFromTraditional`;
  behavior otherwise unchanged).
- Produces: `applyWithdrawalTiming(wd, f, stockReturn, bondReturn, hysa, rmd, inhTrad, cashIn, bondsIn, taxableIn, acct, bdA, bdB,
  rmdSpentStock = 0, rmdSpentBond = 0) -> number`: additionally the stock loss `rmdSpentStock * sf` out of `bal.traditional`, the
  part that does not fit out of `bal.bondTraditional`, and `rmdSpentBond * bf` out of `bal.bondTraditional` (Decision 2), inside the
  same floors, before the contribution credits; the returned change includes them.
- Produces: `inheritedTimingLoss(inh, bal, share, rate) -> number` (the change actually applied to `bal.inheritedTrad`, <= 0 for a
  positive rate): Decision 3's per-account part, with `rate = stockReturn * f`; the carry to `bal.taxable` is the caller's (Task 2).

- [ ] **Step 1: Write the failing tests** (in `withdrawal-timing.test.js`, after the "a traditional pool" case; raise `NEW_COUNT` by
  the checks added)

```js
it('the spent part of the RMD: stock and bond parts each at their own rate', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ traditional: 800, bondTraditional: 200 });
  // 30 RMD, 24 of it spent: 16 came from stocks, 8 from bonds. Stocks lose 16 * 1/8 * 1/2 = 1, bonds 8 * 1/16 * 1/2 = 0.25.
  const g = applyWithdrawalTiming(wdOf(b, { traditionalWithdrawn: 30 }), 0.5, R, BR, H, 30, 0, 0, 0, 0, NO_ACCT, 0, 0, 16, 8);
  c.expect(b.traditional).toBe(799);
  c.expect(b.bondTraditional).toBe(199.75);
  c.expect(g).toBe(-1.25);
});
it('a down year: the spent RMD avoided part of the loss', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ traditional: 800 });
  const g = applyWithdrawalTiming(wdOf(b, { traditionalWithdrawn: 32 }), 0.5, -R, BR, H, 32, 0, 0, 0, 0, NO_ACCT, 0, 0, 32, 0);
  c.expect(b.traditional).toBe(802);
  c.expect(g).toBe(2);
});
it('stock traditional emptied by the RMD: the stock part of the loss carries to the bond bucket', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ traditional: 0, bondTraditional: 200 });
  // Stock loss 16 * 1/8 * 1/2 = 1 (no stock left: from bonds), bond loss 8 * 1/16 * 1/2 = 0.25.
  const g = applyWithdrawalTiming(wdOf(b, { traditionalWithdrawn: 30 }), 0.5, R, BR, H, 30, 0, 0, 0, 0, NO_ACCT, 0, 0, 16, 8);
  c.expect(b.traditional).toBe(0);
  c.expect(b.bondTraditional).toBe(198.75);
  c.expect(g).toBe(-1.25);
});
it('withdrawRequiredDistributions returns the stock part', async () => {
  const { withdrawRequiredDistributions } = await loadFns();
  const b = bal({ traditional: 20, bondTraditional: 100 });
  c.expect(withdrawRequiredDistributions(b, 50)).toBe(20);
  c.expect(b.traditional).toBe(0);
  c.expect(b.bondTraditional).toBe(70);
});
```

  And an `inheritedTimingLoss` case on a hand-built ledger (load `us/core/income/inherited.js`; build `inh` as `inheritedLedger`
  does: `n: 3`, `roth: [false, true, false]` (plain booleans), `open: Uint8Array`, `bal` and `draw: Float64Array`): three accounts, `rate` 1/16, `share` 1/2: account 0 open traditional,
  `bal` 1000, `draw` 64 -> loses 2 (998); account 1 open Roth, `draw` 64 -> untouched; account 2 closed (`open` 0, `bal` 0, `draw` 64)
  -> stays 0. `bal.inheritedTrad` 1000 -> 998; the return is -2. A second call with `rate` -1/16 credits +2.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/unit/us/withdrawal-timing.test.js`
Expected: FAIL (the extra arguments are ignored; `withdrawRequiredDistributions` returns undefined; `inheritedTimingLoss` is not exported).

- [ ] **Step 3: Implement** the three Interfaces above; rewrite the comment block over `applyWithdrawalTiming` for Decisions 1-4
  (the spent part of the RMD is timed; the reinvested part is not; where each loss lands). `inheritedTimingLoss` gets a one-line
  comment naming Decision 3 (a closed account takes nothing; the caller carries its part). Extend `inherited.js`'s line-1 purpose
  comment with "the timing loss", then `npm run analyze` (a new export: the module-map check in `npm test` fails until it is
  regenerated) and commit the rewritten inventory files with the code.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run tests/unit/us/withdrawal-timing.test.js` — Expected: PASS (the engine cases are unchanged: the year loop does
not pass the new arguments until Task 2).

- [ ] **Step 5: Commit** — `Withdrawal timing follow-up C: the spent RMD and inherited draw arithmetic (not wired)`

### Task 2: Wire it into the year loop

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (the `withdrawRequiredDistributions(bal, rmd)` call near line 1506; the timing
  block near line 2995; import `inheritedTimingLoss`)
- Test: `tests/unit/us/withdrawal-timing.test.js`

**Interfaces:**
- Consumes: Task 1's three functions.

- [ ] **Step 1: Write the failing tests**

  Rewrite "an RMD-funded surplus year: nothing from the RMD is timed" as "an RMD year: the reinvested part is not timed, the spent part
  is". Same household; first pin its precondition at `'end'`: `end[0].reinvested + end[0].cashTopUp < end[0].rmd` (part of the RMD
  is spent). Assertions: `mid[0].timingGrowth < 0`; at `'end'` the year-0 row's `investable` minus mid's equals
  `-mid[0].timingGrowth` within a cent (the existing one-subtraction tolerance, written out); and a pure-surplus variant (`spending`
  1000, SS 3000/month) pins `end[0].reinvested + end[0].cashTopUp >= end[0].rmd` (`flow >= rmd`) and has `mid[0].timingGrowth >= 0`
  (only income surplus is credited, nothing is lost).

  Add "a deficit year with an inherited draw: both December draws are timed": the single 80-year-old above plus
  `oneTimeIncome: [{ age: 78, amount: 500000, kind: 'inheritedTrad', owner: 'A' }]` (received two years ago, so it is open in year 0
  with a scheduled 10-year draw; a row at `age >= ageA` is not open in year 0 and draws nothing; the row shape as in
  `tests/unit/us/cash-flow-balance.test.js:178-182`) and spending above SS + RMD + draw. Assert `mid[0].inheritedDraw > 0` first,
  then `mid[0].timingGrowth < 0`, that mid's year-0 `inheritedTrad` is below end's while `tax` and `traditionalWithdrawn` are equal
  (`toBe`), and the investable identity above. Add "the deadline year: a closed account's part is not dropped": the same row at
  `age: 74` (received in 2020 at tax year 2026, so a 10-year row, not a stretch one: a pre-2020 receipt stretches; deadline year 4,
  where `inheritedApply` closes it after the whole grown balance is drawn), `taxable: 500000`, `returnRate` set explicitly, spending
  high enough that year 4 is a deficit (pin `mid[4].reinvested + mid[4].cashTopUp` is 0, so `share` is 1). Assert
  `mid[4].inheritedDraw > 0`, `mid[4].inheritedTrad` is 0, and `mid[4].timingGrowth <= -(mid[4].inheritedDraw * stockReturn * 0.5)
  + 0.01` (written out; the closed account's loss alone is that much, and every other draw only adds to it: without the carry the
  check fails).

  Add "the passes are untouched": for both households, year 0's `tax`, `magiProxy`, `rmd`, `inheritedDraw` and
  `traditionalWithdrawn` are equal (`toBe`) at `'end'`, `'mid'` and `'start'` (later years start from different balances).

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/unit/us/withdrawal-timing.test.js` — Expected: the two `timingGrowth < 0` checks FAIL.

- [ ] **Step 3: Implement** in the `if (timingF !== 0)` block: `const decD = rmd + inhDraw, share = decD > 0 ? (decD - Math.min(decD,
  Math.max(0, flow))) / decD : 0;` then pass `rmdFromStock * share` and `(rmd - rmdFromStock) * share` as the two new arguments, and
  behind `inh !== null && inhDraw > 0 && share > 0`: `inheritedTimingLoss(inh, bal, share, stockReturn * timingF)`, then the unplaced
  part (`inhDraw * share * stockReturn * timingF` plus the returned change) out of `bal.taxable` (floor 0, basis clamped), both
  changes added to `timingGrowth`. `rmdFromStock` is a `const` taking `withdrawRequiredDistributions`'s return at its call (pass
  body: recomputed each pass, no snapshot entry). Update the block's comment (Decision 1, including why `flow` and not `flowOwn`).

- [ ] **Step 4: Run** `npx vitest run tests/unit/us/withdrawal-timing.test.js tests/unit/us/withdrawal-timing-monthly.test.js` — PASS.

- [ ] **Step 5: Commit** — `Withdrawal timing follow-up C: the spent part of the RMD and the scheduled inherited draw is timed`

### Task 3: The rest of the suite, baselines, docs, badge

**Files:**
- Modify: whatever tests fail (rule below), the snapshot baselines, `src/us/index.html` (badge V207 -> V208; the info bubble's
  `data-tip` on line 133 and the "How this was checked" item on line 328), `README.md:148` (the timing bullet),
  `docs/architecture/engine.md:303` (the "Withdrawal timing" bullet: "Not timed: the RMD and 72(t) payments (late in the year)"
  becomes Decisions 1-4; the stock-loss carry; the closed inherited account's carry to taxable; the last-resort follow-up line),
  `docs/architecture/inherited-accounts.md` (a line: `inheritedTimingLoss` changes `inh.bal` once on the kept pass after
  convergence, not in the snapshot; a closed account's part goes to taxable; next year's draw reads the reduced balance),
  `docs/architecture/test-inventory.md:456-461` (the suite's case list: "RMD untimed" and "RMD-funded surplus untimed" become the
  new cases), the spec's "Superseded in part" header line, and `docs/superpowers/plans/2026-11-28-withdrawal-timing-canada.md`, every
  site that takes Decision 1 for the RRIF minimum: the draw row (:42), the surplus row (:57), the "Not timed" line (:62), the
  info-bubble copy (:87-88), the tests "RRIF minimum untimed" and "a RRIF-minimum-funded surplus year" (:99, :106), the decision
  "contributions paid by the RRIF minimum keep the full credit" (:143: under this rule those dollars are spent, so restate it), and a
  note that the Canada `withdrawRequiredDistributions` must return its stock part too.

- [ ] **Step 0 (before any baseline moves):** force every snapshot scenario to `'end'` and check `us.json` still matches
  (follow-up A did this in b767fabb: 564/564); record the count in the Step 5 commit message.
- [ ] **Step 1:** `npm run test:unit`, then `npm test`. For each failure: subject is the timing -> update it; any other subject -> pin
  `withdrawalTiming: 'end'` at the household's source with a one-line reason. Expected movers: suites with RMD or inherited years at
  the default (`maintained-reserve`, inherited, plan suites not already pinned), `snapshot.js`, `snapshot_ui.js`.
- [ ] **Step 2:** `npm run snapshot:update` (intended behavior change); `npm test` passes; `npx vitest run --sequence.shuffle` passes.
- [ ] **Step 3:** `npm run build`, then `node tests/ui_scripts.js test_withdrawal_timing.js` and the scripts that failed in CI terms
  (`npm run test:ui` in the background); the info bubble copy fits (no overflow at 390x844, the script already checks the control).
- [ ] **Step 4:** Boldin comparison for the PR body: run `tests/fixtures/boldin-compare-us.json`'s state at `'end'`, `'mid'` on `main`
  and `'mid'` on the branch (a scratch script through the Vitest world or the built page's `simulate`); report the investable
  balance at A's ages 67, 75, 85, 92 and the historical success rate, in a table. Do not commit the script.
- [ ] **Step 5: Commit** — `Withdrawal timing follow-up C: baselines take the timed RMD (intended behavior change; npm run
  snapshot:update), docs, V208`

## Not in this PR

- The inherited last-resort draws (Decision 4).
- Canada (on hold; its plan is only edited).
- The audit's other findings (whole-year year 0, the historical half-year inflation lag, one-time cash): reported to the owner, no
  change.
