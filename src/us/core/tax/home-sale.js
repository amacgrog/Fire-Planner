// The US tax on selling a home: the section 121 exclusion, whose return the gain is on, and the state that taxes it

import { federalLiabilityForState } from './federal-tax.js';
import { newStateSources, stateIncomeTax } from './state-tax.js';
import { stateCodeAt } from './resident-state.js';
import { NO_DEPENDENTS } from '../../../shared/core/inputs/lists.js';

  // IRC 121(b): set in the law, not indexed.
  const EXCLUSION = { one: 250000, joint: 500000 };
  // The states whose tax leaves out a home's sale: Washington always (its gains tax excludes real estate, WAC 458-20-301), Pennsylvania
  // when the home passes the two-year test (REV-625).
  const EXEMPT = { wa: 'always', pa: 'tested' };
  // One result, overwritten by the next call: the taxable gain of each partner (gainA/B, by owner), and by return (a survivor's or a single
  // person's is A) the part the year's state must not tax (skipA/B) and the tax of the home's own state (taxA/B).
  const HOME_SALE_OUT = { gainA: 0, gainB: 0, skipA: 0, skipB: 0, taxA: 0, taxB: 0 };
  // load-time: builds two scratch source objects with newStateSources of state-tax.js, which reads only constants
  const SOURCES_ONE = newStateSources(1),
    SOURCES_TWO = newStateSources(2);

  // The home state's own return, holding the gain alone. What it leaves out: the other income pushing the gain into higher brackets.
  // The Nebraska cap (the federal tax) is off, since the federal tax of the gain alone is not the return's.
  function gainOnlyTax(ctx, gain, filing, ages, year, codeYear) {
    if (!(gain > 0)) return 0;
    const s = ages.length > 1 ? SOURCES_TWO : SOURCES_ONE;
    s.gains = gain;
    for (let i = 0; i < ages.length; i++) s.ages[i] = ages[i];
    s.federalTax = federalLiabilityForState(ctx, filing, year, ages, 0, gain, 0, 0, NO_DEPENDENTS, 0, 0, 0, 1, 1);
    s.federalBeforeCredits = Infinity;
    return Math.max(0, stateIncomeTax(ctx, s, filing, year, codeYear));
  }
  // `move` is the year's sale (homeYearTop). `onePerson`: a single person or a survivor. `joint`: a joint return. `wasMarried`: a survivor
  // who was on a joint return before the death keeps the couple's exclusion for two years after it (121(b)(4)); a move is at the start of its
  // year, so the second year still counts, but only when the home passed the test before the death. A home bought in the plan and sold the year after fails the two-year test: no exclusion.
  export function homeSaleTax(ctx, move, { year, filing, onePerson, joint, wasMarried, yearsSinceDeath, survivorIsB, ageA, ageB }) {
    const out = HOME_SALE_OUT;
    out.gainA = out.gainB = out.skipA = out.skipB = out.taxA = out.taxB = 0;
    if (!(move.gain > 0)) return out;
    const tested = move.bought < 0 || year - move.bought >= 2,
      both = joint || !onePerson || (wasMarried && yearsSinceDeath <= 2 && (move.bought < 0 || year - yearsSinceDeath - move.bought >= 2)),
      taxable = Math.max(0, move.gain - (!tested ? 0 : both ? EXCLUSION.joint : EXCLUSION.one));
    move.taxable = taxable;
    if (taxable === 0) return out;
    if (onePerson) out[survivorIsB ? 'gainB' : 'gainA'] = taxable;
    else out.gainA = out.gainB = taxable / 2;
    // Today's home is in the starting state (a state move at today's age already counts in year 0), a later one in the state lived in the year
    // after its purchase: a household that lists its move to another state a year after the house move bought there.
    const codeYear = move.bought < 0 ? -Infinity : Math.min(Math.floor(move.bought) + 1, year - 1),
      code = stateCodeAt(ctx.inputs, codeYear),
      exempt = EXEMPT[code] === 'always' || (EXEMPT[code] === 'tested' && tested);
    if (!exempt && code === stateCodeAt(ctx.inputs, year)) return out;
    if (onePerson || joint) out.skipA = taxable;
    else out.skipA = out.skipB = taxable / 2;
    if (exempt) return out;
    if (onePerson) out.taxA = gainOnlyTax(ctx, taxable, filing, [survivorIsB ? ageB : ageA], year, codeYear);
    else if (joint) out.taxA = gainOnlyTax(ctx, taxable, filing, [ageA, ageB], year, codeYear);
    else {
      out.taxA = gainOnlyTax(ctx, taxable / 2, 'single', [ageA], year, codeYear);
      out.taxB = gainOnlyTax(ctx, taxable / 2, 'single', [ageB], year, codeYear);
    }
    return out;
  }
