import React from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { categoryPalette } from '@/lib/category';
import { centsToInput, parseDollarsToCents } from '@/lib/money';
import { dayLabel, today } from '@/lib/month';
import { nextPayday, ordinal } from '@/lib/schedule';
import { useAmountField } from '../hooks/useAmountField';
import { useCreateCategory, useDeleteCategory, useUpdateCategory } from '../hooks/useBudgetData';
import type { Category, CategoryKind } from '../types';
import { ColorWheel } from './ColorWheel';
import { DatePicker } from './DatePicker';
import { Field } from './Field';

// Add a category (category = null) or edit one: name, type, due day or payday, color.
// Used on the Categories page and from the phone's "+" button.
export function CategoryForm({ category, onDone }: { category: Category | null; onDone: () => void }) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const remove = useDeleteCategory();
  const [name, setName] = React.useState(category?.name ?? '');
  const [kind, setKind] = React.useState<CategoryKind>(category?.kind ?? 'expense');
  const [color, setColor] = React.useState(category?.color ?? categoryPalette[0]);
  const [dueDay, setDueDay] = React.useState(category?.due_day ? String(category.due_day) : '');
  const [payDate, setPayDate] = React.useState(category?.pay_date ?? '');
  const [paycheck, setPaycheck] = React.useState(
    category?.paycheck_cents ? centsToInput(category.paycheck_cents) : '',
  );
  const paycheckField = useAmountField(paycheck, setPaycheck);
  const paycheckCents = paycheck.trim() ? parseDollarsToCents(paycheck) : null;
  const paycheckError =
    paycheck.trim() && (paycheckCents === null || paycheckCents === 0) ? 'Enter an amount, like 2600' : undefined;
  const [submitted, setSubmitted] = React.useState(false);
  const nameError = name.trim() ? undefined : 'Give it a name';
  const dueDayNumber = dueDay.trim() ? Number(dueDay) : null;
  const dueDayError =
    dueDayNumber === null || (Number.isInteger(dueDayNumber) && dueDayNumber >= 1 && dueDayNumber <= 31)
      ? undefined
      : 'Pick a day from 1 to 31';
  const fail = (err: Error) => toast.error(err.message);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (nameError || dueDayError || (kind === 'income' && payDate && paycheckError)) return;
    // Only the field for this kind is sent; the other stays empty
    const schedule =
      kind === 'expense'
        ? { due_day: dueDayNumber }
        : { pay_date: payDate || null, paycheck_cents: payDate ? paycheckCents || null : null };
    if (category) {
      update.mutate(
        { id: category.id, name: name.trim(), color, ...schedule },
        { onSuccess: onDone, onError: fail },
      );
    } else {
      create.mutate(
        { name: name.trim(), kind, color, ...schedule },
        {
          onSuccess: (c) => {
            toast(`${c.name} added`);
            onDone();
          },
          onError: fail,
        },
      );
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

      {kind === 'expense' ? (
        <Field label="Due day (bills only)" htmlFor="cat-due-day" error={submitted ? dueDayError : undefined}>
          <div className="flex items-center gap-3">
            <Input
              id="cat-due-day"
              inputMode="numeric"
              placeholder="—"
              value={dueDay}
              maxLength={2}
              autoComplete="off"
              onChange={(e) => setDueDay(e.target.value.replace(/\D/g, ''))}
              aria-invalid={submitted && !!dueDayError}
              aria-describedby="cat-due-day-hint"
              className="w-20 text-center tabular"
            />
            <span id="cat-due-day-hint" className="text-[13px] text-muted-foreground">
              {dueDayNumber && !dueDayError
                ? `Due on the ${ordinal(dueDayNumber)} of each month${dueDayNumber > 28 ? ' (or the last day)' : ''}`
                : 'Day of the month it’s due. Leave blank if it’s not a bill.'}
            </span>
          </div>
        </Field>
      ) : (
        <Field label="Payday (every two weeks)" htmlFor="cat-pay-date">
          <div className="flex items-center gap-2">
            <DatePicker id="cat-pay-date" value={payDate} onChange={setPayDate} className="flex-1" />
            {payDate && (
              <Button type="button" variant="ghost" size="icon" aria-label="No payday" onClick={() => setPayDate('')}>
                <X />
              </Button>
            )}
          </div>
          <span className="text-[13px] text-muted-foreground">
            {payDate
              ? `Paid every other ${dayLabel(payDate).split(',')[0]}, next on ${dayLabel(nextPayday(payDate, today()))}`
              : 'Any recent or upcoming payday. Leave blank if it’s not a regular paycheck.'}
          </span>
        </Field>
      )}

      {kind === 'income' && payDate && (
        <Field label="Amount per paycheck" htmlFor="cat-paycheck" error={submitted ? paycheckError : undefined}>
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            >
              $
            </span>
            <Input
              id="cat-paycheck"
              inputMode="decimal"
              autoComplete="off"
              {...paycheckField}
              aria-invalid={submitted && !!paycheckError}
              className="pl-6 tabular"
            />
          </div>
          <span className="text-[13px] text-muted-foreground">
            Each month expects this times its paydays (three in some months), unless you type a different
            amount on the Budget page.
          </span>
        </Field>
      )}

      <Field label="Color">
        <ColorWheel value={color} onChange={setColor} />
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
