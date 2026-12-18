// US list rules: stream, lump and asset normalization, the asset-loan links, life-expectancy clamps, reveal map

import { LIST_NAME_MAX } from '../../../shared/core/inputs/list-titles.js';
import { LIST_MAX } from '../../../shared/core/inputs/lists.js';
import { state } from '../../../shared/core/store.js';
import { rowMonthKeys } from '../../../shared/core/income/year-share.js';

  // E1b: income stream owner, kind and retirement-contribution panel (US; Canada carries none of these keys until E1-CA).
  // normalizeLists (shared) keeps only the common stream keys, so these are read from the raw save, aligned the way
  // normalizeLists filtered it. Unknown values fall back to the legacy meaning: Partner A, not earned, no contribution.
  export function normalizeUsStreams(s, raw) {
    const legacy = !!raw && 'otherIncomeEnabled' in raw,
      src = !legacy && Array.isArray(raw?.incomeSources) ? raw.incomeSources.filter((x) => x && typeof x === 'object') : [],
      pct0 = (v) => (v !== '' && v !== null && Number.isFinite(Number(v)) ? Math.min(100, Math.max(0, Number(v))) : 0);
    s.incomeSources = s.incomeSources.map((x, i) => {
      const r = src[i] || {};
      return {
        ...x,
        owner: r.owner === 'B' ? 'B' : 'A',
        kind: r.kind === 'wages' || r.kind === 'self' ? r.kind : 'other',
        contribute: r.contribute === true,
        deferralType: r.deferralType === 'roth' ? 'roth' : 'traditional',
        deferralPct: pct0(r.deferralPct),
        matchPct: pct0(r.matchPct),
        afterTaxPct: pct0(r.afterTaxPct),
        personalPct: pct0(r.personalPct),
        profitSharingPct: Math.min(25, pct0(r.profitSharingPct)),
        healthPremium: r.healthPremium !== '' && r.healthPremium !== null && Number.isFinite(Number(r.healthPremium)) ? Math.max(0, Number(r.healthPremium)) : 0,
      };
    });
  }
  // E1d: one-time income tax treatment and owner (US). normalizeLists (shared) keeps only amount, age and flat, so these
  // are read from the raw save, aligned exactly as normalizeUsStreams aligns streams (a legacy save ignores the raw keys).
  // Unknown values fall back to the legacy meaning: tax-free, Partner A.
  export function normalizeUsLumps(s, raw) {
    const legacy = !!raw && 'otherIncomeEnabled' in raw,
      src = !legacy && Array.isArray(raw?.oneTimeIncome) ? raw.oneTimeIncome.filter((x) => x && typeof x === 'object') : [];
    s.oneTimeIncome = s.oneTimeIncome.map((x, i) => {
      const r = src[i] || {};
      const g = r.gainPct !== '' && r.gainPct !== null && Number.isFinite(Number(r.gainPct)) ? Math.min(100, Math.max(0, Number(r.gainPct))) : 100;
      return {
        ...x,
        kind: r.kind === 'wages' || r.kind === 'ordinary' || r.kind === 'gain' || r.kind === 'inheritedTrad' || r.kind === 'inheritedRoth' ? r.kind : 'free',
        owner: r.owner === 'B' ? 'B' : 'A',
        gainPct: g,
        activeBusiness: r.activeBusiness === true,
      };
    });
  }
  // PR 5: income changes (US). Rows are read from the raw save; the shared normalizeLists knows nothing of them. `num` and `nameOf`
  // copy the closure locals of normalizeLists (lists.js); a blank ('' or null) field takes its default, not 0.
  export function normalizeUsIncomeChanges(s, raw) {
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
        weeks: Math.round(num(x.weeks, 26, 0, 52)),
        // Whole ages: the benefit is paid at age === startAge, so a fractional start would never pay.
        startAge: Math.round(num(x.startAge, 50, 0, 120)),
        // A blank end age is open-ended.
        endAge: Math.round(num(x.endAge, 120, 0, 120)),
        ...rowMonthKeys(x),
      }));
  }
  // PR 7: other assets (US). Rows are read from the raw save, as the income changes are. A blank ('' or null) field takes its default;
  // growth and depreciation default by type. A numeric sell at or below a bought row's buyAge becomes buyAge + 1. A loan index is kept
  // only for an existing fixed-term row of s.loans that no earlier asset names (the engine reads no age beyond the row's own).
  export function normalizeUsOtherAssets(s, raw) {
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
  export const clampLifeExpectancyA = (s) =>
    (s.lifeExpectancyA = Math.min(110, Math.max(s.lifeExpectancyA, s.ageA + 1)));
  export const clampLifeExpectancyB = (s) =>
    (s.lifeExpectancyB = Math.min(110, Math.max(s.lifeExpectancyB, s.ageB + 1)));
  // load-time: creates an empty Map; reads nothing
  // Registry reveals by element id, so code that shows or hides a whole group of elements (the partner-B
  // loop in syncControls) does not undo a reveal that hides one of them.
  export const REVEAL_BY_ID = new Map();
  export function revealHidden(id) {
    const fn = REVEAL_BY_ID.get(id);
    return !!fn && fn(state);
  }
