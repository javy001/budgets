import React from 'react';
import { toast } from 'sonner';
import { CalendarClock, ChevronRight, CreditCard as CreditCardIcon, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { categoryColor, swatchStyle } from '@/lib/category';
import { formatCents } from '@/lib/money';
import { dayLabel, today } from '@/lib/month';
import { nextPayday, ordinal } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { BillForm } from '../components/BillForm';
import { Card, EmptyState } from '../components/Card';
import { CardForm } from '../components/CardForm';
import { CategoryForm } from '../components/CategoryForm';
import { ResponsiveDialog } from '../components/ResponsiveDialog';
import { SortableList } from '../components/SortableList';
import {
  useBills,
  useCards,
  useCategories,
  useReorderBills,
  useReorderCards,
  useReorderCategories,
} from '../hooks/useBudgetData';
import type { Bill, Category, CreditCard } from '../types';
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
  const groups: { title: string; items: Category[] }[] = [
    { title: 'Spending', items: list.filter((c) => c.kind === 'expense' && !c.archived) },
    { title: 'Income', items: list.filter((c) => c.kind === 'income' && !c.archived) },
  ];
  const archived = list.filter((c) => c.archived);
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
          Categories group transactions and hold each month's plan. Bills and cards are below. Drag the grip to reorder.
        </p>
        <Button onClick={() => setEditing(null)} className="shrink-0">
          <Plus />
          New category
        </Button>
      </div>

      {groups.map((g) => (
        <Card key={g.title} title={g.title} className="overflow-hidden">
          {g.items.length === 0 ? (
            <EmptyState title={`No ${g.title.toLowerCase()} categories`} />
          ) : (
            <SortableList
              items={g.items}
              getId={(c) => c.id}
              getLabel={(c) => c.name}
              onReorder={saveOrder}
              renderItem={(c) => row(c, true)}
            />
          )}
        </Card>
      ))}

      <BillsSection categories={categories.data} />

      <CreditCardsSection />

      {archived.length > 0 && (
        <Card title="Archived categories" className="overflow-hidden">
          <ul className="m-0 mt-3 list-none p-0">
            {archived.map((c) => (
              <li key={c.id} className="border-t">
                {row(c, false)}
              </li>
            ))}
          </ul>
        </Card>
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

// "Every 2 weeks · next Fri, Dec 4" for a paycheck
function scheduleText(c: Category) {
  if (c.kind === 'income' && c.pay_date) return `Every 2 weeks · next ${dayLabel(nextPayday(c.pay_date, today()))}`;
  return undefined;
}

// Bills due each month, each paid from a spending category: add, edit, reorder, archive
function BillsSection({ categories }: { categories: Category[] }) {
  const bills = useBills();
  const reorder = useReorderBills();
  // undefined: closed; null: adding; a bill: editing it
  const [editing, setEditing] = React.useState<Bill | null | undefined>(undefined);
  const list = (bills.data ?? []).toSorted((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const active = list.filter((b) => !b.archived);
  const archived = list.filter((b) => b.archived);
  const categoryOf = new Map(categories.map((c) => [c.id, c]));

  const row = (b: Bill, withGrip: boolean) => {
    const category = categoryOf.get(b.category_id);
    return (
      <button
        type="button"
        onClick={() => setEditing(b)}
        className={cn(
          'flex min-h-14 w-full items-center gap-3 pr-4 text-left hover:bg-muted/40 active:bg-accent md:min-h-12 md:pr-6',
          withGrip ? 'pl-0' : 'pl-4 md:pl-6',
        )}
      >
        <CalendarClock
          className="size-4 shrink-0"
          style={category ? { color: categoryColor(category.color) } : undefined}
        />
        <span className="flex min-w-0 flex-1 flex-col py-2">
          <span className={cn('truncate font-medium', b.archived && 'text-muted-foreground')}>{b.name}</span>
          <span className="text-[13px] text-muted-foreground">
            Due on the {ordinal(b.due_day)} · {b.amount_cents ? formatCents(b.amount_cents) : 'amount varies'}
            {category ? ` · ${category.name}` : ''}
          </span>
        </span>
        {b.archived && <span className="text-[13px] text-muted-foreground">Archived</span>}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </button>
    );
  };

  return (
    <Card
      title="Bills"
      className="overflow-hidden"
      action={
        <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
          <Plus />
          New bill
        </Button>
      }
    >
      {bills.isPending ? (
        <div aria-busy="true" className="mt-3 h-14 animate-pulse border-t bg-muted/60" />
      ) : bills.isError ? (
        <EmptyState title="Couldn’t load bills">
          <Button variant="outline" className="mt-1" onClick={() => bills.refetch()}>
            Try again
          </Button>
        </EmptyState>
      ) : list.length === 0 ? (
        <EmptyState title="No bills yet">
          Add what’s due on the same day each month, like rent or the electric bill. The paycheck plan puts
          each one on its due date.
        </EmptyState>
      ) : (
        <>
          {active.length > 0 && (
            <SortableList
              items={active}
              getId={(b) => b.id}
              getLabel={(b) => b.name}
              onReorder={(ids) => reorder.mutate(ids, { onError: (err) => toast.error(err.message) })}
              renderItem={(b) => row(b, true)}
            />
          )}
          {archived.length > 0 && (
            <ul className="m-0 list-none p-0">
              {archived.map((b) => (
                <li key={b.id} className="border-t">
                  {row(b, false)}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ResponsiveDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? 'Edit bill' : 'New bill'}
      >
        {editing !== undefined && (
          <BillForm key={editing?.id ?? 'new'} bill={editing} onDone={() => setEditing(undefined)} />
        )}
      </ResponsiveDialog>
    </Card>
  );
}

// Cards transactions can be charged to: add, rename, recolor, reorder, remove
function CreditCardsSection() {
  const cards = useCards();
  const reorder = useReorderCards();
  // undefined: closed; null: adding; a card: editing it
  const [editing, setEditing] = React.useState<CreditCard | null | undefined>(undefined);
  const list = (cards.data ?? []).toSorted((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const active = list.filter((c) => !c.archived);
  const archived = list.filter((c) => c.archived);

  const row = (c: CreditCard, withGrip: boolean) => (
    <button
      type="button"
      onClick={() => setEditing(c)}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 pr-4 text-left hover:bg-muted/40 active:bg-accent md:min-h-12 md:pr-6',
        withGrip ? 'pl-0' : 'pl-4 md:pl-6',
      )}
    >
      <CreditCardIcon className="size-4 shrink-0" style={{ color: categoryColor(c.color) }} />
      <span className={cn('min-w-0 flex-1 truncate font-medium', c.archived && 'text-muted-foreground')}>
        {c.name}
      </span>
      {c.archived && <span className="text-[13px] text-muted-foreground">Archived</span>}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );

  return (
    <Card
      title="Credit cards"
      className="overflow-hidden"
      action={
        <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
          <Plus />
          New card
        </Button>
      }
    >
      {cards.isPending ? (
        <div aria-busy="true" className="mt-3 h-14 animate-pulse border-t bg-muted/60" />
      ) : cards.isError ? (
        <EmptyState title="Couldn’t load cards">
          <Button variant="outline" className="mt-1" onClick={() => cards.refetch()}>
            Try again
          </Button>
        </EmptyState>
      ) : list.length === 0 ? (
        <EmptyState title="No credit cards yet">
          Add the cards you pay with, then pick one when you add a transaction.
        </EmptyState>
      ) : (
        <>
          {active.length > 0 && (
            <SortableList
              items={active}
              getId={(c) => c.id}
              getLabel={(c) => c.name}
              onReorder={(ids) => reorder.mutate(ids, { onError: (err) => toast.error(err.message) })}
              renderItem={(c) => row(c, true)}
            />
          )}
          {archived.length > 0 && (
            <ul className="m-0 list-none p-0">
              {archived.map((c) => (
                <li key={c.id} className="border-t">
                  {row(c, false)}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ResponsiveDialog
        open={editing !== undefined}
        onOpenChange={(o) => !o && setEditing(undefined)}
        title={editing ? 'Edit card' : 'New card'}
      >
        {editing !== undefined && (
          <CardForm key={editing?.id ?? 'new'} card={editing} onDone={() => setEditing(undefined)} />
        )}
      </ResponsiveDialog>
    </Card>
  );
}
