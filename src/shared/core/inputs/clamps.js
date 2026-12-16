// Input clamps run by the field registries' onInput hooks (each writes the state it is given), and wholeAge (the whole-age rule)

  export const clampRetireAgeA = (s) => (s.retireAgeA = Math.min(70, Math.max(s.retireAgeA, s.ageA)));
  export const clampRetireAgeB = (s) => (s.retireAgeB = Math.min(70, Math.max(s.retireAgeB, s.ageB)));
  // A whole age (fractional-age series PR 1, owner 2026-12-16: every age but the retirement ages is whole). `how` is 'round' (the
  // nearest), 'up' (a range row's start: the engine reads it as Math.ceil) or 'down' (a range row's end: Math.floor). A finite
  // numeric string (a hand-edited save) is read as its number; anything else is returned as is, for the caller's own fallback.
  export function wholeAge(v, how = 'round') {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) return v;
    return how === 'up' ? Math.ceil(n) : how === 'down' ? Math.floor(n) : Math.round(n);
  }
