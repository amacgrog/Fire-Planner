#!/usr/bin/env python
"""Build the other-countries history stretches for the Bond reserve Step 6 measurement (measurement tooling only; not in npm test).

Source: the Jorda-Schularick-Taylor Macrohistory Database, release R6 (macrohistory.net; CC BY-NC-SA 4.0; returns data from
Jorda, Knoll, Kuvshinov, Schularick and Taylor, "The Rate of Return on Everything, 1870-2015", QJE 134(3), 2019). The .dta file is
NOT in the repository (non-commercial licence); keep it outside the tree.
Versions run: Python 3.7.4 with pandas 0.24.2 (Anaconda; its `Library/bin` must be on PATH for numpy). Run it with `python -I`.

Usage: python -I scripts/measurement/jst_stretches.py JSTdatasetR6.dta OUT_DIR [--check]
Writes OUT_DIR/<Country>_<first>-<last>.json: a JSON array of rows
[year, equityTotalReturnPct, inflationPct, bondTotalReturnPct, priorYearLongRatePct], one file per unbroken stretch of 50+ years
with all four series, and a year of 100% inflation or less (rows rounded to 4 decimals). --check compares the source and every output with jst_stretches.sha256 and exits 1
on any difference (or a missing/extra file).
"""
import hashlib
import json
import os
import sys

import pandas as pd

MIN_YEARS = 50
# A year above this is a hyperinflation gap (dropped, not filled). The cutoff was inferred to reproduce the Step 3 files: the years
# dropped there are 145% and above, the highest kept is 97%; any value from 97 to 145 gives the same 18 files.
MAX_INFLATION_PCT = 100.0
SHA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'jst_stretches.sha256')
SOURCE_KEY = 'source:JSTdatasetR6.dta'


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        h.update(f.read())
    return h.hexdigest()


def rows_for(c):
    """Rows of one country: a year needs its equity and bond returns, its CPI and the prior year's CPI and long rate."""
    c = c.sort_values('year').set_index('year')
    out = []
    for y in c.index:
        if (y - 1) not in c.index:
            continue
        eq, bd, cpi = c.at[y, 'eq_tr'], c.at[y, 'bond_tr'], c.at[y, 'cpi']
        cpi0, lr0 = c.at[y - 1, 'cpi'], c.at[y - 1, 'ltrate']
        if any(pd.isnull(v) for v in (eq, bd, cpi, cpi0, lr0)) or cpi0 == 0:
            continue
        infl = (cpi / cpi0 - 1) * 100
        if infl > MAX_INFLATION_PCT:
            continue
        out.append([int(y), round(eq * 100, 4), round(infl, 4), round(bd * 100, 4), round(float(lr0), 4)])
    return out


def stretches(rows):
    run = []
    for r in rows:
        if run and r[0] != run[-1][0] + 1:
            yield run
            run = []
        run.append(r)
    if run:
        yield run


def build(dta, out_dir):
    d = pd.read_stata(dta)
    os.makedirs(out_dir, exist_ok=True)
    names = []
    for country in sorted(d['country'].unique()):
        for run in stretches(rows_for(d[d['country'] == country])):
            if len(run) < MIN_YEARS:
                continue
            name = '%s_%d-%d.json' % (country, run[0][0], run[-1][0])
            with open(os.path.join(out_dir, name), 'w', newline='') as f:
                f.write(json.dumps(run))
            names.append(name)
    return names


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    check = '--check' in argv
    if len(args) != 2:
        sys.stderr.write(__doc__)
        return 2
    dta, out_dir = args
    names = build(dta, out_dir)
    got = {SOURCE_KEY: sha256(dta)}
    for n in names:
        got[n] = sha256(os.path.join(out_dir, n))
    if not check:
        for k in sorted(got):
            print('%s  %s' % (got[k], k))
        return 0
    want = {}
    with open(SHA_FILE) as f:
        for line in f:
            if line.strip():
                h, k = line.rstrip('\n').split('  ', 1)
                want[k] = h
    bad = [k for k in sorted(set(got) | set(want)) if got.get(k) != want.get(k)]
    for k in bad:
        sys.stderr.write('DIFFERS: %s\n' % k)
    print('jst_stretches --check: %d files, %s' % (len(names), 'FAILED' if bad else 'ok'))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
