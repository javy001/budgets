import type React from 'react';
import { Link, useLocation } from 'react-router';
import { toast } from 'sonner';
import { Copy, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { swatchStyle } from '@/lib/category';
import { formatCents, percentUsed } from '@/lib/money';
import { monthLabel, shiftMonth, shortDayLabel, type Month } from '@/lib/month';
import { dueDateIn, paydaysIn } from '@/lib/schedule';
import { monthTotals } from '@/lib/totals';
import { cn } from '@/lib/utils';
import { Card, EmptyState, ProgressBar } from '../components/Card';
import { CardSpending } from '../components/CardSpending';
import { DueDayInput } from '../components/DueDayInput';
import { GroupByToggle } from '../components/GroupByToggle';
import { PaycheckPlan } from '../components/PaycheckPlan';
import { PlanInput } from '../components/PlanInput';
import {
  useAddToPlan,
  useBudget,
  useCardCash,
  useCarryover,
  useCategories,
  useCopyPlan,
  useRemoveFromPlan,
  useSetPlan,
  useUpdateCategory,
} from '../hooks/useBudgetData';
import { useGroupBy } from '../hooks/useGroupBy';
import { useMonth } from '../hooks/useMonth';
import type { BudgetLine, Category, CategoryKind } from '../types';
import { PageError, PageLoading } from './PageStatus';

export function BudgetPage() {
  const [month] = useMonth();
  const budget = useBudget(month);
  const carryover = useCarryover(month);
  const cardCash = useCardCash(month);
  const [group] = useGroupBy();
  const setPlan = useSetPlan(month);
  const updateCategory = useUpdateCategory();
  const copyPlan = useCopyPlan(month);
  const categories = useCategories();
  const addToPlan = useAddToPlan(month);
  const removeFromPlan = useRemoveFromPlan(month);
  const previous = shiftMonth(month, -1);

  if (budget.isPending || carryover.isPending) return <PageLoading />;
  if (budget.isError) return <PageError error={budget.error} onRetry={budget.refetch} />;
  if (carryover.isError) return <PageError error={carryover.error} onRetry={carryover.refetch} />;

  const lines = budget.data;
  const t = monthTotals(lines, carryover.data);
  const income = lines.filter((l) => l.kind === 'income');
  const expenses = lines.filter((l) => l.kind === 'expense');
  const hasCategories = lines.some((l) => l.in_plan);
  const hasPlan = lines.some((l) => l.planned_cents > 0);
  const expectedIncome = t.plannedIncome || t.income;
  // A surplus from earlier months adds to what can be planned; a deficit comes off it
  const unassigned = t.available - t.planned;
  const assignedPct =
    t.available > 0 ? Math.round((t.planned / t.available) * 100) : t.planned > 0 ? 101 : 0;
  const monthName = monthLabel(month).split(' ')[0];
  // Spent on cards before the 1st but not paid yet: counted as spent, still in the bank
  const owedOnCards = cardCash.data?.owed_at_start_cents ?? 0;
  const previousName = monthLabel(previous).split(' ')[0];

  // Active categories of a kind that aren't on this month's plan yet
  const onPlan = new Set(lines.filter((l) => l.in_plan).map((l) => l.category_id));
  const addable = (kind: CategoryKind) =>
    (categories.data ?? [])
      .filter((c) => c.kind === kind && !c.archived && !onPlan.has(c.id))
      .toSorted((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const add = (ids: string[]) =>
    addToPlan.mutate(ids, { onError: (err) => toast.error(err.message) });
  // Off the plan right away; Undo puts it back with the amount it had
  const remove = (line: BudgetLine) =>
    removeFromPlan.mutate(line.category_id, {
      onSuccess: () =>
        toast(`Removed ${line.name} from ${monthName}’s plan`, {
          action: {
            label: 'Undo',
            onClick: () => {
              const restore =
                line.planned_cents > 0 && !line.planned_from_paychecks
                  ? setPlan.mutateAsync([{ category_id: line.category_id, planned_cents: line.planned_cents }])
                  : addToPlan.mutateAsync([line.category_id]);
              restore.catch((err: Error) => toast.error(err.message));
            },
          },
        }),
      onError: (err) => toast.error(err.message),
    });

  const save = (line: BudgetLine) => (cents: number) =>
    setPlan.mutateAsync([{ category_id: line.category_id, planned_cents: cents }]);
  // Due days and paycheck amounts belong to the category, so they apply to every month
  const saveDueDay = (line: BudgetLine) => (day: number | null) =>
    updateCategory.mutateAsync({ id: line.category_id, due_day: day });
  const savePaycheck = (line: BudgetLine) => (cents: number) =>
    updateCategory.mutateAsync({ id: line.category_id, paycheck_cents: cents > 0 ? cents : null });
  const edits = {
    onSave: save,
    onSaveDueDay: saveDueDay,
    onSavePaycheck: savePaycheck,
    onAdd: add,
    onRemove: remove,
    monthName,
  };

  const copy = () =>
    copyPlan.mutate(previous, {
      onSuccess: ({ copied }) =>
        toast(
          copied > 0
            ? `Copied ${copied} ${copied === 1 ? 'category' : 'categories'} from ${monthLabel(previous)}’s plan`
            : `Nothing to copy: ${monthLabel(previous)} has no plan, or this month already has its categories`,
        ),
      onError: (err) => toast.error(err.message),
    });

  return (
    <>
      <section
        aria-label="Plan summary"
        className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl border bg-card p-4 md:px-6 md:py-5"
      >
        <Summary label="Expected income" value={formatCents(expectedIncome)} />
        <Summary
          label={t.carryover < 0 ? `Deficit before ${monthName}` : `Carried into ${monthName}`}
          value={`${t.carryover < 0 ? '−' : t.carryover > 0 ? '+' : ''}${formatCents(Math.abs(t.carryover))}`}
          className={t.carryover < 0 ? 'text-over-text' : t.carryover > 0 ? 'text-income-text' : undefined}
        />
        {owedOnCards > 0 && (
          <>
            <Summary label="Set aside for card bills" value={formatCents(owedOnCards)} />
            <Summary
              label={`Cash you should have on ${monthName} 1`}
              value={`${t.carryover + owedOnCards < 0 ? '−' : ''}${formatCents(Math.abs(t.carryover + owedOnCards))}`}
            />
          </>
        )}
        <Summary label="Planned spending" value={formatCents(t.planned)} />
        <Summary
          label={unassigned < 0 ? 'Planned past what’s available' : 'Not yet planned'}
          value={formatCents(Math.abs(unassigned))}
          className={unassigned < 0 ? 'text-over-text' : 'text-income-text'}
        />
        <div className="min-w-[200px] flex-1 basis-full md:basis-60">
          <ProgressBar
            percent={assignedPct}
            over={assignedPct > 100}
            label="Available money assigned"
            className="h-2.5"
          />
          <p className="m-0 mt-1.5 text-xs text-muted-foreground">
            {t.carryover === 0
              ? `${assignedPct}% of income is assigned to categories`
              : t.available > 0
                ? `${assignedPct}% of income and carry-over is assigned to categories`
                : 'The deficit carried in is more than this month’s income'}
          </p>
        </div>
        <Button variant="outline" onClick={copy} disabled={copyPlan.isPending} className="max-md:w-full">
          <Copy />
          Copy {previousName}'s plan
        </Button>
      </section>

      {!hasCategories ? (
        <p className="m-0 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          No plan for {monthLabel(month)} yet. Add the categories you’re planning for, or copy {previousName}’s plan.
        </p>
      ) : (
        !hasPlan && (
          <p className="m-0 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
            No amounts planned for {monthLabel(month)} yet. Type an amount next to each category.
          </p>
        )
      )}

      {group === 'card' ? (
        <CardSpending month={month} />
      ) : (
        <BudgetSection
          title="Spending"
          month={month}
          lines={expenses}
          addable={addable('expense')}
          {...edits}
          action={<GroupByToggle />}
        />
      )}
      <BudgetSection
        title="Income"
        month={month}
        lines={income}
        addable={addable('income')}
        {...edits}
        isIncome
      />
      <PaycheckPlan month={month} lines={lines} carryover={t.carryover} />
    </>
  );
}

function Summary({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div>
      <div className="text-[13px] font-medium text-muted-foreground">{label}</div>
      <div className={cn('mt-0.5 text-xl font-semibold tabular', className)}>{value}</div>
    </div>
  );
}

// "Due Dec 15" for a bill, "Paid Dec 4, Dec 18" for a paycheck. A category off
// the plan that still had transactions says so instead.
function scheduleText(line: BudgetLine, month: Month) {
  if (!line.in_plan) return 'Not on this month’s plan';
  if (line.kind === 'expense' && line.due_day) return `Due ${shortDayLabel(dueDateIn(month, line.due_day))}`;
  if (line.kind === 'income' && line.pay_date) {
    const days = paydaysIn(month, line.pay_date);
    const count = line.planned_from_paychecks
      ? ` · ${days.length} × ${formatCents(line.paycheck_cents ?? 0)}`
      : days.length === 3
        ? ' · 3 paychecks'
        : '';
    return `Paid ${days.map(shortDayLabel).join(', ')}${count}`;
  }
  return undefined;
}

function BudgetSection({
  title,
  month,
  lines,
  onSave,
  onSaveDueDay,
  onSavePaycheck,
  addable,
  onAdd,
  onRemove,
  monthName,
  isIncome = false,
  action,
}: {
  title: string;
  month: Month;
  lines: BudgetLine[];
  onSave: (line: BudgetLine) => (cents: number) => Promise<unknown>;
  onSaveDueDay: (line: BudgetLine) => (day: number | null) => Promise<unknown>;
  onSavePaycheck: (line: BudgetLine) => (cents: number) => Promise<unknown>;
  addable: Category[];
  onAdd: (ids: string[]) => void;
  onRemove: (line: BudgetLine) => void;
  monthName: string;
  isIncome?: boolean;
  action?: React.ReactNode;
}) {
  const planned = lines.reduce((a, l) => a + l.planned_cents, 0);
  const actual = lines.reduce((a, l) => a + l.actual_cents, 0);
  const plannedLabel = isIncome ? 'Expected' : 'Planned';
  const actualLabel = isIncome ? 'Received' : 'Spent';

  const actions = (
    <div className="flex items-center gap-2">
      {action}
      <AddCategoryMenu title={title} categories={addable} onAdd={onAdd} />
    </div>
  );
  const removeButton = (l: BudgetLine, className?: string) =>
    l.in_plan ? (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Remove ${l.name} from ${monthName}’s plan`}
        title={`Remove from ${monthName}’s plan`}
        onClick={() => onRemove(l)}
        className={cn('text-muted-foreground', className)}
      >
        <X />
      </Button>
    ) : null;

  if (lines.length === 0) {
    return (
      <Card title={title} action={actions}>
        <EmptyState title={`No ${title.toLowerCase()} on ${monthName}’s plan`}>
          Use Add to pick the categories you’re planning for this month.
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card title={title} action={actions} className="overflow-hidden">
      {/* Phones: one card per category */}
      <ul className="m-0 mt-2 flex list-none flex-col p-0 md:hidden">
        {lines.map((l) => {
          const pct = percentUsed(l.actual_cents, l.planned_cents);
          const over = !isIncome && l.planned_cents > 0 && l.actual_cents > l.planned_cents;
          const remaining = l.planned_cents - l.actual_cents;
          return (
            <li key={l.category_id} className="flex flex-col gap-2 border-t px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="size-3 shrink-0 rounded-[4px]" style={swatchStyle(l.color)} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{l.name}</span>
                  {scheduleText(l, month) && (
                    <span className="text-[13px] text-muted-foreground">{scheduleText(l, month)}</span>
                  )}
                </span>
                {!isIncome && (
                  <DueDayInput
                    id={`due-m-${l.category_id}`}
                    label={`Day of the month ${l.name} is due`}
                    day={l.due_day}
                    onSave={onSaveDueDay(l)}
                    className="w-14"
                  />
                )}
                <PlanInput
                  id={`plan-m-${l.category_id}`}
                  label={`${plannedLabel} for ${l.name}`}
                  cents={l.planned_cents}
                  onSave={onSave(l)}
                  className="w-28"
                />
                {removeButton(l, '-mr-2')}
              </div>
              {isIncome && l.pay_date && (
                <div className="flex items-center justify-end gap-3">
                  <label htmlFor={`check-m-${l.category_id}`} className="text-[13px] text-muted-foreground">
                    Per paycheck
                  </label>
                  <PlanInput
                    id={`check-m-${l.category_id}`}
                    label={`${l.name} per paycheck`}
                    cents={l.paycheck_cents ?? 0}
                    onSave={onSavePaycheck(l)}
                    className="w-28"
                  />
                </div>
              )}
              <ProgressBar percent={pct} over={over} label={`${l.name} ${actualLabel.toLowerCase()} of plan`} />
              <div className="flex justify-between text-[13px] tabular">
                <span className="text-muted-foreground">
                  {actualLabel} {formatCents(l.actual_cents)}
                </span>
                {!isIncome && l.planned_cents > 0 && (
                  <span className={over ? 'font-medium text-over-text' : 'text-muted-foreground'}>
                    {over ? `${formatCents(-remaining)} over` : `${formatCents(remaining)} left`}
                  </span>
                )}
              </div>
            </li>
          );
        })}
        <li className="flex justify-between border-t bg-muted/50 px-4 py-3 text-sm font-semibold tabular">
          <span>Total</span>
          <span>
            {formatCents(actual)} / {formatCents(planned)}
          </span>
        </li>
      </ul>

      {/* Desktop: a table */}
      <div className="mt-3 hidden overflow-x-auto md:block">
        <table className="w-full min-w-[800px] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs tracking-wide text-muted-foreground uppercase">
              <th scope="col" className="px-6 py-2.5 font-medium">Category</th>
              <th scope="col" className={cn('px-2 py-2.5 text-center font-medium', isIncome ? 'w-32' : 'w-20')}>
                {isIncome ? 'Per check' : 'Due day'}
              </th>
              <th scope="col" className="w-36 px-4 py-2.5 text-right font-medium">{plannedLabel}</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">{actualLabel}</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">{isIncome ? 'Difference' : 'Remaining'}</th>
              <th scope="col" className="w-[30%] px-6 py-2.5 font-medium">Progress</th>
              <th scope="col" className="w-12 pr-3">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const pct = percentUsed(l.actual_cents, l.planned_cents);
              const over = !isIncome && l.planned_cents > 0 && l.actual_cents > l.planned_cents;
              const remaining = l.planned_cents - l.actual_cents;
              return (
                <tr key={l.category_id} className="border-t">
                  <td className="px-6 py-2">
                    <span className="inline-flex items-center gap-2.5 font-medium">
                      <span className="size-2.5 rounded-[3px]" style={swatchStyle(l.color)} />
                      {l.name}
                    </span>
                    {scheduleText(l, month) && (
                      <span className="block pl-5 text-xs text-muted-foreground">{scheduleText(l, month)}</span>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    {isIncome ? (
                      l.pay_date && (
                        <PlanInput
                          id={`check-${l.category_id}`}
                          label={`${l.name} per paycheck`}
                          cents={l.paycheck_cents ?? 0}
                          onSave={onSavePaycheck(l)}
                          className="w-28"
                        />
                      )
                    ) : (
                      <DueDayInput
                        id={`due-${l.category_id}`}
                        label={`Day of the month ${l.name} is due`}
                        day={l.due_day}
                        onSave={onSaveDueDay(l)}
                        className="mx-auto w-14"
                      />
                    )}
                  </td>
                  <td className="px-4 py-1.5">
                    <PlanInput
                      id={`plan-${l.category_id}`}
                      label={`${plannedLabel} for ${l.name}`}
                      cents={l.planned_cents}
                      onSave={onSave(l)}
                      className="ml-auto w-32"
                    />
                  </td>
                  <td className="px-4 py-2 text-right tabular">{formatCents(l.actual_cents)}</td>
                  <td className={cn('px-4 py-2 text-right font-medium tabular', over && 'text-over-text')}>
                    {formatCents(isIncome ? -remaining : remaining)}
                  </td>
                  <td className="px-6 py-2">
                    <div className="flex items-center gap-3">
                      <ProgressBar
                        className="flex-1"
                        percent={pct}
                        over={over}
                        label={`${l.name} ${actualLabel.toLowerCase()} of plan`}
                      />
                      <span className={cn('w-11 text-right text-[13px] font-medium tabular', over ? 'text-over-text' : 'text-muted-foreground')}>
                        {pct}%
                      </span>
                    </div>
                  </td>
                  <td className="py-1.5 pr-3">{removeButton(l)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t bg-muted/50 font-semibold">
              <th scope="row" className="px-6 py-3 text-left">Total</th>
              <td />
              <td className="px-4 py-3 text-right tabular">{formatCents(planned)}</td>
              <td className="px-4 py-3 text-right tabular">{formatCents(actual)}</td>
              <td className="px-4 py-3 text-right tabular">
                {formatCents(isIncome ? actual - planned : planned - actual)}
              </td>
              <td className="px-6 py-3 font-medium text-muted-foreground">
                {percentUsed(actual, planned)}% {isIncome ? 'received' : 'used'}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

// "Add" menu: the categories of this kind not on the month's plan yet
function AddCategoryMenu({
  title,
  categories,
  onAdd,
}: {
  title: string;
  categories: Category[];
  onAdd: (ids: string[]) => void;
}) {
  const { search } = useLocation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Add a category to ${title.toLowerCase()}`}>
          <Plus />
          Add
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
        {categories.length === 0 ? (
          <DropdownMenuItem disabled>Every category is on the plan</DropdownMenuItem>
        ) : (
          categories.map((c) => (
            <DropdownMenuItem key={c.id} onSelect={() => onAdd([c.id])}>
              <span className="size-2.5 shrink-0 rounded-[3px]" style={swatchStyle(c.color)} />
              {c.name}
            </DropdownMenuItem>
          ))
        )}
        {categories.length > 1 && (
          <DropdownMenuItem onSelect={() => onAdd(categories.map((c) => c.id))}>
            <Plus />
            Add all {categories.length}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to={`/categories${search}`}>New category…</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
