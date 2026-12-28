// The retirement ages in words, for the verdict, the summaries, the scenarios and the report: somebody already retired reads as that, not as "retiring"

  // Whether partner `p` ('A' or 'B') has no working time left in the plan (the clamps and the load hold the age at the age now or later).
  const retiredNow = (s, p) => s['retireAge' + p] <= s['age' + p];

  // The verdict sentence's opening: "Retiring at 60", "Retired now", "With A retired now and B retiring at 60".
  export function retiringText(s) {
    const a = retiredNow(s, 'A');
    if (s.singlePerson) return a ? 'Retired now' : `Retiring at ${s.retireAgeA}`;
    const b = retiredNow(s, 'B');
    if (a && b) return 'With both of you retired now';
    if (a) return `With A retired now and B retiring at ${s.retireAgeB}`;
    if (b) return `With A retiring at ${s.retireAgeA} and B retired now`;
    return s.retireAgeA === s.retireAgeB ? `Retiring at ${s.retireAgeA}` : `Retiring at A ${s.retireAgeA} / B ${s.retireAgeB}`;
  }
  // For the collapsed verdict: "Retire at 60", "Retired now", "Retire at 60 · 62", "A retired now · B at 60".
  export function retireLine(s) {
    const part = (p, age) => (age === 'now' ? `${p} retired now` : `${p} at ${age}`);
    return retireShort(s, (a) => `Retire at ${a}`, (a, b) => (a === 'now' || b === 'now' ? `${part('A', a)} · ${part('B', b)}` : `Retire at ${a} · ${b}`));
  }
  // The same in a few words: `one(age)` words one person's age, `two(a, b)` a couple's (each an age, or "now").
  export function retireShort(s, one, two) {
    const at = (p) => (retiredNow(s, p) ? 'now' : s['retireAge' + p]);
    if (at('A') === 'now' && (s.singlePerson || at('B') === 'now')) return 'Retired now';
    return s.singlePerson ? one(s.retireAgeA) : two(at('A'), at('B'));
  }
