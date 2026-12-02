import { CalendarClock } from 'lucide-react';
import { ordinal } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { Bill } from '../types';

interface Props {
  bills: Bill[]; // the picked category's bills
  value: string | null; // null: not a bill payment
  onChange: (id: string | null) => void;
}

const chip =
  'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.97] md:h-9 md:px-3 md:text-sm';

// Which of the category's bills a transaction paid, as one-tap chips like the
// card picker. "Not a bill" is everyday spending in the category.
export function BillPicker({ bills, value, onChange }: Props) {
  const options = bills.toSorted((a, b) => a.due_day - b.due_day || a.name.localeCompare(b.name));
  const option = (id: string | null, label: string, hint?: string) => {
    const selected = value === id;
    return (
      <button
        key={id ?? 'none'}
        type="button"
        role="radio"
        aria-checked={selected}
        onClick={() => onChange(id)}
        className={cn(chip, selected ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent')}
      >
        {id && <CalendarClock className="size-4 opacity-60" />}
        {label}
        {hint && <span className={cn('text-xs', selected ? 'opacity-80' : 'text-muted-foreground')}>{hint}</span>}
      </button>
    );
  };
  return (
    <div role="radiogroup" aria-label="Bill" className="flex flex-wrap gap-2">
      {option(null, 'Not a bill')}
      {options.map((b) => option(b.id, b.name, ordinal(b.due_day)))}
    </div>
  );
}
