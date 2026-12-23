import { household } from '../review2/lib.mjs';
export function patchOf(seed) {
  const h = household(seed), p = h.p, tags = h.tags.slice();
  if ('withdrawalMixEnabled' in p) throw new Error('generator sets the field');
  p.guardrailsEnabled = seed % 2 === 0;
  p.acaEnabled = seed % 3 !== 0;
  if (seed % 5 === 4) { const d = 8; p.ageA += d; p.ageB += d; p.retireAgeA = p.ageA; p.retireAgeB = p.ageB; p.rothConvStartAge = p.ageA; p.rothConvEndAge = Math.max(p.rothConvEndAge, p.ageA + 5); p.ssStartAgeA = Math.max(p.ssStartAgeA, Math.min(70, p.ageA)); p.ssStartAgeB = Math.max(p.ssStartAgeB, Math.min(70, p.ageB));
    for (const s of p.incomeSources) { s.startAge += d; s.endAge = Math.max(s.endAge, s.startAge); } for (const o of p.oneTimeIncome) o.age += d; if (p.survivorEnabled) p.survivorDeathAge += d; if (p.marryLater) p.marriageAgeA += d; if (p.lumpExpenses) p.lumpExpenses[0].age += d; if (p.pensionStartAgeA) p.pensionStartAgeA = Math.max(p.pensionStartAgeA, 55); tags.push('old'); }
  return { p, tags };
}
