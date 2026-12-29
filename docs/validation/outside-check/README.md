# Running the outside checks

Nothing here runs in `npm test`; the outside answers it gives are frozen there by `freeze.py` (`tests/unit/us/outside-answers.test.js`). Work in an empty folder: the scripts write their files where you stand. `R` is `<repo>/docs/validation/outside-check`.
The outside programs are not part of this repository. Owl is GPL-3.0 and RetireGolden AGPL-3.0: install them elsewhere and commit none of their code.

```
python3 -m venv pe  && pe/bin/pip install policyengine-us==2.273.0     # about 3 GB of memory for a state run
python3 -m venv tc  && tc/bin/pip install taxcalc==6.9.1
python3 -m venv owl && owl/bin/pip install owlplanner==2026.11.19
mkdir rg && npm install --prefix rg @retiregolden/engine@0.6.0
```

| What | How |
|---|---|
| The fixes of V275 to V298, by hand figures | `node R/fix-review.mjs` (under a second) |
| Balances in today's dollars, in the page | `npm run build`, then `node R/page-dollars.js` (`CHROME=<path>` if Playwright finds no browser) |
| Federal and state tax of 1,224 and 960 households | `node R/households.mjs`; `pe/bin/python R/policyengine_check.py fed`, then `0` and `1` (the two halves of the states); `tc/bin/python R/taxcalc_check.py`; `python3 R/compare.py` |
| The same with a couple's investments all on one spouse, as before 2026-12-28 | in a copy of that folder: `pe/bin/python R/policyengine_check.py 0 one`, then `1 one`; rename `pe_0_one.json` and `pe_1_one.json` to `pe_0.json` and `pe_1.json`; `python3 R/compare.py` |
| What causes each state's gap | after the first row: `pe/bin/python R/policyengine_check.py 0 nopremium`, then `1 nopremium`; `node R/state-causes.mjs` (under a second; `me nj` after it shows only those states) |
| Couples who file separately in one state return | the same `hh.json`, then `pe/bin/python R/separate-filing.py` |
| Whole projections, market history | `node R/projection.mjs`, `python3 R/replica.py`, `python3 R/backtest.py` (Shiller's data as `data/shiller.csv`, from github.com/datasets/s-and-p-500) |
| Eleven whole plans | `node R/whole-plans/ours.mjs TX ours.json`; `node R/whole-plans/retiregolden.mjs rg/node_modules TX rg.json`; `OMP_NUM_THREADS=1 owl/bin/python -I R/whole-plans/owl.py R/whole-plans TX owl.json`; then `python3 R/whole-plans/yearly.py ours.json owl.json` |
| The same without dividends, or with the December rule lined up | `DIV=0` on all three; `ALIGN=1` on `ours.mjs` (the second rule of V298's report is in the engine since V301) |
| What the emptied-account error was worth (V300 against now) | `node R/emptied-account.mjs` (2 seconds) |
| Fixed Roth conversions, real market years | the same with `SET=conversions-markets.json` on `ours.mjs` and `owl.py` (3 minutes) |
| The market history | `python3 -I R/history-data.py <repo> <Owl's owlplanner/data/rates.csv> data/shiller.csv` |
| Success rates under lower returns and other block lengths | `node R/mc-sensitivity.mjs` (a minute) |
| Freeze the outside answers for the tests | `python3 -I -B R/freeze.py <repo> <basic> <wide> <aca> <plans>`, folders as its header says; with only `<repo> <basic>` it writes `tax-2026.json` alone |
| State tax inside those plans | `ours.mjs CA ours_CA.json` and so on, `state-years.mjs ours_CA.json ...`, then `pe/bin/python R/whole-plans/state_years_policyengine.py` |

`engine-checks/` holds the wider scripts (levels B and C): `mk.mjs` (3,480 households) with `pex.py`, `tcx.py`, `cmp.py`; `law.mjs` (later years, needs
`mk.mjs`'s `hh.json`); `aca.mjs` with `acape.py`; `contrib.mjs`; `cons.mjs <first seed> <count>` and `hist.mjs <first> <count>` (money conservation);
`recomp.mjs`, `recomp2.mjs`, `recomp3.mjs` (formulas); `bk.mjs` with `bk.py` (bucket strategy, Monte Carlo); `room.mjs <from> <to>`, `opt.mjs <from> <to>`.
They are dense and were written to be run, not read. Split the seeds over several runs to use more than one processor.
