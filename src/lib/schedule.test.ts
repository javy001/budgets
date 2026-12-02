import { describe, expect, it } from 'vitest';
import { dueDateIn, nextPayday, ordinal, paydaysIn, scheduleFor } from './schedule';

describe('dueDateIn', () => {
  it('uses the due day', () => expect(dueDateIn('2026-12', 15)).toBe('2026-12-15'));
  it('falls back to the last day of short months', () => {
    expect(dueDateIn('2027-02', 31)).toBe('2027-02-28');
    expect(dueDateIn('2026-04', 31)).toBe('2026-04-30');
  });
});

describe('paydaysIn', () => {
  it('counts forward from the pay date', () => {
    expect(paydaysIn('2026-12', '2026-12-04')).toEqual(['2026-12-04', '2026-12-18']);
    expect(paydaysIn('2027-01', '2026-12-04')).toEqual(['2027-01-01', '2027-01-15', '2027-01-29']);
  });
  it('counts back before the pay date', () => {
    expect(paydaysIn('2026-11', '2026-12-04')).toEqual(['2026-11-06', '2026-11-20']);
  });
  it('crosses daylight saving without drifting', () => {
    expect(paydaysIn('2027-03', '2026-12-04')).toEqual(['2027-03-12', '2027-03-26']);
  });
});

describe('nextPayday', () => {
  it('finds the next one on or after a date', () => {
    expect(nextPayday('2026-12-04', '2026-12-01')).toBe('2026-12-04');
    expect(nextPayday('2026-12-04', '2026-12-04')).toBe('2026-12-04');
    expect(nextPayday('2026-12-04', '2026-12-05')).toBe('2026-12-18');
    expect(nextPayday('2026-12-04', '2026-11-10')).toBe('2026-11-20');
  });
});

describe('ordinal', () => {
  it('adds suffixes', () =>
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 31].map(ordinal)).toEqual(
      ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '31st'],
    ));
});

describe('scheduleFor', () => {
  const base = { color: '#000000', planned_cents: 0, actual_cents: 0 };
  it('lists bills and paydays in date order with their status', () => {
    const items = scheduleFor('2026-12', [
      { ...base, category_id: 'rent', name: 'Rent', kind: 'expense', due_day: 1, planned_cents: 185000, actual_cents: 185000 },
      { ...base, category_id: 'power', name: 'Utilities', kind: 'expense', due_day: 20, planned_cents: 8000 },
      { ...base, category_id: 'pay', name: 'Salary', kind: 'income', pay_date: '2026-12-04', planned_cents: 520000, actual_cents: 260000 },
      { ...base, category_id: 'fun', name: 'Fun', kind: 'expense' },
    ]);
    expect(items.map((i) => [i.date, i.name, i.amount_cents, i.done])).toEqual([
      ['2026-12-01', 'Rent', 185000, true],
      ['2026-12-04', 'Salary', 260000, true],
      ['2026-12-18', 'Salary', 260000, false],
      ['2026-12-20', 'Utilities', 8000, false],
    ]);
  });
});
