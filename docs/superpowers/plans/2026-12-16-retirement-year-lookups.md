# Fractional-age series PR 2: the retirement-year lookups (US V249, Canada V117)

Date: 2026-12-16. Base: `claude/whole-ages` (#176) until it merges, then `main`. Series context: `docs/roadmap.md` ("Fractional-age
series"), the audit `fractional-age-audit-2026-12-16.md` in the session notes (items 3, 5, 6, 7).

## The rule

Owner, 2026-12-16: only `retireAgeA` / `retireAgeB` may be fractional; every other age is whole (PR 1, #176). Rows carry whole years,
and the year loop counts a year as working while `age < retireAge`: retiring at 60.5 from 55 (`retirementYear` 5.5) works years 0-5
and is first retired in year 6. **The first retired year** is the engines' `retiredFrom` (#173: the loop that counts the ages up as
the year loop does). Every lookup below that reads a per-year table or event at `retirementYear` (+ i) reads it at the first retired
year instead.

At a whole retirement age, with whole current ages (PR 1), `retiredFrom === retirementYear` exactly (both are the same integer), so
every change below is bit-identical for a whole age: the golden tests and the snapshots must not move. The cases that change are a
fractional `retirementYear`, including one in (0, 1) (a plan retiring within the year, 55.5 from 55: first retired in year 1).

What does not change (deliberately): the build window (`rotationStartYear`, `rotationEndYear`, `lastBuy`, `reserveReadoutYear`, the
#174 fill in the window's last whole year), `retireNowBuy` / `placedNow` (`retirementYear < 1`), `retirementRow` (the row the
retirement tiles read, `floor(retirementYear)`, #172), `bondBuyYearsText`'s `floor(retirementYear)`. At 5.5 the build fills by the
end of year 4 (#174) and year 5, the last working year, holds the reserve without a maintained rule (a gap year: no trim, no refill,
no surplus top-up in the standard mode); the bucket mode's surplus routing is not keyed on the build and is unchanged.

The gap year is not an over-build (review 3, checked): a whole R builds by the end of R - 1 toward targets priced at year R, then
grows one year before the first maintained trim; at 5.5 the build ends with year 4 toward targets priced at year 6 and grows two
years (5 and 6) before year 6's trim. The target's price level and the growth cover the same span in both, so bonds earning the
inflation reach the year-6 target exactly, as a whole age's reach year R's. The old fractional code had half a year of mismatch.

Two "retirement" years on purpose: the retirement tiles read `retirementRow` (`floor`, row 5 at 5.5: the balances when retiring
during year 5), while the FIRE number and the reserve are priced at the first retired year (6: the first year of retired spending).

## A shared helper

`src/shared/core/projection/retirement-row.js` gets `firstRetiredYear(age, retireAge)`: the first year index `y >= 0` with
`age + y >= retireAge`, counted up as the year loop counts (`age + y`), capped at 200 iterations (a NaN or an absurd age ends the
loop; the cap is never reached by a real plan). One person; the household's `retiredFrom` stays the engines' own loop (not
refactored: no reason to touch #173's code). Used by the IRMAA appeal (per person) and the key-years table. `npm run analyze`
(new export).

## Item 1: the reserve and retirement-expense sizing (both planners)

`planBondLadder` (`src/shared/core/withdrawals/bond-ladder.js`) gets a new argument `sizeFrom` (default `retirementYear`, so the
existing direct callers in the tests keep their meaning): the tranches and the bridge are priced at `sizeFrom + i` (the fractional
last tranche at `sizeFrom + bondWhole`). The window (`rotationStartYear`, `rotationEndYear`) still reads `retirementYear`.

Both engines pass `sizeFrom: retiredFrom`, and the result's `retirementExpense` is `projectedExpense(retiredFrom)` (the FIRE number;
`makeProjectedExpense`'s loans `l.payments[year]` and the housing's `schedule.payments[year]` were `undefined` at 5.5: the loans
dropped out, roadmap "Open: the reserve's size at a fractional retirement age leaves out loan payments").

US only, following the sizing year:
- `bridgeYears`' `bridgeOverAt(..., { year: retirementYear })` reads `year: retiredFrom` (the bridge is over in the first retired
  year: at 50 retiring at 59.25 the first retired year is 10, age 60, and no bridge is bought). The Step 5 net sizing's
  `reserveExpense(y)` reads whole years now (`guaranteedIncomeAt`, `y >= deathYear`), no change in code.
- `defl` (N1: the targets in today's dollars for the owned bonds' cap and `reserveYearToday`) is `(1 + inflation)^retiredFrom` in
  every case, the retire-now purchase included (review 4): at R = 0 it is `pow(x, 0)`, exactly 1, as today's special case; in (0, 1)
  the day-one purchase buys the year-1 targets in today's dollars, which then grow through the working year 0 (the cap starts in
  year 1, the first maintained year). Bit-identical at a whole age.

