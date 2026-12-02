import { describe, expect, it } from 'vitest';
import { dueDateIn, nextPayday, ordinal, paycheckPlan, paydaysIn, withPaycheckIncome } from './schedule';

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

const base = {
  color: '#000000',
  planned_cents: 0,
  actual_cents: 0,
  due_day: null,
  pay_date: null,
  paycheck_cents: null,
};
const salary = { ...base, category_id: 'pay', name: 'Salary', kind: 'income' as const, pay_date: '2026-12-04' };
const bill = (name: string, due_day: number, planned_cents: number, actual_cents = 0) => ({
  ...base,
  category_id: name,
  name,
  kind: 'expense' as const,
  due_day,
  planned_cents,
  actual_cents,
});

describe('withPaycheckIncome', () => {
  it('expects paycheck x paydays when no plan is typed in', () => {
    const lines = [{ ...salary, paycheck_cents: 260000 }];
    expect(withPaycheckIncome(lines, '2026-12')[0]).toMatchObject({ planned_cents: 520000, planned_from_paychecks: true });
    expect(withPaycheckIncome(lines, '2027-01')[0].planned_cents).toBe(780000);
  });
  it('keeps a typed-in plan', () => {
    const lines = [{ ...salary, paycheck_cents: 260000, planned_cents: 500000 }];
    expect(withPaycheckIncome(lines, '2026-12')[0].planned_cents).toBe(500000);
  });
  it('expects nothing from income left off the plan', () => {
    const lines = [{ ...salary, paycheck_cents: 260000, in_plan: false }];
    expect(withPaycheckIncome(lines, '2026-12')[0].planned_cents).toBe(0);
  });
});

describe('paycheckPlan', () => {
  it('is undefined without paydays', () => {
    expect(paycheckPlan('2026-12', [bill('Rent', 1, 100)])).toBeUndefined();
  });

  it('puts each bill in the pay period it falls due in and runs a balance', () => {
    const plan = paycheckPlan('2026-12', [
      { ...salary, planned_cents: 520000, actual_cents: 260000 },
      bill('Mortgage', 10, 300000, 300000),
      bill('HOA', 15, 10000),
      bill('Tuition', 20, 250000),
      { ...base, category_id: 'food', name: 'Groceries', kind: 'expense', planned_cents: 62000 },
    ])!;
    // Dec 1-3 had nothing due, so it joins the first paycheck's period
    expect(plan.periods.map((p) => [p.start, p.end, p.days])).toEqual([
      ['2026-12-01', '2026-12-17', 17],
      ['2026-12-18', '2026-12-31', 14],
    ]);
    const [a, b] = plan.periods;
    expect(a.income).toMatchObject([{ date: '2026-12-04', amount_cents: 260000, received: true }]);
    expect(a.bills.map((x) => [x.name, x.date, x.paid])).toEqual([
      ['Mortgage', '2026-12-10', true],
      ['HOA', '2026-12-15', false],
    ]);
    expect(b.bills.map((x) => x.name)).toEqual(['Tuition']);
    expect(b.income[0].received).toBe(false);
    // Groceries split 17:14 by days
    expect(a.everyday_cents + b.everyday_cents).toBe(62000);
    expect(a.everyday_cents).toBe(34000);
    expect(a.closing_cents).toBe(260000 - 300000 - 10000 - 34000);
    expect(b.opening_cents).toBe(a.closing_cents);
    expect(b.closing_cents).toBe(520000 - 300000 - 10000 - 250000 - 62000);
  });

  it('pays bills before the first payday from the carry-over', () => {
    const plan = paycheckPlan('2026-12', [{ ...salary, planned_cents: 520000 }, bill('Rent', 1, 150000)], 200000)!;
    expect(plan.periods[0]).toMatchObject({
      start: '2026-12-01',
      end: '2026-12-03',
      beforeFirstPayday: true,
      opening_cents: 200000,
      closing_cents: 50000,
    });
  });
  it('follows cash with card billing: card payments on their due dates, card spending later', () => {
    const groceries = { ...base, category_id: 'food', name: 'Groceries', kind: 'expense' as const, planned_cents: 62000 };
    const plan = paycheckPlan(
      '2026-12',
      [{ ...salary, planned_cents: 520000 }, bill('Phone', 8, 9000, 9000), bill('Rent', 1, 150000), groceries],
      100000,
      {
        owed_at_start_cents: 80000,
        payments: [
          {
            card_id: 'amex',
            name: 'Amex',
            color: '#000000',
            opens: '2026-10-21',
            closes: '2026-11-20',
            due: '2026-12-14',
            amount_cents: 80000,
          },
        ],
        // The phone bill went on the Amex; so did some groceries
        on_cards: new Map([
          ['Phone', { cents: 9000, card: 'Amex' }],
          ['food', { cents: 30000, card: 'Amex' }],
        ]),
        cash: [
          { date: '2026-12-02', category_id: 'food', total_cents: 1500 },
          { date: '2026-12-20', category_id: 'Rent', total_cents: 150000 },
        ],
      },
    )!;
    expect(plan.cash).toBe(true);
    expect(plan.everyday).toEqual([]);
    const [first, second, third] = plan.periods;
    // What was owed on cards on the 1st is still in the bank
    expect(first).toMatchObject({ opening_cents: 180000, everyday_cents: 1500 });
    expect(first.closing_cents).toBe(180000 - 150000 - 1500);
    // The phone bill was charged to the card: it's paid with the card, later
    expect(second.bills).toMatchObject([{ name: 'Phone', card: 'Amex', cash_cents: 0 }]);
    expect(second.card_payments.map((s) => s.due)).toEqual(['2026-12-14']);
    expect(second.everyday_cents).toBe(0);
    expect(second.closing_cents).toBe(first.closing_cents + 260000 - 80000);
    // Rent's cash payment is its bill, not everyday spending
    expect(third.everyday_cents).toBe(0);
  });
});
