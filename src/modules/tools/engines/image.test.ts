import { fitWithin } from './image';

describe('fitWithin', () => {
  it('keeps proportions and never enlarges', () => {
    expect(fitWithin(4000, 3000, 1000, null)).toEqual({ width: 1000, height: 750 });
    expect(fitWithin(4000, 3000, 1000, 500)).toEqual({ width: 667, height: 500 });
    expect(fitWithin(800, 600, 2000, 2000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(800, 600, null, null)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(10000, 1, 100, null)).toEqual({ width: 100, height: 1 });
  });
});
