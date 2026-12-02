import React from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { categoryPalette } from '@/lib/category';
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
  const nameError = name.trim() ? undefined : 'Give it a name, like “Amex Gold”';
  const fail = (err: Error) => toast.error(err.message);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (nameError) return;
    if (card) {
      update.mutate({ id: card.id, name: name.trim(), color }, { onSuccess: onDone, onError: fail });
    } else {
      create.mutate(
        { name: name.trim(), color },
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
