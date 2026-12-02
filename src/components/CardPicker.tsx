import { CreditCard as CardIcon } from 'lucide-react';
import { swatchStyle } from '@/lib/category';
import { cn } from '@/lib/utils';
import type { CreditCard } from '../types';

interface Props {
  cards: CreditCard[];
  value: string | null; // null: no card
  onChange: (id: string | null) => void;
}

const chip =
  'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.97] md:h-9 md:px-3 md:text-sm';

// Which card a transaction went on, as one-tap chips like the category picker.
// "No card" is cash or debit. Archived cards only show if already picked.
export function CardPicker({ cards, value, onChange }: Props) {
  const options = cards
    .filter((c) => !c.archived || c.id === value)
    .toSorted((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const option = (id: string | null, label: string, color?: string) => {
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
        {color ? (
          <span className="size-2.5 rounded-[3px]" style={swatchStyle(color)} />
        ) : (
          <CardIcon className="size-4 opacity-60" />
        )}
        {label}
      </button>
    );
  };
  return (
    <div role="radiogroup" aria-label="Card" className="flex flex-wrap gap-2">
      {option(null, 'No card')}
      {options.map((c) => option(c.id, c.name, c.color))}
    </div>
  );
}
