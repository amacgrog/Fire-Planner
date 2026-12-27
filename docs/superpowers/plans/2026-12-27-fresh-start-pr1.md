# Fresh Start PR 1 (Groundwork) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the record of what a new plan's owner has not answered, the table of items, and the fresh plan itself, with nothing visible changed.

**Architecture:** Each country lists its items in a table behind a seam. One shared, DOM-free module reads the table and the record, and answers "what is still needed?". A second builds the fresh plan from `defaults`. `normalizeState` keeps the record; the seed and the fingerprints ignore it.

**Tech Stack:** plain ES modules, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-26-fresh-start-design.md`

**Scope:** PR 1 of 3. PRs 2 and 3 get their own plans once the first-time-user fixes (branch `claude/planner-ux-review-pr227-2bb82d`) are merged, because both edit the same screens.

## Global Constraints

- Start only when all three first-time-user PRs are merged, from an up-to-date `main`.
- `defaults` does not change in either country. No result, snapshot or saved plan changes. Never run `npm run snapshot:update`.
- An old plan has no `setupRecord` key. Never add the key to `defaults`, and never store it as `null`.
- The engine never reads `setupRecord`.
- Nothing calls the new functions from the UI yet, so no badge bump and no README change.
- Vitest: `world()` in every `it`, exact comparisons only, hand-written expected values (see `CLAUDE.md`, "Where a new test goes").
- Implementers run on Sonnet or Opus, reviewers on Opus.

## Review Focus

1. A damaged record in a hand-edited file: everything reads as unanswered, never as answered zeros (Task 3).
2. A retirement age typed before the age, then a reload: it stays as typed (Task 3).
3. A finished plan that switches from one person to a couple, or from renting to owning: the new items are asked for (Task 1).
4. The amount owed raised above the original mortgage after both were answered: the original is asked for again (Task 1).
5. A 401(k) slider dragged through several values: the catch-up share ends at the last one (Task 1).

## Files

| File | What it holds |
|---|---|
| `src/shared/core/inputs/setup-common-items.js` | the items both countries share |
| `src/us/core/inputs/setup-items.js`, `src/canada/core/inputs/setup-items.js` | `SETUP_ITEMS`, `LEFT_OUT_ITEMS` |
| `src/us/core/seam-SETUP_ITEMS.js`, `src/canada/core/seam-SETUP_ITEMS.js` | the facades |
| `src/shared/core/inputs/setup-record.js` | every question about the record, and every change to it |
| `src/shared/core/inputs/fresh-plan.js` | `freshPlan()` |

---

### Task 1: The item tables and the record

**Files:**
- Create: the first four rows of the table above
- Test: `tests/unit/shared/setup-record.test.js`

**Interfaces:**
- Produces, the record: `s.setupRecord = { open: string[], skipped: string[], typical: string[] }`. `open` and `typical` hold state keys, `skipped` holds left-out ids (`'pension'`, `'match'`).
- Produces, an item: `{ id, group, label, partner, keys, applies, none, typical, valid }`.
  - `partner` is `'A'`, `'B'` or `null`. `keys` are the state keys that must all be answered. `applies(s, isOpen)` says whether the plan uses the item now, where `isOpen(key)` reads the record.
  - `none` is an object of the values "None" writes, or `null` when None is not offered. `typical` is the key whose default is the typical amount, or `null`. `valid(s)` is false when a stored value cannot stand.
- Produces, in `setup-record.js`:
  - `isTracked(s) → boolean`
  - `neededItems(s) → item[]`, in table order; `[]` for an old plan. An item is needed when it applies and one of its keys is open or `valid` is false.
  - `isReady(s) → boolean`
  - `leftOutItems(s) → item[]`
  - `answerKeys(s, keys) → void`: takes them off `open` and `typical`; a key of a left-out item also takes that item's id off `skipped`
  - `answerNone(s, id) → boolean` and `answerTypical(s, id) → boolean`: write the values and answer the item; `false`, with nothing written, when it offers none. For a left-out id, `answerNone` takes it off `skipped`.
  - `typicalAmount(s, item) → number`: `defaults[item.typical]`, half of it for one person
  - `reopenKeys(s, keys) → void`: puts them back in table order, the order a load gives
  - `settleMovedAges(s, before) → string[]`, with `before = { retireAgeA, retireAgeB, ready }` read before the edit: the answered retirement ages that a rule moved. When `before.ready` is false they are opened again. The caller omits from `before` an age the person edited; a missing key is skipped.
  - `allOpenKeys() → string[]`: every key of every item, plus the catch-up keys; not the left-out items' keys
  - Every change is a no-op on an old plan.

**The items, in table order** (`p` is A, then B; B's apply only when the couple question is answered with a couple):

| id | keys | None | Applies / notes |
|---|---|---|---|
| `household` | `singlePerson` | – | |
| `age`p | `age`p | – | |
| `retireAge`p | `retireAge`p | – | |
| `income`p | `income`p | 0 | |
| `spending` | `spending` | – | |
| `taxable`, `cash` | the same | 0 | |
| US `trad401k`p, `tradIra`p, `roth401k`p, `rothIra`p; Canada `rrsp`p, `tfsa`p | the same | 0 | |
| US `saving401k`p | `k401Pct`p | 0 | the catch-up share follows, below |
| US `savingIra`p; Canada `savingRrsp`p, `savingTfsa`p | `iraPct`p; `rrspPct`p, `tfsaPct`p | 0 | |
| US `stateTax`; Canada `province` | the same | – | |
| `tenure` | `tenure` | – | |
| `rent` | `rent` | – | tenure answered, `rent` or `rentThenBuy` |
| `homeValue` | `homeValue` | – | tenure answered, `own` or `rentThenBuy` |
| `buyAge` | `buyAge` | – | tenure answered, `rentThenBuy` |
| `mortgage` | `mortgage` | 0 | tenure answered, `own` |
| `mortgagePrincipal` | `mortgagePrincipal` | – | as `mortgage`, with `mortgage` above 0; valid when at least `mortgage` |
| `mortgageRate`, `mortgageYears` | the same | – | as `mortgagePrincipal` |
| `propertyTax`, `homeInsurance`, `maintenance` | the same | 0 | as `homeValue` |
| `loans` | `loans` | `[]` | |
| US `ss`p | `ssMonthly`p, `ssStartAge`p | amount 0 | |
| Canada `cpp`p, `oas`p | `cppMonthly`p + `cppStartAge`p; `oasMonthly`p + `oasStartAge`p | amount 0 | |
| US `healthcare` | `healthcare` | 0 | somebody in the plan is under 65, or has an open age; typical |
| Canada `healthcare` | `healthcare` | 0 | always; typical |
| US `medicareYearly` | `medicareYearly` | 0 | typical |
| US `medicalCare` | `medicalCare` | 0 | no typical amount |

`LEFT_OUT_ITEMS`:

| id | label | keys | None writes | Applies |
|---|---|---|---|---|
| `pension` | Pensions | `pensionCoverage`, `pensionYearlyA`, `pensionYearlyB` | `'none'`, 0, 0 (a single person's pension ignores the coverage) | always |
| `match` | Employer match | `matchA`, `matchB` | 0, 0 | somebody in the plan works for wages: `income`p above 0, `age`p below `retireAge`p, `incomeKind`p not `'self'` |

"In the plan" everywhere in these tables: Partner B counts only for a couple. A couple switched to one person keeps B's values in the state.

**Groups and labels**, shown by PR 2, which adds the partner's name from `partner`:

| group | labels, in table order |
|---|---|
| Household | One person or a couple; Age |
| Work | Retirement age; Pay |
| Spending | Yearly spending |
| Savings | Brokerage (Canada: Non-registered savings); Cash; Traditional 401(k); Traditional IRA; Roth 401(k); Roth IRA; RRSP; TFSA |
| Saving | Yearly 401(k) saving; Yearly IRA saving; Yearly RRSP saving; Yearly TFSA saving |
| Place | State; Province or territory |
| Home | Own or rent; Rent; Home value; Purchase age; Mortgage owed; Original mortgage; Mortgage rate; Mortgage length; Property tax; Home insurance; Home upkeep |
| Other loans | Other loans |
| Income later | Social Security; CPP; OAS |
| Health | Health insurance before 65 (Canada: Extra health and dental insurance); Medicare costs; Medical care you pay yourself |

**The catch-up share (US):** `catchupPctA/B` are in `open` but belong to no item, so they are never "needed". `answerKeys` copies `k401Pct`p to `catchupPct`p whenever it is given `k401Pct`p and `catchupPct`p is still open, on every call, unless `catchupPct`p is in the same `keys` (the assistant tool can send both). Answering `catchupPct`p itself ends that. `answerNone` on `saving401k`p goes through the same path.

- [ ] **Step 1: Write the failing tests.** Start each from `{ ...defaults, setupRecord: { open: allOpenKeys(), skipped: ['pension', 'match'], typical: [] } }`, on a copy. `US` below means `'stateTax' in defaults`.
  - `an old plan needs nothing`: without the key, `isTracked` is false, `neededItems` is `[]`, `isReady` is true, and `answerKeys`, `answerNone`, `reopenKeys` leave the state `toStrictEqual` to its copy.
  - `Partner B and the home wait for their questions`: at the start no needed id ends in `B`, and `rent`, `homeValue`, `propertyTax` are not needed. After `singlePerson = false` is answered, `ageB` is needed. After `tenure = 'rent'` is answered, `rent` is needed and `propertyTax` is not.
  - `one item left holds the plan`: answer every key, then for each id in `SETUP_ITEMS` that applies, reopen its keys: `neededItems(s).map((i) => i.id)` is `[id]` and `isReady` is false; answer them: ready. Run it for the three tenures, with `mortgage` 100000 and `mortgagePrincipal` 200000.
  - `a benefit needs its amount and its start age`: answering only `ssMonthlyA` (Canada `cppMonthlyA`) leaves the item needed; the start age too answers it; None alone answers it, writes 0 and leaves the start age.
  - `the original mortgage`: owed 280000 and original 0, both answered: `mortgagePrincipal` is needed. Original 280000: it is not. Owed raised to 300000: needed again.
  - `a change of plan asks again`: a ready single renter, made by answering only what `neededItems` lists until it is empty; `singlePerson = false` needs B's items; `tenure = 'own'` needs the home's.
  - `None is refused where it makes no sense`: `answerNone` returns false for `spending`, `mortgagePrincipal`, `mortgageRate`, `mortgageYears`, `rent`, `homeValue` and `buyAge`, and the state is unchanged.
  - `typical amounts`: US `healthcare` 18000 for a couple and 9000 for one person, `medicareYearly` 10000 and 5000; Canada `healthcare` 3000 and 1500. `answerTypical` writes the amount, answers the item and lists the key in `typical`; a later `answerKeys` takes it off. `medicalCare` returns false.
  - `health before 65` (US): ages 66 and 67, answered: `healthcare` is not needed; ages 66 and 60: needed; a single person of 66 with `ageB` 43: not needed.
  - `the catch-up share follows`: `k401PctA` set to 10, then 40, each with `answerKeys(s, ['k401PctA'])`: `catchupPctA` is 40. `catchupPctA` set to 100 and answered, then `k401PctA` 20: `catchupPctA` stays 100. Both open, set to 50 and 100 and answered in one call: `catchupPctA` stays 100.
  - `a moved retirement age`: `retireAgeA` answered at 40, `before` read with `ready: false`, then `ageA = 66` and `retireAgeA = 66`: returns `['retireAgeA']` and it is needed again. With `ready: true`: the same return, and it is not needed. When `retireAgeA` was still open: returns `[]`.
  - `left out`: `match` is named only while somebody works for wages; `answerNone(s, 'pension')` after `pensionYearlyA` 20000 takes pension off the list and leaves 0. `answerKeys(s, ['pensionYearlyA'])` and `answerKeys(s, ['matchA'])` each take their item off. One person with no pay is not named for a match, although `incomeB` is 100000.
- [ ] **Step 2: Run** `npx vitest run tests/unit/shared/setup-record.test.js`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement.** `setup-common-items.js` exports functions that build the shared items, so each country's table keeps the order above. `answerNone` writes a new array for `loans`, never the table's own. No module here imports the store. `SETUP_ITEMS`, `LEFT_OUT_ITEMS` and any other constant built by a call carry a `// load-time: <reason>` comment directly above.
- [ ] **Step 4: Run it again.** Expected: PASS in both projects.
- [ ] **Step 5: Run** `npm run analyze`, then `node tests/country_contract.js`, `node tests/core_purity.js`, `node tests/ui_cycles.js`, `node tests/engine_purity.js` and `node tests/module_names.js`. Expected: PASS.
- [ ] **Step 6: Commit** `Setup record: which inputs a new plan's owner has not answered`.

