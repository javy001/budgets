import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { currentMonth, monthLabel, shiftMonth } from '@/lib/month';
import { useMonth } from '../hooks/useMonth';

export function MonthSwitcher() {
  const [month, setMonth] = useMonth();
  const isCurrent = month === currentMonth();
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Previous month"
        onClick={() => setMonth(shiftMonth(month, -1))}
      >
        <ChevronLeft className="size-5 md:size-4" />
      </Button>
      <button
        type="button"
        onClick={() => setMonth(currentMonth())}
        disabled={isCurrent}
        title={isCurrent ? undefined : 'Back to this month'}
        className="min-w-[8.5rem] rounded-md px-1 text-center text-[15px] font-semibold tabular outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default md:text-sm"
        aria-live="polite"
      >
        {monthLabel(month)}
      </button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Next month"
        onClick={() => setMonth(shiftMonth(month, 1))}
      >
        <ChevronRight className="size-5 md:size-4" />
      </Button>
    </div>
  );
}
