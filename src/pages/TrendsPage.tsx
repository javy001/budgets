import React from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatCents } from '@/lib/money';
import { currentMonth, shiftMonth } from '@/lib/month';
import { Card, EmptyState, StatTile } from '../components/Card';
import { SpendingTrendChart } from '../components/charts/SpendingTrendChart';
import { useTrend } from '../hooks/useBudgetData';
import { PageError, PageLoading } from './PageStatus';

const ranges = [3, 6, 12] as const;

export function TrendsPage() {
  const [range, setRange] = React.useState<(typeof ranges)[number]>(6);
  const to = currentMonth();
  const from = shiftMonth(to, -(range - 1));
  const trend = useTrend(from, to);

  const rangeSwitch = (
    <ToggleGroup
      type="single"
      value={String(range)}
      onValueChange={(v) => v && setRange(Number(v) as (typeof ranges)[number])}
      aria-label="Period"
      className="rounded-lg bg-muted p-1"
    >
      {ranges.map((r) => (
        <ToggleGroupItem
          key={r}
          value={String(r)}
          className="h-9 rounded-md! px-3 text-sm text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm md:h-7"
        >
          {r} months
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );

  if (trend.isPending) return <PageLoading />;
  if (trend.isError) return <PageError error={trend.error} onRetry={trend.refetch} />;

  const report = trend.data;
  const total = (kind: 'income' | 'expense') =>
    report.rows.filter((r) => r.kind === kind).reduce((a, r) => a + r.total_cents, 0);
  const spent = total('expense');
  const earned = total('income');
  // Average over months that have any activity, so a new app isn't averaged against empty months
  const activeMonths = new Set(report.rows.map((r) => r.month)).size;
  const avgSpent = activeMonths > 0 ? Math.round(spent / activeMonths) : 0;
  const saveRate = earned > 0 ? Math.round(((earned - spent) / earned) * 100) : null;

  return (
    <>
      <section aria-label="Period totals" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <StatTile label="Spent" value={formatCents(spent, { whole: true })} />
        <StatTile label="Average a month" value={formatCents(avgSpent, { whole: true })} />
        <StatTile label="Earned" value={formatCents(earned, { whole: true })} />
        <StatTile label="Kept" value={saveRate === null ? '—' : `${saveRate}%`} />
      </section>
      <Card title="Spending by month" action={rangeSwitch}>
        <div className="p-4 md:p-6">
          {spent === 0 ? (
            <EmptyState title="No spending in this period yet" />
          ) : (
            <SpendingTrendChart report={report} />
          )}
        </div>
      </Card>
    </>
  );
}
