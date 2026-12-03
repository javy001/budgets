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

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const MAX_CENTS = 2_147_483_647; // the database's integer column

// For an input's value: always two decimal places. 123456 -> "1,234.56", 0 -> "0.00"
export const centsToInput = (cents: number) =>
  `${groupThousands(String(Math.floor(cents / 100)))}.${String(cents % 100).padStart(2, '0')}`;

// Tidies an amount as it's typed, cash-register style: the decimal point is
// always there and digits fill in from the right, so "1" is 0.01, "1000" is
// 10.00. Anything that isn't a digit is dropped and commas go between
// thousands; with no digits left (or only zeros) the field is empty.
// `caret` is where the cursor was in `raw`; the result says where it goes now,
// keeping the same number of digits after it. Null means too large to accept.
export function formatAmountTyping(raw: string, caret = raw.length): { text: string; caret: number } | null {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  if (digits === '') return { text: '', caret: 0 };
  const cents = Number(digits);
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null;
  const text = centsToInput(cents);

  // The new caret: just before the same number of digits from the end
  const after = Math.min(raw.slice(caret).replace(/\D/g, '').length, digits.length);
  let pos = text.length;
  for (let seen = 0; pos > 0 && seen < after; ) {
    pos -= 1;
    if (text[pos] >= '0' && text[pos] <= '9') seen += 1;
  }
  return { text, caret: pos };
}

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
  return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
};

// Share of a plan used, as a whole percent (0 planned -> 0, or 100 if anything was spent)
export const percentUsed = (actual: number, planned: number) => {
  if (planned <= 0) return actual > 0 ? 100 : 0;
  return Math.round((actual / planned) * 100);
};
