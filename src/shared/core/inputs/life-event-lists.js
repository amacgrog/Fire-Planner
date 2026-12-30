// Income change and other asset rows: normalization and the asset-loan links

import { LIST_NAME_MAX } from './list-titles.js';
import { LIST_MAX } from './lists.js';
import { rowMonthKeys } from '../income/year-share.js';

  // PR 5: income changes. Rows are read from the raw save; the shared normalizeLists knows nothing of them. `num` and `nameOf`
  // copy the closure locals of normalizeLists (lists.js); a blank ('' or null) field takes its default, not 0.
  // `maxWeeks`: the most weeks of benefits a row may hold (Canada: 45, EI's longest).
  export function normalizeIncomeChanges(s, raw, maxWeeks = 52) {
    const num = (v, d, lo = -Infinity, hi = Infinity) => {
        if (v === '' || v === null) return d;
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
      },
      nameOf = (r) => (typeof r.name === 'string' ? r.name.trim().slice(0, LIST_NAME_MAX) : '');
    s.incomeChanges = (Array.isArray(raw?.incomeChanges) ? raw.incomeChanges.filter((x) => x && typeof x === 'object') : [])
      .slice(0, LIST_MAX)
      .map((x) => ({
        name: nameOf(x),
        owner: x.owner === 'B' ? 'B' : 'A',
        unemployed: x.unemployed === true,
        // Kept while Unemployed is ticked, so unticking restores it; the engine ignores it then.
        amount: num(x.amount, 0, 0),
        benefitWeekly: num(x.benefitWeekly, 0, 0),
        weeks: Math.round(num(x.weeks, 26, 0, maxWeeks)),
        // Whole ages: the benefit is paid at age === startAge, so a fractional start would never pay.
        startAge: Math.round(num(x.startAge, 50, 0, 120)),
        // A blank end age is open-ended.
        endAge: Math.round(num(x.endAge, 120, 0, 120)),
        ...rowMonthKeys(x),
      }));
  }
  // PR 7: other assets. Rows are read from the raw save, as the income changes are. A blank ('' or null) field takes its default;
  // growth and depreciation default by type. A numeric sell at or below a bought row's buyAge becomes buyAge + 1. A loan index is kept
  // only for an existing fixed-term row of s.loans that no earlier asset names (the engine reads no age beyond the row's own).
  export function normalizeOtherAssets(s, raw) {
    const num = (v, d, lo = -Infinity, hi = Infinity) => {
        if (v === '' || v === null || v === undefined) return d;
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
      },
      nameOf = (r) => (typeof r.name === 'string' ? r.name.trim().slice(0, LIST_NAME_MAX) : ''),
      named = new Set();
    s.otherAssets = (Array.isArray(raw?.otherAssets) ? raw.otherAssets.filter((x) => x && typeof x === 'object') : [])
      .slice(0, LIST_MAX)
      .map((x) => {
        const type = x.type === 'vehicle' ? 'vehicle' : 'property',
          owned = x.owned === true,
          buyAge = Math.round(num(x.buyAge, 60, 0, 120));
        // Only a finite number or a non-blank numeric string counts: Number(true) is 1 and Number([0]) is 0.
        const numeric = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v));
        let sell = 'keep';
        if (x.sell !== 'keep' && numeric(x.sell)) {
          sell = Math.round(num(x.sell, 0, 0, 120));
          // A buyAge of 120 gives 121: past every plan's end, so the row acts as keep.
          if (!owned && sell <= buyAge) sell = buyAge + 1;
        }
        let loan = -1;
        if (numeric(x.loan) && Number.isInteger(Number(x.loan))) {
          const li = Number(x.loan);
          if (li >= 0 && li < (s.loans || []).length && s.loans[li].type !== 'revolving' && !named.has(li)) {
            loan = li;
            named.add(li);
          }
        }
        // Months PR 3: the same reader as rowMonthKeys (a number or a non-blank numeric string); stored only where it is read.
        const monthOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN),
          bm = monthOf(x.buyMonth),
          sm = monthOf(x.sellMonth);
        return {
          name: nameOf(x),
          type,
          owned,
          buyAge,
          price: num(x.price, 0, 0),
          paid: num(x.paid, 0, 0),
          growth: num(x.growth, type === 'vehicle' ? 0 : 0.5, -20, 20),
          depreciation: num(x.depreciation, type === 'vehicle' ? 15 : 0, 0, 50),
          carry: num(x.carry, 0, 0),
          sell,
          loan,
          owner: x.owner === 'A' || x.owner === 'B' ? x.owner : 'joint',
          priceBasis: x.priceBasis === 'budget' ? 'budget' : 'market',
          // A property's buying and selling costs, only above 0: a row saved before them reads (and hashes) as it did.
          ...(type === 'property' && num(x.buyCostPct, 0, 0, 100) > 0 ? { buyCostPct: num(x.buyCostPct, 0, 0, 100) } : {}),
          ...(type === 'property' && num(x.sellCostPct, 0, 0, 100) > 0 ? { sellCostPct: num(x.sellCostPct, 0, 0, 100) } : {}),
          ...(!owned && Number.isInteger(bm) && bm >= 2 && bm <= 12 ? { buyMonth: bm } : {}),
          ...(typeof sell === 'number' && Number.isInteger(sm) && sm >= 2 && sm <= 12 ? { sellMonth: sm } : {}),
        };
      });
  }
  // PR 8: keeps the assets' loan links valid when the Other loans list changes (sanctioned state writes, CLAUDE.md). After loan row
  // `removed` is spliced out, a link to it becomes cash (-1) and a link above it moves down by one.
  export function remapAssetLoans(assets, removed) {
    for (const a of assets) {
      if (a.loan === removed) a.loan = -1;
      else if (a.loan > removed) a.loan -= 1;
    }
  }
  // PR 8: loan row j became a credit card or line of credit, which an asset cannot name: a link to it becomes cash (-1).
  export function unlinkAssetLoan(assets, j) {
    for (const a of assets) if (a.loan === j) a.loan = -1;
  }
