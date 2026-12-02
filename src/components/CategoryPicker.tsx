import { swatchStyle } from '@/lib/category';
import { cn } from '@/lib/utils';
import type { Category, CategoryKind } from '../types';

interface Props {
  categories: Category[];
  kind: CategoryKind;
  value: string;
  onChange: (id: string) => void;
}

// Big tappable chips instead of a dropdown: one tap on a phone, recently used first
export function CategoryPicker({ categories, kind, value, onChange }: Props) {
  const options = categories
    .filter((c) => c.kind === kind && (!c.archived || c.id === value))
    .toSorted((a, b) => {
      if (a.last_used && b.last_used) return b.last_used.localeCompare(a.last_used);
      if (a.last_used || b.last_used) return a.last_used ? -1 : 1;
      return a.sort_order - b.sort_order;
    });

  if (options.length === 0) {
    return (
      <p className="m-0 text-sm text-muted-foreground">
        No {kind} categories yet. Add one on the Categories page.
      </p>
    );
  }

  return (
    <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-2">
      {options.map((c) => {
        const selected = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(c.id)}
            className={cn(
              'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.97] md:h-9 md:px-3 md:text-sm',
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-card hover:bg-accent',
            )}
          >
            <span className="size-2.5 rounded-[3px]" style={swatchStyle(c.color)} />
            {c.name}
          </button>
        );
      })}
    </div>
  );
}
