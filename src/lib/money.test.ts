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
    ['1234', '1,234'],
    ['1234567.8', '1,234,567.8'],
    ['1,2,3,4', '1,234'],
    ['12.345', '12.34'],
    ['1.2.3', '1.23'],
    ['$1,000', '1,000'],
    ['007', '7'],
    ['0.5', '0.5'],
    ['.5', '.5'],
    ['0', '0'],
    ['', ''],
  ])('%s -> %s', (raw, text) => expect(formatAmountTyping(raw).text).toBe(text));

  it('keeps the cursor after the same digit', () => {
    // Typing a 4th digit at the end: "123|4" -> "1,234|"
    expect(formatAmountTyping('1234', 4)).toEqual({ text: '1,234', caret: 5 });
    // Typing 5 in the middle of "1,234": "1,2|534" -> "12,5|34"
    expect(formatAmountTyping('1,2534', 4)).toEqual({ text: '12,534', caret: 4 });
    // Deleting the 1 from "1,|234": ",234" -> "234" with the cursor at the start
    expect(formatAmountTyping(',234', 0)).toEqual({ text: '234', caret: 0 });
  });
});

describe('centsToInput', () => {
  it('puts in commas', () => {
    expect(centsToInput(725983)).toBe('7,259.83');
    expect(centsToInput(120000)).toBe('1,200');
    expect(centsToInput(50)).toBe('0.50');
  });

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
