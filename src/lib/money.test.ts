import { describe, expect, it } from 'vitest';
import { centsToInput, formatCents, parseDollarsToCents, percentUsed } from './money';

describe('parseDollarsToCents', () => {
  it.each([
    ['12', 1200],
    ['12.3', 1230],
    ['12.34', 1234],
    ['0.29', 29],
    ['.5', 50],
    ['$1,234.50', 123450],
    [' 7 ', 700],
    ['0', 0],
  ])('%s -> %i', (input, cents) => expect(parseDollarsToCents(input)).toBe(cents));

  it.each(['', '.', 'abc', '12.345', '-5', '1.2.3', '99999999999'])('rejects %j', (input) =>
    expect(parseDollarsToCents(input)).toBeNull(),
  );
});

describe('formatCents', () => {
  it('formats dollars and cents', () => {
    expect(formatCents(123456)).toBe('$1,234.56');
    expect(formatCents(-500)).toBe('−$5.00');
    expect(formatCents(123456, { whole: true })).toBe('$1,235');
  });
  it('sums exactly where floats would not', () => {
    expect(formatCents([10, 20].reduce((a, b) => a + b, 0))).toBe('$0.30');
  });
});

describe('centsToInput', () => {
  it('round-trips through the parser', () => {
    for (const cents of [0, 5, 50, 1200, 1234, 123450]) {
      expect(parseDollarsToCents(centsToInput(cents))).toBe(cents);
    }
  });
});

describe('percentUsed', () => {
  it('handles empty plans', () => {
    expect(percentUsed(0, 0)).toBe(0);
    expect(percentUsed(500, 0)).toBe(100);
    expect(percentUsed(34000, 25000)).toBe(136);
  });
});
