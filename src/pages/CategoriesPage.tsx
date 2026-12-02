import React from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Check, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { categoryColor, categoryPalette, swatchStyle } from '@/lib/category';
import { cn } from '@/lib/utils';
import { Card, EmptyState } from '../components/Card';
import { Field } from '../components/Field';
import { ResponsiveDialog } from '../components/ResponsiveDialog';
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from '../hooks/useBudgetData';
import type { Category, CategoryKind } from '../types';
import { PageError, PageLoading } from './PageStatus';

export function CategoriesPage() {
  const categories = useCategories();
  // undefined: closed; null: adding; a category: editing it
  const [editing, setEditing] = React.useState<Category | null | undefined>(undefined);

  if (categories.isPending) return <PageLoading />;
  if (categories.isError) return <PageError error={categories.error} onRetry={categories.refetch} />;

  const list = categories.data;
  const groups: { title: string; items: Category[] }[] = [
    { title: 'Spending', items: list.filter((c) => c.kind === 'expense' && !c.archived) },
    { title: 'Income', items: list.filter((c) => c.kind === 'income' && !c.archived) },
    { title: 'Archived', items: list.filter((c) => c.archived) },
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-sm text-muted-foreground">
          Categories group transactions and hold each month's plan.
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
              ) : (
                <ul className="m-0 mt-3 list-none p-0">
                  {g.items.map((c) => (
                    <li key={c.id} className="border-t">
                      <button
                        type="button"
                        onClick={() => setEditing(c)}
                        className="flex min-h-14 w-full items-center gap-3 px-4 text-left hover:bg-muted/40 active:bg-accent md:min-h-12 md:px-6"
                      >
                        <span className="size-3.5 shrink-0 rounded-[4px]" style={swatchStyle(c.color)} />
                        <span className={cn('flex-1 font-medium', c.archived && 'text-muted-foreground')}>
                          {c.name}
                        </span>
                        {c.archived && (
                          <span className="text-[13px] text-muted-foreground capitalize">{c.kind}</span>
                        )}
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </button>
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

function CategoryForm({ category, onDone }: { category: Category | null; onDone: () => void }) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const remove = useDeleteCategory();
  const [name, setName] = React.useState(category?.name ?? '');
  const [kind, setKind] = React.useState<CategoryKind>(category?.kind ?? 'expense');
  const [color, setColor] = React.useState(category?.color ?? categoryPalette[0]);
  const [submitted, setSubmitted] = React.useState(false);
  const nameError = name.trim() ? undefined : 'Give it a name';
  const fail = (err: Error) => toast.error(err.message);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (nameError) return;
    if (category) {
      update.mutate({ id: category.id, name: name.trim(), color }, { onSuccess: onDone, onError: fail });
    } else {
      create.mutate({ name: name.trim(), kind, color }, { onSuccess: onDone, onError: fail });
    }
  };

  const toggleArchived = () =>
    category &&
    update.mutate(
      { id: category.id, archived: !category.archived },
      {
        onSuccess: () => {
          toast(category.archived ? `${category.name} restored` : `${category.name} archived`);
          onDone();
        },
        onError: fail,
      },
    );

  const destroy = () =>
    category &&
    remove.mutate(category.id, {
      onSuccess: () => {
        toast(`${category.name} deleted`);
        onDone();
      },
      onError: fail,
    });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Name" htmlFor="cat-name" error={submitted ? nameError : undefined}>
        <Input
          id="cat-name"
          value={name}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="words"
          autoFocus={!category}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={submitted && !!nameError}
        />
      </Field>

      {!category && (
        <Field label="Type">
          <ToggleGroup
            type="single"
            value={kind}
            onValueChange={(v) => v && setKind(v as CategoryKind)}
            aria-label="Type"
            className="grid w-full grid-cols-2 rounded-lg bg-muted p-1"
          >
            {(['expense', 'income'] as const).map((k) => (
              <ToggleGroupItem
                key={k}
                value={k}
                className="h-10 rounded-md! text-[15px] font-medium text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm md:h-8 md:text-sm"
              >
                {k === 'expense' ? 'Spending' : 'Income'}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
      )}

      <Field label="Color">
        <div role="radiogroup" aria-label="Color" className="grid grid-cols-6 gap-2">
          {categoryPalette.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              onClick={() => setColor(c)}
              className="flex aspect-square min-h-11 items-center justify-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-9"
              style={{ backgroundColor: categoryColor(c) }}
            >
              {color === c && <Check className="size-5 text-white drop-shadow" />}
            </button>
          ))}
        </div>
      </Field>

      <div className="flex flex-col-reverse gap-2 pt-1 md:flex-row md:items-center">
        {category && (
          <>
            {category.in_use ? (
              <Button type="button" variant="ghost" onClick={toggleArchived} className="md:mr-auto">
                {category.archived ? <ArchiveRestore /> : <Archive />}
                {category.archived ? 'Restore' : 'Archive'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                onClick={destroy}
                className="text-destructive hover:text-destructive md:mr-auto"
              >
                <Trash2 />
                Delete
              </Button>
            )}
          </>
        )}
        <Button type="button" variant="outline" className="max-md:hidden md:ml-auto" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="lg" className="md:h-9 md:px-3" disabled={create.isPending || update.isPending}>
          {category ? 'Save changes' : 'Add category'}
        </Button>
      </div>
      {category?.in_use && !category.archived && (
        <p className="m-0 text-xs text-muted-foreground">
          This category has transactions, so it can be archived but not deleted. Archived
          categories keep their history and stop showing up when you add transactions.
        </p>
      )}
    </form>
  );
}
