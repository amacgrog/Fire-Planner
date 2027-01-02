# Running the outside checks

Nothing here runs in `npm test`; the outside answers it gives are frozen there by `freeze.py` (`tests/unit/us/outside-answers.test.js`). Work in an empty folder: the scripts write their files where you stand. `R` is `<repo>/docs/validation/outside-check`.
The outside programs are not part of this repository. Owl is GPL-3.0 and RetireGolden AGPL-3.0: install them elsewhere and commit none of their code.

```
python3 -m venv pe  && pe/bin/pip install policyengine-us==2.276.19    # about 3 GB of memory for a state run
python3 -m venv tc  && tc/bin/pip install taxcalc==6.9.1
python3 -m venv owl && owl/bin/pip install owlplanner==2026.11.19
mkdir rg && npm install --prefix rg @retiregolden/engine@0.6.0
```

`TAX_YEAR=2027` in front of any US script runs it on the 2027 amounts, plan and all (2026 without it; not the scripts of `whole-plans/` that compare with Owl). Use one folder per year.
Tax-Calculator has no published 2027 amounts, so `taxcalc_year.py` puts them in. The frozen 2026 answers are from policyengine-us 2.273.0; 2.276.19 gives the same counts.

| What | How |
|---|---|
| The fixes of V275 to V298, by hand figures | `node R/fix-review.mjs` (under a second) |
| Balances in today's dollars, in the page | `npm run build`, then `node R/page-dollars.js` (with `node -r ./tests/helpers/example-start.js -r ./tests/helpers/show-all-sections.js`, since the page starts blank; `CHROME=<path>` if Playwright finds no browser) |
| Federal and state tax of 1,224 and 960 households | `node R/households.mjs`; `pe/bin/python R/policyengine_check.py fed`, then `0` and `1` (the two halves of the states); `tc/bin/python R/taxcalc_check.py`; `python3 R/compare.py` |
| The same with a couple's investments all on one spouse, as before 2026-12-28 | in a copy of that folder: `pe/bin/python R/policyengine_check.py 0 one`, then `1 one`; rename `pe_0_one.json` and `pe_1_one.json` to `pe_0.json` and `pe_1.json`; `python3 R/compare.py` |
| State tax of 2027 without PolicyEngine's forecasts | `pe/bin/python R/policyengine_held.py 0`, then `1`, in the 2027 folder: the state amounts it only forecasts are held at 2026 |
| What causes each state's gap | after the first row: `pe/bin/python R/policyengine_check.py 0 nopremium`, then `1 nopremium`; `node R/state-causes.mjs` (under a second; `me nj` after it shows only those states) |
| Couples who file separately in one state return | the same `hh.json`, then `pe/bin/python R/separate-filing.py` |
| Whole projections, market history | `node R/projection.mjs`, `python3 R/replica.py`, `python3 R/backtest.py` (Shiller's data as `data/shiller.csv`, from github.com/datasets/s-and-p-500) |
| Eleven whole plans | `node R/whole-plans/ours.mjs TX ours.json`; `node R/whole-plans/retiregolden.mjs rg/node_modules TX rg.json`; `OMP_NUM_THREADS=1 owl/bin/python -I R/whole-plans/owl.py R/whole-plans TX owl.json`; then `python3 R/whole-plans/yearly.py ours.json owl.json` |
| The same without dividends, or with the December rule lined up | `DIV=0` on all three; `ALIGN=1` on `ours.mjs` (the second rule of V298's report is in the engine since V301) |
| What the emptied-account error was worth (V300 against now) | `node R/emptied-account.mjs` (2 seconds) |
| Fixed Roth conversions, real market years | the same with `SET=conversions-markets.json` on `ours.mjs` and `owl.py` (3 minutes) |
| Twelve harder plans, several complications at once | `SET=harder.json node R/whole-plans/ours.mjs TX ours_h.json`; `SET=harder.json OMP_NUM_THREADS=1 owl/bin/python -I R/whole-plans/owl.py R/whole-plans TX owl_h.json` (each plan has its own state; run three or four at a time with `ONLY=nyConv,ncConv`, minutes each) |
| What a gap is made of | `ALIGN=all`, or some of the names in `ours.mjs` (`ALIGN=death,gains`), on `ours.mjs`; then `python3 -I R/whole-plans/gaps.py owl_h.json ours_h.json all.json`: end balances, and every year $100 or more apart |
| What the falling cost basis cost (the rule before V334 against now) | `node R/basis-loss.mjs` (seconds) |
| The market history | `python3 -I R/history-data.py <repo> <Owl's owlplanner/data/rates.csv> data/shiller.csv` |
| Success rates under lower returns and other block lengths | `node R/mc-sensitivity.mjs` (a minute) |
| A premium by state and age | `node R/premium.mjs kff.html age.txt`: KFF's page of average benchmark premiums as saved, and the text (`pdftotext -layout`) of CMS's state age curves (under a second) |
| Roth conversion size, HSA, home moves, changed tax rates, Social Security estimate, solo 401(k), bond building | in an empty folder: `node R/engine-checks/recomp4.mjs .`, then `tc/bin/python R/engine-checks/tcx4.py` (a minute) |
| Freeze the outside answers for the tests | `python3 -I -B R/freeze.py <repo> <basic> <wide> <aca> <plans>`, folders as its header says; with only `<repo> <basic>` it writes `tax-2026.json` alone; `TAX_YEAR=2027` and `<repo> <basic> <wide> <aca>` write the three files of 2027; `<repo> plans <plans>` writes `plans-owl.json` alone |
| State tax inside those plans | `ours.mjs CA ours_CA.json` and so on, `state-years.mjs ours_CA.json ...`, then `pe/bin/python R/whole-plans/state_years_policyengine.py` |

`engine-checks/` holds the wider scripts (levels B and C): `mk.mjs` (3,480 households) with `pex.py`, `tcx.py`, `cmp.py`; `law.mjs` (later years, needs
`mk.mjs`'s `hh.json`); `aca.mjs` with `acape.py`; `contrib.mjs`; `cons.mjs <first seed> <count>` and `hist.mjs <first> <count>` (money conservation);
`recomp.mjs`, `recomp2.mjs`, `recomp3.mjs` (formulas); `bk.mjs` with `bk.py` (bucket strategy, Monte Carlo); `room.mjs <from> <to>`, `opt.mjs <from> <to>`.
They are dense and were written to be run, not read. Split the seeds over several runs to use more than one processor.

`canada/` holds the Canadian checks, described in the `2026-12-29-canada-*.md` reports. From any folder, in seconds: `node --conditions=canada R/canada/pensions.mjs` (start ages, the CPP survivor's
pension, the RRIF and LIF tables against `pensions-printed.json`; every line equal since V189), `qpp-survivor.mjs` (the size of the QPP survivor gap) and `rrif-lif-plans.mjs` (forced payments inside whole plans).
Step 6: `node --conditions=canada R/canada/money.mjs 0 1500` (no money lost, seconds; add `history` for past markets) and `best-choice.mjs room|retire|claim|plan|guardrails 0 40` (the planner's answers against trying
every choice, about a minute). `TAX_YEAR=2026` starts the plans in 2026.
Step 7, whole plans against Open Retire CA (MIT; clone github.com/open-retire-ca/open-retire-ca.github.io elsewhere, here as `OR`; it uses this repository's esbuild, so `npm ci` first), seconds:
`node --conditions=canada R/canada/whole-plans-ours.mjs ours.json`, `node R/canada/whole-plans-open-retire.mjs OR ours.json theirs.json`, `node R/canada/whole-plans-compare.mjs ours.json theirs.json` (a plan's name
after it, `onMelt`, shows its years). Lined up: `ALIGN=all` on the first (`all.json`), `FIX=1` on the second with `all.json`, then compare those two. `ALIGN=drug` and the other names in the script change one rule each.
Minimum tax, the last return with probate, the Canada Workers Benefit (against TaxTips' calculator), and the meltdown's size and the education grant (own formulas), in an empty folder, half a minute:
`node --conditions=canada R/canada/formulas.mjs make`, `node R/canada/taxtips-cases.cjs 0 2` and `1 2` side by side (`CHROME=<path>` if Playwright finds no browser), `node --conditions=canada R/canada/formulas.mjs compare`.
TaxTips' content is under copyright: its answers stay out of the repository. Its 2027 Workers Benefit seems to hold an increase that could not be confirmed as law, so judge that one with `TAX_YEAR=2026`.
