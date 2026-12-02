import { addDays, differenceInCalendarDays, endOfMonth, format, getDaysInMonth, parse } from 'date-fns';
import type { Month } from './month';
import type { CardCash, Statement } from './statements';
import type { MonthBill } from '../types';

// Bills are due on a day of the month; paydays repeat every two weeks.
// Dates are 'YYYY-MM-DD' strings, like everywhere else.

export const PAY_EVERY_DAYS = 14;

const toDate = (date: string) => parse(date, 'yyyy-MM-dd', new Date());
const toString = (date: Date) => format(date, 'yyyy-MM-dd');

// The date a bill is due in `month`. A due day past the month's end (the 31st in
// April) falls on its last day.
export function dueDateIn(month: Month, dueDay: number) {
  const first = parse(month, 'yyyy-MM', new Date());
  const day = Math.min(dueDay, getDaysInMonth(first));
  return `${month}-${String(day).padStart(2, '0')}`;
}

// Every payday in `month`, counting two weeks at a time from `payDate` in either direction
export function paydaysIn(month: Month, payDate: string) {
  const first = parse(month, 'yyyy-MM', new Date());
  const last = endOfMonth(first);
  const anchor = toDate(payDate);
  // Steps from the anchor to the first payday on or after the 1st (may be negative)
  const steps = Math.ceil(differenceInCalendarDays(first, anchor) / PAY_EVERY_DAYS);
  const days: string[] = [];
  for (let d = addDays(anchor, steps * PAY_EVERY_DAYS); d <= last; d = addDays(d, PAY_EVERY_DAYS)) {
    days.push(toString(d));
  }
  return days;
}

// The first payday on or after `from`
export function nextPayday(payDate: string, from: string) {
  const anchor = toDate(payDate);
  const steps = Math.ceil(differenceInCalendarDays(toDate(from), anchor) / PAY_EVERY_DAYS);
  return toString(addDays(anchor, steps * PAY_EVERY_DAYS));
}

// 1 -> '1st', 22 -> '22nd'
export function ordinal(n: number) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

interface ScheduledLine {
  category_id: string;
  name: string;
  color: string;
  kind: 'income' | 'expense';
  planned_cents: number;
  actual_cents: number;
  pay_date: string | null;
  paycheck_cents: number | null;
  bills: MonthBill[];
  planned_from_paychecks?: boolean;
  planned_from_bills?: boolean;
  in_plan?: boolean;
}

// Income paid every two weeks with a paycheck amount, and no plan typed in for
// the month, is expected to bring in paycheck x the month's paydays. Income
// left off the month's plan expects nothing.
export function withPaycheckIncome<T extends ScheduledLine>(lines: T[], month: Month): T[] {
  return lines.map((l) =>
    l.kind === 'income' && l.in_plan !== false && l.pay_date && l.paycheck_cents && l.planned_cents === 0
      ? {
          ...l,
          planned_cents: l.paycheck_cents * paydaysIn(month, l.pay_date).length,
          planned_from_paychecks: true,
        }
      : l,
  );
}

// A spending category on the plan with no amount typed in is expected to need
// what its active bills cost. Bills whose amount varies add nothing.
export function withBillPlans<T extends ScheduledLine>(lines: T[]): T[] {
  return lines.map((l) => {
    if (l.kind !== 'expense' || l.in_plan === false || l.planned_cents !== 0) return l;
    const total = l.bills.reduce((a, b) => a + (b.archived ? 0 : (b.amount_cents ?? 0)), 0);
    return total > 0 ? { ...l, planned_cents: total, planned_from_bills: true } : l;
  });
}

// What a bill takes in a month: its usual amount, or what was paid if that's
// more (or if the amount varies)
export const billAmount = (b: MonthBill) => Math.max(b.amount_cents ?? 0, b.paid_cents);

// Paid once the month's payments reach its amount; with no amount, once anything was paid
export const billPaid = (b: MonthBill) =>
  b.amount_cents ? b.paid_cents >= b.amount_cents : b.paid_cents > 0;

// `total` split into whole-cent pieces in proportion to `weights`, adding back up exactly
function split(total: number, weights: number[]) {
  const sum = weights.reduce((a, w) => a + w, 0);
  if (sum === 0) return weights.map(() => 0);
  let given = 0;
  return weights.map((w, i) => {
    if (i === weights.length - 1) return total - given;
    const part = Math.round((total * w) / sum);
    given += part;
    return part;
  });
}

export interface PeriodIncome {
  category_id: string;
  name: string;
  color: string;
  date: string;
  amount_cents: number;
  received: boolean;
}

export interface PeriodBill {
  bill_id: string;
  category_id: string;
  name: string;
  color: string;
  date: string;
  amount_cents: number;
  paid: boolean;
  // Charged to a billed card this month: that part is paid with the card, later
  card?: string;
  cash_cents: number; // what leaves the bank on the due date
}

// The stretch from one payday to the day before the next
export interface PayPeriod {
  start: string;
  end: string;
  days: number;
  // Before the month's first payday, bills are paid from what was carried in
  beforeFirstPayday: boolean;
  opening_cents: number; // left from earlier (the carry-over, for the first period)
  income: PeriodIncome[];
  bills: PeriodBill[];
  card_payments: Statement[]; // card statements due in the period
  // Spending that isn't a bill: this period's share of the plan, or with card
  // billing set up, what was spent in cash on these days
  everyday_cents: number;
  closing_cents: number; // opening + income - bills - card payments - everyday; negative is short
}

