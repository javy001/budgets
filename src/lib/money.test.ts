import { describe, expect, it } from 'vitest';
import { centsToInput, formatAmountTyping, formatCents, parseDollarsToCents, percentUsed } from './money';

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

describe('formatAmountTyping', () => {
  it.each([
    ['1', '0.01'],
    ['10', '0.10'],
    ['1000', '10.00'],
    ['123456', '1,234.56'],
    ['1,234.567', '12,345.67'],
    ['$12.5x', '1.25'],
    ['0.05', '0.05'],
    ['007', '0.07'],
    ['0', ''],
    ['0.0', ''],
    ['', ''],
  ])('%s -> %s', (raw, text) => expect(formatAmountTyping(raw)?.text).toBe(text));

  it('rejects amounts too large to store', () => {
    expect(formatAmountTyping('2147483647')?.text).toBe('21,474,836.47');
    expect(formatAmountTyping('2147483648')).toBeNull();
    expect(formatAmountTyping('99999999999999999999')).toBeNull();
  });

  it('keeps the same digits after the cursor', () => {
    // Typing a 5th digit at the end: "123.45|6" -> "1,234.56|"
    expect(formatAmountTyping('123.456', 7)).toEqual({ text: '1,234.56', caret: 8 });
    // Backspace at the end: "12.3|" -> "1.23|"
    expect(formatAmountTyping('12.3', 4)).toEqual({ text: '1.23', caret: 4 });
    // Typing 9 in the middle: "1,2|9|34.56" -> "12,9|34.56"
    expect(formatAmountTyping('1,2934.56', 4)).toEqual({ text: '12,934.56', caret: 4 });
  });
});

describe('centsToInput', () => {
  it('always shows two decimals, with commas', () => {
    expect(centsToInput(725983)).toBe('7,259.83');
    expect(centsToInput(120000)).toBe('1,200.00');
    expect(centsToInput(50)).toBe('0.50');
    expect(centsToInput(0)).toBe('0.00');
  });

  it('round-trips through the parser and the typing formatter', () => {
    for (const cents of [5, 50, 1200, 1234, 123450]) {
      expect(parseDollarsToCents(centsToInput(cents))).toBe(cents);
      expect(formatAmountTyping(centsToInput(cents))?.text).toBe(centsToInput(cents));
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
