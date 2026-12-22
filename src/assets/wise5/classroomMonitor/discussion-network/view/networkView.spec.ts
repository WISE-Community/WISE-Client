import { pairWeights } from './networkView';

describe('pairWeights', () => {
  it('draws one line per pair that replied either way, with its replies both ways', () => {
    expect(
      pairWeights([
        { source: 1, target: 2, weight: 2 },
        { source: 3, target: 1, weight: 0.5 },
        { source: 2, target: 1, weight: 1 }
      ])
    ).toEqual([
      [1, 2, 3],
      [3, 1, 0.5]
    ]);
  });
});
