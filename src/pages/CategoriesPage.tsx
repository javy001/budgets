import React from 'react';
import { toast } from 'sonner';
import { ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { swatchStyle } from '@/lib/category';
import { dayLabel, today } from '@/lib/month';
import { nextPayday, ordinal } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { Card, EmptyState } from '../components/Card';
import { CategoryForm } from '../components/CategoryForm';
import { ResponsiveDialog } from '../components/ResponsiveDialog';
import { SortableList } from '../components/SortableList';
import { useCategories, useReorderCategories } from '../hooks/useBudgetData';
import type { Category } from '../types';
import { PageError, PageLoading } from './PageStatus';

export function CategoriesPage() {
  const categories = useCategories();
  const reorder = useReorderCategories();
  // undefined: closed; null: adding; a category: editing it
  const [editing, setEditing] = React.useState<Category | null | undefined>(undefined);

  if (categories.isPending) return <PageLoading />;
  if (categories.isError) return <PageError error={categories.error} onRetry={categories.refetch} />;

  // Sorted here too, so a drag shows its new order before the server answers
  const list = categories.data.toSorted((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const groups: { title: string; items: Category[]; sortable: boolean }[] = [
    { title: 'Spending', items: list.filter((c) => c.kind === 'expense' && !c.archived), sortable: true },
    { title: 'Income', items: list.filter((c) => c.kind === 'income' && !c.archived), sortable: true },
    { title: 'Archived', items: list.filter((c) => c.archived), sortable: false },
  ];
  const saveOrder = (ids: string[]) =>
    reorder.mutate(ids, { onError: (err) => toast.error(err.message) });

  const row = (c: Category, withGrip: boolean) => (
    <button
      type="button"
      onClick={() => setEditing(c)}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 pr-4 text-left hover:bg-muted/40 active:bg-accent md:min-h-12 md:pr-6',
        withGrip ? 'pl-0' : 'pl-4 md:pl-6',
      )}
    >
      <span className="size-3.5 shrink-0 rounded-[4px]" style={swatchStyle(c.color)} />
      <span className="flex min-w-0 flex-1 flex-col py-2">
        <span className={cn('truncate font-medium', c.archived && 'text-muted-foreground')}>{c.name}</span>
        {!c.archived && scheduleText(c) && (
          <span className="text-[13px] text-muted-foreground">{scheduleText(c)}</span>
        )}
      </span>
      {c.archived && <span className="text-[13px] text-muted-foreground capitalize">{c.kind}</span>}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-sm text-muted-foreground">
          Categories group transactions and hold each month's plan. Drag the grip to reorder.
        </p>
        <Button onClick={() => setEditing(null)} className="shrink-0">
          <Plus />
          New category
        </Button>
      </div>

      {groups.map(
        (g) =>
          (g.items.length > 0 || g.title !== 'Archived') && (
            <Card key={g.title} title={g.title} className="overflow-hidden">
              {g.items.length === 0 ? (
                <EmptyState title={`No ${g.title.toLowerCase()} categories`} />
              ) : g.sortable ? (
                <SortableList
                  items={g.items}
                  getId={(c) => c.id}
                  getLabel={(c) => c.name}
                  onReorder={saveOrder}
                  renderItem={(c) => row(c, true)}
                />
              ) : (
                <ul className="m-0 mt-3 list-none p-0">
                  {g.items.map((c) => (
                    <li key={c.id} className="border-t">
                      {row(c, false)}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ),
      )}

      <ResponsiveDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? 'Edit category' : 'New category'}
      >
        {editing !== undefined && (
          <CategoryForm key={editing?.id ?? 'new'} category={editing} onDone={() => setEditing(undefined)} />
        )}
      </ResponsiveDialog>
    </>
  );
}

// "Bill · due on the 15th" or "Every 2 weeks · next Fri, Dec 4"
function scheduleText(c: Category) {
  if (c.kind === 'expense' && c.due_day) return `Bill · due on the ${ordinal(c.due_day)}`;
  if (c.kind === 'income' && c.pay_date) return `Every 2 weeks · next ${dayLabel(nextPayday(c.pay_date, today()))}`;
  return undefined;
}
