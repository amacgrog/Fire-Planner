# Whole-number ages (fractional-age series, PR 1)

Date: 2026-12-16. Branch `claude/whole-ages`, stacked on `claude/fractional-ramp-fill` (#174, itself on #173). Badges US V248,
Canada V116.

## Owner decisions (2026-12-16)

- The retirement ages (`retireAgeA`, `retireAgeB`) may be fractional (60.5), as today.
- A job, an income source, an expense, a loan and a home purchase take a part-year through their month pickers (`startMonth` /
  `endMonth` on the list rows, a loan's `startMonth`, `buyMonth`), not through a fractional age. ("Months are enough".)
- Every other age is a whole number. The US other assets get buy and sell months later (PR 3).

## Why

A Fable audit (2026-12-16, notes folder `fractional-age-audit-2026-12-16.md`) confirmed that a fractional age outside the
retirement ages breaks exact year and table lookups, and that the UI accepts one (typed number boxes store `Number(value)`; HTML
`step="1"` does not stop typing 54.5; the MCP tool and saved or imported plans store anything finite):

1. RMD divisor / RRIF minimum look up `table[age]` and fall to the fallback rate at a fractional age (US $2M at 72.5: RMD 170,940
   against 75,472; Canada 20% against 5.28%).
2. One-time items (`oneTimeIncome`, `lumpExpenses`, inherited accounts, unemployment) match `age === …` and never fire at a
   fractional current age.
3. A fractional death year skips the death-year rules (`year === deathYear`): loans vanish unpaid, no joint return in the death
   year, no basis step-up.
4. The key-years projection table drops rows.

Making the ages whole removes all four at the source. The retirement-age bugs (the reserve sizing reading loan payments at
fractional years, the IRMAA appeal's retirement event, the maintained reserve starting in the last working year) stay for PR 2.

## The rule (revised after the plan review)

- A range row's ages keep the engine's own reading, so a saved plan's projection does not move: `startAge` rounds up
  (`Math.ceil`, as `monthsActive` and the `age >= startAge` tests read it), `endAge` and `untilAge` round down (`Math.floor`, the
  `<=` tests). Rows: `incomeSources`, `extraExpenses`, `spendingTiers` (start/end), `lumpExpenses.untilAge`. The legacy-bridge
  migration's `start` (`lists.js:~185-187`, from a possibly fractional `retireAge`) rounds up too ("no earlier than that partner's
  retirement").
- Every other age rounds to the nearest (`Math.round`): the point ages (`oneTimeIncome.age`, `lumpExpenses.age`, already
  `Math.round` in the engine, `spending-and-loans.js:158`) and every top-level field. These were broken at a fractional value
  (the audit) or are claim / start ages whose month-precision factors (`ssClaimFactor`, the CPP / OAS factors) go away with the
  owner's rule; the docs say so.
- Applied identically on load (`normalizeState` / `normalizeLists`), on typing (the field and list-row listeners) and in the MCP
  tool, so a value typed, loaded or set by the assistant lands on the same whole age. Loans, income changes and other assets keep
  their existing `Math.round`.
- A saved plan with a fractional top-level age changes on load (rare; those were computed wrongly). Its `historyPlanFingerprint`
  changes with the rounding, so an applied plan in it reads as stale: accepted, said in the docs.

## Fields

Whole (rounded):

| | US | Canada |
|---|---|---|
| Current ages, life expectancy | `ageA`, `ageB`, `lifeExpectancyA/B` | same |
| Death, marriage | `survivorDeathAge`, `marriageAgeA` | `survivorDeathAge` |
| Home purchase | `buyAge` | `buyAge` |
| Long-term care | `ltcAgeA/B` | same |
| Pension | `pensionStartAgeA/B` | same |
| Government benefits | `ssStartAgeA/B` (after `clampSsStartAges`), `ssSurvivorQuoteAge` (already on load; now on typing and MCP) | `cppStartAgeA/B`, `oasStartAgeA/B` |
| Conversions | `rothConvStartAge`, `rothConvEndAge`, `sepp72tIraAgeA/B`, `sepp72tK401AgeA/B` | `meltdownStartAge`, `meltdownEndAge` |
| List rows | `incomeSources` / `extraExpenses` / `spendingTiers` `startAge`, `endAge`; `oneTimeIncome.age`; `lumpExpenses.age`, `untilAge` (shared `normalizeLists`, both planners); already whole: loans, `incomeChanges`, `otherAssets` | same (shared) |

Not rounded: `retireAgeA`, `retireAgeB`. `retireAgeX = max(ageX, …)` runs after `ageX` is rounded, so a whole current age never
makes the retirement age fractional by the clamp. The choice fields `ssSurvivorStartAge` / `ssSurvivorCoupleStartAge` are whole by
their `values`.

## Tasks

### Task 1: one helper and a FIELDS option

- In `src/shared/core/inputs/clamps.js` (no new module): `wholeAge(v, how = 'round')` returns `Math.round` / `Math.ceil` /
  `Math.floor` (`how`: 'round' | 'up' | 'down') of a finite number; a finite numeric string (a hand-edited save, `"54.5"`) is
  coerced first, as the `valueAs: 'number'` path does; anything else is returned unchanged (the callers' fallbacks handle it). No
  `Math.max(0, …)`: the clamps keep their ranges.
- A FIELDS number entry may carry `int: true` (always 'round' for the top-level fields). On FIELDS it means rounding only; in a dyn
  spec `int` keeps its `Math.max(0, Math.round(n))`, and a dyn spec may carry `intHow: 'up' | 'down'` for the range ages (noted in
  `inputs-and-ui.md`). `src/shared/ui/inputs/field-listeners.js` (the number-field listener, lines ~19-41) writes `wholeAge(value)`
  for an `int` field before `field.onInput(s)` (the clamps see the whole value). The `resync` fields (`ageA/B`,
  `lifeExpectancyA/B`, `ssStartAgeA/B`) are rewritten by `syncControls`' focused-field guard already; every other `int` field's
  box is rewritten on `change` (`el.value = String(state[id])` when it differs), or it would keep showing "54.5".
- MCP (`src/shared/ui/mcp-tools.js:~61`): loop over `fields` and write `s[f.key] = f.int ? wholeAge(input[f.key]) : input[f.key]`.
  The schema stays `{ type: 'number' }` (an `integer` schema would change `snapshot_ui`'s `schemaHash`; rounding on write is
  enough), and `mcpAccepts` is unchanged.
- Tag `int: true` on the FIELDS entries in the table above (US `src/us/ui/inputs/fields.js`, Canada
  `src/canada/core/inputs/fields.js`); never on `retireAgeA/B`.

### Task 2: load

- US `src/us/ui/inputs/normalize-state.js` and Canada `src/canada/core/inputs/normalize-state.js`: before the retire and life
  expectancy clamps (US ~43-46, Canada ~16-19), round every FIELDS entry with `int: true` (one loop over FIELDS, so a field
  tagged later is covered). `ssStartAgeA/B` need nothing special (the late-start inference reads `raw`). Keep
  `ssSurvivorQuoteAge`'s existing line.
- Shared `normalizeLists` (`src/shared/core/inputs/lists.js`): wrap the `num(...)` results for the list ages (lines ~105-106,
  113, 121-122, 134-135, 143, 145, and the legacy-bridge migration at ~187) with `wholeAge` and the rule's direction. `num`
  clamps first (0..120 stays in range after rounding).
- Check the US list passes (`normalizeUsStreams`, `normalizeUsLumps`) re-spread the shared rows without re-reading a raw age.

### Task 3: list-row typing

- Add `int: true` (and `intHow` for the range ages) to the age specs without it: US `src/us/core/inputs/dyn.js` (incomeSources
  249/251, oneTimeIncome 306, extraExpenses 336-337, spendingTiers 361-362, lumpExpenses 436/449), Canada
  `src/canada/core/inputs/dyn.js` (81/83, 102, 132-133, 157-158, 182, 195). `dynamic-list-editing.js` rounds `f.int` through
  `wholeAge(n, f.intHow)` (floored at 0 as today), and rewrites the box on `change` for an `int` field as it does under
  `spec.clampTyped` (~99-109); this also fixes the same stale-box gap in the existing `int` list fields.
- Check a `blankTo` end age (an open-ended row) still reads as its sentinel (it is set before the `int` branch).

### Task 4: tests (each written first and seen failing)

- Existing tests first: grep `tests/` and the root `test_*.js` for fractional values of every `int` key and list age set through
  `setState` / a saved state, and fix each. Known: `tests/unit/us/plan-start-records.test.js` "a fractional current age" (ageA
  20.2, both cases) becomes unreachable: delete it (the `retiredFrom` loop stays, and the fractional-retirement case still covers
  it) and update the roadmap line that cites it; `tests/unit/us/claim-search.test.js:~425` (`survivorDeathAge: 65.5`) passes by
  coincidence: make it 66 and fix its comment.

- Vitest `tests/unit/shared/whole-ages.test.js` (a `makeCounter` with an `afterAll` total, rule 3): `wholeAge` (54.4 → 54, 54.5 →
  55, 'up' 52.3 → 53, 'down' 60.7 → 60, "54.5" → 55, NaN and null unchanged); the set of `int` FIELDS keys per planner equals a
  literal list (the plan's table), so a test cannot pass with nothing tagged; `normalizeState` rounds each of them (54.4 → 54 and
  54.5 → 55) and keeps `retireAgeA` 60.5; the list ages in each direction (start 52.3 → 53, end 60.7 → 60, untilAge 70.9 → 70,
  one-time age 54.4 → 54); a fractional `ageA` above `retireAgeA` loads both whole. Through `world()` and `w.setState`, exact
  comparisons.
- A guard in the same file: every FIELDS number entry whose key matches `/Age[AB]?$|^age[AB]$|^lifeExpectancy[AB]$/` has
  `int: true`, except `retireAgeA/B`, so a new age field cannot miss it. The same for the dyn specs' age keys (`startAge`,
  `endAge`, `age`, `untilAge`, `buyAge`, `sell` where an age).
- Root Playwright `test_whole_ages.js` (both planners): typing 54.5 into `#ageA` (a resync field) and into `#survivorDeathAge`
  (not one), then `change`: the state holds 55 and both boxes read 55; a list row's start age typed 52.3 stores 53 and its box
  reads 53; the MCP tool (an init script setting `document.modelContext = { registerTool }`, as `test_ss_late_start.js` does)
  with `{ ageA: 54.5 }` stores 55 and `{ retireAgeA: 60.5 }` stores 60.5; a plan saved with `ageA` 70.5 (seeded in localStorage,
  then a real page load) loads as 71. No new markup, so no mobile check.

### Task 5: docs and badges

- `docs/architecture/inputs-and-ui.md`: the whole-age rule, the `int` FIELDS option, `wholeAge`, the MCP schema. `lists.md`: the
  list ages are whole; part-years are the month pickers.
- `CLAUDE.md` "Inputs": one line: an age field is whole (`int: true`, rounded on load, typing and MCP), except the retirement
  ages; the guard in `whole-ages.test.js` enforces it; "To add a field" gains "an age field also gets `int: true`". Note that
  `marketScenario`'s ages are already whole.
- `README.md` feature list: ages are whole years; a part-year is a month picker; the retirement age may be fractional (if the
  README states the retirement age's range).
- `docs/roadmap.md`: the fractional-age series (PR 1 this, PR 2 the retirement-age lookups, PR 3 other-asset months); mark fixed
  by PR 1 (by content): the RMD / RRIF lookups, the one-time items, the death-year rules, the key-years table.
- `test-inventory.md`, `npm run analyze` (new module). Badges US V248, Canada V116.

## As built (2026-12-16)

- The `plan-start-records` "fractional current age" case was rewritten, not deleted: it now pins that 20.2 retiring at 32.2
  loads as 20 and first draws in year 13, as 20 retiring at 33 does.
- `claim-search.test.js` uses 65.4 (loads as 65, a year before the old reading's 66), so the case tests the rounding.
- From the Fable review: the US late-start switch is inferred from the whole start age (70.4 is 70); the dyn guard scans every
  list spec; `lists.md` notes the two exceptions (tied spending-tier starts, the IRMAA appeal of a fractional stream end).
- Known and left: `mcpAccepts` checks a field's min / max before rounding (an MCP `ssStartAgeA` of 61.6 is refused; typing it
  stores 62).

## Out of scope (later PRs)

- PR 2: the fractional retirement-year lookups: the reserve and retirement-expense sizing reading `schedule.payments` /
  `l.payments` at `retirementYear + i` (both planners); the IRMAA appeal's retirement event (`ev[E]` on an Int8Array); the
  maintained-reserve rules and glide starting in the last working year; the key-years table's retirement row. All move to the
  first whole retired year (`retiredFrom`, as `firstYear` already does).
- PR 3: buy and sell months for the US other assets.
- Hardening the engine against fractional ages it should no longer see (`Math.floor` in the RMD / RRIF lookups, `Math.ceil`
  for `deathYear`): not needed once the inputs are whole; listed in the roadmap as optional.

## Verification

`npm test` (golden and snapshots unchanged: the defaults are whole and the MCP schema is unchanged), `npm run test:unit` with `--sequence.shuffle` for the new
suite, `npm run test:ui`, mobile width check not needed (no markup). One Opus review of the diff before asking to push.
