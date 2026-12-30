// US list rules: stream and lump normalization, life-expectancy clamps, reveal map

import { wholeAge } from '../../../shared/core/inputs/clamps.js';
import { LIST_NAME_MAX } from '../../../shared/core/inputs/list-titles.js';
import { LIST_MAX } from '../../../shared/core/inputs/lists.js';
import { state } from '../../../shared/core/store.js';
import { STATE_RULES } from '../tax/state-rules.js';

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
  // The medical cost changes (US, 2026-12-26), read from the raw save as the income changes are: a blank ('' or null) field takes
  // its default. Ages are Partner A's, whole: a start rounds up and an end down.
  export function normalizeMedicalChanges(s, raw) {
    const num = (v, d, hi) => {
      if (v === '' || v === null) return d;
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(hi, Math.max(0, n)) : d;
    };
    s.medicalChanges = (Array.isArray(raw?.medicalChanges) ? raw.medicalChanges.filter((x) => x && typeof x === 'object') : [])
      .slice(0, LIST_MAX)
      .map((x) => ({
        name: typeof x.name === 'string' ? x.name.trim().slice(0, LIST_NAME_MAX) : '',
        amount: num(x.amount, 0, Infinity),
        startAge: wholeAge(num(x.startAge, 65, 120), 'up'),
        endAge: wholeAge(num(x.endAge, 120, 120), 'down'),
      }));
  }
  // The moves to another state (US, 2026-12-30), read from the raw save: a state the table doesn't know becomes '' (not a move yet).
  export function normalizeStateMoves(s, raw) {
    s.stateMoves = (Array.isArray(raw?.stateMoves) ? raw.stateMoves.filter((x) => x && typeof x === 'object') : [])
      .slice(0, LIST_MAX)
      .map((x) => {
        const age = x.age === '' || x.age === null ? NaN : Number(x.age);
        return {
          state: typeof x.state === 'string' && Object.hasOwn(STATE_RULES, x.state) ? x.state : '',
          age: Number.isFinite(age) ? wholeAge(Math.min(120, Math.max(18, age))) : 65,
        };
      });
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
