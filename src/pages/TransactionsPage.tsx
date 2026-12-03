import React from 'react';
import { Pencil, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { swatchStyle, tintStyle } from '@/lib/category';
import { formatCents } from '@/lib/money';
import { dayLabel, monthLabel } from '@/lib/month';
import { cn } from '@/lib/utils';
import { Card, EmptyState } from '../components/Card';
import { SwipeRow } from '../components/SwipeRow';
import { useCards, useCategories, useTransactions } from '../hooks/useBudgetData';
import { useCategoryFilter } from '../hooks/useCategoryFilter';
import { useDeleteWithUndo } from '../hooks/useDeleteWithUndo';
import { useMonth } from '../hooks/useMonth';
import { useOpenTransactionSheet } from '../hooks/useTransactionSheet';
import type { Transaction } from '../types';
import { PageError } from './PageStatus';

type Flow = 'all' | 'expense' | 'income';
const flows: { value: Flow; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Spending' },
  { value: 'income', label: 'Income' },
];

// Money in is positive, money out negative; a refund (negative expense) is money in
const flowCents = (tx: Transaction) => (tx.category_kind === 'income' ? tx.amount_cents : -tx.amount_cents);
const moneyIn = (tx: Transaction) => flowCents(tx) > 0;
const signed = (tx: Transaction) =>
  moneyIn(tx) ? `+${formatCents(flowCents(tx))}` : formatCents(flowCents(tx));

export function TransactionsPage() {
  const [month] = useMonth();
  const transactions = useTransactions(month);
  const categories = useCategories();
  const cards = useCards();
  const openSheet = useOpenTransactionSheet();
  const deleteWithUndo = useDeleteWithUndo();
  const [flow, setFlow] = React.useState<Flow>('all');
  const [category, setCategory] = useCategoryFilter();
  // 'any', 'none' (no card), or a card id
  const [card, setCard] = React.useState('any');
  const [query, setQuery] = React.useState('');

  const all = transactions.data ?? [];
  const q = query.trim().toLowerCase();
  const shown = all.filter(
    (tx) =>
      (flow === 'all' || tx.category_kind === flow) &&
      (category === 'any' || tx.category_id === category) &&
      (card === 'any' || (card === 'none' ? !tx.card_id : tx.card_id === card)) &&
      (!q ||
        tx.payee?.toLowerCase().includes(q) ||
        tx.note?.toLowerCase().includes(q) ||
        tx.category_name.toLowerCase().includes(q) ||
        tx.card_name?.toLowerCase().includes(q) ||
        tx.bill_name?.toLowerCase().includes(q)),
  );
  const totalIn = all.filter((t) => t.category_kind === 'income').reduce((a, t) => a + t.amount_cents, 0);
  const totalOut = all.filter((t) => t.category_kind === 'expense').reduce((a, t) => a + t.amount_cents, 0);

  // Grouped under a header per day, newest first as the API returns them
  const byDay = shown.reduce<[string, Transaction[]][]>((groups, tx) => {
    const last = groups.at(-1);
    if (last && last[0] === tx.date) last[1].push(tx);
    else groups.push([tx.date, [tx]]);
    return groups;
  }, []);

  if (transactions.isError) return <PageError error={transactions.error} onRetry={transactions.refetch} />;

  return (
    <>
      <div role="search" className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        <div className="relative md:w-72">
          <label htmlFor="tx-search" className="sr-only">
            Search payee, note or category
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="tx-search"
            type="search"
            enterKeyHint="search"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-card pl-9"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto" data-no-month-swipe>
          {flows.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={flow === f.value}
              onClick={() => setFlow(f.value)}
              className={cn(
                'h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9',
                flow === f.value ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent',
              )}
            >
              {f.label}
            </button>
          ))}
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger
              aria-label="Category"
              className="h-10! shrink-0 rounded-full bg-card md:h-9!"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any category</SelectItem>
              {(categories.data ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="size-2.5 rounded-[3px]" style={swatchStyle(c.color)} />
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(cards.data ?? []).length > 0 && (
            <Select value={card} onValueChange={setCard}>
              <SelectTrigger aria-label="Card" className="h-10! shrink-0 rounded-full bg-card md:h-9!">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any card</SelectItem>
                <SelectItem value="none">No card</SelectItem>
                {(cards.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    <span className="size-2.5 rounded-[3px]" style={swatchStyle(c.color)} />
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      <Card className="overflow-clip">
        {transactions.isPending ? (
          <div aria-busy="true" className="flex flex-col gap-px">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 animate-pulse bg-muted/60" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState title={all.length === 0 ? `No transactions in ${monthLabel(month)}` : 'Nothing matches'}>
            {all.length === 0 ? (
              <Button className="mt-2" onClick={() => openSheet()}>
                Add the first one
              </Button>
            ) : (
              'Try a different search or filter.'
            )}
          </EmptyState>
        ) : (
          <>
            {/* Phones: day groups, tap to edit, swipe left to delete */}
            <div className="md:hidden">
              {byDay.map(([date, txs]) => (
                <section key={date} aria-label={dayLabel(date)}>
                  <h2 className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 m-0 border-b bg-muted/90 px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase backdrop-blur">
                    {dayLabel(date)}
                  </h2>
                  <ul className="m-0 list-none p-0">
                    {txs.map((tx) => (
                      <li key={tx.id} className="border-b last:border-b-0">
                        <SwipeRow
                          onDelete={() => deleteWithUndo(tx)}
                          deleteLabel={`Delete ${tx.payee ?? tx.category_name}`}
                        >
                          <button
                            type="button"
                            onClick={() => openSheet(tx)}
                            className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-accent"
                          >
                            <span
                              className="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-foreground"
                              style={tintStyle(tx.category_color)}
                              aria-hidden="true"
                            >
                              {tx.category_name.slice(0, 1)}
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate font-medium">{tx.payee ?? tx.category_name}</span>
                              <span className="truncate text-[13px] text-muted-foreground">
                                {tx.category_name}
                                {tx.bill_name ? ` · ${tx.bill_name} bill` : ''}
                                {tx.card_name ? ` · ${tx.card_name}` : ''}
                                {tx.note ? ` · ${tx.note}` : ''}
                              </span>
                            </span>
                            <span
                              className={cn(
                                'shrink-0 font-semibold tabular',
                                moneyIn(tx) && 'text-income-text',
                              )}
                            >
                              {signed(tx)}
                            </span>
                          </button>
                        </SwipeRow>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            {/* Desktop: a table, one body per day. No horizontal scroll wrapper: it would
                stop the day headers sticking to the page, so columns wrap instead. */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
                    <th scope="col" className="px-6 py-3 font-medium">Payee</th>
                    <th scope="col" className="px-4 py-3 font-medium">Category</th>
                    <th scope="col" className="px-4 py-3 font-medium">Card</th>
                    <th scope="col" className="px-4 py-3 font-medium">Note</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Amount</th>
                    <th scope="col" className="w-14 px-4 py-3">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                {byDay.map(([date, txs]) => (
                  <tbody key={date}>
                    <tr className="border-t">
                      <th
                        scope="colgroup"
                        colSpan={6}
                        className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-10 bg-muted/90 px-6 py-1.5 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase shadow-[inset_0_-1px_0_var(--color-border)] backdrop-blur"
                      >
                        {dayLabel(date)}
                      </th>
                    </tr>
                    {txs.map((tx) => (
                      <tr key={tx.id} className="border-t hover:bg-muted/40">
                        <td className="px-6 py-2.5 font-medium">{tx.payee ?? '—'}</td>
                        <td className="px-4 py-2.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-[13px] font-medium">
                            <span className="size-2 rounded-[2px]" style={swatchStyle(tx.category_color)} />
                            {tx.category_name}
                          </span>
                          {tx.bill_name && (
                            <span className="ml-2 text-[13px] text-muted-foreground">{tx.bill_name} bill</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          {tx.card_name ? (
                            <span className="inline-flex items-center gap-1.5 text-[13px]">
                              <span className="size-2 rounded-[2px]" style={swatchStyle(tx.card_color ?? '#71717a')} />
                              {tx.card_name}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 break-words text-muted-foreground">{tx.note ?? '—'}</td>
                        <td
                          className={cn(
                            'px-4 py-2.5 text-right font-semibold tabular',
                            moneyIn(tx) && 'text-income-text',
                          )}
                        >
                          {signed(tx)}
                        </td>
                        <td className="px-4 py-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${tx.payee ?? tx.category_name}`}
                            onClick={() => openSheet(tx)}
                          >
                            <Pencil className="text-muted-foreground" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </>
        )}
        {all.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-[13px] text-muted-foreground md:px-6">
            <span>
              Showing {shown.length} of {all.length}
            </span>
            <span className="tabular">
              In <strong className="text-income-text">{formatCents(totalIn)}</strong> · Out{' '}
              <strong className="text-foreground">{formatCents(totalOut)}</strong>
            </span>
          </div>
        )}
      </Card>
    </>
  );
}
