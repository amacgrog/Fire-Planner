// The save migration of the bond reserve defaults (Step 6): a save reads the keys it lacks at their old values

  // load-time: freezes a literal of constants; reads nothing a statement or another function writes.
  // The four bond reserve values before Step 6 (spec "What the build changes", the save migration): a save that lacks one of
  // these keys was made when its default was the value here, so it reads that value, not the current default.
  export const PRE_STEP6_BOND = Object.freeze({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 });
  const isPlainObject = (raw) => raw !== null && typeof raw === 'object' && !Array.isArray(raw);
  // A key `raw` lacks, in PRE_STEP6_BOND's order: bondYears only when the key is absent (a junk bondYears keeps today's reading);
  // each other key when absent or junk (undefined, null, '' or a non-number, normalizeState's own predicate for these fields).
  export function bondKeysLacking(raw) {
    if (!isPlainObject(raw)) return [];
    const out = [];
    for (const key of Object.keys(PRE_STEP6_BOND)) {
      if (key === 'bondYears') {
        if (!Object.hasOwn(raw, key)) out.push(key);
        continue;
      }
      const v = raw[key];
      if (v === undefined || v === null || v === '' || !Number.isFinite(Number(v))) out.push(key);
    }
    return out;
  }
  // A shallow copy of `raw` with each lacking key set to its old value (`raw` is never written); a non-object is returned as is.
  export function migrateSaveBondDefaults(raw) {
    if (!isPlainObject(raw)) return raw;
    const out = { ...raw };
    for (const key of bondKeysLacking(raw)) out[key] = PRE_STEP6_BOND[key];
    return out;
  }
