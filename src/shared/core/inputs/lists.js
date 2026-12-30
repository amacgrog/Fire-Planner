// List normalization, children and dependents, LIST_MAX

import { defaults } from '#country/core/seam-defaults';
import { LIST_NAME_MAX } from './list-titles.js';
import { wholeAge } from './clamps.js';
import { loanStartYear } from '../income/spending-and-loans.js';
import { rowMonthKeys } from '../income/year-share.js';

  // Normalizes any raw/partial state object (a legacy autosave, an imported
  // scenario file from an older or newer version of this tool, or a
  // hand-edited one) into a complete, current-shape state by merging it over
  // today's defaults. Fields the raw object is missing fall back to the
  // current default; fields it has that no longer exist are simply dropped.
  // This is what keeps saved scenarios working across future tool updates.
  // Variable-length "add another" lists. Every list starts empty. Older saves
  // (and scenario exports) stored fixed-length arrays gated by master
  // `otherLoansEnabled` / `otherIncomeEnabled` flags plus per-row `enabled`
  // flags; those flags no longer exist, so a legacy payload is recognised by
  // the presence of the flag key and converted so the projection it produced
  // before is unchanged: a list whose master flag was off is dropped, and
  // disabled/all-zero rows are dropped. Legacy income streams were indexed to
  // inflation, so they migrate as "own growth rate" pinned to the inflation
  // value at load time instead of silently switching to income growth.
  export const LIST_MAX = 10;
  export const CHILD_BIRTH_YEAR_MIN = 1950,
    CHILD_BIRTH_YEAR_MAX = 2100;
  // load-time: freezes an empty array; reads nothing
  // Federal "qualifying child" age limits (IRC 152(c)(3)): under 19 at the end of the tax year,
  // or under 24 for a full-time student. A child counts for the whole year of birth (age 0).
  // Disabled-at-any-age children and qualifying relatives are not modeled. Each credit applies its
  // own cutoff to `age` (the Child Tax Credit is age 16 or under; see docs/next-batches-plan.md).
  export const NO_DEPENDENTS = Object.freeze([]);
  // The children on the plan in calendar year `taxYear`: `{ age, student, qualifyingChild }` for
  // each child born by then. A child with a join year (E2: adoption) counts from that year, for the
  // whole year; age is still from the birth year. A missing join year compares false (from birth).
  // Returns a shared empty array when there are none (hot path).
  export function dependentsInYear(inputs, taxYear) {
    const kids = inputs.children;
    if (!kids || !kids.length) return NO_DEPENDENTS;
    const out = [];
    for (const c of kids) {
      const age = taxYear - c.birthYear;
      if (age < 0 || c.joinYear > taxYear) continue;
      const student = c.student === true;
      out.push({ age, student, qualifyingChild: age <= 18 || (student && age <= 23) });
    }
    return out;
  }
  export function qualifyingChildCount(inputs, taxYear) {
    let n = 0;
    for (const d of dependentsInYear(inputs, taxYear)) if (d.qualifyingChild) n++;
    return n;
  }
  export function normalizeLists(s, raw) {
    const num = (v, d, lo = -Infinity, hi = Infinity) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
      },
      nameOf = (r) => (typeof r.name === 'string' ? r.name.trim().slice(0, LIST_NAME_MAX) : ''),
      rows = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []),
      legacyLoans = !!raw && 'otherLoansEnabled' in raw,
      legacyIncome = !!raw && 'otherIncomeEnabled' in raw;
    let loans = rows(raw?.loans),
      streams = rows(raw?.incomeSources),
      lumps = rows(raw?.oneTimeIncome);
    if (legacyLoans)
      loans = raw.otherLoansEnabled
        ? loans.filter((l) => [l.principal, l.balance, l.rate, l.term, l.extra].some((v) => Number(v) > 0))
        : [];
    if (legacyIncome) {
      streams = raw.otherIncomeEnabled ? streams.filter((x) => x.enabled) : [];
      lumps = raw.otherIncomeEnabled ? lumps.filter((x) => x.enabled) : [];
    }
    const legacyGrowth = num(s.inflation, defaults.inflation, -10, 20),
      growthOf = (x, legacy, ownDefault) => ({
        followGrowth: legacy && x.followGrowth === undefined ? false : x.followGrowth !== false,
        growth: num(x.growth, ownDefault, -10, 20),
      });
    s.loans = loans.slice(0, LIST_MAX).map((l) => {
      const { startMonth } = rowMonthKeys(l);
      return {
        name: nameOf(l),
        principal: num(l.principal, 0, 0),
        balance: num(l.balance, 0, 0),
        rate: num(l.rate, 0, 0, 40),
        term: num(l.term, 0, 0, 50),
        extra: num(l.extra, 0, 0),
        // Feedback B3, after the old keys (fingerprintJson and impactKey stringify unsorted): anything but 'revolving' is a
        // fixed-term loan, so an old save loads unchanged; the card's minimum (percent, floor) and the payment chosen.
        type: l.type === 'revolving' ? 'revolving' : 'amortized',
        minPct: num(l.minPct, 2, 0, 100),
        minFloor: num(l.minFloor, 25, 0),
        payment: num(l.payment, 0, 0),
        // PR 6: a start age (Partner A's), kept only when it is a number, after the old keys; absent (every older save) runs now.
        ...(typeof l.startAge === 'number' && Number.isFinite(l.startAge) ? { startAge: Math.min(120, Math.max(0, Math.round(l.startAge))) } : {}),
        // Months PR 3: the month of the start year (2..12), only on a fixed-term row that keeps a start age; a loan never stores endMonth.
        ...(l.type !== 'revolving' && typeof l.startAge === 'number' && Number.isFinite(l.startAge) && startMonth !== undefined ? { startMonth } : {}),
      };
    });
    // Feedback B5: a card cannot pay nothing at all. A 0% minimum with a $0 floor and no payment reads as a 1% minimum
    // (revolvingSchedule reads a live row the same way).
    for (const l of s.loans) if (l.type === 'revolving' && l.minPct === 0 && l.minFloor === 0 && l.payment === 0) l.minPct = 1;
    s.incomeSources = streams.slice(0, LIST_MAX).map((x) => ({
      name: nameOf(x),
      amount: num(x.amount, 0, 0),
      startAge: wholeAge(num(x.startAge, 65, 0, 120), 'up'),
      endAge: wholeAge(num(x.endAge, 75, 0, 120), 'down'),
      ...growthOf(x, legacyIncome, legacyIncome ? legacyGrowth : defaults.incomeGrowth),
      ...rowMonthKeys(x),
    }));
    s.oneTimeIncome = lumps.slice(0, LIST_MAX).map((x) => ({
      name: nameOf(x),
      amount: num(x.amount, 0, 0),
      age: wholeAge(num(x.age, 65, 0, 120)),
      flat: x.flat === true,
    }));
    s.extraExpenses = rows(raw?.extraExpenses)
      .slice(0, LIST_MAX)
      .map((x) => ({
        name: nameOf(x),
        amount: num(x.amount, 0, 0),
        startAge: wholeAge(num(x.startAge, 65, 0, 120), 'up'),
        endAge: wholeAge(num(x.endAge, 75, 0, 120), 'down'),
        ...growthOf(x, false, defaults.inflation),
      }));
    // Spending changes: legacy saves held five fixed slots with an `enabled`
    // flag and a single `age` (active from then on, forever, inflating with
    // general inflation) — carry those over as open-ended changes.
    s.spendingTiers = rows(raw?.spendingTiers)
      .filter((x) => x.enabled === undefined || x.enabled === true)
      .slice(0, LIST_MAX)
      .map((x) => ({
        name: nameOf(x),
        amount: num(x.amount, 0, 0),
        startAge: wholeAge(num(x.startAge ?? x.age, 65, 0, 120), 'up'),
        endAge: wholeAge(num(x.endAge, 120, 0, 120), 'down'),
        ...growthOf(x, false, defaults.inflation),
      }));
    s.lumpExpenses = rows(raw?.lumpExpenses)
      .slice(0, LIST_MAX)
      .map((x) => ({
        name: nameOf(x),
        amount: num(x.amount, 0, 0),
        age: wholeAge(num(x.age, 65, 0, 120)),
        repeatEvery: Math.round(num(x.repeatEvery, 0, 0, 50)),
        untilAge: wholeAge(num(x.untilAge, 85, 0, 120), 'down'),
        flat: x.flat === true,
        ...growthOf(x, false, defaults.inflation),
      }));
    // Children (dependents): birth year (a past or future year; a planned child counts from the
    // year of birth) and whether the child is a full-time student after 18. The year bounds are
    // fixed, not relative to the clock, so a saved birth year never shifts when it is reloaded
    // years later. A row without a usable year is dropped. An optional join year (E2: an adopted child)
    // is kept only when it is a year later than the birth year; otherwise the key is left off (from
    // birth), so a legacy row keeps its exact shape.
    s.children = rows(raw?.children)
      .filter(
        (x) =>
          (typeof x.birthYear === 'number' || (typeof x.birthYear === 'string' && x.birthYear.trim() !== '')) &&
          Number.isFinite(Number(x.birthYear)),
      )
      .slice(0, LIST_MAX)
      .map((x) => {
        const birthYear = Math.round(num(x.birthYear, CHILD_BIRTH_YEAR_MIN, CHILD_BIRTH_YEAR_MIN, CHILD_BIRTH_YEAR_MAX)),
          row = { birthYear, student: x.student === true },
          j = x.joinYear;
        if ((typeof j === 'number' || (typeof j === 'string' && j.trim() !== '')) && Number.isFinite(Number(j))) {
          const joinYear = Math.round(num(j, CHILD_BIRTH_YEAR_MIN, CHILD_BIRTH_YEAR_MIN, CHILD_BIRTH_YEAR_MAX));
          if (joinYear > birthYear) row.joinYear = joinYear;
        }
        return row;
      });
    // The old Bridge / part-time income section was folded into additional
    // income streams: carry a saved plan's bridge income over as streams
    // (Partner B's age window converted to Partner A's age), starting no
    // earlier than that partner's retirement, as the old section did.
    if (raw && raw.bridgeEnabled === true) {
      const offsetB = (Number(s.ageA) || 0) - (Number(s.ageB) || 0),
        migrated = [];
      [
        ['A', 0],
        ['B', offsetB],
      ].forEach(([p, off]) => {
        if (p === 'B' && raw.singlePerson) return;
        const amount = Number(raw['bridgeIncome' + p]) || 0,
          start = Math.max(Number(raw['bridgeStartAge' + p]) || 0, Number(s['retireAge' + p]) || 0) + off,
          end = (Number(raw['bridgeEndAge' + p]) || 0) + off;
        if (amount > 0 && start <= end) migrated.push({ name: '', amount, startAge: wholeAge(num(start, 65, 0, 120), 'up'), endAge: wholeAge(num(end, 75, 0, 120), 'down'), followGrowth: true, growth: defaults.incomeGrowth });
      });
      s.incomeSources = s.incomeSources.concat(migrated).slice(0, LIST_MAX);
    }
    ['bridgeEnabled', 'bridgeIncomeA', 'bridgeStartAgeA', 'bridgeEndAgeA', 'bridgeIncomeB', 'bridgeStartAgeB', 'bridgeEndAgeB'].forEach((k) => delete s[k]);
    delete s.otherLoansEnabled;
    delete s.otherIncomeEnabled;
  }
  // load-time: freezes a literal; reads nothing
  const NAMED_LISTS = Object.freeze(['loans', 'incomeSources', 'oneTimeIncome', 'extraExpenses', 'spendingTiers', 'lumpExpenses', 'incomeChanges', 'otherAssets', 'medicalChanges']);
  // A shallow copy of the inputs without the optional `name` of every list row (a name changes no number, so it stays out of the
  // Monte Carlo seed and the stored-plan fingerprint); a row without a `name` key is returned as it is.
  export function withoutListNames(inputs) {
    const out = { ...inputs };
    for (const k of NAMED_LISTS) {
      if (!Array.isArray(out[k])) continue;
      out[k] = out[k].map((r) => {
        if (!r || typeof r !== 'object' || !('name' in r)) return r;
        const { name, ...rest } = r;
        return rest;
      });
    }
    return out;
  }
  // A stream or lump row without its inert owner, kind and gain share; `usKey` marks a US row, which is returned as it is.
  function withoutDefaultKind(r, usKey, plainKind) {
    if (!r || typeof r !== 'object' || usKey in r || !('kind' in r || 'owner' in r)) return r;
    const { owner, kind, gainPct, ...rest } = r;
    if (kind !== undefined && kind !== plainKind) rest.kind = kind;
    if (owner === 'B') rest.owner = owner;
    if (kind === 'gain') rest.gainPct = gainPct;
    return rest;
  }
  // The inputs as the seed, the stored-plan fingerprint and the guidance memo hash them: without the row names, without a
  // fixed-term loan's revolving keys (feedback B3; the engine reads none of them for that row), so a save with a fixed-term
  // loan hashes as it did before revolving rows existed, and without a start age the engine ignores (PR 6: a revolving row's,
  // or one at or below today's age, which runs as a row without one; PR 7: a row an other asset names). Months PR 3: a loan's
  // startMonth goes wherever its start age does, and buyMonth is dropped unless the tenure is rent-then-buy.
  export function withoutInertListKeys(inputs) {
    const out = withoutListNames(inputs);
    if (Array.isArray(out.loans))
      out.loans = out.loans.map((r, i) => {
        if (!r || typeof r !== 'object') return r;
        if (r.type === 'revolving') {
          if (!('startAge' in r)) return r;
          const { startAge, startMonth, ...card } = r;
          return card;
        }
        const { type, minPct, minFloor, payment, ...rest } = r;
        // PR 7: a loan an other asset names starts with the asset, so its own start age is inert too.
        if ('startAge' in rest && (loanStartYear(rest, inputs.ageA) === 0 || (Array.isArray(inputs.otherAssets) && inputs.otherAssets.some((a) => a && a.loan === i)))) delete rest.startAge;
        // Months PR 3: a start month goes wherever the start age does (a row without one, or one the engine ignores).
        if (!('startAge' in rest)) delete rest.startMonth;
        return rest;
      });
    // A Canada row's owner and kind at their defaults (the meaning a row had before it could carry them) are left out, so an earlier
    // save hashes as it did. A US row (it carries contribute / activeBusiness) always kept them.
    if (Array.isArray(out.incomeSources)) out.incomeSources = out.incomeSources.map((r) => withoutDefaultKind(r, 'contribute', 'other'));
    if (Array.isArray(out.oneTimeIncome)) out.oneTimeIncome = out.oneTimeIncome.map((r) => withoutDefaultKind(r, 'activeBusiness', 'free'));
    // Months PR 3: the buy month means something only while the tenure is rent-then-buy.
    if ('buyMonth' in out && out.tenure !== 'rentThenBuy') delete out.buyMonth;
    // Months PR 3: an other asset's buyMonth means something only on a bought row, sellMonth only on one sold at an age; a kept
    // month is re-emitted last, buyMonth then sellMonth (a live edit can add them in either order, and the fingerprint is unsorted).
    if (Array.isArray(out.otherAssets))
      out.otherAssets = out.otherAssets.map((r) => {
        if (!r || typeof r !== 'object' || !('buyMonth' in r || 'sellMonth' in r || 'buyCostPct' in r || 'sellCostPct' in r)) return r;
        const { buyMonth, sellMonth, buyCostPct, sellCostPct, ...rest } = r;
        return {
          ...rest,
          // The costs the engine reads: a property's, on a purchase to come and on a sale at an age.
          ...(buyCostPct > 0 && r.type === 'property' && !r.owned ? { buyCostPct } : {}),
          ...(sellCostPct > 0 && r.type === 'property' && typeof r.sell === 'number' ? { sellCostPct } : {}),
          ...(buyMonth !== undefined && !r.owned ? { buyMonth } : {}),
          ...(sellMonth !== undefined && typeof r.sell === 'number' ? { sellMonth } : {}),
        };
      });
    return out;
  }
