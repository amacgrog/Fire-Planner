# PR 1: the full conversions-off candidate — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The automatic plan's no-conversion candidate becomes what the household's own planning with conversions off would
do (its stay-unders, orders and splits included), with 'none' at every sizable conversion age, so the automatic plan never ends
below turning conversions off by more than the planner's keep tolerance (`bracketCandidateBetter`: a win must exceed
`max($1, 0.1%)`, as every other planner guarantee is stated).

**Architecture:** Inside `computeCliffPlan`'s sizing block, the one `noneAll` measure is replaced by measures built from a nested
`computeCliffPlan` on the conversions-off copy of the inputs: a lever-free one (feeds toggle off's chain and the no-conversion
floor) and, with the levers on, a lever one (the toggle-on candidate, held against the lever-free one by `leverPlanStands`).
A caller-owned memo lets Optimize's plannings share the nested planning.

**Tech Stack:** plain ESM under `src/`, Vitest (`tests/unit/us/`), the Node engine helper (`tests/helpers/engine-node.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-08-history-ranking-design.md`, "Part 1" and "Review resolutions (Fable, 2026-12-08)",
Part 1 (the resolutions win where they differ).

## Global Constraints

- Engine rules (CLAUDE.md): no store import in `run-projection.js`; every context through `newRunContext`; no new module-level
  mutable (the memo is a caller-owned `Map` passed as an option, as `offMemo` is); never write a measure or a returned plan.
- Exact comparisons only in Vitest (`toBe` / `toStrictEqual`); expected engine figures are comparisons of two runs in one
  process, never literals copied from an engine run (CLAUDE.md "Writing a Vitest test", rule 6).
- A bug a test exposes elsewhere in `src/` is reported, not fixed here.
- Snapshot movers are listed and the owner OKs them before `npm run snapshot:update`; the commit says so.
- US version badge `V229` -> `V230` in `src/us/index.html`, in the commit with the behavior change. Canada unchanged.
- Gates (`docs/architecture/cliff-plan.md`, B0.11.9 notes): full planning median, toggle off <= 250 ms, toggle on <= 350 ms
  (`node tests/bench_planning.js --base <main build>`); Optimize on the gap households <= +40% against main.

## Review Focus

1. **Key order in plan maps**: two equal plans whose maps were built in a different order must compare equal (an unequal
   compare costs a run and reports a false `noConvTried`) — the `samePlanShape` test in Task 1.
2. **A saved (applied) plan in the inputs**: the nested planning must not return it — test in Task 1.
3. **The withdrawal toggle on, the conversions-off planning keeps orders or splits**: the plan never ends below toggle off's
   (A2 / B0.11.9) — test in Task 1 (and `order-lever.test.js` must still pass).
4. **Optimize's sized re-plannings with different `mult`**: the memo must not hand one multiplier's result to another — the
   nested planning takes no `mult`; test in Task 2 that the memo's key set does not include it and results equal the memo-free run.
5. **The toggle on, a different lever set in Optimize** (the test hook can pass `{ order: true, split: false }` while the base
   planning uses `PLAN_LEVERS`): the memo must not hand one lever set's nested planning to another — key and test in Tasks 1-2.

(No sizable conversion age cannot reach the new code: `sizingApplies` requires one, so the sizing block does not run.)

---

### Task 1: the nested conversions-off measures in `computeCliffPlan`

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (signature at 3634; the no-conversion block at about 4011-4049; the start
  search's toggle-off chain at about 4147-4157; the fallback report at about 4196-4210)
- Test: `tests/unit/us/conversion-none.test.js`

**Interfaces:**
- Produces: `computeCliffPlan(ctx, { ...today's options, noConvMemo = null })`. `noConvMemo`: a caller-owned `Map`, valid for one
  working copy of the inputs (as `offMemo`), keyed `` `${objective}|${levKey}` `` where `levKey` is `'0'` for no levers, else
  `(lev.order ? 'o' : '') + (lev.split ? 's' : '')`, holding the nested planning's result (`computeCliffPlan`'s return).
  `report.sized.noConvTried` / `noConvKept` keep their names and places.
- Produces: `samePlanShape(a, b)` in `src/us/core/cliff-plan/solver.js` (pure, exported): true when two measures (or plans) have
  the same `family`, `intents`, `orders`, `splits` and `conv`, compared key by key regardless of insertion order (null and an
  absent map equal).

- [ ] **Step 1: Write the failing tests** (in `conversion-none.test.js`, using its `setup` / `planned` / `gridOf` helpers)

```js
// The review's MFJ 58 household: conversions off plans three aca400 stay-unders (62-64) that the old candidate (no intents)
// could not hold, and ended above the automatic plan.
it('the full no-conversion candidate: the automatic plan ends no lower than its own conversions-off planning', async () => {
  const patch = gridOf('mfj', 58, 500000, 300000, 60000, 'none');
  const S = await setup(patch);
  const on = await S.plan();
  const mOn = await S.applied(on.plan);
  const O = await setup({ ...patch, rothConvEnabled: false });
  const off = await O.plan();
  const mOff = await O.applied(off.plan);
  expect(late(mOn.depletedAge) >= late(mOff.depletedAge)).toBe(true);
  // the keep tolerance, written out (bracketCandidateBetter's max($1, 0.1%))
  expect(mOn.value >= mOff.value - Math.max(1, 0.001 * Math.abs(mOff.value))).toBe(true);
  expect(on.report.sized.noConvKept).toBe(true);
  expect(on.plan.intents).toStrictEqual(off.plan.intents);              // the stay-unders came across
  expect(Object.values(on.plan.conv).every((t) => t === 'none')).toBe(true);
});

it('a saved plan in the inputs does not reach the nested planning', async () => {
  // same household; store a DIFFERENT valid plan (a converting one: makePlan({ bracket: 24, bracketFrom: 22 }) wrapped in the
  // stored shape plan-optimizer's applyStoredPlan writes) through w.setState, plan again: report.sized.noConvTried /
  // noConvKept and report.candidates are toStrictEqual to the planning without it
});

it('samePlanShape: equal regardless of key order; null equals an absent map', async () => {
  // { intents: { 62: x, 63: y } } vs { intents: { 63: y, 62: x } } -> true; conv null vs conv undefined -> true;
  // one differing intent line -> false; one extra order age -> false
});
```

Update the existing test `the no-conversion candidate: kept over the final plan, converting nothing at any window age`: its line
`expect([on.plan.family, on.plan.intents, on.plan.orders, on.plan.splits]).toStrictEqual(['none', {}, null, null])` becomes the
kept plan's family, intents, orders and splits equal to that household's conversions-off planning's (planned as in the first
new test); every other assertion stays.

