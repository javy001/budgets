import { addDays, differenceInCalendarDays, endOfMonth, format, getDaysInMonth, parse } from 'date-fns';
import type { Month } from './month';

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

export interface ScheduleItem {
  date: string;
  category_id: string;
  name: string;
  color: string;
  kind: 'bill' | 'payday';
  // Bills: the month's plan. Paydays: the plan split across the month's paychecks.
  amount_cents: number;
  // Bills: paid once the month's spending reaches the plan (or anything, with no plan).
  // Paydays: received once the month's income covers this and earlier paychecks.
  done: boolean;
}

interface ScheduledLine {
  category_id: string;
  name: string;
  color: string;
  kind: 'income' | 'expense';
  planned_cents: number;
  actual_cents: number;
  due_day?: number | null;
  pay_date?: string | null;
}

// This month's bills and paydays, in date order
export function scheduleFor(month: Month, lines: ScheduledLine[]): ScheduleItem[] {
  const items: ScheduleItem[] = [];
  for (const l of lines) {
    const base = { category_id: l.category_id, name: l.name, color: l.color };
    if (l.kind === 'expense' && l.due_day) {
      items.push({
        ...base,
        kind: 'bill',
        date: dueDateIn(month, l.due_day),
        amount_cents: l.planned_cents,
        done: l.planned_cents > 0 ? l.actual_cents >= l.planned_cents : l.actual_cents > 0,
      });
    }
    if (l.kind === 'income' && l.pay_date) {
      const days = paydaysIn(month, l.pay_date);
      const each = days.length > 0 ? Math.round(l.planned_cents / days.length) : 0;
      days.forEach((date, i) =>
        items.push({
          ...base,
          kind: 'payday',
          date,
          amount_cents: each,
          done: each > 0 && l.actual_cents >= each * (i + 1),
        }),
      );
    }
  }
  return items.toSorted((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