export interface PaycheckPlan {
  periods: PayPeriod[];
  // Planned spending beyond each category's bills, spread over the month by
  // days. Empty in cash mode, where spending counts on the day it happened.
  everyday: { name: string; planned_cents: number }[];
  // Card billing is set up: card spending leaves the bank with the card payment
  cash: boolean;
}

// The month cut at each payday. Each bill lands in the period its due date
// falls in; everyday spending is shared out by the days in each period; whatever a
// period doesn't use carries into the next. Undefined with no paydays.
//
// With card billing (`cards`), it follows cash instead: card statements are
// paid on their due dates, what was owed on cards at the start is part of the
// opening balance, spending on billed cards waits for its card payment, and
// cash spending comes out on the day it happened.
export function paycheckPlan(
  month: Month,
  lines: ScheduledLine[],
  carryover = 0,
  cards?: CardCash,
): PaycheckPlan | undefined {
  const scheduled = lines.filter((l) => l.kind === 'income' && l.in_plan !== false && l.pay_date);
  const paydays = scheduled.flatMap((l) => paydaysIn(month, l.pay_date!));
  if (paydays.length === 0) return undefined;

  const first = `${month}-01`;
  const last = toString(endOfMonth(toDate(first)));
  const starts = [...new Set([first, ...paydays])].toSorted();
  const periods: PayPeriod[] = starts.map((start, i) => {
    const end = i + 1 < starts.length ? toString(addDays(toDate(starts[i + 1]), -1)) : last;
    return {
      start,
      end,
      days: differenceInCalendarDays(toDate(end), toDate(start)) + 1,
      beforeFirstPayday: !paydays.includes(start),
      opening_cents: 0,
      income: [],
      bills: [],
      card_payments: [],
      everyday_cents: 0,
      closing_cents: 0,
    };
  });
  const periodOf = (date: string) => periods.findLast((p) => p.start <= date)!;

  for (const l of lines) {
    const base = { category_id: l.category_id, name: l.name, color: l.color };
    if (l.kind === 'income') {
      // Paychecks: the month's expected income split across its paydays.
      // Income without a schedule counts from the 1st.
      const days = l.pay_date ? paydaysIn(month, l.pay_date) : [first];
      const amounts = split(l.planned_cents, days.map(() => 1));
      let receivedSoFar = l.actual_cents;
      days.forEach((date, i) => {
        if (amounts[i] <= 0) return;
        const received = receivedSoFar >= amounts[i];
        receivedSoFar -= amounts[i];
        periodOf(date).income.push({ ...base, date, amount_cents: amounts[i], received });
      });
    } else {
      for (const b of l.bills) {
        const date = dueDateIn(month, b.due_day);
        const amount = billAmount(b);
        const onCard = cards?.bills_on_cards.get(b.id);
        periodOf(date).bills.push({
          ...base,
          bill_id: b.id,
          name: b.name,
          date,
          amount_cents: amount,
          paid: billPaid(b),
          card: onCard?.card,
          cash_cents: Math.max(0, amount - (onCard?.cents ?? 0)),
        });
      }
    }
  }
  for (const s of cards?.payments ?? []) periodOf(s.due).card_payments.push(s);

  const opening = carryover + (cards?.owed_at_start_cents ?? 0);
  // Days before the first payday with nothing due and nothing carried in join
  // the first pay period instead of standing alone
  const [head] = periods;
  if (
    head.beforeFirstPayday &&
    head.bills.length === 0 &&
    head.income.length === 0 &&
    head.card_payments.length === 0 &&
    opening === 0
  ) {
    const [empty, next] = periods.splice(0, 2);
    periods.unshift({ ...next, start: empty.start, days: empty.days + next.days });
  }

  let everyday: PaycheckPlan['everyday'] = [];
  if (cards) {
    // Cash spending that paid no bill, on the day it happened
    for (const c of cards.cash) {
      if (!c.bill_id) periodOf(c.date).everyday_cents += c.total_cents;
    }
  } else {
    // What each category plans beyond its bills
    everyday = lines
      .filter((l) => l.kind === 'expense')
      .map((l) => ({
        name: l.name,
        planned_cents: l.planned_cents - l.bills.reduce((a, b) => a + billAmount(b), 0),
      }))
      .filter((e) => e.planned_cents > 0);
    const shares = split(
      everyday.reduce((a, e) => a + e.planned_cents, 0),
      periods.map((p) => p.days),
    );
    periods.forEach((p, i) => (p.everyday_cents = shares[i]));
  }

  let balance = opening;
  for (const p of periods) {
    p.bills.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
    p.income.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
    p.opening_cents = balance;
    balance +=
      p.income.reduce((a, x) => a + x.amount_cents, 0) -
      p.bills.reduce((a, b) => a + b.cash_cents, 0) -
      p.card_payments.reduce((a, s) => a + s.amount_cents, 0) -
      p.everyday_cents;
    p.closing_cents = balance;
  }
  return { periods, everyday, cash: !!cards };
}