Review Focus 1 and 3, in the same file:

```js
it('the toggle on: the plan never ends below toggle off (the conversions-off planning keeps orders)', async () => {
  // a household with withdrawalMixEnabled whose conversions-off planning holds orders (search the grid's 2000k-taxable rows
  // with withdrawalMixEnabled: true for one; record its name in the test): toggle on's kept measure does not deplete or first
  // draw on the house earlier than toggle off's, and its value is not below toggle off's by more than the keep tolerance
  // (max($1, 0.1% of |toggle off's value|), written out)
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/unit/us/conversion-none.test.js`
Expected: the MFJ 58 test FAILS (`mOn.value >= mOff.value` false: 840k against 852k real in the review); the updated existing test
FAILS on the intents; the others may pass already (they pin today's behavior where it is unchanged).

- [ ] **Step 3: Implement the nested measures in `computeCliffPlan`**

Approach (the code that decides; the rest follows today's block):
- `noConvOf(levOpt)`: look up `noConvMemo?.get(key)`; on a miss, `computeCliffPlan(newRunContext({ inputs: { ...inputs,
  storedPlan: null, rothConvEnabled: false }, taxYear: ctx.taxYear, taxFactors: null, plan: null, planMode: 'off', overrides:
  ctx.overrides, stats: ctx.stats, test: ctx.test }), { search: false, objective, levers: levOpt, sizing: false, startSearch:
  'off' })` (no `mult`, no `offMemo`, no `rankEvenly`) and store it. The nested plannings count in `ctx.stats` like any planning
  (they are real plannings); a test that asserts a count (`split-order-floor.test.js`'s `tracks`) is updated with the reason,
  never by changing what a planning returns. Then measure its plan on the conversions-on inputs:
  `measure(p.family, p.intents, run('apply', makePlan({ intents: p.intents, family: p.family, bracket: from, bracketFrom: from,
  levers: p.levers, orders: p.orders, orderPhases: p.orderPhases, splits: p.splits, conv: noneAll })), p.orders, p.splits, noneAll)`.
  `levOpt` is `{ order: false, split: false }` for the lever-free one (it gives `lev` null at line 3637) and `lev` for the lever
  one. `mult` is left out of the `apply` plan on purpose: only `choose` reads it (deviation from the spec's `mult: useMult`, which
  would change nothing).
- `noConvFree = noConvOf({ order: false, split: false })`; with `lev`, `noConvLev = noConvOf(lev)` and the toggle-on candidate is
  `noConvLev` when `leverPlanStands(noConvLev, noConvFree)`, else `noConvFree`; without `lev` the candidate is `noConvFree`.
- The candidate replaces `fin` by `bracketCandidateBetter` as today. `noConv` (read by the no-conversion floor and by toggle off's
  chain in the start search) is `noConvFree`.
- The lever-free measure is always computed (the floor and toggle off's chain read it), even when `fin` equals a candidate.
- `noConvTried` is `!samePlanShape(fin, candidate)`, where `candidate` is the toggle-on candidate chosen above (the lever one or
  the lever-free one); the `apply` run to measure it is skipped when they are the same plan. `isNoConv` is replaced by
  `samePlanShape` everywhere it is read: the fallback report's `rep.noConvTried` (about line 4191) compares `offRes.best` with
  the lever-free candidate. **Deviation from the spec's resolution** ("conv is 'none' at every sizable age"): the same-plan test is
  stricter, because a final plan that converts nothing but lacks the conversions-off plan's stay-unders must still be compared;
  record this in the commit message.
- Speed fallback, only if Task 2's gates fail: one nested call returning both the lever-free and the lever results (the lever
  planning already runs the lever-free stage 0).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test:unit`
Expected: PASS (the whole suite: `split-order-floor.test.js`, `order-lever.test.js` and the conversion suites all read this block). A count assertion that moves (`afterAll` totals) is updated with the reason in the commit message; any other
failure is a finding to report before going on.

- [ ] **Step 5: Commit**

```bash
git add src/us/core/projection/run-projection.js tests/unit/us/conversion-none.test.js
git commit -m "PR 1: the no-conversion candidate is the conversions-off planning (lever-free and lever measures, noConvMemo)"
```

### Task 2: Optimize shares the nested planning; the gates

**Files:**
- Modify: `src/us/core/optimizer/plan-search.js` (the planning calls at about 111-123)
- Test: `tests/unit/us/plan-search.test.js` (or the file that holds `optimizePlan`'s tests; find it with `grep -l optimizePlan tests/unit/us`)

**Interfaces:**
- Consumes: `computeCliffPlan(ctx, { noConvMemo })` from Task 1.
- Produces: `optimizePlan` makes one `noConvMemo = new Map()` per call beside `offMemo` and passes it to every planning of its
  working copy (base, the search, the sized re-plannings).

- [ ] **Step 1: Write the failing test**

```js
it('Optimize: the noConvMemo changes no result', async () => {
  // a gap household with conversions on and withdrawalMixEnabled true; run optimizePlan with levers { order: true, split: false }
  // (so the base planning's PLAN_LEVERS and the trials' levers differ), then the same with plan-search's memo disabled through a
  // test seam (ctx.test.noConvMemoOff, NO_TEST false, Vitest only): toStrictEqual on { plan, mult, measure, gain, winner, trials }
});
```

- [ ] **Step 2: Run it to verify it fails** — `npx vitest run <that file> -t "noConvMemo"`; Expected: FAIL (no seam yet).

- [ ] **Step 3: Implement** the memo in `optimizePlan` and the `ctx.test.noConvMemoOff` seam (a `NO_TEST` field, default false,
  in `src/shared/core/projection/run-context.js`; `storeRunContext` passes false).

- [ ] **Step 4: Run it to verify it passes** — same command; Expected: PASS.

- [ ] **Step 5: Measure the gates** (`npm run build` first)
  - `node tests/bench_planning.js --base <a built worktree of main 1189d8ae>`: every row's median within 250 ms (toggle off) and
    350 ms (toggle on).
  - Optimize: `E.optimize(inputs, 'endValue')` wall time in Node (`tests/helpers/engine-node.mjs`) on the four yardstick households
    (`GAP_CASES` at 75 and 100, and `tests/yardstick.mjs`'s TWO_RETURN), median of 3, this branch against main: each within +40%.
  - If a gate fails, stop and report the figures (the spec's fallback is already in: the nested planning runs with
    `search: false`; anything further is the owner's call).

- [ ] **Step 6: Commit** the memo, the seam and the test; put the gate figures in the commit message.

### Task 3: snapshot movers, the review sample, docs and the badge

**Files:**
- Modify: `src/us/index.html` (badge V229 -> V230), `docs/architecture/cliff-plan.md` (the no-conversion candidate paragraph in
  "The bracket search"/sizing block and the `computeCliffPlan` options list), `docs/reference.md` (a short dated entry),
  `README.md` (line about 242, "or not converting at all": add that not converting is judged with the plan's own stay-unders),
  `src/us/core/cliff-plan/planning.js` (the `noConvKept` comment at about 134-136: the kept plan may now carry stay-unders)
- Snapshots: `tests/snapshot_ui.js` baselines only after the owner's OK

- [ ] **Step 1:** `npm test` up to the snapshot step; list every snapshot mover (scenario, field, before -> after). Stop and send
  the list to the owner. Do not run `snapshot:update` without the OK.
- [ ] **Step 2:** The review sample: re-run the scratch robustness check (every 4th conversions-on grid household, three gap
  households at 95; the automatic plan against the conversions-off planning on the standard projection) and record how many
  households end below conversions off by more than the keep tolerance (was 3 of 69, the smallest gap 1.4%). Expected 0; any
  other is listed with its figures in the PR description.
- [ ] **Step 3:** After the owner's OK: `npm run snapshot:update`, the badge, the docs, then `npm test` green and
  `npx vitest run --sequence.shuffle tests/unit/us/conversion-none.test.js` green.
- [ ] **Step 4: Commit**

```bash
git commit -am "PR 1: docs, US V230, snapshot movers (owner OK <date>)"
```
