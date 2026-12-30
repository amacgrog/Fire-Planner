// Quebec's 2026 tax for one retired person, written for the whole-plans check (level C) from Finances Quebec's "Parameters of the
// Personal Income Tax System for 2026" (November 2025, the PDF named in the report), not from the planner's code. It stands in for the Quebec part
// that Open Retire CA lacks. Left out: the drug-plan premium, refundable credits and the transfer of unused credits between spouses.
const TOPS = [54345, 108680, 132245], RATES = [0.14, 0.19, 0.24, 0.2575];
const BASIC = 18952, ALONE = 2172, AGE = 3986, RETIREMENT = 3541, REDUCE_FROM = 42955, REDUCE = 0.1875, CREDIT = 0.14;
const HSF_FROM = 18500, HSF_NEXT = 64355, HSF_CAP1 = 150, HSF_CAP2 = 1000, DIVIDEND = 0.117;
export const ABATEMENT = 0.165; // of the basic federal tax

const amounts = (age, pension, f) => (age >= 65 ? AGE * f : 0) + Math.min(RETIREMENT * f, Math.max(0, pension));
// p: { age, net (net and taxable income), pension (retirement income after splitting), dividends (grossed up), hsf (income for the health
// contribution: no OAS, dividends as received) }; partner: the same for the spouse, or null for someone living alone; f: the index factor.
export function quebecTax(p, partner, f) {
  let tax = 0, from = 0;
  RATES.forEach((r, i) => { const top = i < TOPS.length ? TOPS[i] * f : Infinity; tax += r * Math.max(0, Math.min(p.net, top) - from); from = top; });
  const own = amounts(p.age, p.pension, f) + (partner ? 0 : ALONE * f), both = own + (partner ? amounts(partner.age, partner.pension, f) : 0),
    left = Math.max(0, both - REDUCE * Math.max(0, p.net + (partner ? partner.net : 0) - REDUCE_FROM * f));
  tax = Math.max(0, tax - CREDIT * (BASIC * f + (both > 0 ? left * own / both : 0)) - DIVIDEND * p.dividends);
  const hsf = p.hsf <= HSF_FROM * f ? 0 : p.hsf <= HSF_NEXT * f ? Math.min(HSF_CAP1, 0.01 * (p.hsf - HSF_FROM * f)) : Math.min(HSF_CAP2, HSF_CAP1 + 0.01 * (p.hsf - HSF_NEXT * f));
  return { tax, hsf };
}
