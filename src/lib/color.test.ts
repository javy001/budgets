import { describe, expect, it } from 'vitest';
import { hexToHsv, hsvToHex } from './color';

describe('hex <-> hsv', () => {
  it('round-trips colors', () => {
    for (const hex of ['#2563eb', '#db2777', '#16a34a', '#71717a', '#000000', '#ffffff', '#ff0000']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });
  it('puts primaries at the right hues', () => {
    expect(hexToHsv('#ff0000').h).toBe(0);
    expect(hexToHsv('#00ff00').h).toBe(120);
    expect(hexToHsv('#0000ff').h).toBe(240);
  });
});
