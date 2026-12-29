// New Jersey's two retirement exclusions, Vermont's gains and pensions, Virginia's spouse tax adjustment and $800 at 65.
//
// The rules as the states publish them, opened 2026-12-29: 2026 NJ-1040 instructions (lines 28a and 28b, Worksheet D) and GIT-1 & 2
// (its $92,000 example), Vermont's 2025 IN-112 and IN-153 instructions with 32 V.S.A. 5811(21), and the 2025 Form 760 instructions
// (page 12). Tax year 2026, inflation 0 unless said. Expected values are worked by hand in the comments; the tolerance is half a cent.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const near = (a, b, label) => {
  expect.soft(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};

// The state part of taxFor: the tax with the state less the tax in Texas (which the federal tax does not depend on: no itemizing).
async function household(code, inflation = 0) {
  const w = await world();
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const st = await w.setState({ inflation });
  w.setTaxYear(2026);
  const now = await w.ctxBuilder();
  return (ages, o = {}, gains = 0, year = 0) => {
    const joint = ages.length === 2;
    const p = Object.assign({ year, filing: joint ? 'mfj' : 'single', singlePerson: !joint, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: ages[0], ageB: joint ? ages[1] : null, age: ages[0], ownerShareA: 0.5, invOrd: 0, invQual: 0 }, o);
    p.otherA = p.wageA + p.pensionA + p.rmdA + (p.extraA || 0);
    p.otherB = p.wageB + p.pensionB + p.rmdB + (p.extraB || 0);
    st.stateTax = code;
    const a = taxFor(now(), p, gains, 0);
    st.stateTax = 'tx';
    return a - taxFor(now(), p, gains, 0);
  };
}

// New Jersey, single: 1.4% to 20,000, 1.75% to 35,000, 3.5% to 40,000, 5.525% to 75,000, 6.37% above; joint: 1.4% to 20,000, 1.75% to
// 50,000, 2.45% to 70,000, 3.5% to 80,000, 5.525% to 150,000. Exemptions 1,000 a person and 1,000 more at 65.
it('New Jersey: the unused exclusion covers other income from 62', async () => {
  const tax = await household('nj');
  // The state's example: single, 69, income 92,000 with a pension of 3,000: 3,000 + 72,000 excluded, 17,000 - 2,000 = 15,000 x 1.4%.
  near(tax([69], { pensionA: 3000 }, 89000), 210, "the state's example");
  near(tax([66, 66], {}, 100000), 0, 'a couple on 100,000 of gains');
  near(tax([70], { invOrd: 60000 }), 0, 'interest is not pay');
  near(tax([70], { extraA: 30000 }, 30000), 0, 'rent is not pay');
  // 61: 50,000 - 1,000 = 49,000: 280 + 262.50 + 175 + 9,000 x 5.525%.
  near(tax([61], {}, 50000), 1214.75, '61');
  near(tax([62], {}, 50000), 0, '62');
  // Joint, 110,000: half of the 10,000 pension, then half of all income less that: 55,000 excluded; 51,000: 280 + 525 + 24.50.
  near(tax([70, 70], { pensionA: 10000 }, 100000), 829.5, 'the share is of all income over 100,000');
  // Over 150,000 nothing: 150,001 - 4,000 = 146,001: 1,645 + 66,001 x 5.525%.
  near(tax([70, 70], {}, 150001), 5291.55525, 'over 150,000');
});

it('New Jersey: only with 3,000 of pay or less', async () => {
  const tax = await household('nj');
  near(tax([70], { wageA: 3000 }, 50000), 0, '3,000');
  // 53,001 - 2,000 = 51,001: 717.50 + 11,001 x 5.525%.
  near(tax([70], { wageA: 3001 }, 50000), 1325.30525, '3,001');
  // An HSA's dividends are taxed here but are not pay; the contributions are.
  near(tax([70], { stateHsaA: 4000, stateHsaDivA: 4000 }, 50000), 0, 'HSA dividends');
  near(tax([70, 70], { stateHsaA: 3000, stateHsaDivA: 3000, stateHsaB: 4000, stateHsaDivB: 4000 }, 50000), 0, "a couple's HSA dividends");
  // 54,000 - 2,000 = 52,000: 717.50 + 12,000 x 5.525%.
  near(tax([70], { stateHsaA: 4000 }, 50000), 1380.5, 'HSA contributions');
  // Profit counts before the health insurance deduction: 5,000, of which 2,500 is taxed: 50,500: 717.50 + 10,500 x 5.525%.
  near(tax([70], { seOn: true, seNetA: 5000, seEarnedA: 5000, seHealthA: 2500 }, 50000), 1297.625, 'profit');
  // The couple's pay counts together: 100,000 - 4,000 = 96,000: 1,645 + 16,000 x 5.525%.
  near(tax([70, 70], { wageA: 2000, wageB: 2000 }, 96000), 2529, '2,000 each');
});

it('New Jersey: with one spouse of 62, only that spouse’s income', async () => {
  const tax = await household('nj');
  // 40,000 of A's own and half of 30,000 of gains; 35,000 - 3,000 = 32,000: 280 + 12,000 x 1.75%.
  near(tax([70, 60], { rmdA: 40000, pensionB: 20000 }, 30000), 490, 'A is 70');
  near(tax([60, 70], { rmdB: 40000, pensionA: 20000 }, 30000), 490, 'B is 70');
  // The state's example: income 127,000, pensions of 10,000 at 64 and 8,000 at 61: 25% of the 10,000, 2,500, is left out. With pay for
  // the rest: 124,500 - 2,000 = 122,500: 1,645 + 42,500 x 5.525%.
  near(tax([64, 61], { pensionA: 10000, pensionB: 8000, wageA: 109000 }), 3993.125, "the state's example");
});

