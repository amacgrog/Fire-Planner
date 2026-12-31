# Usability review fixes (both planners)

**Source:** the owner's usability review of 2026-12-31, each finding reproduced on US V343. The owner approved the five small fixes and
moving the rule-of-thumb nest egg under "More results" (this replaces the placement of 2026-12-28; its wording stays). One PR.
**Badges:** US V344, Canada V199. No engine change: no projection figure moves.

## 1. "None in the ones left blank" skips a refused box
Typing 12000 in "Percent of your pay" is refused (the box is emptied, with a note), and the button then recorded "None".
- `wizard.js`: `blankIn(group)` leaves out an item with a refused text: a setup box of one of its keys (for a saving, either of its boxes:
  `savingOf`) with a `.field-note` beside it, not inside a hidden `.wizard-part`. The button's click and its `hidden` both use it, so the
  button goes when only refused boxes are left. The question stays open, so the step bar, the panel and the held result still ask for it.
- Tests: `test_fresh_savings.js` (12000, then the button: the 401(k)/RRSP stays open, the other saving is none; then a valid 10 is taken).

## 2. A start age to press
"Rough estimate" fills the benefit and leaves the start age open, which nobody sees before the end.
- `benefitItems(name, label, { estimate, startAge })`: SS 67, CPP 65, OAS 65, the ages each benefit is quoted at.
- `setup-panel.js`: `usualAge(item)` gives `{ label: 'Use 67', name, run }` when the amount is answered and above 0, the start age is open,
  the partner's age is known and below that age (somebody older has started, or knows when). It writes through `answerInput` and the sync
  that `answerBy` does. Never filled in by itself (owner, 2026-12-27: the start age must be answered).
- Shown under the start-age box of the setup (`data-setup-age="ssA"` and so on, a `.wizard-quick`) with "Use 67, full retirement age"
  (CPP "Use 65, the standard age", OAS "Use 65, the earliest age"), and in the panel's "the age it starts" row beside Enter.
- Tests: `test_fresh_savings.js`: offered after the estimate, answers the item, one undo entry; not offered at 67 or over.

## 3. Which moment a balance is of
- Tile sub line: "when you retire at age 58, before that year's costs"; a couple "when both retire (A 64 / B 62), before that year's costs".
- Timeline card: ""…at the end of each year, after its costs." (always true; a retire-now tile says it is a year-end figure itself)
- Update `test_fractional_retirement.js`, the help line and `inputs-and-ui.md`.

## 4. Help search: moving a plan to another device
- `scenarios.md`: a heading "Move your plan to another computer or phone" with the three steps, before "Keep them safe".
- `questions.json`: "How do I move my plan to another computer or phone?" to that heading.
- `page.js` `SAME`: computer, laptop, phone, tablet, device; transfer, send, share.
- Tests: `tests/help_page.js`, five phrasings whose first result is that section; the present searches keep theirs.

## 5. A shorter first step
- The setup's step 1 shows one sentence instead of `beforeYouRely`: "The plan assumes you spend this much and invest any pay left over, so enter
  what you really spend." The full callout stays in Methodology.
- The setup's loans question says to include a card balance carried month to month, with what is paid on it.
- Update `test_wizard_accounts.js`, README, `inputs-and-ui.md`.

## 6. The rule-of-thumb nest egg under "More results"
- `retireAssets.html`: the tile moves, whole, to the front of `.metrics-more`; `.metrics-primary` keeps two tiles, always side by side. The
  `two-col` switch and its ResizeObserver go, with the CSS that only the third tile needed.
- The phone's tap-for-detail stays for the two tiles. More results shows the nest egg's lines and rate box in full on every width.
- Update `test_phone_first_screen.js` 5.x (the detail tests use the remaining tiles; the rate box is tested in More results),
  `test_first_screen.js`, `test_spending_and_fi_widgets.js`, `test_input_rail.js` 18, the help, README, the topic files.

## Finish
`npm run build`; guards; the unit suites of what changed; the named scripts; `tests/snapshot_ui.js` (text changes only: update, check that no figure
moved); 390 px overflow. An Opus review of the diff, then the full run on GitHub.
