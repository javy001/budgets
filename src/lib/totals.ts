import type { BudgetLine } from '../types';

// Month totals derived from the budget lines (one per category), plus what
// earlier months carried in (negative for a deficit)
export function monthTotals(lines: BudgetLine[], carryover = 0) {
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
    carryover,
    // Money there is to plan with: what was carried in plus the month's
    // expected income (or what came in, with no income plan)
    available: carryover + (plannedIncome || income),
    // Income kept after spending, counting the carry-over; negative is a shortfall
    leftOver: carryover + income - spent,
    overCount,
  };
}

export type CashflowNodeKind = 'income' | 'hub' | 'expense' | 'leftover' | 'shortfall';

export const CARRY_IN = 'carry-in';
export const CARRY_OUT = 'carry-out';

export interface CashflowNode {
  id: string;
  label: string;
  kind: CashflowNodeKind;
  color?: string; // category color
  over?: boolean;
}

// Income categories -> "This month" -> expense categories, plus what was left over.
// A surplus from earlier months flows in like income; a deficit flows out like
// spending. If money out beats money in, a "Shortfall" source covers the gap so
// the chart balances.
export function cashflowGraph(lines: BudgetLine[], carryover = 0) {
  const nodes: CashflowNode[] = [];
  const links: { source: string; target: string; value: number }[] = [];
  const hub = 'hub';
  // A category whose refunds outweigh its spending this month brings money in
  // (and an income category that went negative takes it out), so each line
  // flows by the sign of what it did
  const flow = (l: BudgetLine) => (l.kind === 'income' ? l.actual_cents : -l.actual_cents);
  let income = Math.max(carryover, 0);
  let spent = Math.max(-carryover, 0);
  for (const l of lines) {
    if (flow(l) > 0) income += flow(l);
    else spent -= flow(l);
  }
  if (income === 0 && spent === 0) return undefined;

  if (carryover > 0) {
    nodes.push({ id: CARRY_IN, label: 'Carried over', kind: 'income' });
    links.push({ source: CARRY_IN, target: hub, value: carryover });
  }

  for (const l of lines) {
    if (l.actual_cents === 0) continue;
    const id = `cat:${l.category_id}`;
    nodes.push({
      id,
      label: l.name,
      kind: l.kind,
      color: l.color,
      over: l.kind === 'expense' && l.planned_cents > 0 && l.actual_cents > l.planned_cents,
    });
    links.push(
      flow(l) > 0
        ? { source: id, target: hub, value: flow(l) }
        : { source: hub, target: id, value: -flow(l) },
    );
  }
  if (carryover < 0) {
    nodes.push({ id: CARRY_OUT, label: 'Earlier deficit', kind: 'expense' });
    links.push({ source: hub, target: CARRY_OUT, value: -carryover });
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
