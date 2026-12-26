// An RRSP meltdown of bond-reserve money lands in the TFSA bond bucket (Canada, Batch 5 step 5b, owner ruling 1 of 2026-10-27).
//
// applyRrspMeltdown takes the meltdown from the pooled RRSP first, then from the RRSP bond bucket; the stock part lands in the
// TFSA (bal.roth) and the bond part in the TFSA bond bucket (bal.bondRoth), so the meltdown does not move the bond reserve into
// stocks. Every expected value is hand-computed.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const TAXABLE = { taxable: 10, taxableBasis: 4, bondTaxable: 7, bondTaxableBasis: 6 };
async function load() {
  const w = await world();
  return (await w.load('canada/core/withdrawals/rrsp-meltdown.js')).applyRrspMeltdown;
}

it('the bond part of a meltdown lands in bondRoth, the stock part in roth', async () => {
  const applyRrspMeltdown = await load();
  const bal = { traditional: 100, bondTraditional: 500, roth: 50, bondRoth: 20, ...TAXABLE };
  applyRrspMeltdown(bal, 300, 300);
  expect(bal).toStrictEqual({ traditional: 0, bondTraditional: 300, roth: 150, bondRoth: 220, ...TAXABLE });
});

it('a meltdown covered by the RRSP leaves both bond buckets alone', async () => {
  const applyRrspMeltdown = await load();
  const bal = { traditional: 100, bondTraditional: 500, roth: 50, bondRoth: 20, ...TAXABLE };
  applyRrspMeltdown(bal, 60, 60);
  expect(bal).toStrictEqual({ traditional: 40, bondTraditional: 500, roth: 110, bondRoth: 20, ...TAXABLE });
});

it('a meltdown of nothing changes nothing', async () => {
  const applyRrspMeltdown = await load();
  const bal = { traditional: 0, bondTraditional: 500, roth: 50, bondRoth: 20, ...TAXABLE };
  applyRrspMeltdown(bal, 0, 0);
  expect(bal).toStrictEqual({ traditional: 0, bondTraditional: 500, roth: 50, bondRoth: 20, ...TAXABLE });
});

it('what the TFSA has no room for goes to the non-registered account at full cost, stocks first into the TFSA', async () => {
  const applyRrspMeltdown = await load();
  const bal = { traditional: 100, bondTraditional: 500, roth: 50, bondRoth: 20, ...TAXABLE };
  applyRrspMeltdown(bal, 300, 130);
  // Out: 100 stock, 200 bonds. In: 100 stock and 30 bonds to the TFSA; 170 bonds to the non-registered bonds.
  expect(bal).toStrictEqual({ traditional: 0, bondTraditional: 300, roth: 150, bondRoth: 50, taxable: 10, taxableBasis: 4, bondTaxable: 177, bondTaxableBasis: 176 });
});

it('a meltdown moves no more than the RRSP holds', async () => {
  const applyRrspMeltdown = await load();
  const bal = { traditional: 100, bondTraditional: 50, roth: 0, bondRoth: 0, ...TAXABLE };
  applyRrspMeltdown(bal, 400, 400);
  expect(bal).toStrictEqual({ traditional: 0, bondTraditional: 0, roth: 100, bondRoth: 50, ...TAXABLE });
});
