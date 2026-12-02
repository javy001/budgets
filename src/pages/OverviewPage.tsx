import { Link, useLocation } from 'react-router';
import { formatCents, percentUsed } from '@/lib/money';
import { monthTotals } from '@/lib/totals';
import { swatchStyle } from '@/lib/category';
import { monthLabel } from '@/lib/month';
import { cn } from '@/lib/utils';
import { Card, EmptyState, ProgressBar, StatTile } from '../components/Card';
import { CashflowSankey } from '../components/charts/CashflowSankey';
import { PaycheckPlan } from '../components/PaycheckPlan';
import { cardGroups, linesByCard } from '@/lib/cards';
import { GroupByToggle } from '../components/GroupByToggle';
import { useBudget, useCardSpending, useCarryover } from '../hooks/useBudgetData';
import { useGroupBy } from '../hooks/useGroupBy';
import { useMonth } from '../hooks/useMonth';
import { PageError, PageLoading } from './PageStatus';

export function OverviewPage() {
  const [month] = useMonth();
  const { search } = useLocation();
  const budget = useBudget(month);
  const carryover = useCarryover(month);
  const [group] = useGroupBy();
  const cardSpending = useCardSpending(month);
  if (budget.isPending || carryover.isPending) return <PageLoading />;
  if (budget.isError) return <PageError error={budget.error} onRetry={budget.refetch} />;
  if (carryover.isError) return <PageError error={carryover.error} onRetry={carryover.refetch} />;

  const lines = budget.data;
  const t = monthTotals(lines, carryover.data);
  const spentPct = percentUsed(t.spent, t.planned);
  // This month's own savings rate, before the carry-over
  const keptPct = t.income > 0 ? Math.round(((t.income - t.spent) / t.income) * 100) : 0;

  // Over budget first (by how far over), then the closest to their limit
  const attention = lines
    .filter((l) => l.kind === 'expense' && l.planned_cents > 0 && l.actual_cents > 0)
    .map((l) => ({ ...l, pct: percentUsed(l.actual_cents, l.planned_cents) }))
    .filter((l) => l.pct >= 80)
    .toSorted((a, b) => b.pct - a.pct)
    .slice(0, 5);

  return (
    <>
      <section aria-label="Month totals" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <StatTile label="Income" value={formatCents(t.income)}>
          <span className="mt-1 text-[13px] text-muted-foreground">
            {t.plannedIncome > 0 ? `of ${formatCents(t.plannedIncome, { whole: true })} expected` : 'Received this month'}
          </span>
        </StatTile>
        <StatTile label="Spent" value={formatCents(t.spent)}>
          {t.planned > 0 ? (
            <>
              <ProgressBar
                className="mt-3 h-1.5"
                percent={spentPct}
                over={t.spent > t.planned}
                label="Spent of plan"
              />
              <span className="mt-2 text-[13px] text-muted-foreground">
                {spentPct}% of {formatCents(t.planned, { whole: true })} planned
              </span>
            </>
          ) : (
            <span className="mt-1 text-[13px] text-muted-foreground">No plan set</span>
          )}
        </StatTile>
        {t.planned === 0 ? (
          <StatTile label="Left to spend" value="—">
            <Link
              to={{ pathname: '/budget', search }}
              className="mt-1 text-[13px] font-medium text-brand-text"
            >
              Set this month's plan
            </Link>
          </StatTile>
        ) : (
        <StatTile
          label={t.leftToSpend < 0 ? 'Over plan' : 'Left to spend'}
          value={formatCents(Math.abs(t.leftToSpend))}
        >
          <span
            className={
              t.overCount > 0
                ? 'mt-1 text-[13px] font-medium text-over-text'
                : 'mt-1 text-[13px] text-muted-foreground'
            }
          >
            {t.overCount > 0
              ? `${t.overCount} ${t.overCount === 1 ? 'category' : 'categories'} over budget`
              : 'All categories on track'}
          </span>
        </StatTile>
        )}
        <StatTile label={t.leftOver < 0 ? 'Shortfall' : 'Left over'} value={formatCents(Math.abs(t.leftOver))}>
          {t.carryover !== 0 ? (
            <span
              className={cn(
                'mt-1 text-[13px]',
                t.carryover < 0 ? 'font-medium text-over-text' : 'text-muted-foreground',
              )}
            >
              {t.carryover > 0 ? 'Includes ' : 'After '}
              {formatCents(Math.abs(t.carryover), { whole: true })}
              {t.carryover > 0 ? ' surplus' : ' deficit'} from before {monthLabel(month).split(' ')[0]}
            </span>
          ) : (
            <span className="mt-1 text-[13px] text-muted-foreground">
              {t.income > 0 && t.leftOver >= 0 ? `${keptPct}% of income kept` : 'Income minus spending'}
            </span>
          )}
        </StatTile>
      </section>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Cash flow" action={<GroupByToggle />}>
          <div className="px-4 pt-3 pb-4 md:px-6 md:pb-6">
            {group === 'card' && cardSpending.isPending ? (
              <div aria-busy="true" className="h-48 animate-pulse rounded-lg bg-muted/60" />
            ) : group === 'card' && cardSpending.isError ? (
              <EmptyState title="Couldn’t load spending by card">{cardSpending.error.message}</EmptyState>
            ) : (
              <CashflowSankey
                lines={group === 'card' ? linesByCard(lines, cardGroups(cardSpending.data ?? [])) : lines}
                carryover={t.carryover}
              />
            )}
          </div>
        </Card>

        <Card
          title="Needs attention"
          action={
            <Link to={{ pathname: '/budget', search }} className="text-sm font-medium text-brand-text">
              Open budget
            </Link>
          }
        >
          {attention.length === 0 ? (
            <EmptyState title="Nothing close to its limit">
              Categories at 80% of their plan or more show up here.
            </EmptyState>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-4 p-4 md:p-6">
              {attention.map((l) => {
                const over = l.actual_cents > l.planned_cents;
                const diff = Math.abs(l.planned_cents - l.actual_cents);
                return (
                  <li key={l.category_id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="inline-flex items-center gap-2 font-medium">
                        <span className="size-2.5 rounded-[3px]" style={swatchStyle(l.color)} />
                        {l.name}
                      </span>
                      <span className="text-muted-foreground tabular">
                        {formatCents(l.actual_cents, { whole: true })} / {formatCents(l.planned_cents, { whole: true })}
                      </span>
                    </div>
                    <ProgressBar percent={l.pct} over={over} label={`${l.name} spent of plan`} />
                    <span className={over ? 'text-xs font-medium text-over-text' : 'text-xs text-muted-foreground'}>
                      {over ? `${formatCents(diff)} over budget` : diff === 0 ? 'Fully spent' : `${formatCents(diff)} left`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <PaycheckPlan month={month} lines={lines} carryover={t.carryover} />
    </>
  );
}
