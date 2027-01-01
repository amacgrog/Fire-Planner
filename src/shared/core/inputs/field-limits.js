// The limits of the number boxes: what a typed value is held to, and the check that repairs a stored or imported plan's numbers

import { parseMoney } from '../format/money-text.js';

  // The most a dollar box takes. Far above any plan, and low enough that no search runs away on it.
  export const MONEY_MAX = 1e9;
  const AGE = { min: 18, max: 110 },
    STORED_AGE = { min: 0, max: 110 };
  const TERM = { min: 1, max: 50, unit: 'years, not months', term: true };
  // load-time: the term limits above, under the list specs' name; reads nothing else
  export const LOAN_TERM_LIMIT = TERM;
  const RATE = { min: -20, max: 30, unit: '%' };
  const SHARE = { min: 0, max: 100, unit: '%' };
  // load-time: an object literal of the constants above; reads nothing else
  // Every key here also refuses an empty box: an age or a term of 0 is not what an empty box means. A key absent in one country is
  // never read there. Fields with a clamp of their own (field hooks, normalizeState) keep it: a limit here is the outer bound.
  export const FIELD_LIMITS = {
    ageA: AGE, ageB: AGE, marriageAgeA: AGE, buyAge: AGE, survivorDeathAge: AGE,
    pensionStartAgeA: AGE, pensionStartAgeB: AGE, ltcAgeA: AGE, ltcAgeB: AGE,
    rothConvStartAge: AGE, rothConvEndAge: AGE, meltdownStartAge: AGE, meltdownEndAge: AGE,
    // Above the limit in force (70, or 75 under the switch) the field's own clamp lowers it, in the box as it is typed.
    ssStartAgeA: { min: 62, max: Infinity }, ssStartAgeB: { min: 62, max: Infinity },
    // (72: Quebec's pension plan; elsewhere the field's own clamp holds it to 70)
    cppWorkAgeA: { min: 18, max: 65 }, cppWorkAgeB: { min: 18, max: 65 }, cppStartAgeA: { min: 60, max: 72 }, cppStartAgeB: { min: 60, max: 72 }, oasStartAgeA: { min: 65, max: 70 }, oasStartAgeB: { min: 65, max: 70 },
    mortgageYears: TERM, buyTerm: TERM,
    returnRate: RATE, bondReturn: RATE, hysaRate: RATE, inflation: RATE, incomeGrowth: RATE, homeGrowth: RATE, rentGrowth: RATE,
    propertyTaxGrowth: RATE, homeInsuranceGrowth: RATE, medicalInflation: RATE,
    mortgageRate: { min: 0, max: 30, unit: '%' }, dividendYield: { min: 0, max: 30, unit: '%' },
    k401PayPctA: SHARE, k401PayPctB: SHARE, rrspPayPctA: SHARE, rrspPayPctB: SHARE,
    qualifiedDivPct: SHARE, matchA: SHARE, matchB: SHARE, survivorSpendingPct: SHARE,
    pensionSurvivorPctA: SHARE, pensionSurvivorPctB: SHARE,
    lockedStartAgeA: { min: 50, max: 71 }, lockedStartAgeB: { min: 50, max: 71 },
    spousalPctA: { min: 0, max: 100, unit: '%' }, spousalPctB: { min: 0, max: 100, unit: '%' },
    lockedUnlockPctA: { min: 0, max: 50, unit: '%' }, lockedUnlockPctB: { min: 0, max: 50, unit: '%' },
  };

  // load-time: an object literal of the constants above; reads nothing else
  // Keys that are not typed boxes with a limit of their own, but are repaired in a stored plan.
  const STORED_LIMITS = {
    // A stored age under 18 loads (its box refuses it when typed): only a damaged one is replaced.
    ageA: STORED_AGE, ageB: STORED_AGE, lifeExpectancyA: STORED_AGE, lifeExpectancyB: STORED_AGE, retireAgeA: STORED_AGE, retireAgeB: STORED_AGE,
    bondYears: { min: 0, max: 50 },
    fedRateChangePct: { min: -50, max: 50 },
    // The box starts at 62; a stored start of 60 or 61 keeps its age and is paid at 62's factor (us-social-security.md).
    ssStartAgeA: { min: 60, max: 75 }, ssStartAgeB: { min: 60, max: 75 },
  };
  const storedLimit = (key) => STORED_LIMITS[key] || FIELD_LIMITS[key] || (/Pct|Ratio/.test(key) ? SHARE : { min: 0, max: MONEY_MAX });

  // Whether a number the assistant sends for `key` is one its box would take.
  export function numberInLimits(key, v) {
    const limit = FIELD_LIMITS[key] || storedLimit(key);
    return v >= limit.min && v <= limit.max;
  }

  // Why a typed box's text cannot be used, as the end of a sentence, or '' when it can. `money`: a dollar box (empty reads as $0).
  export function typedProblem(limit, text, { money = false } = {}) {
    const blank = String(text).trim() === '';
    if (money) return parseMoney(text) > MONEY_MAX ? 'takes up to $1 billion' : '';
    if (!limit) return '';
    if (blank) return "can't be empty";
    const v = Number(text);
    return Number.isFinite(v) && v >= limit.min && v <= limit.max ? '' : limit.max === Infinity ? `starts at ${limit.min}` : `goes from ${limit.min} to ${limit.max}${limit.unit === undefined ? '' : limit.unit === '%' ? '%' : ` ${limit.unit}`}`;
  }

  // Repairs the numbers of `s` (a raw plan already merged over `defaults`), in place: every key whose default is a number. Text
  // that reads as a number, or in a dollar box as dollars ("$90,000"), becomes it; anything else takes the default; a number outside its limits takes
  // the nearest one, a loan term in months its years, and any other term the default. Each change of meaning is pushed on `problems` as
  // { key, was, now }, for the note the person sees.
  export function repairNumbers(s, raw, defaults, problems = []) {
    if (!raw || typeof raw !== 'object') return problems;
    for (const key of Object.keys(defaults)) {
      const fallback = defaults[key];
      if (typeof fallback !== 'number' || !Object.hasOwn(raw, key)) continue;
      const was = raw[key],
        limit = storedLimit(key);
      if (typeof was === 'number' && was >= limit.min && was <= limit.max) continue;
      if (was === undefined) {
        s[key] = fallback;
        continue;
      }
      // No mortgage: its term is not read, whatever it is.
      if (key === 'mortgageYears' && !(parseMoney(s.mortgage) > 0) && !(parseMoney(s.mortgagePrincipal) > 0) && Number.isFinite(was)) continue;
      // An amount or share saved as null (how JSON writes a number that was not one) is 0, never the example's; a calendar year and the bond reserve's
      // settings take the default.
      let v = typeof was === 'number' ? was : was === null && !FIELD_LIMITS[key] && !STORED_LIMITS[key] && !/Year$|^bond/.test(key) ? 0 : NaN;
      if (typeof was === 'string') v = was.trim() === '' ? NaN : Number.isFinite(Number(was)) ? Number(was) : !limit.unit && /\d/.test(was) && /^[\s$\d.,kKmM]+$/.test(was) ? parseMoney(was) : NaN;
      if (Number.isFinite(v) && v >= limit.min && v <= limit.max) {
        s[key] = v;
        continue;
      }
      // An emptied box used to store 0: for an age that means "from now", as the lowest age does, and the term of a home nobody plans to
      // buy is not read. Nothing the person had changes, so nothing is said.
      const silent = v === 0 && (limit === AGE || (key === 'buyTerm' && s.tenure !== 'rentThenBuy'));
      if (!Number.isFinite(v)) s[key] = fallback;
      else if (limit.term) s[key] = v / 12 >= 1 && v / 12 <= limit.max ? v / 12 : fallback;
      else s[key] = Math.min(limit.max, Math.max(limit.min, v));
      if (!silent) problems.push({ key, was, now: s[key] });
    }
    return problems;
  }
