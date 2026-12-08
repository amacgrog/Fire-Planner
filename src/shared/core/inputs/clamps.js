// Input clamps run by the field registries' onInput hooks (each writes the state it is given)

  export const clampRetireAgeA = (s) => (s.retireAgeA = Math.min(70, Math.max(s.retireAgeA, s.ageA)));
  export const clampRetireAgeB = (s) => (s.retireAgeB = Math.min(70, Math.max(s.retireAgeB, s.ageB)));
