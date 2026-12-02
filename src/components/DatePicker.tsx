import React from 'react';
import { format, parse } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useIsDesktop } from '@/lib/useMediaQuery';
import { cn } from '@/lib/utils';

interface Props {
  value: string; // 'YYYY-MM-DD'
  onChange: (val: string) => void;
  id?: string;
  className?: string;
}

const fieldClass =
  'h-11 w-full justify-start px-3 text-base font-normal md:h-9 md:text-sm';

// Desktop: a button that opens a month calendar. Phones: the native date wheel,
// which is what people expect there.
export function DatePicker({ value, onChange, id, className }: Props) {
  const [open, setOpen] = React.useState(false);
  const isDesktop = useIsDesktop();
  const date = value ? parse(value, 'yyyy-MM-dd', new Date()) : undefined;

  if (!isDesktop) {
    return (
      <input
        id={id}
        type="date"
        value={value}
        required
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className={cn(
          'flex h-11 w-full min-w-0 appearance-none items-center rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30',
          className,
        )}
      />
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} variant="outline" className={cn(fieldClass, className)}>
          <CalendarIcon className="text-muted-foreground" />
          {date ? format(date, 'MMM d, yyyy') : <span className="text-muted-foreground">Pick a date</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date}
          onSelect={(d) => {
            if (d) onChange(format(d, 'yyyy-MM-dd'));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
