import React from 'react';
import { toast } from 'sonner';
import { centsToInput, parseDollarsToCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useAmountField } from '../hooks/useAmountField';

interface Props {
  id: string;
  label: string;
  cents: number;
  onSave: (cents: number) => Promise<unknown>;
  className?: string;
}

// An amount that saves when you leave the field or press Enter/Done
export function PlanInput({ id, label, cents, onSave, className }: Props) {
  const [draft, setDraft] = React.useState<string | null>(null);
  // Set once a draft is saved (or dropped) so Enter followed by blur doesn't save twice
  const handled = React.useRef(false);
  const value = draft ?? centsToInput(cents);
  const field = useAmountField(value, (text) => {
    handled.current = false;
    setDraft(text);
  });

  const commit = () => {
    if (draft === null || handled.current) return;
    handled.current = true;
    const next = parseDollarsToCents(draft === '' ? '0' : draft);
    if (next === null) {
      toast.error('Enter an amount, like 250 or 250.00');
      setDraft(null);
      return;
    }
    if (next === cents) {
      setDraft(null);
      return;
    }
    onSave(next)
      .catch((err: Error) => toast.error(err.message))
      .finally(() => setDraft(null));
  };

  return (
    <div className={cn('relative', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground">
        $
      </span>
      <input
        id={id}
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        {...field}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit();
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') {
            handled.current = true;
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
        className="h-11 w-full rounded-md border border-input bg-transparent pr-2.5 pl-6 text-right text-base font-medium tabular outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9 md:text-sm dark:bg-input/30"
      />
    </div>
  );
}
