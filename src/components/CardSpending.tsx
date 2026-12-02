import { CreditCard as CardIcon } from 'lucide-react';
import { categoryColor, swatchStyle } from '@/lib/category';
import { cardGroups } from '@/lib/cards';
import { formatCents } from '@/lib/money';
import { currentMonth, shortDayLabel, today, type Month } from '@/lib/month';
import { cardStatus, hasBilling } from '@/lib/statements';
import { useCardActivity, useCards, useCardSpending } from '../hooks/useBudgetData';
import { Card, EmptyState } from './Card';
import { GroupByToggle } from './GroupByToggle';

// The month's spending grouped by credit card, each card's categories under it
export function CardSpending({ month }: { month: Month }) {
  const report = useCardSpending(month);
  const groups = cardGroups(report.data ?? []);
  const total = groups.reduce((a, g) => a + g.total_cents, 0);

  return (
    <Card title="Spending by card" action={<GroupByToggle />} className="overflow-hidden">
      <CardBills />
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

// Where each card with billing days stands today: the closed statement still
// to pay, what's been charged since, and the total owed
function CardBills() {
  const cards = useCards();
  const now = currentMonth();
  const activity = useCardActivity(now);
  if (!cards.data || !activity.data) return null;
  const day = today();
  const rows = cards.data
    .filter(hasBilling)
    .map((c) => ({ card: c, status: cardStatus(c, activity.data, day) }))
    .filter(({ card, status }) => !card.archived || status.owed_cents > 0);
  if (rows.length === 0) return null;

  return (
    <section aria-label="Card bills" className="mx-4 mt-3 rounded-lg border md:mx-6">
      <h3 className="m-0 px-3 pt-2.5 text-[13px] font-medium text-muted-foreground">Card bills as of today</h3>
      <ul className="m-0 list-none p-0">
        {rows.map(({ card, status: { statement, open, owed_cents } }) => (
          <li key={card.id} className="flex items-center gap-3 px-3 py-2.5 text-sm not-first:border-t">
            <CardIcon className="size-4 shrink-0" style={{ color: categoryColor(card.color) }} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{card.name}</span>
              <span className="text-[13px] text-muted-foreground">
                {statement && `Statement ${formatCents(statement.amount_cents)} due ${shortDayLabel(statement.due)} · `}
                {formatCents(open.amount_cents)} since {shortDayLabel(prevDay(open.opens))}, due{' '}
                {shortDayLabel(open.due)}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <span className="font-semibold tabular">{formatCents(owed_cents)}</span>
              <span className="text-xs text-muted-foreground">owed</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// 'YYYY-MM-DD' of the day before: when the previous statement closed
function prevDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
