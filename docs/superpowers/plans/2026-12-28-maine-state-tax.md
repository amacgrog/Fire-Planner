# Maine State Tax Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: **reviewed by Opus on 2026-12-28 and revised; waits for the owner's two decisions. Nothing is built.** What the review changed is at the end.

**Goal:** The planner's Maine tax shrinks the pension and standard deductions with income, as the law does, and stops deducting Roth conversions.

**Architecture:** Three row options in `STATE_RULES`, read by `stateIncomeTax`, set by Maine only. The two shrinking deductions share one small helper: a share that falls in a straight line from an inflation-adjusted start over a **fixed** number of dollars. Every other state takes the path it takes today.

**Tech stack:** plain ES modules, Vitest, the generated state-rule table.

**Spec:** `docs/validation/2026-12-28-state-tax-official-pages.md` (Maine rows), with the statute text below.

## The law (read on the official pages on 2026-12-28)

| Rule | Text |
|---|---|
| Standard deduction, 36 M.R.S. 5124-C(2) | The **total** standard deduction, the extra at 65 included, is reduced by the fraction (Maine income less the start) / $75,000 single, $112,500 head of household, $150,000 joint, at most 1. Only the start is adjusted for inflation (5403(4)). It goes on from 2027, when the deduction is the federal one (5124-C(1-D)) |
| Start, 2026 worksheet | $102,250 / $153,400 / $204,550 |
| Pension deduction, 5122(2)(M-3) and 2025 Schedule 1S, lines P1 to P8 | Take the smaller of the pension income and the cap less Social Security, **then** reduce it by (federal income less the start) / $100,000, at most 1. Only the start is adjusted (5403(11)) |
| Start | 2025: $125,000 / $187,500 / $250,000. 2026: not found in a form |
| Conversions, 2025 general instructions, printed page 7 | "a deduction may not be taken when a taxpayer converts a traditional IRA to a Roth IRA" |

**The 2026 pension starts used here: $127,800 / $191,700 / $255,600.** Worked out, not read: Maine's personal exemption phase-out moves by the same price index from the same months, and it went from $333,450 / $400,100 (2025) to $341,000 / $409,150 (2026), a factor of 1.02256 to 1.02269. Rounded down to $50, that gives $127,800 for one person; $191,700 or $191,750 for a head of household; $255,600 or $255,650 for a couple. The lower one is used: at most $50 off, under $4 of tax for a couple. PolicyEngine has $127,900 / $255,800.

**2027.** Maine's 2027 schedule entry needs its own starts, or they stay a year behind prices for good: its other fields move the income-limit family to 2027. Worked out the same way, with the published 2027 surcharge start (a factor of 1.0304 to 1.03043), rounded down to $50, the lower one where two fit. All are marked `estimated`:

| 2027 | Single | Head of household | Joint |
|---|---|---|---|
| Standard deduction | $105,350 | $158,050 | $210,750 |
| Pension deduction | $131,700 | $197,550 | $263,400 |
| Personal exemption (decision 2) | $351,350 | $386,450 | $421,550 |

The pension cap is twelve times the highest Social Security benefit at full retirement age (5122(2)(M-2)(2)(d)(iv)): $4,152 x 12 = $49,824 for 2026. For 2027 news articles that cite Social Security's fact sheet give $4,188, so **$50,256**: an estimate until someone has seen the sheet itself.

## Decisions for the owner