## Item 2: the IRMAA appeal's retirement event (US)

`irmaaAppealTable` (`src/us/core/healthcare/irmaa.js`): `eA = retireAgeA - ageA` (5.5 at 65.5 from 60) indexes an `Int8Array`, so
the event is lost. The event's E is "the year after the last working year" = `firstRetiredYear(ageA, retireAgeA)` (and B's). The last
working year's pay is `basePayWhole(inputs, 'A', ageA + eA - 1)` (the age of the last working year: 65 at 65.5; at a whole age the
same as today's `retireAgeA - 1`). `eA >= 1` stays (a plan retired from year 0 has no retirement event); at 60.5 from 60 the event is
now year 1 (worked year 0).

## Item 3: the maintained-reserve rules, the glide and the cap (both planners; glide and cap US only)

Both engines get `const maintainFrom = Math.max(Math.floor(ladder.rotationEndYear) + 1, retiredFrom)`: the first maintained year.
At a whole R >= 1 it is R (= `rotationEndYear + 1` = `retiredFrom`); at R = 0 it is `rotationEndYear + 1` (0 for held / retire-now,
the window for a Canada / `retireNowBuild` ramp); at 5.5 it is 6 (was 5, a working year); in (0, 1) it is 1 (was 0).

Every maintained rule's `year > ladder.rotationEndYear` becomes `year >= maintainFrom`:
- US: `stdBase`, `stdBondTarget`, the cap (`capF > 0 && ...`), the bucket mode's trim, the surplus bridge top-up (`routeSurplus`'s
  `bridgeTarget`). `capFirstYear = maintainFrom` (it was `floor(rotationEndYear) + 1`; `reserveCappedToday` deflates by it).
  `glideStart = maintainFrom` (it was `rotationEndYear + 1`, 5.5 at 5.5: year 6's glide share was 1 - 0.5/G instead of 1).
- Canada: `stdBondTarget` and the bucket mode's trim.

Not changed: the build's own `year <= ladder.rotationEndYear` reads (the bridge's `prevProgress` block, `nowGap`).
`maintainFrom`, `capFirstYear`, `glideStart` are consts before the loop (no snapshot entry).

The US render's cap row (`src/us/ui/results/render.js:229`, `capRow`: the row whose factor shows `reserveCappedAt`) reads the
engine's cap year with no retirement-year condition (review 2): `rows.find((r) => !r.working) ?? rows[0]`, the first fully retired
row (`working` is `workingA || workingB` from the clamped ages, the same test `retiredFrom` counts): row 0 at R = 0, row 1 in (0, 1),
R at a whole R, 6 at 5.5; only the test-only `retireNowBuild` ramp differs, which the UI never runs. Its comment is updated.

## Item 4: the key-years table's retirement row (both planners)

`renderTable` (`src/shared/ui/results/projection-table.js`) lists `state.retireAgeA - state.ageA` (5.5: no row, so the table shows
no retirement row). The year list moves into an exported pure function `keyTableYears(s, lastYear)` in
`src/shared/core/projection/retirement-row.js` (DOM-free, beside `firstRetiredYear`; review 7) (same list, same filter and
sort; a past retirement age now gives 0 instead of a negative, which the dedupe removes: same output) whose retirement entries are `firstRetiredYear(s.ageA, s.retireAgeA)` / `firstRetiredYear(s.ageB, s.retireAgeB)`: the first
row marked "Retired" / one partner retired, the same row a whole age shows. `renderTable` calls it.

## Tests (Vitest through `world()`, exact; synthetic households)

New `tests/unit/shared/retirement-year-lookups.test.js` (both projects), counted (`makeCounter`, `afterAll` total):
1. `firstRetiredYear`: (55, 55) 0, (55, 60) 5, (55, 60.5) 6, (55, 55.5) 1, (60, 55) 0, (55, 60.25) 6.
2. Sizing at 55.5 vs 56 vs 55 (synthetic single household, age 50, inflation 0, healthcare 0, a 0% loan of 120,000 over 20 years =
   6,000 a year, spending 40,000, bondYears 2, no bridge, no Social Security / pension): `ladderTarget` is the hand-computed 92,000
   at 55.5 (the loan counted), and `retirementExpense` 46,000; at 55 the same (the whole age unchanged). A second household with
   inflation 3: `ladderTarget` and `retirementExpense` at 55.5 equal the 56 run's exactly (both priced from year 6; healthcare
   counts at 56 in both), and differ from the pre-fix value's shape (the loan in: > the no-loan run's by at least the loan).
