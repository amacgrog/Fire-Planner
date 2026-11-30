# PR 5: Income changes list (US)

Spec: [feedback batch, piece 4](../specs/2026-11-29-feedback-batch-design.md#4-income-changes-us-first).
Index: [2026-11-29-feedback-and-assets-index.md](2026-11-29-feedback-and-assets-index.md). Branch `claude/pr-5-chat-3bd6a0` from
`main` (8c92a8a8, PR 4 #136 merged), targets `main`. Badge: US V215 (#136 holds V214). Canada: behaviour unchanged (golden,
snapshots and unit tests untouched, `normalizeState` adds no key). Its built file will differ slightly, because a few shared
modules gain a US-only entry (`LIST_ROW_TITLES`, `NAMED_LISTS`, `reset-plan.js`, the Monte Carlo seed), so no Canada badge bump.

Reviewed once by Opus (2026-11-30); its findings are folded in below.

## What the code is today

Base pay is `inputs.incomeA` / `inputs.incomeB` (today's dollars) times `incomeFactor = (1 + incomeGrowth)^year`, read while the
partner is under the (death-clamped) retirement age. The reads this PR routes:

| Site | Reads | Today |
| --- | --- | --- |
| `src/us/core/projection/run-projection.js:403-406` | `seMainA/B`, `wageA/B` | `inputs.incomeX * incomeFactor` while `workingX` |
| `run-projection.js:437-438` | `healthPremiumA/B` | charged while `workingX` and not self-employed |
| `run-projection.js:455-456` | `employerA/B` (health coverage) | `workingX && kind !== 'self'` or a stream's cover |
| `run-projection.js:1173-1174` | Medicare at `age + 2` (the IRMAA lookback) | `kind !== 'self' && age + 2 < retireAge` |
| `src/us/core/income/sankey-columns.js:76-77, 90-91` | Sankey wage / self-employment items | `inputs.incomeX * incomeFactor` |
| `src/us/core/cliff-plan/solver.js:383-384` | `benefitIncomeAt` bridge check (rough) | `inputs.incomeX * factor` under retirement age |
| `src/us/core/healthcare/irmaa.js:31, 34` | the IRMAA appeal's work-stoppage event at retirement | `inputs.incomeX > 0` |
| `src/us/core/income/social-security.js` `ssBeforeRetirementCase` (~323), `ssSurvivorBeforeRetirementCase` (331) | the earnings-test warning | `inputs.incomeX > 0` |

The review's grep found no other base-pay read that should follow a change. The remaining reads are input-side only:
`render-group-summaries.js:37-40`, `print-report.js:109`, `guidance-fields.js:72` and `field-meta.js:12`. Everything downstream of
`wageA/B` and `seMainA/B` follows with no change:
- payroll tax;
- `retirementContributions` and the match;
- the IRA phase-out;
- SE tax;
- the profile's wages;
- the MAGI used for the conversion plan and the ACA.

`workingX` keeps its meaning (under the retirement age) for `k401Fractions` (`year-stages.js:73`), `accountStatuses` and
`row.workingA/B`, which is intended. The Sankey drops zero-value items (`sankey-columns.js:40`), so a $0 year shows no wage item.
The run cache keys on `JSON.stringify(ctx.inputs)` (`simulate.js:124`), which covers the list.

The Spending changes list (`spendingTiers`) is the pattern. Its parts:
- the shared normalizer `normalizeLists` (`src/shared/core/inputs/lists.js`);
- the DYN spec in `src/us/core/inputs/dyn.js`;
- the engine read `baseSpendingNominal` (the latest start among the active rows wins);
- the shared renderer `renderDynList(key)`.

## Decision for the owner (D1): does a $0 row end employer health coverage?

The spec says $0 is a job loss but says nothing about health coverage. Today coverage and the payroll premium follow `workingX`
(under the retirement age, W-2).

- **(a, recommended) A $0 row is "no job":** in its years a W-2 partner has no employer coverage from the main job and pays no
  payroll premium. A row above $0 keeps the coverage and the premium, as today. This touches the three health sites above, and
  they are the complete set: every health rule reads `employerA/B` (`aca.js:54-64, 233`, the conversion ceiling at
  `run-projection.js:1023`, `magiThresholds`, `hcArgs`). It also has these side effects (stated in the tip and in `us-health.md`):
  - `employerCoversSpouseA/B` (`aca.js:63-64`) ends the spouse's coverage too.
  - It unblocks the other partner's 162(l) deduction (`seAllowB`, `run-projection.js:519-520`).
  - At 65 or older, Medicare and IRMAA start that same year (`aca.js:233`).
  - A wage stream with a premium still covers the partner (`streams.coverA/B`).
- (b) Pay only: coverage and the premium continue through a $0 row. This is smaller, but a job loss would keep an employer plan the
  household no longer has. That understates healthcare in exactly the gap-year case the feature is for.

The plan below is written for (a); (b) drops step 2 of Task 3 and its tests.

## Task 1: state, defaults, normalizer, hashes

- `src/us/core/inputs/defaults.js`: `incomeChanges: []` beside `spendingTiers`.
- Normalizer, **US only** (Canada must not grow the key): a new `normalizeUsIncomeChanges(s, raw)` in
  `src/us/core/inputs/list-rules.js`, called from `src/us/ui/inputs/normalize-state.js` after `normalizeUsLumps`.
  - **Rows:** take `raw.incomeChanges` (an array; objects only), `.slice(0, LIST_MAX)`; a non-array becomes `[]`.
  - **Row shape:** `{ name, owner, amount, startAge, endAge }`.
  - **Helpers:** `num` and `nameOf` are closure locals of `normalizeLists` (`lists.js:56`), so **copy** their rules into
    `list-rules.js` as small local functions, each with a one-line comment pointing at the original. Do not export them.
  - **Fields:**
    - `name`: as `nameOf`.
    - `owner`: `r.owner === 'B' ? 'B' : 'A'`.
    - `amount`: `num(x.amount, 0, 0)`.
    - `startAge`: `num(x.startAge, 50, 0, 120)`.
    - `endAge`: `num(x.endAge, 120, 0, 120)`. A blank end age means open-ended (the spec's "optional end age").
  - No growth fields: a row always grows at `incomeGrowth` (spec). An end age below the start age is kept as an inactive row, as
    spending tiers keep it.
- `withoutListNames` (`lists.js` `NAMED_LISTS`): add `'incomeChanges'`. The loop skips a key that is not an array, so Canada behaves
  the same.
- `LIST_ROW_TITLES` (`src/shared/core/inputs/list-titles.js`): `incomeChanges: (i) => \`Income change ${i + 1}\``.
- **Hashes (the precedent of the fed-rate change and the SS keys, "spec 9's rule for every new key").** Without this step the new
  default key moves every US Monte Carlo seed and makes every saved cliff plan stale.
  - `monteCarloSeed` (`src/shared/core/projection/simulate.js:63`): destructure `incomeChanges` out of `rest`. Then re-add it to the
    hashed object only when it is a non-empty array, appended after the rest, so a plan with changes gets its own seed. Extend the
    comment block above the function in its style.
  - `fingerprintJson` (`src/us/ui/results/plan-optimizer.js:47`): destructure `incomeChanges` likewise, and set
    `out.incomeChanges = incomeChanges` only when it is non-empty. Extend the comment above it.
- Copies of the lists: `src/shared/ui/plans/reset-plan.js:26` makes a fresh array per list (a DYN add pushes into the state
  array). Add `...(defaults.incomeChanges ? { incomeChanges: defaults.incomeChanges.map((t) => ({ ...t })) } : {})`. Grep
  `spendingTiers: ` / `children: defaults` / `.map((t) => ({ ...t }))` under `src/` for any other copy (undo, load, the wizard, the
  MCP tool) and add the key the same way where a copy is made. A copy made through `normalizeState` needs nothing.

## Task 2: the engine helpers

New module `src/us/core/income/income-changes.js` (line 1 purpose comment), DOM-free and store-free:

```js
// Income changes (US): the change active for a partner at an age, and the base pay in force

  // The income change of partner `p` ('A' | 'B') active at the partner's own age `age`: the one that started latest among those
  // active (start age through end age, inclusive; the spending tiers' rule); on a tie of start ages, the first row. null when none
  // is active or the list is missing (a hand-built test profile).
  export function activeIncomeChange(inputs, p, age) {
    const rows = inputs.incomeChanges;
    let best = null;
    if (rows !== undefined)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r.owner === p && age >= r.startAge && age <= r.endAge && (best === null || r.startAge > best.startAge)) best = r;
      }
    return best;
  }
  // The yearly base pay of partner `p` at age `age`, in today's dollars before income growth: the active change's amount, else
  // incomeA / incomeB.
  export function basePayAt(inputs, p, age) {
    const r = activeIncomeChange(inputs, p, age);
    return r === null ? (p === 'A' ? inputs.incomeA : inputs.incomeB) : r.amount;
  }
```

- It allocates nothing (hot path).
- A single person's `B` rows are never read: the callers ask for `B` only when not single.
- Death: the deceased partner's retirement age is death-clamped (`run-projection.js:334`, before `irmaaAppealTable` at 380), so
  `workingX` is false and no caller reads their pay. No survivor remap is needed, because pay is computed per partner before the
  profile remap.
- `tests/engine-purity.json`: nothing to register (no module-level mutable).

## Task 3: route the reads through the helpers

1. **Pay (`run-projection.js:403-406`).**
   - `const payA = workingA ? basePayAt(inputs, 'A', age) * incomeFactor : 0`; B the same with `ageB` and
     `!singlePerson && workingB` as today.
   - `seMainA = inputs.incomeKindA === 'self' ? payA : 0`, `wageA = inputs.incomeKindA !== 'self' ? payA : 0`.
   - With no rows this is `incomeA * incomeFactor`, the same operation, so it is bit-identical.
2. **(D1a) "Has a job".** This reduces exactly to today's code with no rows: `incomeA: 0` with no rows keeps today's coverage, and
   another partner's row, or an inactive one, never changes it.
   - `const chgA = workingA ? activeIncomeChange(inputs, 'A', age) : null`, then
     `jobA = workingA && inputs.incomeKindA !== 'self' && (chgA === null || chgA.amount > 0)`. B likewise. `chgA` can also give
     the pay in step 1 (`chgA === null ? inputs.incomeA : chgA.amount`), so one walk serves both.
   - Use `jobA` / `jobB` in place of `workingX && kind !== 'self'` in `healthPremiumA/B` (437-438) and `employerA/B` (455-456).
   - Lookback (1173-1174): replace `(inputs.incomeKindA !== 'self' && age + 2 < retireAgeA)` with
     `(inputs.incomeKindA !== 'self' && age + 2 < retireAgeA && (r2A === null || r2A.amount > 0))`, where
     `r2A = activeIncomeChange(inputs, 'A', age + 2)` is computed only inside that branch (B: `ageB + 2`, `!singlePerson`).
   - Confirmed by the review: all these values are `const`s computed before the MAGI passes (403-456), or once per year after
     `costAt` (1171-1174). Nothing goes into `scalarSnapshot`, and nothing allocates.
3. **Sankey (`sankey-columns.js:76-77, 90-91`).** `basePayAt(inputs, 'A', age) * incomeFactor` (B: `ageB`).
4. **Cliff plan (`solver.js:383-384`).** `basePayAt(inputs, 'A', inputs.ageA + y) * factor` (B likewise).
5. **IRMAA appeal (`irmaa.js:31, 34`).** The work-stoppage event at retirement needs pay in the last working year:
   `basePayAt(ctx.inputs, 'A', retireAgeA - 1) > 0` replaces `ctx.inputs.incomeA > 0` (B likewise). `retireAgeA` here is the
   death-clamped one. A $0 row's own start is also a work stoppage under SSA's rules; making it an appeal event is a non-goal, noted
   in `us-health.md`.
6. **Earnings-test warning (`ssBeforeRetirementCase` / `ssSurvivorBeforeRetirementCase`).** The withholding runs from the claim to
   the lower of the retirement age and full retirement age (`social-security.js:318-327`).
   - Replace `incomeX > 0` with "some pay at an age `a` with `floor(start) <= a < min(retire, fra)`", a short loop over `basePayAt`.
   - This is not a hot path: it runs only for the warning.
   - With no rows it equals `incomeX > 0` whenever the existing `start < retire && start < fra` test passes, so keep that test
     first and the loop after it.

## Task 4: the list in the sidebar

- `src/us/core/inputs/dyn.js`: add `DYN.incomeChanges` beside `spendingTiers`.
  - Spec keys:
    - `container: 'incomeChangeFields'`, `prefix: 'incChg'`, `noun: 'income change'`;
    - `rowTitle: LIST_ROW_TITLES.incomeChanges`, `addLabel: '+ Add an income change'`;
    - `note: 'Age-based changes to pay: a raise, a job loss, a gap between jobs.'`, `tip` (below);
    - `fresh: () => ({ name: '', owner: 'A', amount: 0, startAge: state.ageA + 1, endAge: 120 })`. `dyn.js` imports `state`
      (line 5).
  - `fields`:
    - `name` (text, placeholder `e.g. Sabbatical`).
    - `owner` (select `[['A', 'Partner A'], ['B', 'Partner B']]`, `showIf: () => !state.singlePerson`).
    - `amount` (money, label `New yearly pay`, short `In today's dollars; $0 = no job`, step 1000).
    - `startAge` / `endAge` (num, labels `Starts at the partner's age` / `Ends at the partner's age`, short `Last age it
      applies`, min 18, max 120, step 1).
    - A note: `{ key: 'retireNote', kind: 'note', text: (it) => ({ text, warn }) }`, in the shape of the revolving note
      (`dyn-fields.js:80, 119-122`). When the row's start age is at or past its owner's retirement age, the text is
      `Starts at or after Partner A's retirement age (55): no effect.`, or `your retirement age` for a single person, with
      `warn: true`. Otherwise it is empty.
- Tip copy, written from what the engine does:

  > e.g. a promotion, a job loss or a gap between jobs. While a change is active, its pay replaces that partner's income above
  > and keeps growing at the annual income growth rate. Payroll tax, 401(k) and IRA contributions and the match follow it. $0
  > means no job: no pay and no contributions. For W-2 pay it also means no employer health plan (for the partner it covered too),
  > so the marketplace applies (Medicare from 65) unless an income stream's plan covers them. When two of a partner's changes
  > overlap, the one that started later wins. After a change ends, pay returns to the income above. Pay still ends at the
  > retirement age. Add as many as you need; remove one with the × on its row.

  Under D1b, drop the health sentence.
- `src/us/index.html`: put `<div id="incomeChangeFields"></div>` at the end of the "Income" group (`data-cat="income" open`, which
  opens at the tail of the `timelineGroupState` partial), after the `incomeGrowth` field and before that group's `</details>`.
- Rendering: add `renderDynList('incomeChanges')` to US `syncControls` (`src/us/ui/inputs/sync-controls.js`, beside the loans
  render at line 38; import `renderDynList` from the shared module).
  - `syncControls` runs on load, undo, reset, scenario and MCP, and `ageA/B`, `retireAgeA/B` and `singlePerson` call
    `resync: true` (`src/us/ui/inputs/fields.js:21-26, 141`). So the note and the owner select refresh when a retirement age or
    the household changes.
  - Editing a row calls `dynApplyVisibility` (`dynamic-list-editing.js:49`), which refreshes the note on the row's own edits.
  - Add nothing to the shared `dynamic-lists.js` or `sync-contribution-controls.js`.
- `src/us/ui/inputs/render-group-summaries.js` `incomeGroupState`: append ` · 1 change` / ` · N changes` when the list is
  non-empty.
- Mobile check (390×844): no horizontal scroll with two rows open.

## Task 5: tests

Vitest file `tests/unit/us/income-changes.test.js`, following CLAUDE.md's Vitest rules (world helper, exact comparisons).
Expected engine values come from **a second run in the same process**, never a `Math.pow` literal (rule 6). The workhorse
comparison: a single person, `healthPremiumA: 0`, no streams. In the row's years, the run with a row at amount X has the same
projection-row figures as the no-row run with `incomeA: X`, and outside them it has the no-row run's figures. For other fields,
compare named row fields between runs. Cases:

1. **Helpers.**
   - `basePayAt` / `activeIncomeChange` with no rows gives `incomeA` / null.
   - An active row gives its amount; outside its window, `incomeA`.
   - Two overlapping rows: the later start wins; on a tie, the first row.
   - A `B` row never changes `A`.
   - A missing `incomeChanges` key reads as none.
2. **Promotion.** A row for A from `ageA + 3`: the workhorse comparison holds for the per-year figures (`contributions`,
   `employerContrib`, `ficaTax`) in the row's years and in the years before it.
3. **Job loss with an end.** A $0 row for one year, on a W-2 household with a payroll premium:
   - In that year, `contributions`, `employerContrib`, `ficaTax` and `payrollPremiums` are 0.
   - Under D1a, `healthcare` is higher than in the no-row run's same year (the ACA premium applies).
   - In the next year, the figures equal the no-row run's.
4. **No effect from a late row.** A row starting at or after the retirement age gives rows `toStrictEqual` to the no-row run's
   (uncached runs).
5. **Coverage untouched.** A non-empty list with `incomeB: 0` and no B row leaves B's coverage and premium as in the no-row run (the
   review's finding 2).
6. **Lookback (D1a).** A 63-year-old A with a $0 row at `age + 2`: `medA` is true in that year's lookback. Read it through
   whichever row field or test hook exposes the IRMAA lookback; if none does, compare the IRMAA charge two years on.
7. **Survivor.**
   - B has a row and A dies before it starts: B's wage follows the row (compare with a no-row run where `incomeB` is the row's
     amount).
   - B has a row and B dies before it starts: the run equals the no-row run.
   - Symmetry: identical partners and mirrored rows give A-dies equal to B-dies.
8. **The other readers.**
   - `benefitIncomeAt(ctx, y, false, factor, { retireAgeA, retireAgeB })` follows a row.
   - `irmaaAppealTable` drops the retirement event when a $0 row covers `retireAgeA - 1`, and adds it for `incomeA: 0` with a paid
     row then.
   - `ssBeforeRetirementCase`: `incomeA: 0` plus a paid row after the claim gives a case. A paid base with a $0 row covering the
     whole window gives null. Pay only at or after full retirement age gives null.
9. **Hashes.** An empty list moves neither `monteCarloSeed` nor a stored plan's fingerprint (copy
   `tests/unit/us/fed-rate-change.test.js:223`); a non-empty list moves both.
10. **Normalizer.**
    - A bad owner becomes `'A'`, ages are clamped, a non-array becomes `[]`, and a blank `endAge` becomes 120.
    - Canada's `normalizeState` produces no `incomeChanges` key.

Run the new file alone and shuffled (`npx vitest run tests/unit/us/income-changes.test.js --sequence.shuffle`), and on Node 22 and
Node 24.

Playwright: extend `test_dynamic_lists.js`. It loops over both planners (`FILES`, line 10), so the new checks run only for the US
page. They:
- add a row and set A's pay to $0 for one year;
- after `__test_flushRender()`, check that `window.fireProjectionRows` changes that year's `contributions`;
- check that the row title reads `Income change 1`;
- check that the owner select hides for a single person;
- check that the after-retirement note appears when the start age is at or past the retirement age;
- remove the row and check that the rows are restored.

## Task 6: docs

- `README.md`: a feature-list line under income.
- `docs/architecture/lists.md`: the new list (US only), its normalizer, the helpers and the "latest start wins" rule.
- `docs/architecture/engine.md`: one line where wages are described, saying base pay is read through `basePayAt` /
  `activeIncomeChange`.
- `CLAUDE.md` "Engine and run context": one invariant line. "A US base-pay read goes through `basePayAt` / `activeIncomeChange`
  (`src/us/core/income/income-changes.js`), never `inputs.incomeA` / `incomeB` directly."
- `docs/architecture/us-health.md` (D1a): a $0 income change ends employer coverage for its years, with the side effects listed
  under D1, and the appeal non-goal.
- `docs/architecture/test-inventory.md`: the new Vitest file and the extended UI script.
- `npm run analyze` (new module); the index's row 5 → this plan; badge V215 in `src/us/index.html`.

## Task 7: checks

- `npm test`: golden, Monte Carlo and snapshots unchanged, since no fixture has the list and the hashes skip an empty one.
  `tests/snapshots/ui_us.json` may move for the new container and summary. Inspect that the only change is the new markup, and run
  `npm run snapshot:update` only for that, saying so in the commit.
- These UI scripts: `node test_dynamic_lists.js`, `node test_income_streams.js`, `node test_self_employment.js`,
  `node test_sankey.js`, `node test_irmaa_appeal.js`, `node test_ss_before_retirement_warning.js`, `node test_plan_optimizer.js`
  (fingerprint), then `npm run test:ui`.
- Canada: golden, snapshots and unit tests unchanged.
- Mobile check.

## Non-goals

- A Canada port (later, per the spec).
- A growth rate of an income change's own.
- A $0 row's start as an IRMAA appeal event.
- Labelling the Sankey wage item with a row's name.
- Changes to the print report and the export beyond what the generic list code already does.
- Changing how the earnings test is modelled.
