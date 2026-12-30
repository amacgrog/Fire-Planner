# Canada accounts per partner

Read before touching `src/canada/core/accounts/partner-accounts.js`, `retirementContributions`, `requiredDistributions` or the RRSP meltdown.

Related: [canada-tax.md](canada-tax.md), [engine.md](engine.md), [us-accounts.md](us-accounts.md), [market-scenarios.md](market-scenarios.md).

- **Inputs (V152).** `rrspA/B` and `tfsaA/B` replaced the pooled `traditional` and `roth`. `normalizeState` splits an old save's balances in half (a single
  person's go to A) and deletes the old keys. A single plan ignores the B boxes: read totals through `rrspTotal` / `tfsaTotal`. The Monte Carlo seed
  hashes the pair as the balance it replaced (`simulate.js`), so an old plan keeps its paths.
- **One pool, two shares.** `bal.traditional + bal.bondTraditional` and `bal.roth + bal.bondRoth` stay pooled; `rrspShareA` / `tfsaShareA` in the year loop
  are Partner A's part. Growth, reserve moves and discretionary draws leave a share alone; only `shareAfter` changes it, for a RRIF minimum, a
  meltdown, a contribution or an FHSA leftover. A new path that moves one partner's money must call it, before the pool is written or with the pool's
  earlier value. After a death the survivor owns everything and the shares are not read.
- **On the return.** `extraDrawA(profile, traditionalExtra)` splits the RRSP income beyond the profile: each partner's own meltdown (`meltA/B`), then the draw
  by `profile.tradShareA`. `taxFor` and `benefitsFor` both use it. A profile built without the share reads one half. With equal partners the
  results are the pooled engine's to the cent.
- **Room (canada.ca, read 2026-12-26).** `rrspForPartner` / `tfsaForPartner` fill the scratch `ROOM_OUT`; `room` in the year loop carries what is unused.
  An entered room (`rrspRoomA`, ...) is the whole of it in year 0; 0 is "not entered". New RRSP room is 18% of this year's earned income (the law:
  last year's) up to the limit, less the employer match. The slider is a share of the room this pay opens, or (V180, `rrspModeA/B` `'pay'`)
  `rrspPayPctA/B` is a percent of pay held to that room; `*CatchUp*` comes on top either way, so a percent of pay never reaches unused room. No RRSP
  contribution or match after 71. TFSA room grows every year, and a withdrawal opens the same room the next year.
- **Meltdown.** Each partner fills the bracket from their own RRSP, after their RRIF minimum, on balances already marked down in a losing year (the money leaves
  after the year's growth). The TFSA takes it while that partner has room; the rest pays for the year (V191: `meltdownSpend`,
  `row.meltdownSpent`, inside `row.traditionalWithdrawn`, timed like the spent RRIF minimum), and only what is left goes to the non-registered account at full cost
  (`row.meltdownToTaxable`). Spending it before the TFSA is filled was measured too: it leaves less in nearly every plan with room. In a down year of the bucket mode the reserve pays
  first. The guardrail and first-withdrawal records still read `flowOwn`: a meltdown that pays is a draw. Before V152 a couple's amount was sized on Partner A's income and taxed half on each return, room was not
  checked, and a crash could deposit more than the RRSP held.
- **Spare money (V191).** In a year when nobody works, a surplus goes to the TFSAs, by each partner's room, before the non-registered account (`row.surplusToTfsa`, inside `row.reinvested`).
  A working year keeps to the TFSA percentages set. Excess cash (`sweepExcessCash`, one-time cash) still goes to the non-registered account, and existing non-registered money is not moved over.
- **Known gaps.** With a withdrawal timing other than the year's end, a contribution's part-year growth joins the pool, not its owner's share. A match
  larger than the room is deposited in full. The pension-split solver is not symmetric in the partners (before V152 too), and the meltdown reads its result.
- Tests: `tests/unit/canada/partner-accounts.test.js`, `rrsp-percent-of-pay.test.js`, `reserve-meltdown.test.js`, `spare-money.test.js`.

## Spousal RRSP and RESP (V161, `spousal.js`, `resp.js`)

