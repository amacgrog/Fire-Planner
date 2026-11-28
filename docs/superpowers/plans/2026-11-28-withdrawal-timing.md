# Withdrawal timing: implementation plan

Spec: `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md`. US planner. One branch, one commit per task, PR at the end (not
merged). Vitest tasks are test-first. Review subagents run on model opus.

**T0. Branch state.** Spec and plan committed first. The prototype files stay uncommitted until T1 reshapes them.

**T1. Shared fraction and engine haircut.** `src/shared/core/projection/withdrawal-timing.js` (`withdrawalTimingFraction(v)`: end 0,
mid 0.5, start 1, anything else 0; line-1 purpose comment). In `run-projection.js` replace the prototype block with a call to
`applyTimingHaircut` in `balances.js` (pure on `bal`: per-pool blended rate, bucket pro rata, zero floor, basis clamp, skipped when f
is 0); `const timingF` once per run. Contributions: `* (1 + stockReturn * f)` on the `bal.traditional` / `bal.roth` additions (both
sites, near lines 1560 and 1642). Surplus deposits per the spec (pending the owner's answer). `timingLoss` row field. Defaults and
normalization: `values: ['end','mid','start']`. Tests first: `tests/unit/us/withdrawal-timing.test.js` (counter per CLAUDE.md rule 3).

**T2. Plumbing.** Seed exclusion and fingerprint (extend the prototype to three values), MCP field, save / load, undo.

**T3. Control.** Markup in `src/us/index.html` (advanced assumptions; full-width `display:block` field, three-column `choice-3`, short labels, info bubble; see the spec's "Control layout"; the UI script checks every button is inside the group and the viewport at 1280 and 390 px), wiring in `fields.js`
and `sync-controls.js` like `bondStart`; mobile layout. Playwright `test_withdrawal_timing.js`.

**T4. Reference-model test.** `tests/unit/us/withdrawal-timing-monthly.test.js`.

**T5. Invariant checks.** MAGI passes identical across values in a year-0 plan; cliff plan and cash-flow chart reconcile with
`timingLoss`; historical and Monte Carlo smoke at `mid`; `tests/engine_purity.js`; `npm run analyze`.

**T6. Docs and badge.** engine.md (convention, placement, buckets, negative years), inputs-and-ui.md, README feature list, the "how
this was checked" copy, US badge bump (V205 to V206), test-inventory.md, a roadmap line for Canada. `npm run snapshot:update` only if a
baseline moves (not expected at `end`).

**T7. Boldin table and PR.** Run the fixture at `end` / `mid` / `start` at 5.4% (and 5.2%), table in the PR, state what was and was
not verified, open the PR (do not merge), bind it with the ccd_pr tools.
