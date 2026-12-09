# Plan: the Roth bracket fill counts ordinary dividends and gains (US, V232)

Branch `claude/bracket-fill-dividends` from `main` (1189d8ae). One PR. US badge V229 -> V232 (V230 is PR #158, V231 is planned for
the optimizer's PR 2).

## The bug

`solveRothConversionTop(ctx, profile, maxAvailable, yearIndex, bracketPct, drawBelow)` (`src/us/core/withdrawals/roth-conversion.js`)
bisects for the conversion that brings ordinary income to `bracketCeilingReal(pct) * factor + deduction`. Its `ordinaryAt(conv)`
differs from `taxFor` (`src/us/core/tax/federal-tax.js`) in two ways:

1. **Ordinary income.** `taxFor` adds `invOrd = max(0, profile.invOrd)` (non-qualified dividends, bond and cash interest) to ordinary
   income in every branch. The fill does not, so a household with a taxable account or cash converts past the bracket top by about
   `invOrd` (plus the Social Security it makes taxable).
2. **Provisional income** (taxable Social Security). `taxFor`'s `other` for `taxableSocialSecurity` is the ordinary base plus
   `gains` (the call's gains + `max(0, profile.invQual)` + the lump gains when `profile.lumpOn`) + `invOrd`. The fill passes only
   its ordinary base. Gains and qualified dividends never join the ordinary total; they only raise taxable Social Security.

## The change

In `solveRothConversionTop`, a new last parameter `gainsBelow`: the pass's estimated taxable gain from the discretionary draw (the
`gains` argument `taxFor` will get for this year). Two figures computed once per call, outside the closure (no per-step work):

```js
const invOrd = Math.max(0, profile.invOrd || 0);
let ssExtra = gainsBelow + Math.max(0, profile.invQual || 0);
if (profile.lumpOn === true) ssExtra += profile.lumpGainA + profile.lumpGainB;
```

In both branches of `ordinaryAt`, after the existing `drawBelow` line:

```js
if (invOrd !== 0) other += invOrd;
const taxableSS = taxableSocialSecurity(ss, ssExtra !== 0 ? other + ssExtra : other, filing);
return other + taxableSS;
```

Each term is added only when non-zero (as `drawBelow`), so a household with no dividends, interest or gains gets the very same
doubles as before.

**Two separate filers.** The fill's non-joint branch already prices two separate filers (marry-later, before the wedding) as one
combined `single` return (both partners' other income and benefits summed). `taxFor`'s two-filer branch splits `invOrd` and the
gains 50/50 (`invA = invOrd / 2`, `gainA = gains / 2`) and each lump gain to its owner, so the combined total it taxes is `invOrd`
and `gains + lumps`: adding the whole figures to the combined approximation matches that total. Making the fill per-return is out
of scope (unchanged approximation, noted in the docs).

## Callers (all in `src/us/core/projection/run-projection.js`)

| Line | Call | Gains passed |
|---|---|---|
| ~1424 | sized `bracketTop` | `estGain` |
| ~1428 | sized `-1` fallback `solveRothConversion` | `estGain` |
| ~1444 | plain fill `solveRothConversion` | `estGain` |
| ~1480 | S4 held-kind probe (`=== x`) | `estGain` (same inputs as the conversion it explains) |
| ~1535 | stay-under held-kind probe (`=== 1`) | `estGain` |
| ~2476 | `choose` candidates' `bracketTop` (realized `drawTrad`) | `gain` (= `taxableGainGross`, the realized gain beside `drawTrad`) |

`solveRothConversion(ctx, profile, maxAvailable, yearIndex, ageKey, drawBelow, gainsBelow)` passes it through. No default value:
every caller passes it (the test call sites too).

The pass loop already iterates on `estGain` (its drift is in the convergence test) and every pass that reads the fill sets
`estUsed`, so no new iteration machinery is needed. `estGain` is a carried estimate already in every record and replay.

## Tests (TDD: written first, seen failing)

New `tests/unit/us/conversion-fill-income.test.js` (hand literals, 2026, year 0, ages 60: no age addition; MFJ 10% top 24,800,
24% top 403,550, standard deduction 32,200; SS_BASE mfj 32,000 / 44,000 / 6,000):

1. **Dividends, MFJ 24%.** `invOrd: 30000`: the fill is `403,550 + 32,200 - 30,000 = 405,750` (within the bisection's last step,
   1e6 / 2^24). Today it returns about 435,750.
2. **Social Security plus gains, MFJ 10%.** `ssA + ssB = 40,000`, `gainsBelow = 50,000`: provisional `x + 70,000` is past the
   0.85 cap, so ordinary = `x + 34,000` and the fill is `57,000 - 34,000 = 23,000`. Without the gains (today's figure):
   `x + 0.85(x + 20,000 - 44,000) + 6,000 = 57,000` gives `x = 71,400 / 1.85` (about 38,594.59): the test asserts both.
3. **Qualified dividends and lump gains** feed provisional only: `invQual: 50000` (and separately `lumpOn` with `lumpGainA` 50,000)
   give the same 23,000 as test 2; `invQual` with no Social Security leaves the fill at the no-income figure (never ordinary).
4. **Lands on the top through `taxFor`:** at the fill amount of tests 1 and 2, `taxFor`'s ordinary taxable income is the bracket top:
   checked by `taxFor(fill + 1) - taxFor(fill)` being the next bracket's rate on the last dollar (22% -> 24% / 10% -> 12%
   boundary) within a tolerance, i.e. the marginal rate just above the fill is the next bracket's (state `tx`).
5. **Zero inputs give today's doubles:** `invOrd 0, invQual 0, gainsBelow 0` equals the fill without the new fields (`toBe`).
6. **Single filer:** test 1's shape on the non-joint branch (single 24% top + 16,100 - invOrd).
7. **Engine wiring:** a converting year with a taxable account (dividends on) and no finite ceiling: the row's conversion is
   `solveRothConversionTop(ctx, t.profile, t.convertible, i, 24, t.estTrad, t.estGain)` (as the existing draw wiring test).

Existing tests that call the fill directly (`conversion-fill-draw`, `conv-held-by`, `conv-zero-by`, `conversion-apply`) pass the
trace's `t.estGain` (or 0 where they pass a literal 0 draw today).

## Expected fallout

Any run with dividends/interest (a taxable account, taxable bonds or cash) and a conversion window converts less. `tests/golden.js`
US figures and US snapshot baselines with conversions and a taxable account will move; I list every changed file and do not run
`snapshot:update` without the owner's OK. Canada is untouched (its meltdown fill is separate code; check it reads its investment
income the same way and note the answer).

## Docs

- `cliff-plan.md` (the fill bullet), `engine.md` (the signature), `magi-iteration.md` (the fill now reads `estGain` too),
  `us-federal-tax.md` line on the fill (adds: counts invOrd, provisional gains).
- `README.md` line ~237: "fills ordinary income, the year's own traditional withdrawals and taxable dividends and interest included".
- `docs/reference.md`: a new section "Bracket fill counts dividends and gains (2026-12-09; V232 US)".

## Steps

1. Tests 1-6 failing; implement; green. 2. Callers + test 7 + existing direct-call tests. 3. `npm run test:unit`, then `npm test`;
list golden/snapshot diffs. 4. Badge, docs, commit.

## Review (Opus, 2026-12-09): approve with changes, taken

- Arithmetic of tests 1, 2 and 6 confirmed.
- Test 4 rewritten: the marginal federal rate over $1,000 on each side of the fill through `taxFor` (24% / 32% for test 1, 10% /
  12% for test 2), tolerance written out (`<= 1e-9`).
- The secant step treats the conversion as a function of `estTrad` alone; the fill now moves with `estGain` too (which takes the
  plain step). Added a Vitest year with Social Security in the phase-in and taxable gains that move its fill: it converges unforced
  in 4 passes, the realized gain within MAGI_ITER_TOL of the estimate. Pass counts and forced picks are compared over the moved
  pins below.
- Two filers: consistent with the fill's pre-existing combined-return approximation (out of scope, unchanged).
- Pre-existing, out of scope (not changed): the non-joint branch sums `otherB` / `ssB` where `taxFor`'s one-person branch reads
  slot A only; the joint branch passes `filing` where `taxFor` hard-codes 'mfj'; `choose` pricing reads `inhReal` where the fill
  reads `inhEst`; the fill leaves out QBI, the senior deduction and state tax in the itemized deduction (documented).
- Canada: not the same bug (`solveMeltdown` reads `otherA`, which already includes the investment income); it ignores the year's
  realized gains and draws and partner B's income (report only).
- Fallout: nearly every household has cash interest (`invOrd > 0`), so almost every converting run moves.
