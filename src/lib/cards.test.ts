import { describe, expect, it } from 'vitest';
import { cardGroups, linesByCard } from './cards';
import type { CardSpendingRow } from '../types';

const row = (card: string | null, category: string, total: number): CardSpendingRow => ({
  card_id: card,
  card_name: card && card.toUpperCase(),
  card_color: card && '#123456',
  category_id: category,
  name: category,
  color: '#000000',
  total_cents: total,
});

describe('cardGroups', () => {
  it('groups by card, biggest category first, no card last', () => {
    const groups = cardGroups([
      row(null, 'Dining', 500),
      row('amex', 'Dining', 1000),
      row('amex', 'Groceries', 3000),
      row('visa', 'Travel', 2000),
    ]);
    expect(groups.map((g) => [g.name, g.total_cents])).toEqual([
      ['AMEX', 4000],
      ['VISA', 2000],
      ['No card', 500],
    ]);
    expect(groups[0].categories.map((c) => c.name)).toEqual(['Groceries', 'Dining']);
  });
});

describe('linesByCard', () => {
  it('keeps the spending total, split by card', () => {
    const groups = cardGroups([row('amex', 'Dining', 1000), row(null, 'Rent', 2000)]);
    const lines = linesByCard([], groups);
    expect(lines.map((l) => [l.name, l.actual_cents])).toEqual([
      ['AMEX', 1000],
      ['No card', 2000],
    ]);
  });
});
