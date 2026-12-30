// A save made before the bond reserve's defaults changed: which of the reserve's keys it lacks, and the copy that reads them at their old values

  const isPlainObject = (raw) => raw !== null && typeof raw === 'object' && !Array.isArray(raw);
  // The keys of `old` (a country's defaults before the change) that `raw` lacks, in its order: bondYears only when the key is absent (a junk
  // bondYears keeps today's reading, unless `junkYears`); each other key when absent or junk (undefined, null, '' or a non-number, normalizeState's own predicate).
  export function oldBondKeysLacking(raw, old, junkYears = false) {
    if (!isPlainObject(raw)) return [];
    return Object.keys(old).filter((key) => {
      if (key === 'bondYears' && !junkYears) return !Object.hasOwn(raw, key);
      const v = raw[key];
      return v === undefined || v === null || v === '' || !Number.isFinite(Number(v));
    });
  }
  // A shallow copy of `raw` with each lacking key set to its old value (`raw` is never written); a non-object is returned as is.
  export function withOldBondDefaults(raw, old, junkYears = false) {
    if (!isPlainObject(raw)) return raw;
    const out = { ...raw };
    for (const key of oldBondKeysLacking(raw, old, junkYears)) out[key] = old[key];
    return out;
  }