1. **Stop deducting Roth conversions (Task 4)?** [Maine's 2025 instructions](https://www.maine.gov/revenue/sites/maine.gov.revenue/files/inline-files/25_1040me_gen_instr_w_cover_pg.pdf), printed page 7: "Note that a conversion of benefits from one account to another does not qualify for the pension income deduction. For example, a deduction may not be taken when a taxpayer converts a traditional IRA to a Roth IRA."
   - For: it is what the tax office tells people to do, and today the planner shows up to about $4,400 a year too little for each person.
   - Against: the statute counts IRA benefits "reported as individual retirement account distributions for federal income tax purposes", and a conversion is reported that way. So the law could be read the other way.
   - *Recommended: yes.* Following the instruction can only make the planner too careful, not too hopeful. Task 4 starts after your yes; the others don't depend on it.
2. **Shrink the personal exemption as well (Task 3)?** It shrinks from $341,000 of Maine income ($409,150 joint), worth at most about $760 a year for a couple, more above $1.5 million. Leaving it out makes the tax too **low**. The rule is the same straight line, and the 2026 amounts were read on an official page. *Recommended: yes* (the first draft said no): it is a few lines, and it completes the three.

## Global Constraints

- US only. No other state's tax may change by a cent, and Maine's may change only above the starts or in a year with a conversion.
- Hot path: no allocation in `stateIncomeTax`; a row without the option pays one test of a compiled field.
- `stateIncomeTax` keeps nothing from `sources`; the state's rules read no federal deduction or federal tax.
- The tests use the real `me` row, not only synthetic rows.
- Hand-computed expected values stay literals. Tolerance half a cent, as in the suites named.
- Never commit a real household's figures.
- `STATE_RULES` changes need `node scripts/gen-state-rules.js` (the guards check its output).
- Version badge US V332 to V333 (or the next free number at merge).
- Snapshot baselines are updated only if a Maine household is in them; expected: none.
- Full run on GitHub on the final commit; independent review by Opus.

## Review Focus

1. A person of 65 whose income passes the whole range: the extra at 65 goes to zero with the rest, not only the basic amount (Task 1).
2. Later years: the starts keep up with prices in a plan that begins in 2026 and in one that begins in 2027, and the ranges stay fixed (Tasks 1 to 3).
3. 2027 and later, when the deduction is the federal one: the shrinking must still apply (Task 1).
4. Taxable Social Security: it is exempt in Maine, so it doesn't count for the standard deduction, but it does count toward the federal income of the pension rule (Task 2).
5. A year with a conversion **and** a withdrawal: only the withdrawal is deducted, for IRA and 401(k) money, before and after 59 and a half (Task 4).

---

### Task 1: The standard deduction shrinks

**Files:**
- Modify: `src/us/core/tax/state-tax.js` (`compileRow`, `stateIncomeTax`), `src/us/core/tax/state-rules.js` (the field comment at the top, the `me` row and its 2027 schedule entry), `scripts/gen-state-rules.js` (text), `tests/unit/us/state-rules.test.js` (shape check)
- Test: `tests/unit/us/state-maine.test.js` (new; the `states()` and `near` pattern of `state-audit-2026.test.js`, counted)

**Interfaces:**
- Produces: row option `standardDeductionPhase: { kind: 'fraction', start: {single, mfj, hoh}, width: {single, mfj, hoh}, withSenior: true }`; helper `phaseLeft(income, start, width)` returning `1 - min(1, max(0, (income - start) / width))`, used by Task 2.

- [ ] **Step 1: Write the failing tests.** Ages 50 unless given, no inflation, 2026:

| Case | Tax |
|---|---|
| single, wages 102,250 | 5,289.675 (as today) |
| single, wages 152,250 (two thirds gone, 5,233.33 left) | 9,613.0417 |
| the same at 70 (5,916.67 of 17,750 left) | 9,564.1833 |
| single, wages 177,250 (all gone) | 11,774.725 |
| joint, both 70, wages 279,550 (half gone, 17,350 of 34,700 left) | 16,949.325 |
| head of household, wages 209,650 (half gone) | 12,989.4625 |
| a plan that starts in 2027, single, wages 142,850 (half gone) | 8694.8750 |

  Also:
  - 2027 (plan starts in 2027, wages 300,000, single, 40): equals the tax on 300,000 − 5,450, so the federal deduction is gone.
  - The real `me` row in a 2026 plan with 3% inflation: year index 1 gives the 2027 figure above (the start is 105,350, not 102,250), and index 2 starts at 105,350 x 1.03 with the width still 75,000. The second is worked by hand in the comment.
- [ ] **Step 2: Run** `npx vitest run tests/unit/us/state-maine.test.js`. Expected: every case above the start fails.
- [ ] **Step 3: Implement.** In `stateIncomeTax`, work out the share once from `agi` (state income after the state's own subtractions) with the start times `fCt`. Multiply the deduction by it after both branches (own and federal), and the `perSenior` amount when `withSenior`. A row of this kind must not enter `statePhasedDeduction`. Maine's `me` row: `start: { single: 102250, mfj: 204550, hoh: 153400 }`, `width: { single: 75000, mfj: 150000, hoh: 112500 }`. The 2027 entry repeats the field with the 2027 starts and the same widths, and its `estimated` text names them.
- [ ] **Step 4:** Add the kind to the shape check and to the generator's text, run `node scripts/gen-state-rules.js`, then `npx vitest run tests/unit/us/state-maine.test.js tests/unit/us/state-rules.test.js tests/unit/us/state-mechanisms.test.js tests/unit/us/state-2027.test.js tests/unit/us/tax-caches.test.js`. The existing Maine surcharge case in `state-2027.test.js` (wages 1,122,050) changes by design: work the new figure out by hand (no standard deduction left, 16,600 more taxed at 9.15%: 79,506.225 + 1,518.90 = 81,025.125). `state-rules.test.js` asserts an exact number of checks (`NEW_COUNT`): a new check per row changes it, here and in the later tasks. Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 2: The pension deduction shrinks

**Files:** as Task 1.

**Interfaces:**
- Consumes: `phaseLeft` from Task 1.
- Produces: `retirementExclusion.phaseOut: { start: {single, mfj, hoh}, width: 100000 }` (optional, `perPerson` only; the income is always the federal one).

- [ ] **Step 1: Write the failing tests** (single, 62, 2026; pension 49,824):

| Case | Tax |
|---|---|
| wages 60,000 (federal income 109,824) | 2,372.20 (as today) |
| wages 127,976 (federal income 177,800: half the pension deduction left) | 9,668.2078 |
| wages 177,976 (federal income 227,800: none left) | 15,389.05 |
| head of household, wages 191,876 | 13,606.6663 |
| joint, both 62, only A has the pension, wages 255,776 | 17,165.6998 |
| a plan that starts in 2027: pension 50,256, federal income 181,700 (half left) | 9893.1532 |

  The second is also the test of the order: Maine income is 152,888 after the shrunken pension deduction, and that sets what is left of the standard deduction (5,099.78).

  Also:
  - Taxable Social Security of 20,000 raises the federal income, and all benefits received lower the cap. Worked by hand in the comment.
  - The real row in a 2026 plan with 3% inflation, year index 1 and 2: index 1 gives the 2027 figure above, index 2 has the start and the cap times 1.03 and the width still 100,000.
- [ ] **Step 2: Run.** Expected: the cases above the start fail.
- [ ] **Step 3: Implement.** Multiply the whole result of the per-person exclusion by `phaseLeft(fedAgi, start * fRe, width)` (the retirement family, which the rules' header names for pension income tests). The function gets neither today: pass `fedAgi` in, because its `agi` argument leaves out Maine's exempt Social Security; `compileRow` sets `readsFederalAgi` for a row with the option, and `EXCLUDED[0..1]` get the same factor. `fedAgi` is worked out before the exclusion today; keep it so. Maine: `start: { single: 127800, mfj: 255600, hoh: 191700 }`; the 2027 entry repeats the whole `retirementExclusion` with the 2027 starts and the cap of 50,256, both named in `estimated`. First look the $4,188 up on Social Security's own 2027 fact sheet; if the site refuses, say so in the note.
- [ ] **Step 4:** Shape check (`EXCLUSION_OPTIONAL`), generator text, `node scripts/gen-state-rules.js`, the test files of Task 1. Expected: all pass.
- [ ] **Step 5:** `npx vitest run tests/unit/us/outside-answers.test.js`, and print Maine's 24 gaps against the frozen answers. The earlier model of the same rules (`docs/validation/outside-check/state-causes.mjs`, `me`) got them within $5; with $5,300 and $127,800 here against PolicyEngine's $5,250 and $127,900, small gaps remain; the review's trial build had all 24 within $7.20. Every gap over $10 is explained or is a bug. Then raise Maine's line in `LIMITS` (now `[13, 4942]`) and the three totals (683, 801, 913) to the counts found (the trial build: 692, 812, 922). The frozen answers themselves are never edited.
- [ ] **Step 6: Commit.**

### Task 3: The personal exemption shrinks (only with decision 2)

**Files:** as Task 1.

**Interfaces:**
- Consumes: `phaseLeft`.
- Produces: `exemptionPhaseOut: { kind: 'fraction', start: {single, mfj, hoh}, width: 125000 }`, on the state income (36 M.R.S. 5126-A(2)).

- [ ] **Step 1: Write the failing tests** (2026, age 50, wages only): single 403,500 (half of 5,300 left) = 28,141.075; joint 471,650 (half of 10,600 left) = 32,303.950; both at the start of the range (341,000 and 409,150) as before the task.
- [ ] **Step 2: Run.** Expected: the two cases inside the range fail.
- [ ] **Step 3: Implement,** with `start: { single: 341000, mfj: 409150, hoh: 375050 }` and the 2027 starts in the 2027 entry. The surcharge case of Task 1 loses its exemption too: 81,025.125 + 5,450 x 9.15% = 81,523.800.
- [ ] **Step 4:** Shape check, generator, tests. Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 4: A Roth conversion is not deducted (only with decision 1)

**Files:** as Task 1, and `tests/unit/us/conversion-state-tax.test.js` (its header comment and count), `docs/architecture/us-state-tax.md`.

**Interfaces:**
- Consumes: `sources.convA/B` and `sources.conv401kA/B`, which `taxFor` fills today. `stateReadsK401` is already true for Maine through `planFrom`, so the year loop needs no change; a test proves it.
- Produces: `retirementExclusion.applies.conversionTaxed: true`. A row may not set it together with `conversionExempt`.

- [ ] **Step 1: Write the failing tests** (single, 2026, through `taxFor`, as that file does):

| Case | Tax |
|---|---|
| 62, wages 60,000, IRA conversion 49,824 | 5,944.5786 (today 2,372.20) |
| 62, wages 60,000, withdrawal 49,824, no conversion | 2,372.20 (as today) |
| 62, wages 40,000, conversion 30,000 and withdrawal 20,000 | 3,047.20 |
| 62, gains 40,000, conversion 49,824 | 4,401.216 |
| 57, wages 60,000, 401(k) conversion 49,824 | 5,944.5786 |
| 57, wages 40,000, 401(k) conversion 30,000 and 401(k) withdrawal 20,000 | 3,047.20 |
| joint, 62 and 62, wages 120,000, conversion 99,648 (half each) | 11,887.7338 |
| 57, wages 40,000, **IRA** conversion 30,000 and 401(k) withdrawal 20,000 | 3,047.20 |
| 76, wages 40,000, required distribution 20,000, conversion 30,000 | 2,908.825 |
| two returns, 62 and 62, wages 40,000 each, conversion 60,000 and withdrawal 40,000, half each | 6,094.40 |

  Also one whole-plan run: a Maine plan with fixed conversions at 62 owes more state tax in those years than before the change by the figure worked out by hand, and Pennsylvania's and Rhode Island's cases in the file don't move.
- [ ] **Step 2: Run.** Expected: every case with a conversion fails, the withdrawal case passes.
- [ ] **Step 3: Implement** in `stateRetirementExclusion`: when the flag is set, the filer's traditional amount is `retirement - conv` from `tradFrom`, and `min(retirement - conv, retirement401k - conv401k)` from `planFrom`, never under 0. Replace the comment "none today" beside the employer-plan rule: Maine was one.
- [ ] **Step 4:** Shape check (`APPLIES`, and the pair that may not go together), generator, tests. Expected: all pass.
- [ ] **Step 5: Look at one plan by hand:** the conversion search on an invented Maine household, before and after. It should convert the same or less while the deduction was the reason, and the answer is written in the pull request.
- [ ] **Step 6: Commit.**

### Task 5: What the user reads, and the records

**Files:** the `me` row's `notes`; `docs/help/pages/validation/state-tax.md`, `docs/help/pages/validation/trust.md`, `docs/help/register.json`, `docs/help/figure-sources.js` (Maine's sources), `docs/validation/README.md` (the one-line summary, the State income tax row, to-do 14), `docs/validation/2026-12-28-state-tax-by-state.md` (a dated line saying Maine is fixed; its table stays as the record), `docs/architecture/us-state-tax.md`, `docs/validation/outside-check/state-causes.mjs` (its `me` would count the two lost deductions twice: cut it down to what is left, PolicyEngine's exemption and starts), `README.md` if its state tax lines are touched, `src/us/index.html` (badge, and the state note if it names Maine).

- [ ] **Step 1:** Maine's note says: both deductions shrink, with the starts and widths; the 2026 pension starts are worked out, to be replaced when the 2026 Schedule 1S is out; the exemption's own phase-out is $341,000 / $375,050 / $409,150 over $125,000 for 2026 (modeled or not, as decided); conversions as decided (without Task 4: "the planner still deducts them"); the state rounds the fractions to four decimals and the planner doesn't (about 20 cents).
- [ ] **Step 2:** The help and the register take Maine out of the "too low" rows and use the new counts from Task 2 Step 5. The "largest error" sentence names the next one. The conversion paragraph goes only if Task 4 is built.
- [ ] **Step 3:** At the same time run `npm run build && node tests/help_content.js`, and `node tests/npm_test.js --group guards`. Expected: both pass.
- [ ] **Step 4:** Commit, push, start the full run on GitHub, independent review by Opus, fix, run again on the final commit. Ask the owner before the pull request and before a merge.

## Not in this plan

New Jersey, Vermont and the other states; itemized deductions in Maine, which shrink the same way (the planner doesn't itemize on state returns); military pensions, which are fully exempt and which the planner can't tell apart.

Seen in passing, not changed: the income limits of Maine's child credit stay one year behind prices from 2027 on, for the same reason as above.

## What the review changed

- The starts would have stayed a year behind prices from 2027 on, too high a tax by about $220 to $240 a year for one person. They now have 2027 amounts, and the pension start follows the retirement family. The first draft's tests used a made-up row and would not have shown it.
- Cases added: head of household, a couple above the pension start, an IRA conversion beside a 401(k) withdrawal, a required distribution, two returns.
- Decision 1 has the full quote, the link, the cost and the other reading. Decision 2 says that leaving it out errs low, and the recommendation changed.
- `state-causes.mjs` and the exact check counts are named.
- Confirmed by a trial build and by hand: the law, the 2026 starts and all the first draft's figures. The figures for 2027 and for Task 3 came after the review: work them out again before use.
