// The example's values left in a plan (core/inputs/example-values.js), in both planners
import { expect, it } from 'vitest';
import { world } from '../helpers/world.js';

const all = () => true;
const labels = (left) => left.map((g) => g.label);

it('a new plan holds them all, in reading order', async () => {
  const w = await world();
  const { exampleLeft } = await w.load('shared/core/inputs/example-values.js');
  const s = await w.setState({});
  const l = labels(exampleLeft(s, all));
  expect(l.slice(0, 4)).toStrictEqual(['ages', 'pay', 'spending', 'savings']);
  expect(l.includes('state') !== l.includes('province')).toBe(true);
  expect(l.includes('home costs')).toBe(true);
});

it('a changed value, a confirmed one and one the plan does not read leave; an untouched $0 property tax stays', async () => {
  const w = await world();
  const { exampleLeft, isExampleValue } = await w.load('shared/core/inputs/example-values.js');
  await w.setState({ incomeA: 91000, homeValue: 300000, mortgage: 0, maintenance: 1000, dismissedEstimates: ['incomeB', 'spending'] });
  const { state } = await w.load('shared/core/store.js');
  const left = exampleLeft(state, (id) => id !== 'rent');
  expect(labels(left).includes('pay')).toBe(false);
  expect(labels(left).includes('spending')).toBe(false);
  expect(labels(left).includes('rent')).toBe(false);
  expect(left.find((g) => g.label === 'home costs').ids).toStrictEqual(['propertyTax', 'homeInsurance']);
  expect(isExampleValue(state, 'pensionYearlyA')).toBe(false);
});
