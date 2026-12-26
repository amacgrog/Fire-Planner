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
  last year's) up to the limit, less the employer match. The slider is a share of the room this pay opens; `*CatchUp*` comes on top. No RRSP
  contribution or match after 71. TFSA room grows every year, and a withdrawal opens the same room the next year.
- **Meltdown.** Each partner fills the bracket from their own RRSP, after their RRIF minimum, on balances already marked down in a losing year (the money leaves
  after the year's growth). The TFSA takes it while that partner has room; the rest goes to the non-registered account at full cost
  (`row.meltdownToTaxable`). Before V152 a couple's amount was sized on Partner A's income and taxed half on each return, room was not
  checked, and a crash could deposit more than the RRSP held.
- **Known gaps.** With a withdrawal timing other than the year's end, a contribution's part-year growth joins the pool, not its owner's share. A match
  larger than the room is deposited in full. The pension-split solver is not symmetric in the partners (before V152 too), and the meltdown reads its result.
- Tests: `tests/unit/canada/partner-accounts.test.js`, `reserve-meltdown.test.js`.
