import React from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { categoryPalette } from '@/lib/category';
import { ordinal } from '@/lib/schedule';
import { useCreateCard, useDeleteCard, useUpdateCard } from '../hooks/useBudgetData';
import type { CreditCard } from '../types';
import { ColorWheel } from './ColorWheel';
import { Field } from './Field';

// Add a credit card (card = null) or edit one. Cards with transactions are
// archived rather than deleted, so past spending keeps its card.
export function CardForm({ card, onDone }: { card: CreditCard | null; onDone: () => void }) {
  const create = useCreateCard();
  const update = useUpdateCard();
  const remove = useDeleteCard();
  const [name, setName] = React.useState(card?.name ?? '');
  const [color, setColor] = React.useState(card?.color ?? categoryPalette[2]);
  const [submitted, setSubmitted] = React.useState(false);
  const [statementDay, setStatementDay] = React.useState(card?.statement_day ? String(card.statement_day) : '');
  const [paymentDay, setPaymentDay] = React.useState(card?.payment_day ? String(card.payment_day) : '');
  const nameError = name.trim() ? undefined : 'Give it a name, like “Amex Gold”';
  const statement = dayOrNull(statementDay);
  const payment = dayOrNull(paymentDay);
  const billingError =
    statement === undefined || payment === undefined
      ? 'Pick days from 1 to 31'
      : (statement === null) !== (payment === null)
        ? 'Fill in both days, or leave both blank'
        : undefined;
  const fail = (err: Error) => toast.error(err.message);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (nameError || billingError) return;
    const fields = { name: name.trim(), color, statement_day: statement ?? null, payment_day: payment ?? null };
    if (card) {
      update.mutate({ id: card.id, ...fields }, { onSuccess: onDone, onError: fail });
    } else {
      create.mutate(
        fields,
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
    card &&
    update.mutate(
      { id: card.id, archived: !card.archived },
      {
        onSuccess: () => {
          toast(card.archived ? `${card.name} restored` : `${card.name} archived`);
          onDone();
        },
        onError: fail,
      },
    );

  const destroy = () =>
    card &&
    remove.mutate(card.id, {
      onSuccess: () => {
        toast(`${card.name} removed`);
        onDone();
      },
      onError: fail,
    });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Name" htmlFor="card-name" error={submitted ? nameError : undefined}>
        <Input
          id="card-name"
          value={name}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="words"
          autoFocus={!card}
          placeholder="Amex Gold"
          onChange={(e) => setName(e.target.value)}
          aria-invalid={submitted && !!nameError}
        />
      </Field>

      <Field
        label="Billing (to plan for the payment)"
        htmlFor="card-statement-day"
        error={submitted ? billingError : undefined}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
          <span className="text-muted-foreground">Statement closes on day</span>
          <DayInput id="card-statement-day" label="Statement closing day" value={statementDay} onChange={setStatementDay} />
          <span className="text-muted-foreground">and is due on day</span>
          <DayInput id="card-payment-day" label="Payment due day" value={paymentDay} onChange={setPaymentDay} />
        </div>
        <p id="card-billing-hint" className="m-0 text-[13px] text-muted-foreground">
          {statement && payment && !billingError
            ? `Charges through the ${ordinal(statement)} are paid on the next ${ordinal(payment)}. Spending still counts the day it happens; the paycheck plan takes the cash out on the due date.`
            : 'Leave blank to count this card’s charges as cash on the day. Don’t enter card payments as transactions: the app pays each statement in full on its due date.'}
        </p>
      </Field>

      <Field label="Color">
        <ColorWheel value={color} onChange={setColor} />
      </Field>

      <div className="flex flex-col-reverse gap-2 pt-1 md:flex-row md:items-center">
        {card &&
          (card.in_use ? (
            <Button type="button" variant="ghost" onClick={toggleArchived} className="md:mr-auto">
              {card.archived ? <ArchiveRestore /> : <Archive />}
              {card.archived ? 'Restore' : 'Archive'}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              onClick={destroy}
              className="text-destructive hover:text-destructive md:mr-auto"
            >
              <Trash2 />
              Remove
            </Button>
          ))}
        <Button type="button" variant="outline" className="max-md:hidden md:ml-auto" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="lg" className="md:h-9 md:px-3" disabled={create.isPending || update.isPending}>
          {card ? 'Save changes' : 'Add card'}
        </Button>
      </div>
      {card?.in_use && !card.archived && (
        <p className="m-0 text-xs text-muted-foreground">
          This card has transactions, so it can be archived but not removed. Archived cards keep their
          history and stop showing up when you add transactions.
        </p>
      )}
    </form>
  );
}

// A day of the month typed in: null when blank, undefined when it isn't 1 to 31
function dayOrNull(text: string) {
  if (!text.trim()) return null;
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : undefined;
}

function DayInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Input
      id={id}
      aria-label={label}
      aria-describedby="card-billing-hint"
      inputMode="numeric"
      placeholder="—"
      value={value}
      maxLength={2}
      autoComplete="off"
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      className="w-16 text-center tabular"
    />
  );
}
