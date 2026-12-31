# Rhode Island and Colorado: deductions at high incomes

US only. Badge V345 -> V346. Two state rules the planner leaves out make its tax too low at high incomes (README of `docs/validation`, row 14).

## The rules (read 2026-12-31)

**Rhode Island.** Advisory 2025-22 page 1 (2026), Advisory 2026-24 page 1 (2027), and the state's 2025 worksheets for the arithmetic
(https://tax.ri.gov/sites/g/files/xkgbur541/files/2026-01/2025%20Tax%20Rate%20and%20Worksheets.pdf).

- Income is "modified federal AGI", RI-1040 line 3: federal AGI after the state's own additions and subtractions (Social Security, pensions). One range for every filing status.
- Over the start, divide the excess by the increment and round up: 1, 2, 3, 4 leave 80%, 60%, 40%, 20%. More than four increments over: nothing.
- The share applies to the standard deduction and to all exemptions, the dependents' included.
- 2026: start $261,000, increment $7,450 (ends $290,800). 2027: $269,550, $7,700 (ends $300,350). Both rise with prices.

**Colorado.** Individual Income Tax Guide, December 2026, part 3, "Standard or itemized federal deduction addback"
(https://tax.colorado.gov/individual-income-tax-guide), and the 2025 DR 0104 booklet, line 4.

- With federal AGI **over** $300,000 (every status), the federal standard or itemized deduction above $1,000 (joint $2,000) is added back, from 2026 on.
  A head of household is a "single filer" (booklet). Neither the $300,000 nor the limits are indexed in the guide's table. The same from 2027 (the new brackets do not change it).
- It is the deduction of Form 1040 line 12e: the amounts at 65 are in it, the senior deduction (Schedule 1-A) is not. That one is gone well below $300,000 anyway.

## Task 1: the evaluator and the rows (`state-tax.js`, `state-rules.js`)

- `fifthsLeft(income, start, width)`: the share left, `(5 - n) / 5` for `n = ceil((income - start) / width)` in fifths, 0 from n = 5, 1 at or under the start.
- `standardDeductionPhase: { kind: 'fifths', start, width }` and `exemptionPhaseOut: { kind: 'fifths', start, width }` (numbers, one for every column): on the state
  AGI (`agi`). Start and width index with the credit-threshold family (`fCt`). The exemption share goes through the existing `exemptionShare`, so `dependentExemption` follows it.
- `standardDeductionPhase: { kind: 'limit', over, limit }` (`limit` by column): on the federal AGI (`readsFederalAgi`), strictly over, statutory dollars, no index.
  It caps the federal standard deduction before the senior deduction is added.
- RI: both options at the top level, and again in the 2027 entry with the 2027 amounts (the 2027 entry's credits move the `ct` family to 2027, so 2026 starts left
  alone would stay a year behind, as Maine's). CO: `limit` at the top level only.
- `compileRow`: the new kinds compile to their own fields; `stdPhase` must stay null for them. The notes of both rows say the rule and drop "not modeled".
- Schema comment, `tests/unit/us/state-rules.test.js` shapes, `scripts/gen-state-rules.js` if its text needs it, `npm run gen:states`.

## Task 2: tests

- New `tests/unit/us/state-ri-co.test.js`, hand-worked literals: RI 2026 at the start, a dollar over, each fifth's edge, $290,800 and a dollar over; joint; head of household; with a child;
  Social Security and a 401(k) exclusion that bring the state's income under the start; 2027 from a 2027 plan and from a 2026 plan (same amounts); 2028 indexed.
  CO: $300,000 and a dollar over, single, joint, head of household, at 65, gains counting toward the $300,000, 2027 brackets, and no indexing in a later year with inflation.
- Correct the hand-worked cases that assumed the whole deduction: RI and CO in `state-2027.test.js`, RI in `state-audit-2026.test.js`.
- `tax-brackets.test.js`: the no-jump sweep, if Colorado's step or Rhode Island's trip it, named as deliberate cliffs with the statute.
- `outside-answers.test.js`: the frozen PolicyEngine answers for RI and CO should now match; update the pinned counts, never the outside answers.
- Any other baseline that moves is listed and explained before it is updated.

## Task 3: docs

`docs/architecture/us-state-tax.md`, `README.md` if it lists the gap, help page `validation/state-tax.md` (the two rows and the sentence after the table),
`figure-sources.js`, `docs/validation` (README rows, a V346 note in the state-by-state report, the still-open lists), `state-causes.mjs` (drop `ri` and `co`),
`docs/reference.md`, the badge.

## Left out, and said so in the notes

Colorado's addback of the overtime deduction and of the QBI deduction (the planner takes neither off Colorado income); Colorado's minimum tax. Rhode Island's property tax and earned income credits, as before.

## Plan review (Opus, 2026-12-31): folded in

- The test that Rhode Island reads its own income needs a synthetic row: the real subtractions end far below $261,000.
- RI and CO match the outside answers for 2026 only. For 2027 RI is within $14, and Colorado stays $58 to $274 off (the 24 frozen households; $79 to $274 in the 128 made for this change) at every income: the sales tax refund PolicyEngine forecasts.
- Also to change: the text in `src/us/index.html`, `docs/help/pages/validation/trust.md`, `docs/help/register.json`, and `scripts/lib/help/states.js`, which describes a row's kinds in words.
- Colorado's notes say that a surviving spouse is taken as a joint return. The former-state home sale is a known gap in the topic file.
