import React from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { centsToInput, parseDollarsToCents } from '@/lib/money';
import { ordinal } from '@/lib/schedule';
import { useAmountField } from '../hooks/useAmountField';
import { useCategories, useCreateBill, useDeleteBill, useUpdateBill } from '../hooks/useBudgetData';
import type { Bill } from '../types';
import { CategoryPicker } from './CategoryPicker';
import { Field } from './Field';

// Add a bill (bill = null) or edit one: name, the spending category it's paid
// from, its usual amount and its due day. Bills that were paid are archived
// rather than deleted, so past payments keep their bill.
export function BillForm({ bill, onDone }: { bill: Bill | null; onDone: () => void }) {
  const categories = useCategories();
  const create = useCreateBill();
  const update = useUpdateBill();
  const remove = useDeleteBill();
  const [name, setName] = React.useState(bill?.name ?? '');
  const [categoryId, setCategoryId] = React.useState(bill?.category_id ?? '');
  const [amount, setAmount] = React.useState(bill?.amount_cents ? centsToInput(bill.amount_cents) : '');
  const [dueDay, setDueDay] = React.useState(bill ? String(bill.due_day) : '');
  const [submitted, setSubmitted] = React.useState(false);
  const amountField = useAmountField(amount, setAmount);

  const nameError = name.trim() ? undefined : 'Give it a name, like “Electric”';
  const categoryError = categories.data?.some((c) => c.id === categoryId && c.kind === 'expense')
    ? undefined
    : 'Pick the category it’s paid from';
  const amountCents = amount.trim() ? parseDollarsToCents(amount) : null;
  const amountError =
    amount.trim() && (amountCents === null || amountCents === 0) ? 'Enter an amount, like 120, or leave it blank' : undefined;
  const day = Number(dueDay);
  const dueDayError = dueDay.trim() && Number.isInteger(day) && day >= 1 && day <= 31 ? undefined : 'Pick a day from 1 to 31';
  const fail = (err: Error) => toast.error(err.message);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (nameError || categoryError || amountError || dueDayError) return;
    const fields = { name: name.trim(), category_id: categoryId, amount_cents: amountCents || null, due_day: day };
    if (bill) {
      update.mutate({ id: bill.id, ...fields }, { onSuccess: onDone, onError: fail });
    } else {
      create.mutate(fields, {
        onSuccess: (b) => {
          toast(`${b.name} added`);
          onDone();
        },
        onError: fail,
      });
    }
  };

  const toggleArchived = () =>
    bill &&
    update.mutate(
      { id: bill.id, archived: !bill.archived },
      {
        onSuccess: () => {
          toast(bill.archived ? `${bill.name} restored` : `${bill.name} archived`);
          onDone();
        },
        onError: fail,
      },
    );

  const destroy = () =>
    bill &&
    remove.mutate(bill.id, {
      onSuccess: () => {
        toast(`${bill.name} deleted`);
        onDone();
      },
      onError: fail,
    });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Name" htmlFor="bill-name" error={submitted ? nameError : undefined}>
        <Input
          id="bill-name"
          value={name}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="words"
          autoFocus={!bill}
          placeholder="Electric"
          onChange={(e) => setName(e.target.value)}
          aria-invalid={submitted && !!nameError}
        />
      </Field>

      <Field label="Paid from" error={submitted ? categoryError : undefined}>
        <CategoryPicker
          categories={categories.data ?? []}
          kind="expense"
          value={categoryId}
          onChange={setCategoryId}
        />
      </Field>

      <Field label="Due day" htmlFor="bill-due-day" error={submitted ? dueDayError : undefined}>
        <div className="flex items-center gap-3">
          <Input
            id="bill-due-day"
            inputMode="numeric"
            placeholder="—"
            value={dueDay}
            maxLength={2}
            autoComplete="off"
            onChange={(e) => setDueDay(e.target.value.replace(/\D/g, ''))}
            aria-invalid={submitted && !!dueDayError}
            aria-describedby="bill-due-day-hint"
            className="w-20 text-center tabular"
          />
          <span id="bill-due-day-hint" className="text-[13px] text-muted-foreground">
            {dueDayError
              ? 'Day of the month it’s due'
              : `Due on the ${ordinal(day)} of each month${day > 28 ? ' (or the last day)' : ''}`}
          </span>
        </div>
      </Field>

      <Field label="Usual amount" htmlFor="bill-amount" error={submitted ? amountError : undefined}>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          >
            $
          </span>
          <Input
            id="bill-amount"
            inputMode="decimal"
            autoComplete="off"
            {...amountField}
            aria-invalid={submitted && !!amountError}
            className="pl-6 tabular"
          />
        </div>
        <span className="text-[13px] text-muted-foreground">
          Leave blank if it changes every month. A category with no amount typed in on the Budget page
          plans for what its bills add up to.
        </span>
      </Field>

      <div className="flex flex-col-reverse gap-2 pt-1 md:flex-row md:items-center">
        {bill &&
          (bill.in_use ? (
            <Button type="button" variant="ghost" onClick={toggleArchived} className="md:mr-auto">
              {bill.archived ? <ArchiveRestore /> : <Archive />}
              {bill.archived ? 'Restore' : 'Archive'}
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
          ))}
        <Button type="button" variant="outline" className="max-md:hidden md:ml-auto" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="lg" className="md:h-9 md:px-3" disabled={create.isPending || update.isPending}>
          {bill ? 'Save changes' : 'Add bill'}
        </Button>
      </div>
      {bill?.in_use && !bill.archived && (
        <p className="m-0 text-xs text-muted-foreground">
          Transactions paid this bill, so it can be archived but not deleted. Archived bills keep their
          payments and stop showing up in new months.
        </p>
      )}
    </form>
  );
}
