import React from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface Props {
  id: string;
  label: string;
  day: number | null;
  onSave: (day: number | null) => Promise<unknown>;
  className?: string;
}

// A bill's day of the month (1-31, blank for none). Saves when you leave the
// field or press Enter/Done, like PlanInput.
export function DueDayInput({ id, label, day, onSave, className }: Props) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const handled = React.useRef(false);
  const value = draft ?? (day ? String(day) : '');

  const commit = () => {
    if (draft === null || handled.current) return;
    handled.current = true;
    const next = draft.trim() === '' ? null : Number(draft);
    if (next !== null && !(Number.isInteger(next) && next >= 1 && next <= 31)) {
      toast.error('Enter a day from 1 to 31, or leave it blank');
      setDraft(null);
      return;
    }
    if (next === day) {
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
      <input
        id={id}
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        placeholder="—"
        maxLength={2}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          handled.current = false;
          setDraft(e.target.value.replace(/\D/g, ''));
        }}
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
        className="h-11 w-full rounded-md border border-input bg-transparent px-1 text-center text-base font-medium tabular outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9 md:text-sm dark:bg-input/30"
      />
    </div>
  );
}