it('New Jersey: between 100,000 and 150,000 the share is of the whole pension', async () => {
  const tax = await household('nj');
  // Single, 125,000 x 37.5% = 46,875; 78,125 - 2,000 = 76,125: 717.50 + 1,933.75 + 1,125 x 6.37%.
  near(tax([66], { rmdA: 125000 }), 2722.9125, 'single, 37.5%');
  // Single, 130,000 x 18.75% = 24,375; 103,625: 2,651.25 + 28,625 x 6.37%.
  near(tax([66], { rmdA: 130000 }), 4474.6625, 'single, 18.75%');
  // Joint, 130,000 x 25% = 32,500; 97,500 - 4,000 = 93,500: 1,645 + 13,500 x 5.525%.
  near(tax([70, 70], { rmdA: 65000, rmdB: 65000 }), 2390.875, 'joint, 25%');
});

// Vermont, single: deduction 7,850 and exemption 5,400 (13,250), 1,300 more at 65; 3.35% to 50,750, 6.6% above.
it('Vermont: the first 5,000 of long-term gains, to 40% of federal taxable income', async () => {
  const tax = await household('vt');
  near(tax([50], {}, 60000), 1398.625, '60,000: 41,750 x 3.35%');
  // Federal taxable income 20,000 - 16,100 = 3,900, 40% is 1,560: 18,440 - 13,250 = 5,190.
  near(tax([50], {}, 20000), 173.865, 'the 40% limit');
  // At 70 the federal deduction is 16,100 + 2,050 + 6,000: 5,850 x 40% = 2,340: 27,660 - 14,550 = 13,110.
  near(tax([70], {}, 30000), 439.185, 'the 40% limit at 70');
  near(tax([50], { invQual: 60000 }), 1566.125, 'dividends: 46,750 x 3.35%');
  near(tax([50], { invQual: 57000 }, 3000), 1465.625, '3,000 of gains: 43,750 x 3.35%');
  // Not indexed: 5,000 x 3.35% in 2046 too.
  const later = await household('vt', 3);
  near(later([50], { wageA: 60000 }, 0, 20) - later([50], {}, 60000, 20), 167.5, '2046');
});

it('Vermont: pensions are taxed, and the 2026 brackets', async () => {
  const tax = await household('vt');
  near(tax([60], { pensionA: 60000 }), 1566.125, 'pension 60,000: 46,750 x 3.35%');
  // 100,000 - 13,250 = 86,750: 1,700.125 + 36,000 x 6.6%.
  near(tax([50], { wageA: 100000 }), 4076.125, 'single');
  // Joint 150,000 - 26,500 = 123,500: 84,700 x 3.35% = 2,837.45, + 38,800 x 6.6%.
  near(tax([50, 50], { wageA: 150000 }), 5398.25, 'joint');
});

// Virginia: deduction 8,750 a person, exemption 930; 720 of tax on the first 17,000, 5.75% above.
it('Virginia: the spouse tax adjustment', async () => {
  const tax = await household('va');
  // 100,000 - 19,360 = 80,640: 720 + 63,640 x 5.75% = 4,379.30.
  near(tax([40, 40], { wageA: 100000 }), 4379.3, 'one income');
  near(tax([40, 40], { wageA: 60000, wageB: 40000 }), 4120.3, 'both over 17,000: 259 off');
  near(tax([40, 40], {}, 100000), 4120.3, 'gains count half each');
  // 90,640 taxable. The smaller income less 930 is 9,070: 120 + 4,070 x 5% = 323.50; the rest, 81,570: 4,432.775.
  near(tax([40, 40], { wageA: 100000, wageB: 10000 }), 4756.275, 'a small second income');
  near(tax([40, 40], { wageA: 10000, wageB: 100000 }), 4756.275, 'the other way round');
  near(tax([40, 40], { wageA: 100000, wageB: 930 }), tax([40, 40], { wageA: 100930 }), 'a second income of one exemption');
  // Never more than the joint tax: 20,000 + 10,000 is 10,640 taxable: 402 together, 60 + 60 + 320 x 5% = 136 on each 5,320.
  near(tax([40, 40], { wageA: 20000, wageB: 10000 }), 272, 'low incomes');
});

it('Virginia: 800 more at 65, and each spouse’s half of the age deduction', async () => {
  const tax = await household('va');
  // 40,000 - 8,750 - 930 - 12,000 - 800 = 17,520.
  near(tax([70], { wageA: 40000 }), 749.9, 'single');
  // At 100,000 the 12,000 is gone and the 800 is not: 89,520: 720 + 72,520 x 5.75%.
  near(tax([70], { wageA: 100000 }), 4889.9, 'the 800 is not income-tested');
  // 90,000: age deduction 24,000 - 15,000 = 9,000, 4,500 each; 60,040 taxable. B: 10,000 - 930 - 800 - 4,500 = 3,770: 83.10;
  // the rest, 56,270: 720 + 39,270 x 5.75% = 2,978.025.
  near(tax([70, 70], { pensionA: 80000, pensionB: 10000 }), 3061.125, 'both 70');
  // One of them 70: 12,000 - 15,000 is none; 90,000 - 17,500 - 1,860 - 800 = 69,840. B, 60: 10,000 - 930 = 9,070: 323.50; 60,770: 3,236.775.
  near(tax([70, 60], { pensionA: 80000, pensionB: 10000 }), 3560.275, 'one 70');
});