### Task 2: The fresh plan

**Files:**
- Create: `src/shared/core/inputs/fresh-plan.js`
- Test: `tests/unit/shared/fresh-plan.test.js`

**Interfaces:**
- Consumes: `allOpenKeys()`, `answerKeys`, `neededItems`, `isReady` (Task 1); `defaults` from `#country/core/seam-defaults`.
- Produces: `freshPlan() → state`, a new object on each call that shares no array with `defaults`.

Placeholders: every dollar amount and contribution percent among the open keys is 0, `catchupPctA/B` too; `ageA` and `ageB` are 18; `loans` is `[]`. The couple, retirement ages, state or province, tenure, purchase age, mortgage rate and length, and benefit start ages keep the default. The record is `{ open: allOpenKeys(), skipped: ['pension', 'match'], typical: [] }`.

- [ ] **Step 1: Write the failing tests.**
  - `every open amount is 0`: check the literal values above for each country.
  - `no example amount is left behind`: every numeric key of `defaults` that is at least 500 is 0 in the fresh plan, except `cashReserve`, `ltcYearlyA`, `ltcYearlyB` and the calendar years (keys ending in `Year`). A new default amount then fails this test until somebody decides about it.
  - `answers at the example's values give the example`: write `defaults[k]` for every key in `open`, answer them all, answer None for both left-out ids. `isReady` is true, and the state without `setupRecord` is `toStrictEqual` to a copy of `defaults`.
  - `calls are independent`: pushing to one plan's `loans` and `setupRecord.open` leaves the next `freshPlan()` and `defaults` unchanged.