3. Maintained rules at 55.5 (standard mode, returns 0, inflation 0, healthcare > 0 from retirement, bondYears 2): row 5 (the last
   working year) holds the built target T (no trim to the working year's smaller spending); the first retired row 6 holds T.
   US with `bondGlideYears` 4: row 6 T (glide share 1), row 7 0.75 T (was 0.875 T and 0.625 T). Whole-age control at 56: the same
   rows from its own year 6 on. Exact values hand-computed where the mechanics allow; the plan's implementer confirms each figure
   by reasoning, not by copying an engine run (rule 6).
4. Key-years table: `keyTableYears` at 55.5 from 50 includes 6, at 55 includes 5; a couple with B at 57.5 includes B's 8.

IRMAA (review 6): cases in the existing `irmaaAppealTable` test of `tests/unit/us/income-changes.test.js` (~366, its count
updated), `retireAgeA` passed in `args`: A 60 retiring at 65.5 (pay > 0): `eventA[6] === 2`, `eventA[5] === 0`; at 65:
`eventA[5] === 2` (unchanged); A 64 retiring at 64.5: `eventA[1] === 2` (64 + 2 >= 65).

US cap readout: a case in the US test (or an existing cap suite) that at 55.5 `reserveCappedAt` is recorded in year 6 (the
first retired year) when the cap binds, and `reserveCappedToday` deflates by year 6's factor.

Every growth source in tests 2 and 3 is zeroed (review 5): inflation, the medical premium (`medicalInflation`), wage growth, the
returns; housing rent / mortgage 0, `ltcEnabled` false, no extra expenses, other assets, income sources, spending tiers, Social
Security or pensions; single filer; `bridgeBondYears` 0 (except a bridge case if added).

Existing tests that move (fractional ages only; review 1):
- `tests/unit/us/bond-buy-start.test.js:162-181` (R = 10.5): `ladderTarget` becomes 60,000 x (1.02^11 + 1.02^12) (was 10.5 / 11.5),
  the window's year-2 holding 60,000 x (1.02^4 + 1.02^5) (7 years less), the X = 12 ramp a tenth of the new target a year; the
  comments rewritten. The top-up still buys nothing (nowDefl is unchanged, the nominal targets are reached at lastBuy).
- `test_bond_reserve.js:163-170`: the capped figure is the first retired year's row, `rows[6]` (was `rows[5]`); comment updated.
- `tests/unit/us/bridge.test.js:448-476` (fractional bridge cases): qualitative, expected to pass; re-checked.

`npx vitest run --sequence.shuffle` on the new suites; `npm test` (golden and snapshots unchanged: no `snapshot:update`);
`npm run test:ui`.

## Docs and badges

- `docs/architecture/engine.md`: the first retired year (`retiredFrom`) as the sizing and maintained-rule year (`maintainFrom`,
  `glideStart`, `capFirstYear`), `planBondLadder`'s `sizeFrom`; the gap year at a fractional age.
- `docs/architecture/us-health.md`: the IRMAA appeal's E at a fractional retirement age.
- `docs/architecture/inputs-and-ui.md`: `keyTableYears`.
- Code comments: `planBondLadder`'s (the `sizeFrom` argument), the render's `capRow`, the engines' `retiredFrom` comment (its new
  readers). `npm run analyze` for both new exports.
- `docs/architecture/test-inventory.md`: the new suites.
- `docs/roadmap.md`: the "Open" sizing item becomes Fixed; the series line marks PR 2 done.
- README: the FIRE number and the reserve at a fractional retirement age now count loans (a user-facing correction): one line if
  the feature list mentions fractional retirement ages; otherwise none.
- Badges: US V248 -> V249, Canada V116 -> V117.

## Risks

- A whole age moving: guarded by the golden tests and the snapshots; `retiredFrom === retirementYear` at whole ages is the argument.
- `retiredFrom`'s loop bound (`retiredFrom <= retirementYear + 1`) and a death clamp: both engines compute `retiredFrom` from the
  clamped retirement ages already, so `sizeFrom` / `maintainFrom` follow the clamp.
- Snapshot keys: no new result field (the UI derives the cap row from `rows[].working`).

## Review

Opus review 2026-12-16: the bit-identity argument checked in every branch; applied: the moving tests listed (1), the cap row
without a retirement-year condition (2), the gap year checked and documented (3), `defl` from `retiredFrom` always (4), every growth
source zeroed in the tests (5), the IRMAA cases in the existing suite (6), `keyTableYears` in core (7), the comment list (10).

Fable review of the change (2026-12-16): applied: `defl` keeps its 1 for a retire-now plan (the always-deflated retire-now purchase,
review 4 above, made the reserve note claim owned bonds and the bridge report a shortfall at R in (0, 1) with inflation: both
compare against the nominal targets), with a Vitest case at 50.5; `nowGap` reads `year < maintainFrom` (the gap year); the cap case
asserts its hand-computed figure.
