# PR 4: "Healthcare before Medicare" first in Spending (US)

Spec: [feedback batch, piece 3](../specs/2026-11-29-feedback-batch-design.md#3-pre-retirement-healthcare-first-in-spending-us).
Index: [2026-11-29-feedback-and-assets-index.md](2026-11-29-feedback-and-assets-index.md). Branch `claude/pr4-healthcare-group`
from `main` (b1b6006d), targets `main`; independent of PR 3 (#135, which edits the chart and `sankey-columns`, not the sidebar).
Badge: US V214 (#135 holds V213). Canada's built file must come out byte-identical, so no Canada badge bump.

## What the code is today (differs from the spec's premise)

The spec says the payroll premiums sit in "Household spending". They do not: a collapsed group **"Pre-retirement healthcare"**
(`data-cat="spending"`, summary `#preRetireHealthGroupState`) already holds them, and it is the *last* Spending group. Its opening
`<details>` + `<summary>` are the last two lines of the shared partial `src/shared/partials/spendingTiersGroup.html` (both
planners); its fields and closing `</details>` follow the `<!-- @@include spendingTiersGroup -->` line in each `index.html`
(US lines 91-96: `healthPremiumA/B`, `employerCoversSpouseA/B`, `payFrequency`; Canada has its own health/dental premium fields).
The pre-65 premium `healthcare`, `acaEnabled`, `acaEnhanced`, `medicaidWhenEligible` sit in "Retirement income & healthcare
(Social Security, pensions)" (`data-cat="healthcare"`, open), interleaved with `medicareYearly` (which sits between `acaEnabled`
and `acaEnhanced`).

So the PR turns the existing US group into "Healthcare before Medicare", moves it first in Spending, opens it, and moves the four
pre-65 fields into it. The summary id `preRetireHealthGroupState` is kept (`test_spending_and_fi_widgets.js` reads it).

## Task 1: split the shared partial (Canada a pure move)

- `src/shared/partials/spendingTiersGroup.html`: delete the last two lines (the "Pre-retirement healthcare" `<details>` and
  `<summary>`). The partial then ends with the Children group's `</details>`.
- `src/canada/index.html`: paste those two lines, unchanged and with the same indentation, directly after its
  `<!-- @@include spendingTiersGroup -->` line, so the assembled Canada HTML is the same text.
- Check: build on `main` and on the branch and `cmp dist/Planner_Canada.html` (must be identical; if esbuild output is not
  deterministic across builds, compare the assembled HTML before bundling, or run `node scripts/compare-builds.js --base <dir>`
  for Canada). Canada's `render-group-summaries.js` is untouched.

## Task 2: the US group

In `src/us/index.html`:

1. Delete lines 91-96's group content from after the include (the five payroll field `div`s and the `</details>` that closes the
   old group) — they move, unchanged except as noted below.
2. Insert the new group **directly before** `<details class="group" data-cat="spending" open>` (Household spending), i.e. after
   `otherIncomeGroup`'s `</details>`. It is the first `data-cat="spending"` group in document order, so the Spending pill and
   the All view show it first:

   ```html
   <details class="group" id="preRetireHealthGroup" data-cat="spending" open>
     <summary><span class="group-summary-text"><span class="group-title">Healthcare before Medicare</span><span class="group-state" id="preRetireHealthGroupState"></span></span></summary>
     <div class="group-subhead">After you leave work, before 65</div>
     [healthcare field]
     [acaEnabled field]
     [acaEnhancedField]
     [medicaidWhenEligibleField]
     <div class="group-subhead">While you work</div>
     [healthPremiumAField] [healthPremiumBField] [employerCoversSpouseA] [employerCoversSpouseB] [payFrequency]
   </details>
   ```

   Field order follows the spec (the pre-65 premium first: it is the one people miss). The field `div`s are moved verbatim (same
   ids, classes, `data-partner-b`, hints), except for the tooltip wording below.
3. Remove `healthcare`, `acaEnabled`, `acaEnhancedField`, `medicaidWhenEligibleField` from "Retirement income & healthcare";
   `medicareYearly`, the IRMAA fields, LTC and survivor stay. The group title stays (Medicare, LTC are still in it).
4. Tooltip wording that names a position (`data-tip`, written from what the code does):
   - `healthcare`: "via that partner's own premium field above" → "below"; "uncheck "employer plan covers spouse" above" →
     "below"; "see the Medicare field below" → "see the Medicare cost under Retirement income & healthcare".
   - `medicareYearly` (stays put): "Not subsidized by the ACA schedule above" → "the ACA schedule (Healthcare before Medicare)" (review).
   - `healthPremiumA`: "uncheck the "employer plan covers spouse" box below" stays (still below).
   - grep the moved fields' tips and `<small>` hints for "above" / "below" and fix any other.
5. The subheads: `.group-subhead` already exists (Retirement accounts uses it). With a single person who is self-employed the
   "While you work" subhead may sit over `payFrequency` alone — acceptable (today's group shows the same lone field).

## Task 3: the summaries (`src/us/ui/inputs/render-group-summaries.js`)

- `preRetireHealthGroupState`: parts joined with ` · `: `${compact(healthcare)}/yr before 65` when `state.healthcare > 0`,
  `ACA on` when `state.acaEnabled`, then the existing `${compact(annualPremium / 12)}/mo premiums` when the payroll premium > 0;
  `None` when no part. Update the comment above it.
- `retireIncomeHealthGroupState`: drop `' · ACA on'` (the switch moved); comment says "SS start age(s) + LTC clause".
  No test pins `ACA on` in that summary (`test_ss_basis.js` / `test_ss_survivor.js` read it with other regexes).
- Summary units (review): `$X/yr before 65 · ACA on · $Y/mo payroll premiums`.

## Task 4: things that must keep working (check, change only if broken)

All DOM code finds a field's group with `closest('details.group')` (field search, `estimate-review.js`, `unusual-warnings.js`,
`category-rail.js` reads `#categoryFields > details.group` and `data-cat`) or by field id (visibility of `acaEnhancedField`,
`medicaidWhenEligibleField`, `healthPremiumAField`, the hints `#healthcareHint` / `#healthPremiumHint`, the wizard, guidance
links, `markDefaultFields`, saves). Grep for `preRetireHealth`, `retireIncomeHealth`, and each moved id across `src/` and the
tests to confirm. Field search's pass 1.5 (exact group title) now also matches "healthcare before medicare"; no change.

## Task 5: tests

- `test_spending_and_fi_widgets.js` (pill membership block, ~line 116; the file runs both planners, so the new checks run only
  when `#preRetireHealthGroup` exists, i.e. US; the open-on-load check is read before `open()` sets every group open, line 32): add that `#preRetireHealthGroup` is the first
  `details.group[data-cat="spending"]` in `#categoryFields`, is open on load (fresh page, before the test's open-all), contains
  `#healthcare`, `#acaEnabled`, `#acaEnhanced`, `#medicaidWhenEligible`, `#healthPremiumA`, `#payFrequency`, and that its title
  is "Healthcare before Medicare"; that `#healthcare` is not inside the `retireIncomeHealthGroupState` group; and the new
  summary: with the defaults it names the pre-65 premium, and toggling `acaEnabled` adds / removes "ACA on" (after
  `__test_flushRender()`), while the Retirement income summary no longer says "ACA on". Mobile 390×844: with the group open,
  `scrollWidth > clientWidth` stays false.
- Canada byte-identical check (Task 1).
- The UI snapshot (review): `tests/snapshot_ui.js` (in `npm test`) hashes the DOM controls in document order and `main.innerText`,
  so the US `domHash` / `reloadDomHash` / `textHash` / `textLength` move. Intended: `node tests/snapshot_ui.js --update --only US`,
  said in the commit; `stateDiff`, `rowsHash`, `projectionHash`, `ui_canada.json`, `us.json`, `canada.json` must not change.
- Side effect to name in the PR: the guided estimate review ("Review →") walks fields in DOM order, so `healthcare` and
  `healthPremiumA/B` now come before `spending`.
- Runs: `npm test`,
  then `node tests/ui_scripts.js` for `test_spending_and_fi_widgets.js test_self_employment.js test_info_tips.js
  test_dynamic_lists.js test_ss_basis.js test_ss_survivor.js test_field_search*.js test_wizard*.js` and finally the full
  `npm run test:ui`.

## Task 6: docs and badge

- US badge V212 → V214 (`src/us/index.html` `<h1>`).
- README "Healthcare" section: one line: the healthcare before Medicare (the premium after leaving work, the ACA and Medicaid
  switches, and the payroll premiums while working) is the first group under Spending.
- `docs/architecture/us-health.md` / `inputs-and-ui.md`: one sentence where the sidebar placement of these fields is described,
  if anywhere (grep); otherwise none.
- Index file: PR 4 row → this plan. Batch notes per CLAUDE.md go in the plan index / spec, not `docs/reference.md`.

## Not in this PR

Canada (its premium group stays where it is; a port later), Medicare / IRMAA / LTC placement, any field id change.
