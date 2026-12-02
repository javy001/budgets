import { shiftMonth, type Month } from './month';
import { dueDateIn } from './schedule';
import type { CardActivityRow } from '../types';

// Credit card statements. Spending counts in the month it happens; the cash
// leaves when the card is paid. Each card's statement closes on its statement
// day and is paid in full on the first payment day after that. Days past a
// month's end fall on its last day, like bills.

export interface CardBilling {
  id: string;
  name: string;
  color: string;
  statement_day: number | null;
  payment_day: number | null;
}
export type BilledCard = CardBilling & { statement_day: number; payment_day: number };

export const hasBilling = <T extends CardBilling>(c: T): c is T & BilledCard =>
  !!c.statement_day && !!c.payment_day;

const monthOf = (date: string): Month => date.slice(0, 7);

// The day the card's statement closes in `month`
export const closingIn = (card: BilledCard, month: Month) =>
  dueDateIn(month, card.statement_day);

// When a statement closing on `closes` is due: the first payment day after it
export function dueAfter(card: BilledCard, closes: string) {
  const sameMonth = dueDateIn(monthOf(closes), card.payment_day);
  return sameMonth > closes
    ? sameMonth
    : dueDateIn(shiftMonth(monthOf(closes), 1), card.payment_day);
}

// The closing day of the statement a charge on `date` lands on (the closing day itself included)
export function closingFor(card: BilledCard, date: string) {
  const thisMonth = closingIn(card, monthOf(date));
  return date <= thisMonth ? thisMonth : closingIn(card, shiftMonth(monthOf(date), 1));
}

// The day the cash for a charge on `date` leaves the bank
export const paidOn = (card: BilledCard, date: string) =>
  dueAfter(card, closingFor(card, date));

export interface Statement {
  card_id: string;
  name: string;
  color: string;
  opens: string; // the day after the previous statement closed
  closes: string;
  due: string;
  amount_cents: number; // charged so far, for a statement still open
}

const sumCharges = (
  card: BilledCard,
  activity: CardActivityRow[],
  after: string,
  through: string,
) =>
  activity
    .filter((a) => a.card_id === card.id && a.date > after && a.date <= through)
    .reduce((s, a) => s + a.total_cents, 0);

// The statement closing in `month`
export function statementClosingIn(
  card: BilledCard,
  activity: CardActivityRow[],
  month: Month,
): Statement {
  const closes = closingIn(card, month);
  const previous = closingIn(card, shiftMonth(month, -1));
  return {
    card_id: card.id,
    name: card.name,
    color: card.color,
    opens: nextDay(previous),
    closes,
    due: dueAfter(card, closes),
    amount_cents: sumCharges(card, activity, previous, closes),
  };
}

// Statements due in `month`. They close that month or the one before.
export function statementsDueIn(
  card: BilledCard,
  activity: CardActivityRow[],
  month: Month,
) {
  return [shiftMonth(month, -1), month]
    .map((m) => statementClosingIn(card, activity, m))
    .filter((s) => monthOf(s.due) === month && s.amount_cents > 0);
}

// Charged before `day` but not paid until `day` or later: money that's already
// counted as spent but is still in the bank
export function owedOn(cards: CardBilling[], activity: CardActivityRow[], day: string) {
  const billed = new Map(cards.filter(hasBilling).map((c) => [c.id, c]));
  return activity.reduce((sum, a) => {
    const card = a.card_id ? billed.get(a.card_id) : undefined;
    return card && a.date < day && paidOn(card, a.date) >= day
      ? sum + a.total_cents
      : sum;
  }, 0);
}

// What a month's cash looks like with card bills taken into account
export interface CardCash {
  owed_at_start_cents: number; // on cards before the 1st, paid on the 1st or later
  payments: Statement[]; // card payments due this month
  // This month's bill payments on billed cards, per bill: paid by a later card payment
  bills_on_cards: Map<string, { cents: number; card: string }>;
  // This month's spending with no card or on a card without billing days: cash on the day
  cash: { date: string; category_id: string; bill_id: string | null; total_cents: number }[];
}

// Undefined when no card has its billing days set: every charge is cash on the day
export function cardCash(
  cards: CardBilling[],
  activity: CardActivityRow[],
  month: Month,
): CardCash | undefined {
  const billed = cards.filter(hasBilling);
  if (billed.length === 0) return undefined;
  const byId = new Map(billed.map((c) => [c.id, c]));
  const inMonth = activity.filter((a) => monthOf(a.date) === month);

  const bills_on_cards = new Map<string, { cents: number; card: string }>();
  const cash: CardCash['cash'] = [];
  for (const a of inMonth) {
    const card = a.card_id ? byId.get(a.card_id) : undefined;
    if (!card) {
      cash.push({ date: a.date, category_id: a.category_id, bill_id: a.bill_id, total_cents: a.total_cents });
      continue;
    }
    if (!a.bill_id) continue;
    const prev = bills_on_cards.get(a.bill_id);
    bills_on_cards.set(a.bill_id, {
      cents: (prev?.cents ?? 0) + a.total_cents,
      card: prev?.card ?? card.name,
    });
  }

  return {
    owed_at_start_cents: owedOn(billed, activity, `${month}-01`),
    payments: billed
      .flatMap((c) => statementsDueIn(c, activity, month))
      .toSorted((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name)),
    bills_on_cards,
    cash,
  };
}

export interface CardStatus {
  // The last closed statement, while it's still unpaid
  statement?: Statement;
  // The statement still open: charged since the last one closed
  open: Statement;
  owed_cents: number;
}

// Where a card stands on `today`. Statements are taken as paid on their due date.
export function cardStatus(
  card: BilledCard,
  activity: CardActivityRow[],
  today: string,
): CardStatus {
  const openMonth = monthOf(closingFor(card, today));
  const open = statementClosingIn(card, activity, openMonth);
  const last = statementClosingIn(card, activity, shiftMonth(openMonth, -1));
  const statement = last.due >= today && last.amount_cents > 0 ? last : undefined;
  return {
    statement,
    open,
    owed_cents: (statement?.amount_cents ?? 0) + open.amount_cents,
  };
}

function nextDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
