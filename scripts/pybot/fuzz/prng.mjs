// A seeded random stream for the differential fuzzer (S2-7). The same seed and index give the same numbers on every
// machine, so a reported failure can be regenerated from its seed and index alone.

const advance = (state) => {
  const next = (state.value + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  state.value = next;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A stream of numbers for one program. `int` is inclusive; `weighted` takes [weight, value] pairs. */
export function streamFor(seed, index) {
  const state = { value: (Math.imul(seed, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0 };
  const draw = () => advance(state);
  return {
    int: (low, high) => low + Math.floor(draw() * (high - low + 1)),
    chance: (probability) => draw() < probability,
    pick: (items) => items[Math.floor(draw() * items.length)],
    weighted: (pairs) => {
      const total = pairs.reduce((sum, [weight]) => sum + weight, 0);
      let target = draw() * total;
      for (const [weight, value] of pairs) {
        if (target < weight) return value;
        target -= weight;
      }
      return pairs[pairs.length - 1][1];
    },
  };
}
