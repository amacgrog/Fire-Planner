# Withdrawal timing follow-up B: the Canada port (plan)

Status: planned and Opus-reviewed 2026-11-28, **not built**: the owner put it on hold for later (2026-11-28). Build it from this
file; check the line references against the code first (they are against the tree of follow-up A, V207 / V96).

Spec: `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md` (decision 4: US first, Canada a recorded follow-up). The US
build and its rules: `docs/superpowers/plans/2026-11-28-withdrawal-timing.md` (its "Plan review" supersedes earlier text) and the
"Withdrawal timing" paragraph of `docs/architecture/engine.md`. Owner decision 2026-11-28: **Canada's default stays `'end'`** in this
PR (Canada's results and baselines do not move); the Canada flip is a later small PR, recorded in `docs/roadmap.md`. Branch from
`main` once follow-up A is merged (or stack it on A's branch while A is open). Reviews on model opus.

**Amendment (2026-11-29, US follow-up C, `docs/superpowers/plans/2026-11-29-withdrawal-timing-rmd-spent.md`): the RRIF minimum
takes the US December-money rule.** Its part that paid for the year's spending is timed; only its reinvested part is not. Where this
plan says otherwise, this wins:
- the call (line 34) passes the spent RRIF minimum by bucket: `spentShare = rmd > 0 ? (rmd - Math.min(rmd, Math.max(0, flow))) / rmd : 0`,
  then `rmdFromStock * spentShare` and `(rmd - rmdFromStock) * spentShare`; Canada's `withdrawRequiredDistributions`
  (`src/canada/core/projection/balances.js`) returns its stock part as the US one does;
- the traditional row (line 42) keeps `- rmd`, plus the spent RRIF minimum's stock loss out of the stock balance first and out of
  `bondTraditional` when the minimum emptied it, its bond part at the bond return (the US `applyWithdrawalTiming`);
- the surplus row (line 57) is unchanged (its scale is the complement of `spentShare`);
- "Not timed" (line 62) and the info bubble (lines 87-88) say "the part of a RRIF minimum you reinvest" instead of "the RRIF minimum";
- the tests (lines 99, 106) become the US pair: the unspent RRIF minimum untimed and a RRIF year's spent part timed (the investable
  identity), plus a surplus covering the whole minimum untimed;
- decision 4 (line 143) is moot for the spent part: a RRIF dollar that pays a contribution is spent money, timed on the draw side
  and credited on the deposit side, so the two cancel; only a reinvested surplus is untimed.

## The Canada year (src/canada/core/projection/run-projection.js), what it does today

One pass a year (no MAGI iteration, no cliff plan, no stored plan, no account share ledger). In order: contributions sized
(`retirementContributions`), RRIF minimum `rmd` sized on the opening balances, the buy year's FHSA moved to the TFSA (`fhsaToRoth`),
taxes on pre-draw income, `flow`, then `growBalances` (a full year on every balance), `withdrawRequiredDistributions(bal, rmd)`
(traditional, then bondTraditional), `applyRrspMeltdown` (RRSP to TFSA, each bucket to its twin), one-time cash, `sweepExcessCash`,
the ladder build (`rotateIntoBondLadder`), the trim, `newWithdrawal(ctx, { bal, profile, meltdownAmount, rmd })`, then either the
surplus (`routeSurplus`: cash top-up, bonds, taxable, then the RRSP / TFSA / FHSA contributions; the surplus-year refill is a
reallocation) or the deficit (`withdrawBucket` or `withdrawStandard` plus the refill; then the contributions are added), then
`benefitsFor`, `bal.mortgage` clamp, the row.

Draw sites (`wd.*`): `traditionalWithdrawn` starts at `rmd`; `takeTraditional(wd, bucket)` (Canada `draws.js`, buckets
`traditional` / `bondTraditional`); `takeRoth(wd, bucket)` (Canada, `roth` / `bondRoth`, the TFSA); the shared `takeTaxable(wd,
bucket)` called directly by `strategies.js` for `taxable` and `bondTaxable`; `takeCash`; `takeHomeEquity` (not an account). The
refill (`refillBondReserve`) uses `drawTaxable` directly and touches no `*Withdrawn` total: an internal move.

## The arithmetic

`timingF = withdrawalTimingFraction(inputs.withdrawalTiming)` once per run (`src/shared/core/projection/withdrawal-timing.js`,
reused). At `timingF === 0` nothing below runs: one comparison a year, every existing number the same double.

After the surplus / deficit block and `benefitsFor` (which reads no balance), before `bal.mortgage = Math.max(...)`:
`if (timingF !== 0) timingGrowth = applyWithdrawalTimingCA(wd, timingF, stockReturn, bondReturn, hysa, rmd, cashIn, bondsIn,
taxableIn, tradIn, rothIn, fhsaIn)`, a new export of `src/canada/core/projection/balances.js`, pure on `wd.bal`, allocating nothing,
returning the change in investable (credits less losses; the FHSA counted, as `investable` counts it).

Losses (`d * r * f`, each bucket at its own rate), floored at 0:

| bucket | drawn `d` | rate |
|---|---|---|
| traditional (RRSP / RRIF stock) | `max(0, wd.traditionalWithdrawn - rmd - wd.bondTraditionalWithdrawn)` | stockReturn |
| bondTraditional | `wd.bondTraditionalWithdrawn` | bondReturn |
| taxable | `max(0, wd.taxableWithdrawn - wd.bondTaxableWithdrawn)` | stockReturn |
| bondTaxable | `wd.bondTaxableWithdrawn` | bondReturn |
| roth (TFSA stock) | `max(0, wd.rothWithdrawn - wd.bondRothWithdrawn)` | stockReturn |
| bondRoth | `wd.bondRothWithdrawn` | bondReturn |
| cash | `wd.cashWithdrawn` | hysa |

Credits (`amount * r * f`):

| deposit | amount | to, rate |
|---|---|---|
| RRSP contributions and the employer match | `traditionalContrib + employerMatch` (both branches) | traditional, stockReturn |
| TFSA contributions | `rothContrib` | roth, stockReturn |
| FHSA contributions | `fhsaContrib` | fhsa, stockReturn |
| surplus to cash / bonds / taxable | `SURPLUS_OUT.cashTopUp / toBonds / toTaxable`, each scaled by `max(0, flow - rmd) / flow` (the RRIF minimum is December money, as the US RMD) | cash hysa; bondTaxable bondReturn; taxable stockReturn |

Then `taxableBasis = min(taxable, taxableBasis)`, `bondTaxableBasis = min(bondTaxable, bondTaxableBasis)`; a credit adds no basis.
A down-year credit on a contribution is a debit: the account floors at 0 (no share ledger to keep in step in Canada).

Not timed (stated in engine.md): the RRIF minimum (late in the year, like the US RMD); the RRSP meltdown (a one-time move,
`traditionalGross` only, like the US conversion); the FHSA to TFSA move at purchase; the ladder build, trims and refills and the tax
part of their sales; one-time cash; home equity; the FHSA has no draws.

## Counters

`newWithdrawal` (Canada) gets `bondTraditionalWithdrawn`, `bondTaxableWithdrawn`, `bondRothWithdrawn` (0), after `taxableWithdrawn`.
`takeTraditional`: `if (bucket === 'bondTraditional') wd.bondTraditionalWithdrawn += fromTrad;`. `takeRoth`: `if (bucket ===
'bondRoth') wd.bondRothWithdrawn += from;`. The bond-taxable draw: a Canada-local `takeBondTaxable(wd, amount)` in Canada `draws.js`
(before / after `bal.bondTaxable` around the shared `takeTaxable(wd, 'bondTaxable', amount)`), used by `BUCKET_STEP.bondTaxable` and
`withdrawStandard` in place of the direct call; the shared `takeTaxable` and the US-only wrappers are untouched (so the US cannot
double count). Every Canada counter is set at every value (it is what the draws did), so the US-style "only when on" rule applies
to the row field, not the counters; the counters are not on the row, so no hash moves.

## Row

`if (timingF !== 0) row.timingGrowth = timingGrowth;` after `cumFactor` (only when on: snapshot and parity hash whole rows).

## Inputs and UI

- `src/canada/core/inputs/defaults.js`: `withdrawalTiming: 'end'` with the US comment adapted (Canada's default stays 'end' for now).
- `src/canada/core/inputs/fields.js`: `{ key: 'withdrawalTiming', type: 'choice', manual: true, values: ['end', 'mid', 'start'],
  fallback: 'end', mcp: true }` beside `bondStart`.
- The Monte Carlo seed already leaves the key out (shared `simulate.js`). Canada has no stored plan.
- Markup: the US field, in Canada's Market assumptions after the HYSA rate (`src/canada/index.html` ~83), `wtEndBtn` checked; the
  helper line "When money leaves the account (through the year is recommended)"; the info bubble's last sentence "RRIF minimums, the
  RRSP meltdown and one-time amounts are not timed, and the timing never changes the year's tax."; one method-list line.
- Wiring: `src/us/ui/inputs/withdrawal-timing-buttons.js` moves to `src/shared/ui/inputs/withdrawal-timing-buttons.js`, importing
  `render` / `syncControls` through the country seams as `bond-start-buttons.js` does; both `main.js` call it beside
  `wireBondStartButtons()`. The sync stays in each country's `sync-controls.js` (Canada gets the same loop as bondStart).
  `npm run analyze`.
- Canada badge V96 -> V97. The US badge stays (the wiring move changes nothing a user sees).

## Tests

`tests/unit/canada/withdrawal-timing.test.js` (counter, rule 3; test-first):
- `applyWithdrawalTimingCA` on hand-built balances at rates 1/8, 1/16, 1/32 (exact literals): each bucket alone at f 0.5 and 1;
  the RRIF minimum untimed; stock and bond draws of one pool at their own rates; a down year's credit back; the zero floor and the
  basis clamp; each deposit (RRSP + match, TFSA, FHSA, the three surplus kinds); f 0 unused (the engine skips the call).
- The counters: `takeTraditional` / `takeRoth` / `takeBondTaxable` on hand-built `wd`, and `withdrawStandard` and `withdrawBucket`
  (a down year) on a hand-built `wd` record the bond draws exactly.
- Engine (world, `w.ctx()`; comparisons of two runs in one process, rule 6): a state without the key gives the rows of `'end'`
  (toStrictEqual) with no `timingGrowth`; year 0 of a retired non-registered-only plan has the same tax, benefits and draws at the
  three values and an end balance lower by `timingGrowth` (within a cent); start's change about twice mid's; a working year with
  RRSP, TFSA and FHSA contributions has `timingGrowth > 0` and each account above `'end'`; a RRIF-minimum-funded surplus year times
  nothing from the minimum; a meltdown year: the meltdown amount, tax and the TFSA's meltdown dollars as at `'end'`; normalization
  keeps the three values and maps junk to `'end'`; the seed is the same at every value; historical and Monte Carlo success at
  `'mid'` no higher than at `'end'`.
- The US suites stay green (the shared wiring move, the shared fraction): `tests/unit/us/withdrawal-timing.test.js` untouched.
- `test_withdrawal_timing.js` gains a Canada block: End of year checked by default, each button changes `fireProjectionRows` (mid and
  start lower, `timingGrowth` negative in year 0), End gives back the default rows, a reload keeps the choice, the buttons fit their
  group and the viewport at 1280 and 390, no horizontal overflow at 390.
- Baselines: `tests/snapshots/canada.json` must not move (checked); `ui_canada.json` moves (the control, the default key, the MCP
  schema) and `legacy_state.json`'s Canada hashes move (the new default key): both regenerated, said in the commit. US baselines must
  not move.

## Docs

engine.md's withdrawal timing paragraph (Canada: the same convention, its buckets, RRIF / meltdown / FHSA untimed, the counters, the
default 'end'); inputs-and-ui.md (the button group in both); README (the Canada feature line); test-inventory.md (the new suite, the
UI script's Canada block, the moved wiring module); `docs/roadmap.md` (the Canada port done; the Canada default flip a follow-up);
`docs/reference.md` (a short entry); `docs/superpowers/inventory/module-map.md` through `npm run analyze`.

## Verification

`npm run test:unit`, the new suite alone and `--sequence.shuffle`, `npm test`, `npm run test:ui`, `node tests/engine_purity.js`.
Opus code review, fix wave, then the PR (not merged), bound with the ccd_pr tools.

## Plan review (Opus, 2026-11-28) and what changed

No blockers (the draw sites, the untimed moves, the meltdown in `traditionalGross` only, `flow` including `+ rmd` in both orders, one
engine for historical and Monte Carlo, the estate after the loop, `cashFlowParts` on flows only, the cache key and seed, bit-identity
at `'end'`, no new module state and the wiring move were checked as sound). Each point supersedes the text above.

1. **The shared `takeBondTaxable`**, not a Canada copy: `strategies.js`'s `BUCKET_STEP.bondTaxable` and `withdrawStandard` call it (its
   bridge line never fires in Canada, `bridgeBonds` is 0); its comment covers both countries, and engine.md's "US-only wrappers"
   wording follows.
2. **The UI script's Canada block** seeds its own retired, non-registered-only plan under Canada's storage key (the Canada defaults are
   a working couple whose year 0 earns a credit), opens the Market assumptions group, and the header comment is rewritten.
3. **legacy_state Canada cases** with assertions: no key loads `'end'`, `'mid'` kept, junk `'end'`; and a `withdrawalTiming` block in
   `tests/unit/canada/guard-normalize.test.js` beside `bondStart`.
4. **Contributions paid by the RRIF minimum** keep the full credit (a contributing partner beside a RRIF-drawing one): a stated
   approximation, as in the US, in engine.md.
5. **The historical / Monte Carlo test** uses a retired household drawing mostly from stocks and asserts the median ending balance
   at `'mid'` below `'end'` as well as the success rates no higher.
6. Nits taken: the `simulate.js` and `withdrawal-timing.js` comments name Canada's default; inputs-and-ui.md drops "(US)"; engine.md's
   "Canada is a follow-up" becomes the Canada paragraph (with the FHSA purchase dollars untimed); the roadmap's Canada-flip line lists
   the US-only pins that would then need a Canada pin (`moves.test.js`, `maintained-reserve.test.js`, `plan-households.js`); a doc
   comment lists `applyWithdrawalTimingCA`'s arguments; no snapshot scenarios at `'mid'` (covered by Vitest), said in the commit.
