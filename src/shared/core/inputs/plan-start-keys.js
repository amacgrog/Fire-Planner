// The plan start month and before-start income keys: key, kind and stored-value rule, and the pruning every normalizer calls

// load-time: freezes a literal table; reads nothing
// Every key is written only when set (a missing key means off) and is not in FIELDS (a set-only key cannot be a field).
// kind: 'month' (integer 2..12), 'money' (> 0), 'other' (the string 'other'), 'false' (stored only as false), 'true' (stored only as true).
export const PLAN_START_KEYS = Object.freeze({
  planStartMonth: 'month',
  preStartIncomeA: 'money',
  preStartIncomeB: 'money',
  preStartKindA: 'other',
  preStartKindB: 'other',
  preStartWithheldA: 'false',
  preStartWithheldB: 'false',
  pensionWithheldA: 'false',
  pensionWithheldB: 'false',
});

// load-time: freezes a literal table; reads nothing
// The keys of one country, passed by its normalizer: US ssWithheldA/B, Canada cppOasWithheldA/B (both stored only as true).
export const US_PLAN_START_KEYS = Object.freeze({ ssWithheldA: 'true', ssWithheldB: 'true' });
// load-time: freezes a literal table; reads nothing
export const CANADA_PLAN_START_KEYS = Object.freeze({ cppOasWithheldA: 'true', cppOasWithheldB: 'true' });

// The value a key stores, or undefined when the raw value is off or invalid.
export function planStartValue(kind, v) {
  if (kind === 'month') {
    const m = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof m === 'number' && Number.isInteger(m) && m >= 2 && m <= 12 ? m : undefined;
  }
  if (kind === 'money') return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
  if (kind === 'other') return v === 'other' ? 'other' : undefined;
  if (kind === 'false') return v === false ? false : undefined;
  return v === true ? true : undefined;
}

// Writes the valid keys back (a numeric month string as its number) and deletes the rest; without a month every
// dependent key is deleted, since the engine ignores them then and they must not change a fingerprint.
export function prunePlanStartKeys(s, countryKeys) {
  const month = planStartValue('month', s.planStartMonth);
  if (month === undefined) delete s.planStartMonth;
  else s.planStartMonth = month;
  for (const table of [PLAN_START_KEYS, countryKeys]) {
    for (const key of Object.keys(table)) {
      if (key === 'planStartMonth') continue;
      const v = month === undefined ? undefined : planStartValue(table[key], s[key]);
      if (v === undefined) delete s[key];
      else s[key] = v;
    }
  }
  // A save from the other planner carries that country's keys through the spread: they mean nothing here.
  for (const table of [US_PLAN_START_KEYS, CANADA_PLAN_START_KEYS]) if (table !== countryKeys) for (const key of Object.keys(table)) delete s[key];
  return s;
}
