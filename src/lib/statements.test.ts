import { describe, expect, it } from 'vitest';
import {
  cardCash,
  cardStatus,
  closingFor,
  dueAfter,
  owedOn,
  paidOn,
  statementsDueIn,
} from './statements';

// Closes on the 20th, due on the 14th of the next month
const amex = {
  id: 'amex',
  name: 'Amex',
  color: '#000000',
  statement_day: 20,
  payment_day: 14,
};
// Closes on the 31st (the last day), due on the 25th
const visa = {
  id: 'visa',
  name: 'Visa',
  color: '#000000',
  statement_day: 31,
  payment_day: 25,
};
// Closes on the 1st, due on the 26th of the same month
const early = {
  id: 'early',
  name: 'Early',
  color: '#000000',
  statement_day: 1,
  payment_day: 26,
};

const charge = (
  card_id: string | null,
  date: string,
  total_cents: number,
  category_id = 'groceries',
  bill_id: string | null = null,
) => ({
  card_id,
  category_id,
  bill_id,
  date,
  total_cents,
});

describe('statement dates', () => {
  it('puts a charge on the statement that closes next, the closing day included', () => {
    expect(closingFor(amex, '2026-12-01')).toBe('2026-12-20');
    expect(closingFor(amex, '2026-12-20')).toBe('2026-12-20');
    expect(closingFor(amex, '2026-12-21')).toBe('2027-01-20');
  });
  it('pays a statement on the first payment day after it closes', () => {
    expect(dueAfter(amex, '2026-12-20')).toBe('2027-01-14');
    expect(dueAfter(early, '2026-12-01')).toBe('2026-12-26');
    expect(paidOn(amex, '2026-12-01')).toBe('2027-01-14');
    expect(paidOn(amex, '2026-12-21')).toBe('2027-02-14');
  });
  it('closes on the last day of shorter months', () => {
    expect(closingFor(visa, '2027-02-10')).toBe('2027-02-28');
    expect(dueAfter(visa, '2027-02-28')).toBe('2027-03-25');
  });
});

describe('statementsDueIn', () => {
  const activity = [
    charge('amex', '2026-11-20', 100), // November statement, due Dec 14
    charge('amex', '2026-11-21', 1000), // December statement, due Jan 14
    charge('amex', '2026-12-20', 2000),
    charge('amex', '2026-12-21', 4000), // January statement, due Feb 14
  ];
  it('sums the charges of the statement due that month', () => {
    expect(statementsDueIn(amex, activity, '2027-01')).toEqual([
      expect.objectContaining({
        opens: '2026-11-21',
        closes: '2026-12-20',
        due: '2027-01-14',
        amount_cents: 3000,
      }),
    ]);
  });
  it('finds a statement that closes and comes due in the same month', () => {
    const due = statementsDueIn(early, [charge('early', '2026-11-15', 500)], '2026-12');
    expect(due).toEqual([
      expect.objectContaining({
        closes: '2026-12-01',
        due: '2026-12-26',
        amount_cents: 500,
      }),
    ]);
  });
});

describe('owedOn', () => {
  it('counts charges made before the day and paid on it or later', () => {
    const activity = [
      charge('amex', '2026-11-10', 100), // paid Dec 14
      charge('amex', '2026-12-01', 200), // paid Jan 14
      charge(null, '2026-12-02', 400), // cash
    ];
    expect(owedOn([amex], activity, '2026-12-01')).toBe(100);
    expect(owedOn([amex], activity, '2026-12-15')).toBe(200);
    expect(owedOn([amex], activity, '2027-01-14')).toBe(200);
    expect(owedOn([amex], activity, '2027-01-15')).toBe(0);
  });
});

describe('cardCash', () => {
  it('is undefined until a card has billing days', () => {
    expect(
      cardCash([{ ...amex, statement_day: null, payment_day: null }], [], '2026-12'),
    ).toBeUndefined();
  });
  it('splits the month into card spending, cash spending and card payments', () => {
    const plain = { ...visa, id: 'plain', statement_day: null, payment_day: null };
    const activity = [
      charge('amex', '2026-11-15', 700), // paid Dec 14
      charge('amex', '2026-12-03', 300),
      charge('amex', '2026-12-05', 200, 'housing', 'rent'),
      charge('plain', '2026-12-04', 50),
      charge(null, '2026-12-06', 25),
    ];
    const cash = cardCash([amex, plain], activity, '2026-12')!;
    expect(cash.owed_at_start_cents).toBe(700);
    expect(cash.payments).toEqual([
      expect.objectContaining({ due: '2026-12-14', amount_cents: 700 }),
    ]);
    // Only bill payments are tracked per bill; other card spending waits for the statement
    expect([...cash.bills_on_cards]).toEqual([['rent', { cents: 200, card: 'Amex' }]]);
    expect(cash.cash.map((c) => c.total_cents)).toEqual([50, 25]);
  });
});

describe('cardStatus', () => {
  const activity = [
    charge('amex', '2026-11-25', 1000),
    charge('amex', '2026-12-22', 300),
  ];
  it('shows the closed statement until its due date, plus what was charged since', () => {
    const s = cardStatus(amex, activity, '2026-12-28');
    expect(s.statement).toMatchObject({
      closes: '2026-12-20',
      due: '2027-01-14',
      amount_cents: 1000,
    });
    expect(s.open).toMatchObject({ closes: '2027-01-20', amount_cents: 300 });
    expect(s.owed_cents).toBe(1300);
  });
  it('drops the statement once it is paid', () => {
    const s = cardStatus(amex, activity, '2027-01-15');
    expect(s.statement).toBeUndefined();
    expect(s.owed_cents).toBe(300);
  });
});
