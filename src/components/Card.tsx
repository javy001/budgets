import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Card({
  title,
  action,
  className,
  children,
  ...props
}: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
} & React.ComponentProps<'section'>) {
  return (
    <section
      className={cn('rounded-xl border bg-card text-card-foreground', className)}
      {...props}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 md:px-6 md:pt-5">
          {title && <h2 className="m-0 text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatTile({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border bg-card p-4 md:p-5">
      <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
      <span className="mt-1 truncate text-xl font-semibold tabular md:mt-2 md:text-[28px] md:leading-9">
        {value}
      </span>
      {children}
    </div>
  );
}

// Plan progress: blue while on track, orange once past the plan
export function ProgressBar({
  percent,
  over,
  className,
  label,
}: {
  percent: number;
  over: boolean;
  className?: string;
  label: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(percent, 100)}
      className={cn('h-2 overflow-hidden rounded-full bg-track', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-300', over ? 'bg-over' : 'bg-brand')}
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="m-0 font-medium">{title}</p>
      {children && <div className="text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
