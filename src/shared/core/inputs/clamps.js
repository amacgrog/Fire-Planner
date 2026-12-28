// Input clamps run by the field registries' onInput hooks (each writes the state it is given), and wholeAge (the whole-age rule)

  // A retirement age is 70 at most, and never before the age now, which is what normalizeState holds a loaded plan to: somebody who
  // stopped work years ago is retired from now (at 72 the age is 72, past the slider's end). Run by an edit of either age, or the plan
  // would read one thing until the next load and another after it.
  export const clampRetireAgeA = (s) => (s.retireAgeA = Math.max(s.ageA, Math.min(70, s.retireAgeA)));
  export const clampRetireAgeB = (s) => (s.retireAgeB = Math.max(s.ageB, Math.min(70, s.retireAgeB)));
  // A whole age (fractional-age series PR 1, owner 2026-12-16: every age but the retirement ages is whole). `how` is 'round' (the
  // nearest), 'up' (a range row's start: the engine reads it as Math.ceil) or 'down' (a range row's end: Math.floor). A finite
  // numeric string (a hand-edited save) is read as its number; anything else is returned as is, for the caller's own fallback.
  export function wholeAge(v, how = 'round') {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) return v;
    return how === 'up' ? Math.ceil(n) : how === 'down' ? Math.floor(n) : Math.round(n);
  }
