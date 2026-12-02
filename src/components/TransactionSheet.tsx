import React from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { centsToInput, parseDollarsToCents } from '@/lib/money';
import { defaultDateFor } from '@/lib/month';
import { tapFeedback } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { useBills, useCards, useCategories, useSaveTransaction } from '../hooks/useBudgetData';
import { useAmountField } from '../hooks/useAmountField';
import { useDeleteWithUndo } from '../hooks/useDeleteWithUndo';
import { useMonth } from '../hooks/useMonth';
import type { CategoryKind, Transaction } from '../types';
import { BillPicker } from './BillPicker';
import { CardPicker } from './CardPicker';
import { CategoryPicker } from './CategoryPicker';
import { DatePicker } from './DatePicker';
import { Field } from './Field';
import { ResponsiveDialog } from './ResponsiveDialog';

interface Props {
  open: boolean;
  // The transaction being edited; undefined adds a new one
  transaction?: Transaction;
  onClose: () => void;
}

export function TransactionSheet({ open, transaction, onClose }: Props) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={transaction ? 'Edit transaction' : 'Add transaction'}
    >
      {/* Keyed so each open starts from fresh form state */}
      {open && <TransactionForm key={transaction?.id ?? 'new'} transaction={transaction} onDone={onClose} />}
    </ResponsiveDialog>
  );
}

function TransactionForm({ transaction, onDone }: { transaction?: Transaction; onDone: () => void }) {
  const [month] = useMonth();
  const categories = useCategories();
  const cards = useCards();
  const bills = useBills();
  const save = useSaveTransaction();
  const deleteWithUndo = useDeleteWithUndo();

  const [kind, setKind] = React.useState<CategoryKind>(transaction?.category_kind ?? 'expense');
  const [amount, setAmount] = React.useState(
    transaction ? centsToInput(Math.abs(transaction.amount_cents)) : '',
  );
  // A negative amount runs against the category: a refund on an expense, a
  // correction to income
  const [negative, setNegative] = React.useState((transaction?.amount_cents ?? 0) < 0);
  const [categoryId, setCategoryId] = React.useState(transaction?.category_id ?? '');
  const [cardId, setCardId] = React.useState<string | null>(transaction?.card_id ?? null);
  const [billId, setBillId] = React.useState<string | null>(transaction?.bill_id ?? null);
  // The picked category's bills: active ones, plus the one already paid
  const categoryBills = (bills.data ?? []).filter(
    (b) => b.category_id === categoryId && (!b.archived || b.id === billId),
  );
  // A new category starts with no bill, or its only bill when it has just one
  const pickCategory = (id: string) => {
    setCategoryId(id);
    const own = (bills.data ?? []).filter((b) => b.category_id === id && !b.archived);
    setBillId(own.length === 1 ? own[0].id : null);
  };
  const [date, setDate] = React.useState(transaction?.date ?? defaultDateFor(month));
  const [payee, setPayee] = React.useState(transaction?.payee ?? '');
  const [note, setNote] = React.useState(transaction?.note ?? '');
  const [submitted, setSubmitted] = React.useState(false);

  const amountField = useAmountField(amount, setAmount);
  const magnitude = parseDollarsToCents(amount);
  const cents = magnitude === null ? null : negative ? -magnitude : magnitude;
  const amountError = cents === null || cents === 0 ? 'Enter an amount, like 12.50' : undefined;
  const categoryOfKind = categories.data?.find((c) => c.id === categoryId)?.kind === kind;
  const categoryError = categoryOfKind ? undefined : 'Pick a category';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (amountError || categoryError || cents === null) return;
    save.mutate(
      {
        id: transaction?.id,
        input: {
          date,
          amount_cents: cents,
          category_id: categoryId,
          card_id: cardId,
          // Only a bill of the category picked, and only for spending
          bill_id: kind === 'expense' && categoryBills.some((b) => b.id === billId) ? billId : null,
          payee: payee.trim() || null,
          note: note.trim() || null,
        },
      },
      {
        onSuccess: () => {
          tapFeedback();
          toast.success(transaction ? 'Transaction updated' : 'Transaction added');
          onDone();
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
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
            className="h-10 rounded-md! text-[15px] font-medium capitalize text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm md:h-8 md:text-sm"
          >
            {k}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <Field label="Amount" htmlFor="tx-amount" error={submitted ? amountError : undefined}>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-2xl font-semibold text-muted-foreground"
          >
            {negative ? '−$' : '$'}
          </span>
          <Input
            id="tx-amount"
            inputMode="decimal"
            enterKeyHint="next"
            autoComplete="off"
            placeholder="0.00"
            // Straight to the number pad when adding; editing keeps the keyboard down
            autoFocus={!transaction}
            {...amountField}
            // Typing "-" flips the sign (phone number pads have no minus key: use the button)
            onKeyDown={(e) => {
              if (e.key === '-') {
                e.preventDefault();
                setNegative((n) => !n);
              }
            }}
            aria-invalid={submitted && !!amountError}
            className={cn(
              'h-14 pr-24 text-2xl! font-semibold tabular md:h-12',
              negative ? 'pl-12' : 'pl-8',
            )}
          />
          <button
            type="button"
            aria-pressed={negative}
            onClick={() => setNegative((n) => !n)}
            className={cn(
              'absolute top-1/2 right-2 -translate-y-1/2 rounded-md border px-2.5 py-1 text-sm font-medium transition-colors',
              negative
                ? 'border-transparent bg-foreground text-background'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {kind === 'expense' ? 'Refund' : 'Negative'}
          </button>
        </div>
        {negative && (
          <p className="m-0 text-xs text-muted-foreground">
            {kind === 'expense'
              ? 'Money back: this lowers what the category has spent.'
              : 'Taken back: this lowers what the category has earned.'}
          </p>
        )}
      </Field>

      <Field label="Category" error={submitted ? categoryError : undefined}>
        <CategoryPicker
          categories={categories.data ?? []}
          kind={kind}
          value={categoryId}
          onChange={pickCategory}
        />
      </Field>

      {kind === 'expense' && categoryOfKind && categoryBills.length > 0 && (
        <Field label="Bill">
          <BillPicker bills={categoryBills} value={billId} onChange={setBillId} />
        </Field>
      )}

      {/* Only once there are cards to pick from (or this one already has one) */}
      {((cards.data ?? []).some((c) => !c.archived) || cardId) && (
        <Field label="Card">
          <CardPicker cards={cards.data ?? []} value={cardId} onChange={setCardId} />
        </Field>
      )}

      <Field label="Date" htmlFor="tx-date">
        <DatePicker id="tx-date" value={date} onChange={setDate} />
      </Field>

      <Field label="Payee" htmlFor="tx-payee">
        <Input
          id="tx-payee"
          value={payee}
          maxLength={200}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="next"
          onChange={(e) => setPayee(e.target.value)}
        />
      </Field>

      <Field label="Note (optional)" htmlFor="tx-note">
        <Input
          id="tx-note"
          value={note}
          maxLength={500}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>

      <div className="flex flex-col-reverse gap-2 pt-1 md:flex-row md:items-center">
        {transaction && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive md:mr-auto"
            onClick={() => {
              deleteWithUndo(transaction);
              onDone();
            }}
          >
            <Trash2 />
            Delete
          </Button>
        )}
        <Button type="button" variant="outline" className="max-md:hidden md:ml-auto" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="lg" className="md:h-9 md:px-3" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : transaction ? 'Save changes' : 'Save transaction'}
        </Button>
      </div>
    </form>
  );
}
