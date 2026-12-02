import type { BudgetLine, CardSpendingRow } from '../types';

export interface CardGroup {
  card_id: string | null; // null: no card (cash or debit)
  name: string;
  color: string | null;
  total_cents: number;
  categories: { category_id: string; name: string; color: string; total_cents: number }[];
}

export const NO_CARD_LABEL = 'No card';

// The by-card report as one group per card (in the server's card order), each
// with its categories biggest first. "No card" comes last.
export function cardGroups(rows: CardSpendingRow[]): CardGroup[] {
  const groups = new Map<string, CardGroup>();
  for (const r of rows) {
    const key = r.card_id ?? '';
    let g = groups.get(key);
    if (!g) {
      g = { card_id: r.card_id, name: r.card_name ?? NO_CARD_LABEL, color: r.card_color, total_cents: 0, categories: [] };
      groups.set(key, g);
    }
    g.total_cents += r.total_cents;
    g.categories.push({ category_id: r.category_id, name: r.name, color: r.color, total_cents: r.total_cents });
  }
  const list = [...groups.values()];
  for (const g of list) g.categories.sort((a, b) => b.total_cents - a.total_cents);
  return [...list.filter((g) => g.card_id), ...list.filter((g) => !g.card_id)];
}

// Budget lines for the cash-flow chart with spending split by card instead of
// category: the income lines as they are, plus one spending line per card
export function linesByCard(lines: BudgetLine[], groups: CardGroup[]): BudgetLine[] {
  return [
    ...lines.filter((l) => l.kind === 'income'),
    ...groups.map((g) => ({
      category_id: `card:${g.card_id ?? 'none'}`,
      name: g.name,
      kind: 'expense' as const,
      color: g.color ?? '#71717a',
      due_day: null,
      pay_date: null,
      paycheck_cents: null,
      planned_cents: 0,
      actual_cents: g.total_cents,
      in_plan: true,
    })),
  ];
}
