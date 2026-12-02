import { addMonths, format, parse } from 'date-fns';

// Months are 'YYYY-MM' strings everywhere (URL, API, query keys)
export type Month = string;

const toDate = (month: Month) => parse(month, 'yyyy-MM', new Date());

export const currentMonth = (): Month => format(new Date(), 'yyyy-MM');
export const shiftMonth = (month: Month, by: number): Month =>
  format(addMonths(toDate(month), by), 'yyyy-MM');
export const monthLabel = (month: Month) => format(toDate(month), 'MMMM yyyy');
export const shortMonthLabel = (month: Month) => format(toDate(month), 'MMM');

// 'YYYY-MM-DD' for today, in the device's time zone
export const today = () => format(new Date(), 'yyyy-MM-dd');

// The default date for a new transaction in `month`: today if it's this month,
// otherwise the 1st, so it lands in the month being looked at
export const defaultDateFor = (month: Month) =>
  month === currentMonth() ? today() : `${month}-01`;

export const dayLabel = (date: string) =>
  format(parse(date, 'yyyy-MM-dd', new Date()), 'EEE, MMM d');
export const shortDayLabel = (date: string) =>
  format(parse(date, 'yyyy-MM-dd', new Date()), 'MMM d');
