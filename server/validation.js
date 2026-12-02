// Request checks shared by the routes. src/validation.ts has the client-side
// copies of isMonth and isDate; keep them in sync.

export const isMonth = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

export const isDate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

const MAX_CENTS = 2_147_483_647; // Postgres integer

// Positive amounts; planned amounts may be zero
export const isCents = (v, { allowZero = false } = {}) =>
  Number.isInteger(v) && v <= MAX_CENTS && (allowZero ? v >= 0 : v > 0);

// A transaction's amount: anything but zero. Negative is a refund or reversal.
export const isSignedCents = (v) => Number.isInteger(v) && v !== 0 && Math.abs(v) <= MAX_CENTS;

export const isUuid = (v) =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export const isColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

export const isKind = (v) => v === 'income' || v === 'expense';

// A bill's day of the month; null clears it
export const isDueDay = (v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 31);

// Optional free text: absent, null, or a string up to max characters
export const isOptionalText = (v, max = 200) =>
  v === undefined || v === null || (typeof v === 'string' && v.length <= max);

// Trimmed text, with empty strings stored as NULL
export const cleanText = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// 'YYYY-MM' -> 'YYYY-MM-01', the DATE every month is keyed by
export const monthStart = (month) => `${month}-01`;

// Postgres error codes the routes turn into 4xx answers
export const PG_UNIQUE = '23505';
export const PG_FOREIGN_KEY = '23503';
export const PG_CHECK = '23514';
