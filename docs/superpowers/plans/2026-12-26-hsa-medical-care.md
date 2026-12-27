# HSA and medical care costs (US): plan

Spec: [2026-12-26-hsa-medical-care-design.md](../specs/2026-12-26-hsa-medical-care-design.md). The spec's numbered decisions are the requirements. One branch, one PR.

## State keys

`medicalCare: 0` (money, household, yearly), `medicalChanges: []` (`{ name, amount, startAge, endAge }`, Partner A's ages, `startAge` rounded up and `endAge` down), `hsaEnabled: false`, `hsaBalanceA/B: 0`,
`hsaContribA/B: 0`, `hsaEmployerA/B: 0`, `hsaCoverage: 'family'` (`self` | `family`), `hsaUse: 'now'` (`now` | `retired`).

## Task 1: inputs and pure functions

- `src/us/core/inputs/defaults.js`, the `FIELDS` entries, `normalizeState` guards (two enums), `medicalChanges` in the US list normalizer, `LIST_ROW_TITLES`, `NAMED_LISTS`, `DYN.medicalChanges`, `reset-plan.js`.
- `plan-fingerprint.js` and the seed in `simulate.js`: leave each key out at its default (`hsa*` out whenever `hsaEnabled` is false).
- `src/shared/core/income/medical-care.js`: `medicalCareAt(inputs, ageA)` today's dollars (the active change that started latest, else the base; 0 where the input doesn't exist: Canada). Used by
  `projected-expense.js` (appended only when above 0).
- `src/us/core/accounts/hsa.js`, pure, scratch outputs: `hsaContributions` (decision 5) and `hsaYear` (decisions 1 to 4: payment by account, end balances).
- Vitest: `tests/unit/us/hsa-rules.test.js`, by hand.

## Task 2: engine

- `run-projection.js`: opening, death transfer, year-top constants, tax profile, payroll tax, `medicalExpense` at every site that reads `healthcare + ltc`, expenses, flow, reserve, end balance, totals, rows, estate.
- `year-stages.js` (the self-employed deduction in `seNet`, `stateHsaA/B`), `federal-tax.js`, `state-rules.js` + `state-tax.js` (`hsaTaxed`; regenerate the docs table),
  readers of today's balances. No new estimate, so `tests/estimate_sites.js` is untouched. `tests/survivor_symmetry.js` gets the swap case.
- Vitest: `tests/unit/us/hsa-engine.test.js`: every row of the spec's risk table.
- Bench: `tests/bench_runs_interleaved.js` against `main` with the HSA off.

## Task 3: screen and results

- The group's markup, visibility (`hsaEnabled`, single person, coverage), group summary, info tips; MCP, field search, guidance scope as other fields.
- Year table, CSV, print report, cash-flow chart, Sankey (in: "HSA"; out: "Medical care"; saved: "Into HSA" and the employer's), today's investments, the method list. Columns only in a plan with the feature.
- `test_hsa.js`: toggling changes `window.fireProjectionRows`; the list adds, edits, removes, undoes; 390 px has no sideways scroll. Baselines updated for the new UI only.

## Task 4: words

- Help page and worked example, glossary, sources, not-modeled; README; `docs/architecture/us-accounts.md`, `us-health.md`, `lists.md`, `test-inventory.md`; roadmap; batch notes; the US badge.

## Reviews

1. Fable on this spec and plan, before the code (done 2026-12-26: decisions 6, 7, 8, 9 rerouted, 10 dropped). 2. Opus on each task's diff. 3. Fable on the engine diff. 4. `npm test` and `npm run test:ui` in full.
