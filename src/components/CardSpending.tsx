import { CreditCard as CardIcon } from 'lucide-react';
import { categoryColor, swatchStyle } from '@/lib/category';
import { cardGroups } from '@/lib/cards';
import { formatCents } from '@/lib/money';
import type { Month } from '@/lib/month';
import { useCardSpending } from '../hooks/useBudgetData';
import { Card, EmptyState } from './Card';
import { GroupByToggle } from './GroupByToggle';

// The month's spending grouped by credit card, each card's categories under it
export function CardSpending({ month }: { month: Month }) {
  const report = useCardSpending(month);
  const groups = cardGroups(report.data ?? []);
  const total = groups.reduce((a, g) => a + g.total_cents, 0);

  return (
    <Card title="Spending by card" action={<GroupByToggle />} className="overflow-hidden">
      {report.isPending ? (
        <div aria-busy="true" className="mt-3 h-24 animate-pulse border-t bg-muted/60" />
      ) : report.isError ? (
        <EmptyState title="Couldn’t load spending by card">{report.error.message}</EmptyState>
      ) : groups.length === 0 ? (
        <EmptyState title="No spending this month">Pick a card when you add a transaction to see it here.</EmptyState>
      ) : (
        <>
          <p className="m-0 px-4 pt-1 text-sm text-muted-foreground md:px-6">
            What went on each card. Plans are set per category: switch to By category to edit them.
          </p>
          <ul className="m-0 mt-3 list-none p-0">
            {groups.map((g) => (
              <li key={g.card_id ?? 'none'} className="border-t">
                <div className="flex items-center gap-3 bg-muted/40 px-4 py-2.5 md:px-6">
                  <CardIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    style={g.color ? { color: categoryColor(g.color) } : undefined}
                  />
                  <span className="min-w-0 flex-1 truncate font-semibold">{g.name}</span>
                  <span className="text-[13px] text-muted-foreground tabular">
                    {total > 0 ? Math.round((g.total_cents / total) * 100) : 0}%
                  </span>
                  <span className="w-28 text-right font-semibold tabular">{formatCents(g.total_cents)}</span>
                </div>
                <ul className="m-0 list-none px-4 py-1 md:px-6">
                  {g.categories.map((c) => (
                    <li key={c.category_id} className="flex items-center gap-3 py-1.5 text-sm">
                      <span className="size-2.5 shrink-0 rounded-[3px]" style={swatchStyle(c.color)} />
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      <span className="w-28 text-right text-muted-foreground tabular">
                        {formatCents(c.total_cents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t bg-muted/50 px-4 py-3 text-sm font-semibold tabular md:px-6">
            <span>Total</span>
            <span>{formatCents(total)}</span>
          </div>
        </>
      )}
    </Card>
  );
}
