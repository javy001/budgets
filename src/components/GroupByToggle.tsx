import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useCards } from '../hooks/useBudgetData';
import { useGroupBy, type GroupBy } from '../hooks/useGroupBy';

// "Category | Card": how spending is grouped. Hidden until there's a card.
export function GroupByToggle() {
  const [group, setGroup] = useGroupBy();
  const cards = useCards();
  if (!cards.data?.length && group === 'category') return null;
  return (
    <ToggleGroup
      type="single"
      value={group}
      onValueChange={(v) => v && setGroup(v as GroupBy)}
      aria-label="Group spending by"
      className="rounded-lg bg-muted p-0.5"
    >
      {(['category', 'card'] as const).map((g) => (
        <ToggleGroupItem
          key={g}
          value={g}
          className="h-8 rounded-md! px-3 text-[13px] font-medium text-muted-foreground capitalize data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm md:h-7"
        >
          By {g}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
