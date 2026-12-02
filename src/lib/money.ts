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

// For an input's value: 123456 -> "1,234.56", 120000 -> "1,200", 0 -> "0"
export const centsToInput = (cents: number) =>
  formatAmountTyping(cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)).text;

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Tidies an amount as it's typed: keeps digits and one decimal point (two
// places at most), drops leading zeros, and puts commas between thousands.
// `caret` is where the cursor was in `raw`; the result says where it goes now,
// so it stays after the same digit as commas come and go.
export function formatAmountTyping(raw: string, caret = raw.length) {
  let whole = '';
  let fraction: string | null = null;
  let kept = 0; // digits and the point kept from before the caret
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    let keep = false;
    if (ch >= '0' && ch <= '9') {
      if (fraction === null) {
        whole += ch;
        keep = true;
      } else if (fraction.length < 2) {
        fraction += ch;
        keep = true;
      }
    } else if (ch === '.' && fraction === null) {
      fraction = '';
      keep = true;
    }
    if (keep && i < caret) kept += 1;
  }
  // Leading zeros go, but "0" stays in front of a point and on its own
  const trimmed = whole.replace(/^0+(?=\d)/, '');
  kept = Math.max(0, kept - (whole.length - trimmed.length));
  const text = groupThousands(trimmed) + (fraction === null ? '' : `.${fraction}`);

  // The new caret: just after the kept-th digit or point
  let pos = 0;
  for (let seen = 0; pos < text.length && seen < kept; pos++) {
    if (text[pos] !== ',') seen += 1;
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
  return Number.isSafeInteger(cents) && cents <= 2_147_483_647 ? cents : null;
};

// Share of a plan used, as a whole percent (0 planned -> 0, or 100 if anything was spent)
export const percentUsed = (actual: number, planned: number) => {
  if (planned <= 0) return actual > 0 ? 100 : 0;
  return Math.round((actual / planned) * 100);
};
