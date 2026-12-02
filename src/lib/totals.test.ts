import { describe, expect, it } from 'vitest';
import { cashflowGraph, monthTotals } from './totals';
import type { BudgetLine } from '../types';

const line = (name: string, kind: 'income' | 'expense', planned: number, actual: number): BudgetLine => ({
  category_id: name,
  name,
  kind,
  color: '#000000',
  due_day: null,
  pay_date: null,
  paycheck_cents: null,
  planned_cents: planned,
  actual_cents: actual,
  in_plan: true,
});

const sum = (xs: { value: number }[]) => xs.reduce((a, x) => a + x.value, 0);

describe('monthTotals', () => {
  it('splits income and expenses and counts overspends', () => {
    const t = monthTotals([
      line('Salary', 'income', 600000, 600000),
      line('Rent', 'expense', 185000, 185000),
      line('Dining', 'expense', 25000, 34000),
      line('Fun', 'expense', 0, 1500), // no plan: not "over"
    ]);
    expect(t).toMatchObject({ income: 600000, spent: 220500, planned: 210000, overCount: 1 });
    expect(t.leftToSpend).toBe(-10500);
    expect(t.leftOver).toBe(379500);
  });
});

describe('monthTotals with a carry-over', () => {
  it('adds a surplus to what is available and left over', () => {
    const t = monthTotals([line('Salary', 'income', 500000, 400000), line('Rent', 'expense', 0, 300000)], 25000);
    expect(t.available).toBe(525000);
    expect(t.leftOver).toBe(125000);
  });
  it('takes a deficit out of both', () => {
    const t = monthTotals([line('Salary', 'income', 0, 400000), line('Rent', 'expense', 0, 300000)], -150000);
    expect(t.available).toBe(250000);
    expect(t.leftOver).toBe(-50000);
  });
});

describe('cashflowGraph', () => {
  it('brings a surplus in as a source', () => {
    const g = cashflowGraph([line('Salary', 'income', 0, 1000), line('Rent', 'expense', 0, 600)], 200)!;
    expect(g.links.find((l) => l.source === 'carry-in')?.value).toBe(200);
    expect(g.links.find((l) => l.target === 'leftover')?.value).toBe(600);
  });
  it('sends a deficit out, and a shortfall covers the rest', () => {
    const g = cashflowGraph([line('Salary', 'income', 0, 1000), line('Rent', 'expense', 0, 600)], -700)!;
    expect(g.links.find((l) => l.target === 'carry-out')?.value).toBe(700);
    expect(g.links.find((l) => l.source === 'shortfall')?.value).toBe(300);
    const into = g.links.filter((l) => l.target === 'hub');
    const out = g.links.filter((l) => l.source === 'hub');
    expect(sum(into)).toBe(sum(out));
  });

  it('brings in a category whose refunds outweigh its spending', () => {
    const g = cashflowGraph([
      line('Salary', 'income', 0, 1000),
      line('Rent', 'expense', 0, 600),
      line('Shop', 'expense', 0, -50),
    ])!;
    expect(g.links.find((l) => l.source === 'cat:Shop')?.value).toBe(50);
    expect(g.links.find((l) => l.target === 'leftover')?.value).toBe(450);
    const into = g.links.filter((l) => l.target === 'hub');
    const out = g.links.filter((l) => l.source === 'hub');
    expect(sum(into)).toBe(sum(out));
  });

  it('balances with a left-over node', () => {
    const g = cashflowGraph([line('Salary', 'income', 0, 1000), line('Rent', 'expense', 0, 600)])!;
    const into = g.links.filter((l) => l.target === 'hub');
    const out = g.links.filter((l) => l.source === 'hub');
    expect(sum(into)).toBe(sum(out));
    expect(g.nodes.find((n) => n.kind === 'leftover')).toBeTruthy();
  });
  it('adds a shortfall when spending beats income', () => {
    const g = cashflowGraph([line('Salary', 'income', 0, 500), line('Rent', 'expense', 0, 800)])!;
    expect(g.links.find((l) => l.source === 'shortfall')?.value).toBe(300);
  });
  it('is empty with no activity', () => {
    expect(cashflowGraph([line('Rent', 'expense', 1000, 0)])).toBeUndefined();
  });
});
