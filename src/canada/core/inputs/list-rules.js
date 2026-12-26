// Canada list rules: the income stream and one-time income keys beside the shared ones

  // A child's RESP boxes: the balance, the yearly contribution, the grants received so far and the age the studies start. normalizeLists
  // (shared) keeps the common keys and drops a row without a usable birth year, so the raw rows are filtered the same way here. An
  // empty box leaves its key off, so a row without an RESP keeps its shape.
  export function normalizeCaChildren(s, raw) {
    const usableYear = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)),
      src = Array.isArray(raw?.children) ? raw.children.filter((x) => x && typeof x === 'object' && usableYear(x.birthYear)) : [];
    s.children = s.children.map((x, i) => {
      const r = src[i] || {},
        out = { ...x };
      for (const [k, hi] of [['respBalance', 1e9], ['respYearly', 50000], ['respGrants', 7200]]) if (usableYear(r[k]) && Number(r[k]) > 0) out[k] = Math.min(hi, Number(r[k]));
      if (usableYear(r.respStudyAge) && Number(r.respStudyAge) > 0) out.respStudyAge = Math.min(30, Math.max(16, Math.round(Number(r.respStudyAge))));
      return out;
    });
  }
  // An income stream's owner and kind. normalizeLists (shared) keeps only the common stream keys, so these are read from the raw
  // save, aligned the way it filtered the rows. A save from before they existed keeps its meaning: Partner A's, not from work.
  export function normalizeCaStreams(s, raw) {
    const legacy = !!raw && 'otherIncomeEnabled' in raw,
      src = !legacy && Array.isArray(raw?.incomeSources) ? raw.incomeSources.filter((x) => x && typeof x === 'object') : [];
    s.incomeSources = s.incomeSources.map((x, i) => {
      const r = src[i] || {};
      return { ...x, owner: r.owner === 'B' ? 'B' : 'A', kind: r.kind === 'wages' || r.kind === 'self' ? r.kind : 'other' };
    });
  }
  // One-time income's tax treatment and owner, read the same way. Unknown values keep the old meaning: tax-free, Partner A's.
  export function normalizeCaLumps(s, raw) {
    const legacy = !!raw && 'otherIncomeEnabled' in raw,
      src = !legacy && Array.isArray(raw?.oneTimeIncome) ? raw.oneTimeIncome.filter((x) => x && typeof x === 'object') : [];
    s.oneTimeIncome = s.oneTimeIncome.map((x, i) => {
      const r = src[i] || {},
        g = r.gainPct !== '' && r.gainPct !== null && Number.isFinite(Number(r.gainPct)) ? Math.min(100, Math.max(0, Number(r.gainPct))) : 100;
      return { ...x, kind: r.kind === 'wages' || r.kind === 'ordinary' || r.kind === 'gain' ? r.kind : 'free', owner: r.owner === 'B' ? 'B' : 'A', gainPct: g };
    });
  }
