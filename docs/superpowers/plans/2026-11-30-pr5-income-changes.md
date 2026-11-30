# PR 5: Income changes list (US)

Spec: [feedback batch, piece 4](../specs/2026-11-29-feedback-batch-design.md#4-income-changes-us-first).
Index: [2026-11-29-feedback-and-assets-index.md](2026-11-29-feedback-and-assets-index.md). Branch `claude/pr-5-chat-3bd6a0` from
`main` (8c92a8a8, PR 4 #136 merged), targets `main`. Badge: US V215 (#136 holds V214). Canada: behaviour unchanged (golden,
snapshots and unit tests untouched, `normalizeState` adds no key). Its built file will differ slightly, because a few shared
modules gain a US-only entry (`LIST_ROW_TITLES`, `NAMED_LISTS`, `reset-plan.js`, the Monte Carlo seed), so no Canada badge bump.

Reviewed once by Opus (2026-11-30); its findings are folded in below. Revised the same day for the owner's "Unemployed" box (below), and the revision reviewed.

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

## Owner decisions (2026-11-30): the "Unemployed" box

The spec read $0 as a job loss. The owner chose an explicit box instead:

- **Each row has an "Unemployed" checkbox.**
  - **Unchecked:** the row's amount replaces that partner's pay. Employer coverage and the payroll premium continue, even at $0
    (unpaid leave, a sabbatical).
  - **Checked:** the pay field hides. In the row's years the partner has no wages, no contributions or match, no employer health
    plan and no payroll premium. Unemployment benefits are paid in the row's first year.
- **Benefit:** the user enters the weekly benefit (today's dollars), plus a weeks field (default 26, 0-52). The year's benefit is
  `weekly × weeks`, all in the row's start-age year (whole-year model; 52 weeks at most, so it never spills into a second year).
  It grows from today with the run's inflation (`factor`, the price level), as a state's maximum benefit roughly does.
- **Tax:** federal ordinary income (IRC §85), no payroll tax, not earned income (no 401(k)/IRA basis, not the child credit's earned
  income), in MAGI (ACA, IRMAA). **State: taxable everywhere for now** (some states, California, New Jersey and Pennsylvania among
  them, exempt it; the tip says so). It rides the not-earned stream path (`streamOtherA/B`), so every rule that reads that income
  reads the benefit, with no new tax code.
- **No job (the checked box) ends employer coverage.** This touches the three health sites above, and they are the complete set:
  every health rule reads `employerA/B` (`aca.js:54-64, 233`, the conversion ceiling at `run-projection.js:1023`,
  `magiThresholds`, `hcArgs`). Side effects, stated in the tip and in `us-health.md`:
  - `employerCoversSpouseA/B` (`aca.js:63-64`) ends the spouse's coverage too.
  - It unblocks the other partner's 162(l) deduction (`seAllowB`, `run-projection.js:519-520`).
  - At 65 or older, Medicare and IRMAA start that same year (`aca.js:233`).
  - A wage stream with a premium still covers the partner (`streams.coverA/B`).
- **A self-employed partner** can tick the box too: profit stops (self-employed people usually get no benefits, but the planner pays
  what is entered; the default is then 0, see Task 4).

## Task 1: state, defaults, normalizer, hashes

- `src/us/core/inputs/defaults.js`: `incomeChanges: []` beside `spendingTiers`.
- Normalizer, **US only** (Canada must not grow the key): a new `normalizeUsIncomeChanges(s, raw)` in
  `src/us/core/inputs/list-rules.js`, called from `src/us/ui/inputs/normalize-state.js` after `normalizeUsLumps`.
  - **Rows:** take `raw.incomeChanges` (an array; objects only), `.slice(0, LIST_MAX)`; a non-array becomes `[]`.
  - **Row shape:** `{ name, owner, unemployed, amount, benefitWeekly, weeks, startAge, endAge }`.
  - **Helpers:** `num` and `nameOf` are closure locals of `normalizeLists` (`lists.js:56`), so **copy** their rules into
    `list-rules.js` as small local functions, each with a one-line comment pointing at the original. Do not export them.
  - **Fields:**
    - `name`: as `nameOf`.
    - `owner`: `x.owner === 'B' ? 'B' : 'A'`.
    - `unemployed`: `x.unemployed === true`.
    - `amount`: `num(x.amount, 0, 0)` (kept while the box is ticked, so unticking restores it; the engine ignores it then).
    - `benefitWeekly`: `num(x.benefitWeekly, 0, 0)`.
    - `weeks`: `Math.round(num(x.weeks, 26, 0, 52))`.
    - `startAge`: `Math.round(num(x.startAge, 50, 0, 120))` (whole ages: the benefit is paid at `age === startAge`, so a
      fractional start would never pay).
    - `endAge`: `Math.round(num(x.endAge, 120, 0, 120))`. A blank end age means open-ended (the spec's "optional end age").
  - The editing path stores `Number(el.value)` and rounds only fields with `int: true` (`dynamic-list-editing.js:45-47`), so
    `startAge`, `endAge` and `weeks` carry `int: true` in Task 4, and the engine helper clamps weeks with `Math.min(52, r.weeks)`
    (a typed 60 is stored until the next load normalizes it).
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
  // The yearly base pay of partner `p` at age `age`, in today's dollars before income growth: 0 when the active change is
  // "Unemployed", its amount otherwise, else incomeA / incomeB.
  export function basePayAt(inputs, p, age) {
    const r = activeIncomeChange(inputs, p, age);
    return r === null ? (p === 'A' ? inputs.incomeA : inputs.incomeB) : r.unemployed ? 0 : r.amount;
  }
  // Partner `p`'s unemployment benefit at age `age`, in today's dollars: weekly × weeks in the start-age year of the active change
  // when it is "Unemployed", else 0. The caller multiplies by the year's price level and pays it only while the partner is under
  // the (death-clamped) retirement age.
  export function unemploymentBenefitAt(inputs, p, age) {
    const r = activeIncomeChange(inputs, p, age);
    return r !== null && r.unemployed && age === r.startAge ? r.benefitWeekly * Math.min(52, r.weeks) : 0;
  }
```

The benefit is paid only in the first year of the row that is active at its start age. A later-starting row that overrides it
there means no benefit (the latest-start rule), which is intended.

- It allocates nothing (hot path).
- A single person's `B` rows are never read: the callers ask for `B` only when not single.
- Death: the deceased partner's retirement age is death-clamped (`run-projection.js:334`, before `irmaaAppealTable` at 380), so
  `workingX` is false and no caller reads their pay. No survivor remap is needed, because pay is computed per partner before the
  profile remap.
- `tests/engine-purity.json`: nothing to register (no module-level mutable).

## Task 3: route the reads through the helpers

1. **Pay (`run-projection.js:403-406`).** One walk per partner per year:
   - `const chgA = workingA ? activeIncomeChange(inputs, 'A', age) : null` (B: `!singlePerson && workingB`, `ageB`).
   - `const payA = workingA ? (chgA === null ? inputs.incomeA : chgA.unemployed ? 0 : chgA.amount) * incomeFactor : 0`.
   - `seMainA = inputs.incomeKindA === 'self' ? payA : 0`, `wageA = inputs.incomeKindA !== 'self' ? payA : 0`.
   - With no rows this is `incomeA * incomeFactor`, the same operation, so it is bit-identical.
2. **"Has a job" (the Unemployed box).** This reduces exactly to today's code with no rows, and a $0 row without the box keeps
   coverage; another partner's row, or an inactive one, never changes it.
   - `jobA = workingA && inputs.incomeKindA !== 'self' && (chgA === null || !chgA.unemployed)`, with `chgA` from step 1. B likewise.
   - Use `jobA` / `jobB` in place of `workingX && kind !== 'self'` in `healthPremiumA/B` (437-438) and `employerA/B` (455-456).
   - Lookback (1173-1174): replace `(inputs.incomeKindA !== 'self' && age + 2 < retireAgeA)` with
     `(inputs.incomeKindA !== 'self' && age + 2 < retireAgeA && (r2A === null || !r2A.unemployed))`, where
     `r2A = activeIncomeChange(inputs, 'A', age + 2)` is computed only inside that branch (B: `ageB + 2`, `!singlePerson`).
2b. **The benefit.** After step 2: `uiA = chgA !== null && chgA.unemployed && age === chgA.startAge ? chgA.benefitWeekly *
   Math.min(52, chgA.weeks) * factor : 0` (B likewise with `chgB`, `ageB`), so it is paid only while `workingX` (alive, under
   the retirement age). It joins the not-earned path, **appended** so a run without it is bit-identical:
   - the cash flow: after `if (lumpYear) wages += lumpFlow;` (458-460), `if (uiA + uiB > 0) wages += uiA + uiB;`;
   - the profile (581-582): `streamOtherA: ... (as today) + (uiA > 0 ? uiA : 0)` written so that with `uiA === 0` the expression
     is today's to the bit (e.g. compute today's value into a local, then `uiA > 0 ? v + uiA : v`). B likewise.
   - Confirmed by the second review, these two entries carry it everywhere a not-earned stream goes:
     - `row.wages` (3065), and from `streamOtherA/B`, `buildTaxProfile` (`src/us/core/income/year-stages.js:158-159`) puts it in
       `otherA/B` and `extraA/B` (180, 245-246; survivor remap at 179);
     - from there, federal tax in all three branches and in two-return years, the state `sources.wages` (`federal-tax.js:265, 362,
       473, 515`; taxed in every state), `magiBase0` (683-685: ACA, IRMAA, the conversion ceiling) and `totalIncome` / `row.income`
       (1391, 1648);
     - `flowOwn`, so the guardrails (`recordOwnNeed` 49-58, `lambdaNeed` 1222-1224) see it as they see a stream.
     - Correctly left out: `extraIncome` / `streams.total` (read only at 458), `payrollTax` (1436), `retirementContributions`, the
       child credit's earned income, `benefitIncomeAt` (reads no streams) and the earnings test.
   - Row field: set `row.unemploymentBenefit` **only in a benefit year**, as `row.iraDeducted` and the inherited fields are set
     (`run-projection.js:3101-3110`). `tests/snapshot.js:10-12` hashes whole rows, so a key on every row would move every US
     baseline.
   - It is a per-year `const` computed before the MAGI passes: nothing goes into `scalarSnapshot`.
   - Confirmed by the review: all these values are `const`s computed before the MAGI passes (403-456), or once per year after
     `costAt` (1171-1174). Nothing goes into `scalarSnapshot`, and nothing allocates.
3. **Sankey (`sankey-columns.js:76-77, 90-91`).** `basePayAt(inputs, 'A', age) * incomeFactor` (B: `ageB`). The benefit is an
   `other` item, `Unemployment benefits` + `who(p)`, value `row.unemploymentBenefitA/B` (split the row field per partner if the
   Sankey needs it; still only in a benefit year). The Sankey's reconcile figure (`sankey-columns.js:104`) needs the new item.
   It appears in the cash-flow chart's matching band wherever not-earned stream income does.
4. **Cliff plan (`solver.js:383-384`).** `basePayAt(inputs, 'A', inputs.ageA + y) * factor` (B likewise).
5. **IRMAA appeal (`irmaa.js:31, 34`).** The work-stoppage event at retirement needs pay in the last working year:
   `basePayAt(ctx.inputs, 'A', retireAgeA - 1) > 0` replaces `ctx.inputs.incomeA > 0` (B likewise). `retireAgeA` here is the
   death-clamped one. An Unemployed row's own start is also a work stoppage under SSA's rules; making it an appeal event is a non-goal, noted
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
    - `fresh: () => ({ name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: <default>, weeks: 26,
      startAge: state.ageA + 1, endAge: 120 })`. `dyn.js` imports `state` (line 5). The benefit default is about half of
      Partner A's weekly pay capped at $600, `Math.min(600, Math.round(state.incomeA / 104))` (the highest state maximums are
      about $1,000-1,100 a week, most far lower), or 0 when Partner A is self-employed. It is set once, when the row is added (a
      later owner change does not reset it; the short text tells the user to check their state's estimate).
  - `fields`:
    - `name` (text, placeholder `e.g. Sabbatical`).
    - `owner` (select `[['A', 'Partner A'], ['B', 'Partner B']]`, `showIf: () => !state.singlePerson`).
    - `unemployed` (checkbox, label `Unemployed`, with a short tip: "No job in these years: no pay, no contributions and no
      employer health plan. Unemployment benefits are paid in the first year."). `kind: 'check'` (`dyn-fields.js:27, 110-111`);
      a toggle runs `apply()` and `dynApplyVisibility`, so the `showIf` fields below re-evaluate.
    - `amount` (money, label `New yearly pay`, short `In today's dollars`, step 1000, `showIf: (it) => !it.unemployed`).
    - `benefitWeekly` (money, label `Weekly unemployment benefit`, short `Today's dollars; check your state's estimate`, step 10,
      `showIf: (it) => it.unemployed`).
    - `weeks` (num, `int: true`, label `Weeks of benefits`, short `Paid in the first year`, min 0, max 52, step 1,
      `showIf: (it) => it.unemployed`).
    - `startAge` / `endAge` (num, `int: true`, labels `Starts at the partner's age` / `Ends at the partner's age`, short
      `Last age it applies`, min 18, max 120, step 1).
    - A note: `{ key: 'retireNote', kind: 'note', text: (it) => ({ text, warn }) }`, in the shape of the revolving note
      (`dyn-fields.js:80, 119-122`). When the row's start age is at or past its owner's retirement age, the text is
      `Starts at or after Partner A's retirement age (55): no effect.`, or `your retirement age` for a single person, with
      `warn: true`. Otherwise it is empty.
- Tip copy, written from what the engine does:

  > e.g. a promotion, a job loss or a gap between jobs. While a change is active, its pay replaces that partner's income above
  > and keeps growing at the annual income growth rate. Payroll tax, 401(k) and IRA contributions and the match follow it. A
  > change at $0 keeps the employer health plan (unpaid leave). Tick Unemployed for no job: no pay, no contributions and no
  > employer health plan (for the partner it covered too), so the marketplace applies (Medicare from 65) unless an income
  > stream's plan covers them. Unemployment benefits (weekly amount × weeks, in today's dollars, growing with inflation) are paid
  > in the change's first year (a change that has already started pays none). They are taxed as ordinary federal income with no payroll tax, count toward the ACA and IRMAA
  > income, and are taxed by your state (some states, such as California, New Jersey and Pennsylvania, do not tax them; the
  > planner does not yet model that). When two of a partner's changes overlap, the one that started later wins. After a change
  > ends, pay returns to the income above. Pay and benefits still end at the retirement age. Add as many as you need; remove one
  > with the × on its row.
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
3. **Job loss with an end.** An Unemployed row for one year with `benefitWeekly: 0`, on a W-2 household with a payroll premium:
   - In that year, `contributions`, `employerContrib`, `ficaTax` and `payrollPremiums` are 0.
   - `healthcare` is higher than in the no-row run's same year (the ACA premium applies).
   - In the next year, the figures equal the no-row run's.
   - The same row unticked at $0: `payrollPremiums` and `healthcare` equal the no-row run's (coverage kept), `contributions` 0.
3b. **The benefit.** Set `inflation: 0` and `incomeGrowth: 0` in this case so every growth factor is exactly 1.
   - An Unemployed row (weekly W an integer, 26 weeks, one year) gives the same rows as the same row with `benefitWeekly: 0` plus a
     not-earned income stream for that partner of `26 × W` over that one age, `{ kind: 'other', flat: true }` (a stream grows by
     its own rule, `itemGrowthFactor`, not inflation). Compare with `toStrictEqual` after deleting `unemploymentBenefit*` from
     the first run's rows, the only legitimate difference (the Sankey item keys differ too, but they are not row fields).
   - `weeks: 0` gives the `benefitWeekly: 0` run. A two-year row pays only in its first year.
   - A row at or past the retirement age pays nothing.
4. **No effect from a late row.** A row starting at or after the retirement age gives rows `toStrictEqual` to the no-row run's
   (uncached runs).
5. **Coverage untouched.** A non-empty list with `incomeB: 0` and no B row leaves B's coverage and premium as in the no-row run (the
   review's finding 2).
6. **Lookback.** A 63-year-old A with an Unemployed row at `age + 2`: `medA` is true in that year's lookback. Read it through
   whichever row field or test hook exposes the IRMAA lookback; if none does, compare the IRMAA charge two years on.
7. **Survivor.**
   - B has a row and A dies before it starts: B's wage follows the row (compare with a no-row run where `incomeB` is the row's
     amount).
   - B has a row and B dies before it starts: the run equals the no-row run.
   - Symmetry: identical partners and mirrored rows give A-dies equal to B-dies.
8. **The other readers.**
   - `benefitIncomeAt(ctx, y, false, factor, { retireAgeA, retireAgeB })` follows a row.
   - `irmaaAppealTable` drops the retirement event when an Unemployed or $0 row covers `retireAgeA - 1` (both mean no pay in the
     last working year, so no work stoppage at retirement: intended), and adds it for `incomeA: 0` with a paid row then.
   - `ssBeforeRetirementCase`: `incomeA: 0` plus a paid row after the claim gives a case. A paid base with an Unemployed row
     covering the whole window gives null. Pay only at or after full retirement age gives null.
9. **Hashes.** An empty list moves neither `monteCarloSeed` nor a stored plan's fingerprint (copy
   `tests/unit/us/fed-rate-change.test.js:223`); a non-empty list moves both.