- **Spousal RRSP.** `spousalPctA/B` is the share of a partner's own contribution (never the match) that joins the other's part of the pool: `shareAfter` moves it, the
  room and the deduction stay. The run object `spousal` keeps the last three years' amounts, net of what was already taxed back. `spousalYearTop` puts the sums on the
  profile (`attrToA`: B's draws A can be taxed on), and `extraDrawA` moves that much of the draw to the contributor's return, so tax and benefits agree.
  `settleSpousal` uses the amounts up, oldest first. No separate spousal plan is kept: the RRSP draws count as its money first, a LIF's never (`lifDrawnA/B`, `lifRoomA/B` on the profile).
  A partner's meltdown waits while more than a tenth of it would be taxed back (`meltAfterRule`). `spousalPastA/B` (paid in during the two years before the plan) starts the window as last year's amount.
- **Simplified:** the income line (`rrspRoomUnder`) does not read the attribution. A contributor over 71 cannot contribute (the law allows it for a younger spouse).
- **RESP.** Each child's keys (`respBalance`, `respYearly`, `respGrants`, `respStudyAge`) exist only when set (`normalizeCaChildren`). `respYear` runs once a year:
  the contribution joins `lumpExpense` (it sizes no reserve and is no guardrail draw), the payment joins `wages` (untaxed: the student's income) and is left out of the recorded yearly draw (`flowDraw`: guardrails, first withdrawal). The keys are left out of the Monte Carlo seed. The balance (`row.resp`) is in no total.
- **Simplified:** amounts are nominal; the $50,000 limit counts five times the grants entered as already paid in; the grant at 16 and 17 reads a balance entered (less its grants) as paid in before the
  year of 16; the RESP is all in stocks; no additional CESG, learning bond, provincial grant, or child who does not study.
- Tests: `tests/unit/canada/family-accounts.test.js`.

## Locked-in accounts (V159, `src/canada/core/accounts/locked-in.js`)

- **Inputs:** `lockedA/B`, `lockedStartAgeA/B` (50 to 71), `lockedUnlockPctA/B` (0 to 50), `lockedLawA/B` (the pension law, a row of `LIF_LAWS`).
- **Quebec under 55 (V189):** the year's prescribed rate, `qcLifRate` in the year tables (6.25% in 2026, 6.75% in 2027), kept for the plan's later years like `lifRate`.
- **`LIF_LAWS` (V165).** One row per law: the yearly maximum (`bond`, `six`, `factors`, `quebec`, `none`), whether last year's return can be drawn when it is more
  (`earned`; `run.earnedA/B`, set by `growLocked` on the balance before the year's draws), the age from which all is free, the one-time unlocking and the small balance.
  `lawMaxShare` and `smallBalance` read a row. A death moves the balance with its law, unless the survivor has a locked balance of their own.
- **Not in the pool.** The run object `locked` holds each partner's own balance, because each has its own yearly cap; it is null without any, and the year loop then runs the
  arithmetic it ran before. A new sum of the savings adds `lockedHeld(locked)`; the rows' `traditional` includes it, with `row.locked`, `lifPaid`, `lifMinimum` and `unlocked` beside it.
- **A year:** `lockedYearTop` (a death moves the balance; unlocking joins the RRSP pool through `shareAfter`; minimum and maximum), `growLocked`, then the draws.
  `rmd` is the household's forced income, LIFs included; `rmdRrsp` is the RRSP pool's alone, and only it may touch `bal.traditional`.
- **The draws.** `takeTraditional` sees the RRSP stocks plus the LIFs' room as one balance (`rrspStock`), so order, line, smoothing and both strategies need nothing of their own.
  `openLockedDraws` and `takeLocked` split a couple's draw by what each partner can still draw from that bucket (their LIF's room and their RRSP stocks; for reserve
  bonds the RRSP share alone), each partner's LIF first. The split is fixed per draw (`profile.drawnA` of `drawnAll`, read by `extraDrawA` and `rrspRoomUnder`), so income is
  never taxed to a partner who had no such money. `settleLocked` takes what the LIFs paid out of them. With a mid-year or January timing, growth an emptied account missed goes
  on to the LIFs' unused room (`chargeLocked`, in the RRSP's place in `chargeTimingLoss`).
- **Not in the bond reserve:** a LIF holds stocks only. The meltdown takes RRSP money only, though the LIF's minimum fills part of the bracket.
- **Simplified:** the LIF starts on January 1 with a full first-year minimum; a balance inherited from a partner is not unlocked again once the survivor's own chance is used; the maximum keeps the bond yield of the plan's first year (`lifRate`); no hardship or
  non-resident unlocking, no annuity purchase. Nothing is drawn early to use up a year's maximum.
- Tests: `tests/unit/canada/locked-in.test.js`, `quebec-lif-and-freeze.test.js` (the laws).
