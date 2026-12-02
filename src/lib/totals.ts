import type { BudgetLine } from '../types';

// Month totals derived from the budget lines (one per category)
export function monthTotals(lines: BudgetLine[]) {
  let income = 0;
  let plannedIncome = 0;
  let spent = 0;
  let planned = 0;
  let overCount = 0;
  for (const l of lines) {
    if (l.kind === 'income') {
      income += l.actual_cents;
      plannedIncome += l.planned_cents;
    } else {
      spent += l.actual_cents;
      planned += l.planned_cents;
      if (l.planned_cents > 0 && l.actual_cents > l.planned_cents) overCount += 1;
    }
  }
  return {
    income,
    plannedIncome,
    spent,
    planned,
    // What's left of the plan; negative when spending ran past it
    leftToSpend: planned - spent,
    // Income kept after spending; negative is a shortfall
    leftOver: income - spent,
    overCount,
  };
}

export type CashflowNodeKind = 'income' | 'hub' | 'expense' | 'leftover' | 'shortfall';

export interface CashflowNode {
  id: string;
  label: string;
  kind: CashflowNodeKind;
  color?: string; // category color
  over?: boolean;
}

// Income categories -> "This month" -> expense categories, plus what was left over.
// If spending beat income, a "Shortfall" source covers the gap so the chart balances.
export function cashflowGraph(lines: BudgetLine[]) {
  const nodes: CashflowNode[] = [];
  const links: { source: string; target: string; value: number }[] = [];
  const hub = 'hub';
  const { income, spent } = monthTotals(lines);
  if (income === 0 && spent === 0) return undefined;

  for (const l of lines) {
    if (l.actual_cents <= 0) continue;
    const id = `cat:${l.category_id}`;
    nodes.push({
      id,
      label: l.name,
      kind: l.kind,
      color: l.color,
      over: l.kind === 'expense' && l.planned_cents > 0 && l.actual_cents > l.planned_cents,
    });
    links.push(
      l.kind === 'income'
        ? { source: id, target: hub, value: l.actual_cents }
        : { source: hub, target: id, value: l.actual_cents },
    );
  }
  nodes.push({ id: hub, label: 'This month', kind: 'hub' });
  if (income > spent) {
    nodes.push({ id: 'leftover', label: 'Left over', kind: 'leftover' });
    links.push({ source: hub, target: 'leftover', value: income - spent });
  } else if (spent > income) {
    nodes.push({ id: 'shortfall', label: 'Shortfall', kind: 'shortfall' });
    links.push({ source: 'shortfall', target: hub, value: spent - income });
  }
  return { nodes, links, total: Math.max(income, spent) };
}
