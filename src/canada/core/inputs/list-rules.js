// Canada list rules: the income stream and one-time income keys beside the shared ones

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