10. **Normalizer.**
    - A bad owner becomes `'A'`, ages are clamped and rounded, a non-array becomes `[]`, and a blank `endAge` becomes 120.
    - `unemployed` is true only for `true`; `weeks` defaults to 26 and clamps to 0-52; `benefitWeekly` defaults to 0.
    - Canada's `normalizeState` produces no `incomeChanges` key.

Run the new file alone and shuffled (`npx vitest run tests/unit/us/income-changes.test.js --sequence.shuffle`), and on Node 22 and
Node 24.

Playwright: extend `test_dynamic_lists.js`. It loops over both planners (`FILES`, line 10), so the new checks run only for the US
page. They:
- add a row for one year and set A's pay to $0; after `__test_flushRender()`, check that `window.fireProjectionRows` changes that
  year's `contributions` and leaves `payrollPremiums` unchanged;
- tick Unemployed: the pay field hides and the benefit and weeks fields show; after `__test_flushRender()`, that year's
  `payrollPremiums` is 0 and `row.wages` rises by the benefit in the start year only;
- check that the row title reads `Income change 1`;
- check that the owner select hides for a single person;
- check that the after-retirement note appears when the start age is at or past the retirement age;
- remove the row and check that the rows are restored.

## Task 6: docs

- `README.md`: a feature-list line under income.
- `docs/architecture/lists.md`: the new list (US only), its normalizer, the helpers, the "latest start wins" rule, the Unemployed
  box, the benefit fields and the first-year rule (a row already started pays no benefit).
- `docs/architecture/engine.md`: one line where wages are described, saying base pay is read through `basePayAt` /
  `activeIncomeChange`.
- `CLAUDE.md` "Engine and run context": one invariant line. "A US base-pay read goes through `basePayAt` / `activeIncomeChange`
  (`src/us/core/income/income-changes.js`), never `inputs.incomeA` / `incomeB` directly."
- `docs/architecture/us-health.md` : an Unemployed income change ends employer coverage for its years, with the side effects listed
  under "Owner decisions", the benefit's tax treatment, and the appeal non-goal.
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
- State exemptions for unemployment benefits (taxable in every state for now), state maximum benefits, extended benefits past 52 weeks, and benefits for a self-employed partner beyond what is entered.
- An Unemployed row's start as an IRMAA appeal event.
- Labelling the Sankey wage item with a row's name.
- Changes to the print report and the export beyond what the generic list code already does.
- Changing how the earnings test is modelled.
