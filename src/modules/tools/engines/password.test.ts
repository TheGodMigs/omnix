import {
  CHARSETS,
  generatePassword,
  passwordEntropy,
  randomIndex,
  strengthLabel,
} from './password';

describe('randomIndex', () => {
  it('rejects values in the biased tail and retries', () => {
    // For max = 3, limit = floor(2^32 / 3) * 3 = 4294967295; 4294967295 is rejected.
    const values = [4294967295, 7];
    const random = (array: Uint32Array) => {
      array[0] = values.shift() ?? 0;
      return array;
    };
    expect(randomIndex(3, random)).toBe(1);
    expect(values).toHaveLength(0);
  });

  it('stays in range', () => {
    for (let i = 0; i < 500; i += 1) {
      const n = randomIndex(7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
    }
  });
});

describe('generatePassword', () => {
  it('has the requested length and one character from every chosen set', () => {
    for (let i = 0; i < 50; i += 1) {
      const password = generatePassword({
        length: 12,
        sets: ['lower', 'upper', 'digits', 'symbols'],
        avoidAmbiguous: false,
      });
      expect(password).toHaveLength(12);
      for (const set of Object.values(CHARSETS))
        expect([...password].some((c) => set.includes(c))).toBe(true);
    }
  });

  it('can avoid look-alike characters', () => {
    const password = generatePassword({
      length: 128,
      sets: ['lower', 'upper', 'digits'],
      avoidAmbiguous: true,
    });
    expect(password).not.toMatch(/[lI1O0o]/);
  });

  it('validates options', () => {
    expect(() => generatePassword({ length: 4, sets: ['lower'], avoidAmbiguous: false })).toThrow();
    expect(() => generatePassword({ length: 12, sets: [], avoidAmbiguous: false })).toThrow();
  });

  it('reports entropy from the generator settings', () => {
    expect(passwordEntropy({ length: 10, sets: ['digits'], avoidAmbiguous: false })).toBeCloseTo(
      33.22,
      1,
    );
    expect(strengthLabel(33)).toBe('Weak');
    expect(strengthLabel(130)).toBe('Very strong');
  });
});
