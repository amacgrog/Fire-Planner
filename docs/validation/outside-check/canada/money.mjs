// No money appears or disappears: every year's closing savings against opening savings + growth + money in - money out, from the rows alone.
// Usage: node --conditions=canada money.mjs [first seed] [plans] [standard|history]   (TAX_YEAR=2026 or 2027, the default)
// Also WHOLE_YEAR_JOBS=1, START_MONTH=1 and BONDS_AS_STOCKS=1 (below).
import { L, contextFor, household, simulateWith } from './random-plans.mjs';
const [N0, N, how] = [+(process.argv[2] || 0), +(process.argv[3] || 4000), process.argv[4] || 'standard'];
const { runHistoricalCyclesWith } = await L('shared/core/projection/simulate.js'), { HIST } = await L('shared/core/projection/historical-data.js');
const bad = [], used = {}, errors = [];
let years = 0, runs = 0, skipped = 0, worst = 0;
for (let s = N0; s < N0 + N; s++) {
  const { inputs: i, tags } = household(s);
  if (process.env.WHOLE_YEAR_JOBS) for (const c of i.incomeChanges) delete c.startMonth; // (a mid-year change times the FHSA deposits by month, which this script does not follow)
  if (process.env.START_MONTH) Object.assign(i, { planStartMonth: 2 + (s % 11), ...(s % 3 ? { preStartIncomeA: 1000 * (s % 90) + 500 } : {}) }); // the plan starts during the year
  if (process.env.BONDS_AS_STOCKS) i.bondReturn = i.returnRate; // so the first year of a plan that starts with bonds can be followed too
  for (const t of tags) used[t] = (used[t] || 0) + 1;
  try {
    const ctx = contextFor(i), sims = how === 'history' ? runHistoricalCyclesWith(ctx).cycles.filter((_, k) => k % 11 === s % 11) : [simulateWith(ctx)];
    for (const sim of sims) {
      runs++;
      let prev = null, F = i.fhsa; // the FHSA, which the rows hold inside `cash`: worked out here from its contributions
      const f = { mid: 0.5, start: 1, end: 0 }[i.withdrawalTiming], buy = i.tenure === 'rentThenBuy' ? i.buyAge - i.ageA : -1;
      sim.rows.forEach((r, y) => {
        const part = (q) => ((r.share ?? 1) === 1 ? q : (1 + q) ** r.share - 1);
        const h = how === 'history' ? HIST[sim.startYear - HIST[0][0] + y] : null,
          rs = part((h ? h[1] : i.returnRate) / 100), rb = part((h ? h[3] : i.bondReturn) / 100), rc = part(i.hysaRate / 100);
        // The buy year: `housing` is the cash net of what the FHSA paid, so that part leaves the savings unseen; what is left moves to the TFSA.
        let paid = 0;
        const F0 = F;
        if (y === buy) {
          const level = r.cumFactor ?? (1 + i.inflation / 100) ** y, // the path's prices; a 'market' price also grows as homes do beyond inflation
            price = i.homeValue * level * (i.buyPriceBasis === 'budget' ? 1 : ((1 + i.homeGrowth / 100) / (1 + i.inflation / 100)) ** y);
          paid = Math.min(F, price * (i.buyCash ? 1 : (i.buyDownPct + i.buyClosingPct) / 100));
          F = 0;
        }
        let stock, bond, cash;
        if (y === 0) {
          if (i.bondYears > 0 && rs !== rb) { skipped++; prev = r; F = F * (1 + rs) + r.contribFhsa * (1 + rs * f); return; } // part of the savings may start as bonds
          const two = i.singlePerson ? 0 : 1;
          stock = i.taxable + i.rrspA + i.tfsaA + i.lockedA + two * (i.rrspB + i.tfsaB + i.lockedB); bond = 0; cash = i.cash + i.fhsa;
        } else { stock = prev.taxable + prev.traditional + prev.roth; bond = prev.bonds; cash = prev.cash; }
        const open = stock + bond + cash, growth = stock * rs + bond * rb + (cash - F0) * rc + F0 * rs - paid * (1 + rs) + (r.timingGrowth || 0),
          moneyIn = r.wages + r.ss + r.pension + r.benefits + r.employerContrib + r.oneTimeCash + r.loanCash + r.homeWithdrawn + r.shortfall + (r.preStartTaxPaid || 0),
          close = r.taxable + r.traditional + r.roth + r.cash + r.bonds, gap = close - (open + growth + moneyIn - r.expenses - r.tax);
        years++;
        F = F * (1 + rs) + r.contribFhsa * (1 + rs * f);
        worst = Math.max(worst, Math.abs(gap));
        const note = (o) => bad.push({ s, y, age: r.age, start: sim.startYear, tags: tags.join(), ...o });
        if (Math.abs(gap) > 0.01 + 1e-9 * open) note({ gap: +gap.toFixed(2) });
        const parts = r.baseSpend + r.healthcare + r.ltc + r.housing + r.loanPayment + r.extraExpense + r.lumpExpense - r.expenses;
        if (Math.abs(parts) > 0.01) note({ parts });
        for (const k of ['taxable', 'traditional', 'roth', 'cash', 'bonds', 'homeEquity', 'shortfall']) if (!(r[k] >= -0.01)) note({ [k]: r[k] });
        prev = r;
      });
    }
  } catch (e) { errors.push([s, e.stack.split('\n').slice(0, 3).join(' | ')]); }
}
console.log({ how, plans: N, runs, years, skippedFirstYears: skipped, gaps: bad.length, plansWithGaps: new Set(bad.map((b) => b.s)).size, worst: +worst.toFixed(4), errors: errors.length });
console.log(used);
for (const e of errors.slice(0, 5)) console.log(...e);
for (const b of bad.filter((x, k) => k === 0 || bad[k - 1].s !== x.s).slice(0, 25)) console.log(JSON.stringify(b));
