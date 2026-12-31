# US state income tax

Read before touching `STATE_RULES`, `stateIncomeTax`, the `sources` scratch objects or a state row.

Related: [us-federal-tax.md](us-federal-tax.md), [inherited-accounts.md](inherited-accounts.md), [engine.md](engine.md), [test-inventory.md](test-inventory.md), [us-accounts.md](us-accounts.md), [lists.md](lists.md).

## State income tax (`STATE_RULES`)

How close each state is to an outside program, and which rules are left out or wrong: `docs/validation/2026-12-28-state-tax-by-state.md`.

- **State income tax (US, `STATE_RULES` in `src/us/core/tax/state-rules.js`, evaluated by `stateIncomeTax`; Batch 7C).** One data row per jurisdiction (the
  50 states and DC, matching the `#stateTax` options) and one generic evaluator, `stateIncomeTax(ctx, sources, filing,
  yearIndex)`. A row declares every field explicitly (`tests/unit/us/state-rules.test.js` fails on
  a missing field or a state missing from the table): `status` (always `researched`: `source` URL + `asOf` year), `indexing` (one boolean per family: `bracketsIndexed`, `standardDeductionIndexed`, `personalExemptionIndexed`, `creditAmountsIndexed`,
  `creditThresholdsIndexed`, `retirementExclusionIndexed`, never one switch for the whole state: CA indexes its brackets, deduction and credits but not
  its $1 million surcharge, NY indexes nothing, WA indexes the deduction but not its $1 million tier; each `additions` entry has its own `indexed`;
  a true flag scales that family by `taxIndexFactor`), `statusAs` (which column `mfj`/`single`/`hoh`/`qss` read: HoH falls back to the
  single column and QSS to the joint one unless the row has its own `hoh` column; the old `FILING.state` family is gone),
  `tax` (`none`, `flat`, or `graduated` with `[start, rate]` columns), `surtax`, `base` (ordinary income yes/no, share
  of gains included, Social Security `exempt`/`taxed`/subtraction), `standardDeduction`, `exemption`, `retirementExclusion`
  (kinds in `stateRetirementExclusion`: `perPerson` and `agiPhasedShare`),
  `credits`, `federalTaxSubtraction`, `localTax` (local income taxes are an accepted, documented gap) and `notes`. Mechanisms
  (all data, evaluator in `stateIncomeTax`): `additions` (a threshold surtax, an AGI step table, NY's `benefitRecapture`, and a `thresholdAmount`: a fixed amount once the taxable income is over a threshold, Ohio's $332, V1),
  `exemptionPhaseOut` and `dependentExemption`, the AGI-tested Social Security kind, per-person retirement kinds
  (`perPerson`, `agiPhasedShare`), and `credits` of kind `exemptionCredits`, `renterCredit`, `childCredit`,
  `propertyTaxCredit`, `taxForgiveness`, `agiStepFraction` (a nonrefundable credit is capped by the tax; a `refundable` one
  can take the state tax negative, as the ACTC can). Step tables are `[[lowerBound, value], ...]` per column. The state
  inputs come from `taxFor`'s `sources`: besides the household sums it carries per-person pensions and traditional draws
  (`pensionA/B`, `retirementA/B`; the discretionary draw is split by `profile.ownerShareA`, the account-ledger share, 0.5 if
  absent), `ssBenefits` (plus per-person `ssBenefitsA/B` and the taxable part split in proportion, `taxableSSA/B`; a one-person return reads slot A), `dependents`, `propertyTax` and `rent` (`housingForYear` now returns `rent`). `taxFor` does not build
  `sources` at all for a no-tax state: that path stays as fast as before. For a taxing state it refills four module-level
  scratch objects (`SOURCES_JOINT/SINGLE/A/B`, one per return, same shape, `newStateSources`) instead of allocating, and
  writes the per-person fields (`pensionA/B`, `retirementA/B`, `ssBenefitsA/B`, `taxableSSA/B`) only when the row's
  `needsPerPerson` flag is set (`compileRow`: a per-person retirement kind or the age-and-AGI-tiered Social Security kind;
  `compileStateRule` ORs in the scheduled variants), so **a new mechanism that reads a per-person field must set that flag**
  (`tests/unit/us/tax-caches.test.js` runs every income-taxing state without the flag, plus a flagged and a no-tax control, with the flag forced on for all rows (forcing it cannot change a row that has it or a row with no income tax) and fails on a difference, and pins which rows
  carry it). `stateIncomeTax` and its credit helpers must keep nothing from `sources` (it is reused on the next call). Each
  row is resolved once per state code into flat arrays (`compileStateRule`, cached), and the factor is applied inside
  `graduatedTax`, so the hot path allocates nothing. Order of evaluation is fixed, state first, federal second: the state
  tax feeds the federal SALT deduction, so a state base must never read a federal deduction or federal tax (a state that
  deducts federal tax gets one lagged pass, 7D). 7D mechanisms (all data, evaluator in `stateIncomeTax`, hand-computed cases in `tests/unit/us/state-mechanisms.test.js`): `schedule` (year-effective
  rule sets: `[{ fromYear, baseYear?, ...overrides }]`, each building on the one before; a scheduled family holds statutory dollars of its
  base year and indexes from there, `base / taxIndexFactor(baseYear - currentYear)`; only unconditional enacted changes, never revenue
  triggers), `standardDeductionPhase` (`stepDown` / `linear` by state AGI), `seniorExemption` (per filer, the amount a number or by column, optional AGI phase-out),
  `dependentExemption` as a number or an AGI-tiered table, `federalConformity` (the state deducts the federal standard deduction, optionally
  with the 65+ add-on and the senior deduction), additions with a `threshold` per column, and the per-person `perPerson` retirement kind
  now carries `applies` (pension / traditional), `tiers` (age-tiered caps), `reducedBy` (the filer's Social Security subtraction or all
  benefits received uses up the same cap) and `share` (an AGI step share). Second set: Social Security kinds `ageAgiTiered` (per filer by age, with an AGI limit and a cap over it),
  `agiShare` and `agiPhaseOut`; credits `incomeTestedCredit` and `ssCredit`; `base.gainsRate` / `gainsDeduction` (gains taxed separately or reduced by a dollar
  exclusion); `federalTaxSubtraction` as `{ kind: 'lagged', placement, cap, phase }` (taxFor runs one extra federal pass with state tax zero, only for a row that
  deducts federal tax: `rule.lagged`, `federalLiabilityForState`; the liability excludes NIIT, payroll tax and the ACTC; the small SALT-feedback
  inconsistency is accepted and named in the row); and `localTax: { kind: 'flat', rate }` (MD and IN only, a flat county rate on the state taxable income, which
  feeds the federal SALT deduction like the state tax). Third set: `exemptionPhaseOut` kind `linear` (every exemption, the filers' and `dependent` per child, loses `rate` x the federal AGI over `start`), `dependentExemption` `{ kind: 'afterFirst', amount }`, a `seniorExemption` phase-out with a rate per column and `basis: 'federal'`, and credit kind `childStepCredit` (per qualifying child, from a step table of the federal AGI). Circuit-breaker credits are deliberately not built (owner decision). The block between the `STATE_RULES:begin` / `end` comments is pure
  literals so `scripts/gen-state-rules.js` can evaluate it. Rows are `researched` (the six reference states CA, NY, PA, CT, WA, TX with tests in
  `tests/state_reference.js`; the 7D states with hand-computed households in `tests/state_7d_households.js`) and now all 51 rows are researched. Rows follow the
  state's real indexing (`none` for NY, PA and CT; `cpi` for CA and WA), HoH and QSS columns, and income tests; their `notes` text is what the
  planner shows under the selector. The generator also lists every parameter of the researched rows. Evaluating it: that script writes `docs/state-tax-rules.md` (the owner's review
  artifact: one row per jurisdiction with every rule and its source; `npm run gen:states`), and `npm test` fails if the file is
  stale. After changing a row, regenerate and commit the file. Not shared with Canada (US only).

## State rows, later additions

- **State rows, later additions (7O O3, O4).** The per-person retirement kind's `applies` takes an optional `employerPlanAfterRetirement: true` (Pennsylvania only,
  7O O3): below the traditional minimum age a retired filer's 401(k) part of their traditional draw is excluded at any age.
  `applies.employerPlanOnly: true` (Rhode Island only, PUB 2026-01: IRA income never qualifies) reads the same 401(k) part the other way:
  from the minimum age only that part of the traditional draw counts toward the cap, and RI has no "stopped working" test: for a state
  whose rule is `employerPlanOnly`, `buildTaxProfile` computes `k401FracA/B` while the filer works too (PUB 2026-01, Example 4)
  (`tests/ri_ira_exclusion.js`).
  `buildTaxProfile` puts `k401FracA/B` on the profile (the filer's 401(k) share of their own traditional accounts from the account ledger at the start
  of the year, zero while they work; a single person or survivor: the pool's 401(k) share) and `taxFor` fills `sources.retirement401kA/B` (draw x fraction,
  only when `needsPerPerson`); the draw is assumed pro rata, which the penalty-aware draw order and 72(t) payments can depart from.
  The year's Roth conversion is the first dollars of `taxFor`'s `traditionalExtra` (the withdrawal state starts `traditionalGross` at
  it): the year loop sets `profile.conv` after sizing the conversion, and `taxFor` fills `sources.convA/B` (`min(conv, traditionalExtra)`,
  split like the draw by `ownerShareA`; per-person, so only when `needsPerPerson`). In a conversion year the year loop also replays this
  pass's ledger steps (growth, the 72(t) payments, the RMDs, the IRAs-first conversion) on a copy of the shares
  (`accountsConvertPreview`, CONV_PREVIEW; only when `stateReadsK401`: PA and RI) and sets `convK401FracA/B` (the share of the
  converted dollars taken from a 401(k), one pooled share for both partners, so the household's converted 401(k) dollars are the
  ledger's whatever `ownerShareA` splits) and `k401DrawFracA/B` (`k401Fractions` on the shares after the conversion). The replay must
  stay in step with the year loop's ledger lines before `applyRothConversion` (`tests/unit/us/conversion-state-tax.test.js` checks it). Every MAGI pass
  starts from `conv: 0`, `convK401FracA/B: 0` and `k401DrawFracA/B = k401FracA/B`; every profile shape carries the five fields.
  `retirement401kA/B` is `rmd x k401Frac + draw x k401DrawFrac + conv401k` (`k401Part`; `sources.conv401kA/B = convA/B x
  convK401FracA/B`): the RMD at the start-of-year share, the rest of the draw at the share after the conversion. Rhode Island counts it
  all (a 401(k) conversion is line 5b money, PUB 2026-01; an IRA one is not). `applies.conversionExempt: true` (Pennsylvania only, the
  PA-40 instructions' "Roth IRA Rollover") excludes `convA/B` below the traditional minimum age too, plus the employer-plan part without
  the conversion's 401(k) dollars (`retirement401k - conv401k`), so nothing counts twice (from 59 1/2 every traditional dollar is
  excluded anyway). A state without either flag still treats a conversion as a traditional draw. Outside a conversion year the draw's
  share is the start-of-year one (a 72(t) payment's shift of the shares is not followed). A caller that probes `taxFor` with a
  conversion of its own (a sizing search) sets `profile.conv` (and the 401(k) shares) to the candidate's, or the state sees the
  candidate as a draw (`tests/unit/us/conversion-state-tax.test.js`). `childCredit` also
  takes `phaseOut.measure` ('stateAgi' | 'income'), `phaseOut.rate` (a straight line), `maxChildren` and `fixed` (unindexed whatever the row flags say), `phaseOut.share` ({ width, round }: a percentage of the whole credit, Oregon), `phaseOut.perChild` (the cut comes off each child, Vermont), and
  `childStepCredit` takes `maxAge` and `measure: 'income'` (7O O4: MN, VT, ME, NJ, OR, UT).

## Moves to another state (E4, 2026-12-30)

`inputs.stateTax` is where the household lives now; `inputs.stateMoves` is a list of `{ state, age }` (Partner A's age). **The state of a year is
`stateCodeAt(inputs, yearIndex)`** (`src/us/core/tax/resident-state.js`), never `inputs.stateTax`: `tests/state_reads.js` scans `src/us/core`.

- A move lasts until the next; of two at one age the later row counts; `''` is a row without a state yet and changes nothing. The move year is wholly in the new state.
- `taxFor` takes the state from `profile.rateYear` where there is one (only `lambdaEstimate` sets it), else from `profile.year`; the indexing always follows
  `year`. So a conversion before a move is weighed against the tax of the state the later draw is taxed in. It hands the year to `stateIncomeTax` as `codeYear`.
- `acaCoverageKind`, `acaNetCost`, `fplForHousehold` and `magiThresholds` read their own year's state.
- `stateBasis` (contributions PA, NJ and MA taxed) goes to 0 in a year whose state differs from the year before's: a new state gives no credit for it, and it does
  not come back. Set at the year's top, before the passes, so it has no snapshot entry.
- The stored plans' fingerprints hold the states lived in (`statesLivedIn`), so neither the key nor a row that changes nothing (unfinished, past the end, to the state already lived in) stales a plan.
- The last state prices the state tax on the estate's traditional accounts (`endTaxUS`) and the last sample of `lambdaEstimate`, so a move in the final years changes conversions decades earlier. The row's tip and the help say so. The Monte Carlo seed leaves the list
  out: the same paths run with and without a move.
- The page: `DYN.stateMoves`, with `STATE_LABELS` (the selector's own options, held equal by a test), the row's note and the summary in `src/us/core/inputs/state-moves.js`.
- Not modeled: a part-year return, a credit for tax paid to another state, income still earned in the old one.

Tests: `tests/unit/us/state-moves.test.js`, `test_state_moves.js`.

## A home's gain by state (2026-12-30)

`homeSaleTax` takes the federal exclusion off before any state sees the gain. A search of all income-tax states found none with another amount or an add-back. Most state sites were
blocked, so most of it rests on search extracts of the states' own pages; DE, DC, NC, UT and WV could not be confirmed at all, and Mississippi rests on a 2009 bulletin. Pennsylvania (REV-625) and Washington
(RCW 82.87.050) are the `EXEMPT` rows. Known gaps on the part above the exclusion, none built:

- **Too high:** Oklahoma (a full deduction for Oklahoma real estate owned 5 years, OAC 710:50-15-48), Idaho (60% off an Idaho home's gain, Form CG, read), Hawaii (the 7.25% cap).
- **Too low:** Maryland (2% above $350,000 of federal AGI, for a home sold at $1.5 million or more), Minnesota (1% of investment income above $1 million), Arizona (its 25% subtraction is only for
  assets bought after 2011).

Read OAC 710:50-15-48 and the current Form 561 before building Oklahoma's.

## The 2027 rows (2026-12-23)

- State figures are not in the federal year sets. A row's top level is its latest published year up to 2026, and what changes for 2027 is a
  `schedule` entry with `fromYear: 2027`, in 2027 dollars. So a plan that starts in 2026 reads the published 2027 amounts in its second year,
  while its federal amounts are the 2026 ones indexed.
- `base` is a scheduled family (index family `re`, the one the Social Security income tests use). A variant that overrides `base` in new dollars
  must override `retirementExclusion` too, since the two share the index year (Rhode Island does).
- A field left out of the variant keeps the earlier dollars and its earlier index year.
- **Estimates (V312).** An amount a state had not published yet is in the entry only when the state's indexing rule, tried on earlier years, gives the
  published amounts. The entry then has `estimated`: words for which amounts (read by the help and the generated docs, never by the engine), and the row's notes end with
  "Estimated, needs checking:" and the working. When the state publishes, enter its amounts, delete `estimated` and that part of the notes, and rework the case in
  `state-2027.test.js`. Estimated for 2027: Arkansas, Idaho, North Dakota, Utah and Wisconsin, and part of Maryland, Michigan, Oregon and Vermont.
- Which states were refreshed, and from what: `docs/next-batches-plan.md`, "2027 tax-year refresh notes". Hand-computed cases:
  `tests/unit/us/state-2027.test.js`.

## Rule options from the V1 source check (2026-11-16)

- **Rule options from the V1 primary-source check.** Each is read only by a row that sets it; every other row takes the path it took before
  (hand-computed cases in `tests/unit/us/state-primary-sources.test.js`, citing the form line).
  - An addition of kind `thresholdAmount` (`{ label, threshold, amount, indexed }`): a fixed amount once the taxable income is over the
    threshold (Ohio's $332, R.C. 5747.02(A)(3)(c)). The tax steps at the threshold, so `tax-brackets.test.js`'s "no jumps" invariant
    lists it with the other deliberate cliffs.
  - `taxShareCredit.share` per column is a number or a step table of the taxable income (the base after exemptions; Ohio's joint
    filing credit, 20% / 15% / 10% / 5% by MAGI less exemptions), and the share is taken of the tax left after the nonrefundable
    credits listed before it in the row (Ohio: Schedule of Credits line 11; the evaluator context carries it as `left`).
  - `incomeTestedCredit.perSenior.lessSocialSecurity: true`: each filer's senior amount is reduced by their own Social Security already left out (West Virginia,
    Schedule M); it sets `needsPerPerson`. `ssCredit.fixed: true`: the credit's income limits are not indexed (Utah).
  - `incomeTestedCredit.perSenior.perReturn: true`: one amount when any filer is old enough, not one per filer (Ohio's $50 senior
    citizen credit).
  - `exemptionCredits.phaseOut.separateFloors: true`: the personal and senior credits and the dependent credits are each cut and
    floored at zero on their own (California's AGI Limitation Worksheet, lines i and m); absent, the cut comes off the total.
  - `federalConformity.ageAdditional` and `seniorDeduction` also work for a row with its own standard deduction: the federal 65+
    add-on (the federal deduction with the ages less without them) and the senior deduction are added to the state's own amount
    (DC 2026-2029: its basic deduction plus both, D.C. Code 47-1801.04(4)(A)(v); a schedule variant returns it to the federal
    deduction from 2030). A row that sets neither flag skips this, and the schema test now asks only that such a row carry a
    deduction of its own.
  - `exemptionPhaseOut: { kind: 'cutoff', below }`: no exemption, the filers' or the dependents', once the state AGI reaches `below`
    by column (Ohio from 2026: $500,000 of modified AGI, R.C. 5747.025). `taxShareCredit.agiBelow` does the same for the credit
    (R.C. 5747.05(E)(2)). Both are tested at `>=`, since the statutes say "less than".
  - The federal senior deduction, wherever a row takes it (`federalConformity.seniorDeduction`), phases out on the federal
    modified AGI (`federalMagi` in `state-tax.js`: all of the gains and, in a state that exempts it, the taxable Social Security
    added back to the state's start), not on the state's own start. It is computed only inside those branches.

## New Jersey, Vermont and Virginia (V336, 2026-12-29)

Each option is read only by the row that sets it; hand-computed cases in `tests/unit/us/state-nj-vt-va.test.js`.

- **New Jersey**, per-person exclusion: `shareOf: 'whole'` takes a share under 1 of the whole pension and withdrawal income of the filers old enough, in place of the
  cap (line 28a; with one spouse of 62 the form's chart can be read as a share of both pensions, but the state's example in GIT-1 & 2 takes it of that spouse's: $10,000 at 25% is $2,500). `unused: { maxPay }` then lets what is left of the cap (or the share of the whole income) cover the other income of filers from
  `pensionFrom`, while pay and profit are at most `maxPay` (line 28b). Pay is `sources.wages` less `sources.interest` and `sources.notPay` (set by `taxFor` on every return:
  the not-earned streams and the HSA's dividends, less the 162(l) deduction, so profit counts whole). With one filer old enough: that filer's own income and half of the investments. Medical costs over 2% (Worksheet F) are not modeled.
- **Vermont**, `base.gainsExclusion: { amount, federalTaxableShare }`: a flat, unindexed amount of long-term gain, at most a share of the federal taxable income. That limit reads the
  federal standard and senior deductions, never what the return itemizes, so the state still comes first. Pensions have no exclusion: the $10,000 is for government pensions outside Social
  Security, which the planner does not ask about.
- **Virginia**, `base.spouses: { deductions: 'adjust', maximum }`: the spouse tax adjustment, as the state's worksheet does it. Each spouse's own income less own exemptions and an even part of
  the return's age deduction; none when one is at or under zero. `seniorExemption.extra` is the $800 at 65, which income does not reduce.

## Rule options from the first-user audit (2026-12-25)

- **Rule options from the audit** (`docs/validation/2026-12-25-audit-findings.md`; hand-computed cases in
  `tests/unit/us/state-audit-2026.test.js`). As above, a row that does not set one takes the path it took before.
  - `base.gainsOnly: true` (AR, MO, MT, NM, SC, WI, WA): the state's break is for net long-term capital gains (IRC 1222), so the
    qualified dividends that `taxFor` carries inside `gains` (`sources.qualifiedDividends`, half on each of two returns) are ordinary
    income there, and in Washington are outside the excise. Arizona keeps its 25% on dividends (not confirmed either way); North
    Dakota's 40% covers both.
  - `measure` on an income test says which income it reads. `standardDeductionPhase.measure: 'federal'` (SC) and
    `federalTaxSubtraction.phase.measure: 'federal'` (OR) read the federal AGI (`federalMagi`: every gain, dividend and taxable
    benefit); `'beforeExclusions'` (MO, MO-1040 line 6) the state AGI before Social Security and retirement money come off. The
    default stays the state AGI after them.
  - `exemptionPhaseOut: { kind: 'share', tables }` (MD): every exemption, the filers' and the dependents', keeps the table's share of
    itself at the federal AGI. Credit kind `seniorCredit` (`age`, `one`, `two`, `limit`, all but the age by column): an amount by how many filers
    are old enough, gone over a federal AGI limit. `applies.employerPlanOnly` now serves Maryland too (401(k) money, never an IRA).
  - The per-person exclusion takes `sharedCap`: `'return'` (MI, NJ), one limit for the return, or `'sum'` (WI), the filers' limits
    added and shared; and `employerPlanMinAge` (ME: 401(k) money from 55, an IRA from 59 and a half; `k401Fractions` then counts the
    share while working too). `seniorExemption: { kind: 'alternative', age, amount, lessSocialSecurity }` (MI): a deduction from all
    income in place of the retirement exclusion and the exemptions, used when it leaves less.
  - `applies.investment: true` (GA, DE): interest, dividends and gains count toward the exclusion, half to each filer of a joint return
    (`sources.interest`); `investmentMinAge` (DE: 60) is the filer's age from which their half counts, for a state whose lower tier
    covers pensions only (`tests/unit/us/state-delaware-investment.test.js`). `traditionalCap` (AL): the withdrawals' own limit beside an uncapped pension.
    `federalTaxSubtraction.placement: 'deduction'` (AL) is taken beside the standard deduction; it replaced `'itemized'`, which took the
    larger of the two.
  - An addition of kind `agiExcess` (WA from 2028): a rate on the federal AGI over a threshold, less the tax so far (the excise is
    credited). `seniorExemption.phaseOut.perReturn: true` (VA): the filers' amounts are added, then reduced once. A `childCredit`
    phase-out width can be by column (RI). The Social Security credit (UT) is a rate on the benefits and no longer indexes itself.
    A schedule variant's `baseYear` can be earlier than its `fromYear`, when its amounts are an earlier year's.
  - `base.taxedContributions: { plan401k, ira, selfEmployed }` (PA all three, NJ the IRA, MA the IRA and self-employed plans): pre-tax
    contributions the state does not deduct. The year loop puts them on the profile (`stateAddA/B`, net of the dollars the federal
    return already did not deduct) and keeps a **state basis** per partner (`stateBasis`, from zero at the plan's start): `taxFor`
    adds the first to the state wages and takes the second out of later traditional draws, basis first. The basis is read at the
    year's top and written once after the passes have settled, so it is not in the MAGI snapshot. Employer money never counts. A one-person return holds
    both partners' in slot A. Such a row sets `needsPerPerson`.
  - `base.hsaTaxed: true` (CA, NJ): the state taxes HSA contributions (own and employer) and the account's dividends. The year loop puts
    the year's amount in `profile.stateHsaA/B` (both in slot A on a one-person return) and `taxFor` adds it to the state wages in its
    three branches. Nothing goes into the state basis, and the flag needs no `needsPerPerson`.
  - `base.spouses: { deductions, ownCredits }` (owner's decision of 2026-12-25; `tests/unit/us/state-spouses-apart.test.js`): the state lets
    spouses who file one return be taxed separately. `stateSpouseTax` works out both columns on the `single` table and the joint
    tax is replaced when they cost less (before the credits). Wages, pensions, withdrawals and benefits are their owner's
    (`sources.wagesA/B`, set on the one-return branch only); interest, dividends and gains are half each. `deductions` says how the
    couple's deductions reach the columns: `'own'` (DE, AR, KY: each the `single` amount), `'any'` (DC, MS: divided as they like, so the
    taxable incomes are evened out as far as the smaller income reaches), `'share'` (MO: the joint taxable income divided by each
    spouse's share of Missouri AGI). `ownCredits` (DE): a personal credit one column cannot use is lost. `EXCLUDED` is the retirement
    exclusion by filer of the last per-person call. Such a row sets `needsPerPerson`; the last test of that suite holds the row shapes
    the calculation covers (extend it before giving the option to a row with a sharedCap, an AGI-tested deduction or a gains rate).
  - `base.federalTaxCap: true` (NE): the tax after credits is at most `sources.federalBeforeCredits`, the federal income tax before
    credits (Neb. Rev. Stat. 77-2715), from the same extra pass as `federalTax` without the child credits; no NIIT, which the statute's
    words do not settle.

## Deductions that shrink in a straight line (Maine, 2026-12-28)

- **`phaseLeft(income, start, width)`** is the share left: 1 at the start, 0 a `width` later. Only the start is indexed (36 M.R.S. 5403). Three
  options read it, set by Maine only (`tests/unit/us/state-maine.test.js`); a row without them takes the path it took before.
  - `standardDeductionPhase: { kind: 'fraction', start, width }`, by column, on the state AGI: the whole standard deduction, `perSenior` amounts
    included. It compiles to `stdFraction`, not `stdPhase`, and applies whether the deduction is the row's own or the federal one.
  - `exemptionPhaseOut: { kind: 'fraction', start, width }`: the filers' exemption, on the state AGI.
  - `retirementExclusion.phaseOut: { start, width }`: on the **federal** AGI, after the cap and the Social Security reduction, and on both
    filers' `EXCLUDED` shares. It sets `readsFederalAgi`.
- **A 2027 entry repeats the starts.** The other fields of Maine's entry move the income-limit family to 2027 (`SCHEDULE_FAMILIES`), so 2026 starts left
  alone would stay a year behind prices for good.
- **`applies.conversionTaxed: true`** (ME): a Roth conversion never takes the exclusion, at any age; the traditional and 401(k) money lose
  `sources.convA/B` and `conv401kA/B` first. The opposite of `conversionExempt` (PA); a row cannot have both.

## Deductions taken back at high incomes (Rhode Island and Colorado, V346, 2026-12-31)

Hand-computed cases in `tests/unit/us/state-ri-co.test.js`; a row without these kinds takes the path it took before.

- **Rhode Island**, `standardDeductionPhase` and `exemptionPhaseOut: { kind: 'fifths', start, width }`, one number each for every column: `fifthsLeft` takes a fifth for each `width`,
  or part of one, over `start`, on the **state** AGI (RI-1040 line 3). The exemptions' share goes through `exemptionShare`, so the dependents' follow it. Both amounts index (family `ct`), so the
  2027 entry repeats them, as Maine's does.
- **Colorado**, `standardDeductionPhase: { kind: 'limit', over, limit }`: with **federal** AGI over `over`, at most `limit` of the federal standard deduction, the amounts at 65 included.
  Statutory dollars, no index. It sets `readsFederalAgi`. The senior deduction is on another line of the return, and is gone well below $300,000. It is a step: a dollar of income can cost up to $1,474 in 2026 (joint, both 65 or older; $664 single, under 65).
- **Nothing steers around the step:** the cliff plan and the conversion ceiling know the federal lines only, and the draw solver can land just over it. A couple's plan sat $514 over at 71
  while converting $40,081: about $2,065 more tax that year (the deduction rises with prices, the limit does not). On the road map.
- **Known gaps:** in the year a home in a former state is sold, that gain is not in `sources.gains`, so neither state's test sees it. The other way round, the former state's return on the
  gain alone (`gainOnlyTax`) does not see the household's other income, so someone who left Colorado or Rhode Island keeps the whole deduction against that gain.