- [ ] **Step 2: Run** `npx vitest run tests/unit/shared/fresh-plan.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `freshPlan`. **Step 4: Run it again.** Expected: PASS in both projects.
- [ ] **Step 5: Run** `npm run analyze` and commit `Fresh plan: a new plan with nothing answered`.

### Task 3: Loading it, and keeping it out of the results

**Files:**
- Modify: `src/shared/core/inputs/setup-record.js` (add `normalizeSetupRecord`), `src/us/ui/inputs/normalize-state.js`, `src/canada/core/inputs/normalize-state.js`
- Modify: `src/shared/core/projection/simulate.js` (`monteCarloSeed`), `src/us/core/cliff-plan/plan-fingerprint.js` (`fingerprintBody`), `src/canada/core/withdrawals/draw-plan.js` (`fingerprintOf`), `src/shared/ui/results/guidance.js` (`impactKey`), `src/shared/ui/install-test-hooks.js` (`__test_impactKey(s)`)
- Test: `tests/unit/shared/setup-record-load.test.js`, `test_guidance.js`

**Interfaces:**
- Produces: `normalizeSetupRecord(raw) → record | null`: `null` for `undefined` or `null`; else the three lists, each without unknown or repeated entries, `open` in table order. A list that is missing or not an array becomes: `open`, every key; `skipped`, both ids; `typical`, `[]`. Anything that is not a plain object gives the all-open record.
- `normalizeState` sets `s.setupRecord`, or deletes the key when the result is `null`, as it does for `marketScenario`.

The four modified functions add `setupRecord` to the keys they already take out by name, beside `guidanceGoals`. The raw `JSON.stringify(state)` comparisons (`planning.js`, the plan and claiming searches) and the result cache keys (`resultKey`, `successKey` in `simulate.js`) stay as they are. They hold `dismissedEstimates` today too: the cost is a run done again, never a different number.

- [ ] **Step 1: Write the failing tests.**
  - `a fresh plan loads as it is`: `normalizeState(freshPlan())`, with and without `{ save: true }`, is `toStrictEqual` to `freshPlan()`, also after a trip through JSON.
  - `an old plan gets no record`: `Object.hasOwn(normalizeState({}), 'setupRecord')` is false; the same for `{ setupRecord: null }`.
  - `an empty record stays`: `{ open: [], skipped: [], typical: [] }` comes back `toStrictEqual`.
  - `a damaged record is unanswered`: `'x'`, `5`, `[]` and `{ open: 'x' }` each give `open` `toStrictEqual` `allOpenKeys()`; unknown keys and repeats are dropped.
  - `a retirement age typed first survives a reload`: a fresh plan with `retireAgeA` 40, answered, still has 40, still answered, after `normalizeState` with `{ save: true }`.
  - `the record moves no result`: for a plan with `spending` 65000, with and without a record: equal `monteCarloSeed(2026, 1000, s)`, the country's fingerprints (US `planFingerprintJson` and `historyPlanFingerprint`, Canada `drawPlanFingerprint`), projection rows, and historical and Monte Carlo summaries from the uncached runs.
  - In `test_guidance.js` (`guidance.js` needs a page, so Vitest cannot load it), both planners: `__test_impactKey` gives the same text for a state with and without a record.
- [ ] **Step 2: Run** `npx vitest run tests/unit/shared/setup-record-load.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** A line in the seed's comment block names the new key and why.
- [ ] **Step 4: Run it again.** Expected: PASS in both projects. Then `npm run build` and `node tests/ui_scripts.js test_guidance.js`. Expected: PASS.
- [ ] **Step 5: Run** `npm run analyze` and commit `Load the setup record, and keep it out of the seed and the fingerprints`.

### Task 4: Docs and the full run

**Files:**
- Modify: `docs/architecture/inputs-and-ui.md` (a section "The setup record": the key, absent against empty, the item table, the catch-up rule, the age placeholder), `CLAUDE.md` (one line under "To add a field": a new personal input is in `SETUP_ITEMS`, or is a stated assumption), `docs/architecture/module-system.md` (its count of seam names), `docs/architecture/test-inventory.md`, `docs/next-batches-plan.md`

- [ ] **Step 1: Write them.**
- [ ] **Step 2: Run** `npx vitest run --sequence.shuffle` on the three new files. Expected: PASS.
- [ ] **Step 3: Run** `npm test`, then `npm run test:ui`. `engine-ratchet.test.js` timed out at 60 s on this machine on unchanged code: if it does, run that file alone with `--testTimeout=120000` and report both. Expected: PASS, and `git status` shows no changed file under `tests/snapshots`.
- [ ] **Step 4: Commit** `Docs: the setup record`.
