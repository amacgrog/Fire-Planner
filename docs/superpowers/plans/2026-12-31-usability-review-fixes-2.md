# Usability review fixes, part 2 (owner: "Can you fix those items as well", 2026-12-31)

Same branch as part 1. Badges US V345, Canada V200. No engine change; no projection figure moves for any stored plan.

## Measured on V344
- Pay box holding $90,000, type `abc`, leave: the pay becomes $0, with no message (setup, both planners; the sidebar and the lists read the same way).
- Setup, retirement age 99: becomes 70 with no message. 12000 in a percent box whose sidebar control is a slider becomes 100.
- Example: $78,000 of spending is $122,075 of costs in the first year both are retired ($24,967 home, $19,107 health). Canada $60,000 / $86,618.

## 1. Letters in a dollar box are refused, not read as 0
- `money-format.js`, the capture `input` listener: before `reformat`, set `el.dataset.letters` when the text has a letter and no digit, else delete it
  (`$`, `-` and `.` alone are not letters; `120k` has digits). `reformat` still wipes the letters.
- `field-note.js` `held()`: a box with that mark, or a number box with `validity.badInput`, has the problem `takes a number`. `settle()` clears the mark and
  gives the note without "(you typed …)": "This box takes a number. Still using $90,000." / "This box takes a number." for a box not answered.
- `dynamic-list-editing.js`: `held` for `kind: 'money'` as well as `f.limit`, and `settle` on `change` and `focusout` (the browser may send no `change` when
  the script emptied the box). `show()` is `moneyText(value)`, or null for a value not set. A list amount over $1 billion is then refused as in the sidebar.
- `rent-box.js` / any other box with its own listener: the same through `held` / `settle`, if it writes state.
- `wizard.js`: `refuse(el, problem)` shows the answer in use (`mirrorValue(key)`, taken out of `syncWizardMirrors`) or empties the box, and writes the note.
  Called first on `change` and on `blur` for a box with letters; the real field is not driven.

## 2. A setup box over a slider refuses what the slider cannot hold
- In the mirror's `change`: a slider's typed value outside its `min`..`max` goes through `refuse` with `typedProblem({ min, max, unit })`
  (`%` except for the retirement ages): "This box goes from 18 to 70 (you typed 99)." A retirement age inside the range and below the age now still clamps with "Already retired".

## 3. A refusal goes when its answer changes
- A refused note records what the plan held for its key (`dataset.holds`: the value, whether it is open and, for a yearly saving, how it is set);
  `dropOldAgeNotes()` (every sync of the controls) removes refused notes whose record differs. It replaces the start-age button's own clearing
  and also covers None, Undo and Start over.

## 4. The year's costs in all, under Annual household spending
- `src/shared/core/analysis/retired-costs.js`: `retiredCosts(inputs, rows)` → null or `{ row, base, home, health, loans, other, oneTime, total }` in today's dollars from the run's own
  row: the first year everyone is retired (`firstRetiredYear`, the later one), the next one when that row is a part-year (`row.share`).
  base `baseSpend`; home `housing`; health `healthcare + ltc + medicalCare`; loans `loanPayment`; other `extraExpense + assetCarry`. Tax, one-time costs and
  purchases are left out. Each part rounds to $100 and `total` is their sum. Null when nothing is added to base, or there is no such row.
- `src/shared/ui/results/total-costs-line.js`: `renderTotalCosts(rows)` writes `#spendingTotalNote` (a `.range-note` right after the spending field in both shells): "About $122,100
  in all in your first retired year (A 64 / B 62), before tax: $78,000 everyday, $25,000 home, $19,100 health. Today's dollars." With a one-time cost in that year:
  " One-time costs are not in it." Called beside `renderNestEggTiles` in both `render.js`; the id joins `clear-results.js`; empty = not displayed.
- The line is always in today's dollars, as the inputs are.

## Tests
- Vitest `tests/unit/{us,canada}/retired-costs.test.js`: the parts against the row, part-year start, retired already, no other costs, loans, one-time cost.
- `test_fresh_savings.js`: 99 and 12000 (Canada TFSA) refused with a note, "None in the ones left blank" leaves them; letters in a balance box refused, None leaves it; None on that
  question clears the note.
- `test_field_limits`-type root script for the sidebar and a list row: letters keep $90,000 with the note; Undo has no entry for it.
- A root script: the line's text, that it follows an edit, is empty on an unfinished plan, no overflow at 390.
## Docs
README, help (a line for the new figure, the boxes), inputs-and-ui.md, test-inventory.md, module map, snapshots (text only).

## Changed after the Opus plan review
- The retirement age's upper bound is the larger of 70 and the age now, or somebody of 75 with pay could not finish the setup; the box shows the plan's age, not the slider's.
- `assetCarry` is not added (`extraExpense` holds it); a year with a home purchase, a part-year and any year from a partner's death on is not read.
- The wording is "a year once retired (at N)", true for somebody already retired; base spending is to the dollar, the parts on top to $100.
- `plan-start-inputs.js` is covered; `rent-box.js` has no typing listener.
