// All money is integer cents end to end; these are the only places it becomes text.

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const wholeDollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

// 123456 -> "$1,234.56"; negatives use a real minus sign: "−$5.00"
export const formatCents = (cents: number, { whole = false } = {}) => {
  const text = (whole ? wholeDollars : dollars).format(Math.abs(cents) / 100);
  return cents < 0 ? `−${text}` : text;
};

// For an input's value: 123456 -> "1234.56", 0 -> "0"
export const centsToInput = (cents: number) =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);

// What a person types -> cents, or null if it isn't an amount.
// Accepts "12", "12.3", "12.34", "1,234.50", "$12", ".5"; rejects more than 2 decimals.
// Parsed as text, not floats, so "0.29" is exactly 29.
export const parseDollarsToCents = (input: string): number | null => {
  const s = input.trim().replace(/^\$/, '').replace(/,/g, '');
  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!match || (match[1] === '' && !match[2])) return null;
  const whole = Number(match[1] || '0');
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  const cents = whole * 100 + fraction;
  return Number.isSafeInteger(cents) && cents <= 2_147_483_647 ? cents : null;
};

// Share of a plan used, as a whole percent (0 planned -> 0, or 100 if anything was spent)
export const percentUsed = (actual: number, planned: number) => {
  if (planned <= 0) return actual > 0 ? 100 : 0;
  return Math.round((actual / planned) * 100);
};
