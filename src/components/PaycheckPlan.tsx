import { Check, CreditCard as CardIcon } from 'lucide-react';
import { categoryColor, swatchStyle } from '@/lib/category';
import { formatCents } from '@/lib/money';
import { dayLabel, shortDayLabel, today, type Month } from '@/lib/month';
import { paycheckPlan, type PayPeriod } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { useCardCash } from '../hooks/useBudgetData';
import type { BudgetLine } from '../types';
import { Card, EmptyState } from './Card';

const signed = (cents: number) => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${formatCents(Math.abs(cents))}`;

// Does each paycheck cover what's due before the next one? The month is cut at
// each payday; bills sit in the period they're due in, everyday spending is
// shared out by days, and what's left rolls into the next period.
export function PaycheckPlan({
  month,
  lines,
  carryover,
}: {
  month: Month;
  lines: BudgetLine[];
  carryover: number;
}) {
  const cardCash = useCardCash(month);
  const plan = paycheckPlan(month, lines, carryover, cardCash.data);
  const noPaycheckAmount = lines.some(
    (l) => l.kind === 'income' && l.pay_date && !l.paycheck_cents && l.planned_cents === 0,
  );

  return (
    <Card title="Paycheck plan">
      <p className="m-0 px-4 pt-1 text-sm text-muted-foreground md:px-6">
        {plan?.cash
          ? 'The cash in your accounts: each paycheck against the bills and card payments due before the next one.'
          : 'Each paycheck against the bills due before the next one.'}
      </p>
      {cardCash.isPending ? (
        <div aria-busy="true" className="mt-3 h-24 animate-pulse border-t bg-muted/60" />
      ) : !plan ? (
        <EmptyState title="No paydays this month">
          Give an income category a payday on the Categories page, then its amount per paycheck on the Budget
          page.
        </EmptyState>
      ) : (
        <>
          {noPaycheckAmount && (
            <p className="mx-4 mt-3 mb-0 rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-foreground md:mx-6">
              Your paychecks show as $0 until you set an amount per paycheck on the Budget page.
            </p>
          )}
          <ol className="m-0 mt-3 flex list-none flex-col p-0">
            {plan.periods.map((p, i) => (
              <Period key={p.start} period={p} last={i === plan.periods.length - 1} cash={plan.cash} />
            ))}
          </ol>
          {plan.cash && (
            <p className="m-0 border-t px-4 py-3 text-[13px] text-muted-foreground md:px-6">
              <span className="font-medium text-foreground">Cards</span> are paid in full on their due dates,
              so card spending leaves your accounts with a later card payment. The money for card bills not yet
              due is part of what’s carried in. Cash and debit spending comes out on the day.
            </p>
          )}
          {plan.everyday.length > 0 && (
            <p className="m-0 border-t px-4 py-3 text-[13px] text-muted-foreground md:px-6">
              <span className="font-medium text-foreground">Everyday spending</span> is planned spending with no
              due day ({plan.everyday.map((e) => e.name).join(', ')}), spread over the month by days. To put
              one on a date, give it a due day on the Budget page.
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function Period({ period: p, last, cash }: { period: PayPeriod; last: boolean; cash: boolean }) {
  const short = p.closing_cents < 0;
  const range = `${shortDayLabel(p.start)} – ${shortDayLabel(p.end)}`;
  return (
    <li className="border-t">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 bg-muted/40 px-4 py-2.5 md:px-6">
        <h3 className="m-0 text-sm font-semibold">
          {range}
          {p.beforeFirstPayday && (
            <span className="font-normal text-muted-foreground"> · before the first paycheck</span>
          )}
        </h3>
        <span className={cn('text-[13px] font-medium tabular', short ? 'text-over-text' : 'text-income-text')}>
          {short ? `Short ${formatCents(-p.closing_cents)}` : `Covered · ${formatCents(p.closing_cents)} to spare`}
        </span>
      </div>
      <ul className="m-0 list-none px-4 py-1 md:px-6">
        {p.opening_cents !== 0 && (
          <Row
            label={
              p.beforeFirstPayday || p.income.length === 0
                ? cash
                  ? 'Cash carried in'
                  : 'Carried in'
                : 'Left from before'
            }
            amount={signed(p.opening_cents)}
            muted
          />
        )}
        {p.income.map((x) => (
          <Row
            key={`${x.category_id}:${x.date}`}
            color={x.color}
            label={`${x.name} paycheck`}
            when={dayLabel(x.date)}
            amount={signed(x.amount_cents)}
            done={x.received ? 'Received' : undefined}
            positive
          />
        ))}
        {p.bills.map((b) => (
          <Row
            key={b.category_id}
            color={b.color}
            label={b.name}
            when={`Due ${dayLabel(b.date)}${b.card ? ` · charged to ${b.card}` : ''}`}
            amount={b.card && b.cash_cents === 0 ? '—' : signed(-b.cash_cents)}
            done={b.paid ? 'Paid' : undefined}
          />
        ))}
        {p.card_payments.map((s) => (
          <Row
            key={`${s.card_id}:${s.closes}`}
            card={s.color}
            label={`${s.name} payment`}
            when={`Due ${dayLabel(s.due)} · ${today() <= s.closes ? 'so far, closes' : 'statement closed'} ${shortDayLabel(s.closes)}`}
            amount={signed(-s.amount_cents)}
          />
        ))}
        {p.everyday_cents > 0 && (
          <Row
            label={cash ? 'Cash & debit spending' : 'Everyday spending'}
            when={cash ? undefined : `${p.days} days`}
            amount={signed(-p.everyday_cents)}
            muted
          />
        )}
        <li className="mt-1 flex items-baseline justify-between gap-3 border-t border-dashed py-2 text-sm font-semibold">
          <span>{last ? 'Left at month end' : 'Left before the next paycheck'}</span>
          <span className={cn('tabular', short && 'text-over-text')}>{signed(p.closing_cents)}</span>
        </li>
      </ul>
    </li>
  );
}

function Row({
  label,
  when,
  amount,
  color,
  card,
  done,
  positive = false,
  muted = false,
}: {
  label: string;
  when?: string;
  amount: string;
  color?: string;
  card?: string | null; // a card payment: a card icon in the card's color
  done?: string;
  positive?: boolean;
  muted?: boolean;
}) {
  return (
    <li className="flex items-center gap-3 py-2 text-sm">
      {card !== undefined ? (
        <CardIcon
          className="-mx-px size-3 shrink-0 text-muted-foreground"
          style={card ? { color: categoryColor(card) } : undefined}
        />
      ) : color ? (
        <span className="size-2.5 shrink-0 rounded-[3px]" style={swatchStyle(color)} />
      ) : (
        <span className="size-2.5 shrink-0" />
      )}
      <span className="flex min-w-0 flex-1 flex-col md:flex-row md:items-baseline md:gap-3">
        <span className={cn('truncate', muted ? 'text-muted-foreground' : 'font-medium')}>{label}</span>
        {when && <span className="text-[13px] text-muted-foreground md:ml-auto">{when}</span>}
      </span>
      {done && (
        <span className="inline-flex shrink-0 items-center gap-1 text-xs text-income-text">
          <Check className="size-3.5" />
          <span className="max-sm:sr-only">{done}</span>
        </span>
      )}
      <span
        className={cn(
          'w-28 shrink-0 text-right tabular',
          positive && 'text-income-text',
          muted && 'text-muted-foreground',
        )}
      >
        {amount}
      </span>
    </li>
  );
}
