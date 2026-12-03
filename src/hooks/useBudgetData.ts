import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Month } from '@/lib/month';
import { withBillPlans, withPaycheckIncome } from '@/lib/schedule';
import { cardCash } from '@/lib/statements';
import type {
  Bill,
  BudgetLine,
  CardActivityRow,
  CardSpendingRow,
  Category,
  CreditCard,
  CategoryKind,
  TrendReport,
  Transaction,
  TransactionInput,
} from '../types';

// Query keys. Every write invalidates what it can affect.
export const keys = {
  categories: ['categories'] as const,
  cards: ['cards'] as const,
  bills: ['bills'] as const,
  cardSpending: (month: Month) => ['reports', 'cards', month] as const,
  cardActivity: (month: Month) => ['reports', 'card-activity', month] as const,
  transactions: (month: Month) => ['transactions', month] as const,
  budget: (month: Month) => ['budget', month] as const,
  carryover: (month: Month) => ['carryover', month] as const,
  trend: (from: Month, to: Month) => ['reports', 'trend', from, to] as const,
};

export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => api<Category[]>('/categories') });

export const useTransactions = (month: Month) =>
  useQuery({
    queryKey: keys.transactions(month),
    queryFn: () => api<Transaction[]>(`/transactions?month=${month}`),
  });

export const useBudget = (month: Month) =>
  useQuery({
    queryKey: keys.budget(month),
    queryFn: () => api<BudgetLine[]>(`/budgets/${month}`),
    // With no typed-in plan, income with a paycheck amount expects paycheck x
    // paydays, and spending with bills expects what its bills cost
    select: (lines) => withBillPlans(withPaycheckIncome(lines, month)),
  });

export const useBills = () =>
  useQuery({ queryKey: keys.bills, queryFn: () => api<Bill[]>('/bills') });

export const useCards = () =>
  useQuery({ queryKey: keys.cards, queryFn: () => api<CreditCard[]>('/cards') });

// The month's spending per card and category
export const useCardSpending = (month: Month) =>
  useQuery({
    queryKey: keys.cardSpending(month),
    queryFn: () => api<CardSpendingRow[]>(`/reports/cards?month=${month}`),
  });

// Daily spending per card and category, from two months before `month` through it
export const useCardActivity = (month: Month) =>
  useQuery({
    queryKey: keys.cardActivity(month),
    queryFn: () => api<CardActivityRow[]>(`/reports/card-activity?month=${month}`),
  });

// The month's cash with card bills taken into account. data is undefined while
// loading, and also when no card has billing days (then charges are cash on the day).
export function useCardCash(month: Month) {
  const cards = useCards();
  const activity = useCardActivity(month);
  const isPending = cards.isPending || activity.isPending;
  return {
    isPending,
    data: cards.data && activity.data ? cardCash(cards.data, activity.data, month) : undefined,
  };
}

// Surplus (positive) or deficit (negative) carried in from earlier months
export const useCarryover = (month: Month) =>
  useQuery({
    queryKey: keys.carryover(month),
    queryFn: () => api<{ carryover_cents: number }>(`/carryover/${month}`),
    select: (d) => d.carryover_cents,
  });

export const useTrend = (from: Month, to: Month) =>
  useQuery({
    queryKey: keys.trend(from, to),
    queryFn: () => api<TrendReport>(`/reports/trend?from=${from}&to=${to}`),
  });

// A transaction changes actuals everywhere, and recency in the category picker
const useInvalidateMoney = () => {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['transactions'] }),
      qc.invalidateQueries({ queryKey: ['budget'] }),
      qc.invalidateQueries({ queryKey: ['carryover'] }),
      qc.invalidateQueries({ queryKey: ['reports'] }),
      qc.invalidateQueries({ queryKey: keys.categories }),
      qc.invalidateQueries({ queryKey: keys.cards }),
      qc.invalidateQueries({ queryKey: keys.bills }),
    ]);
};

export function useSaveTransaction() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: TransactionInput }) =>
      id
        ? api<Transaction>(`/transactions/${id}`, { method: 'PATCH', body: input })
        : api<Transaction>('/transactions', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

// Saves one day's order (and the date of a transaction dragged onto it). The list
// shows the new order right away; a failure refetches the real one.
export function useOrderTransactions(month: Month) {
  const qc = useQueryClient();
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ date, ids }: { date: string; ids: string[]; next: Transaction[] }) =>
      api<void>('/transactions/order', { method: 'PUT', body: { date, ids } }),
    onMutate: async ({ next }) => {
      await qc.cancelQueries({ queryKey: keys.transactions(month) });
      qc.setQueryData(keys.transactions(month), next);
    },
    onSettled: invalidate,
  });
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/transactions/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

export function useSetPlan(month: Month) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (lines: { category_id: string; planned_cents: number }[]) =>
      api<BudgetLine[]>(`/budgets/${month}`, { method: 'PUT', body: { lines } }),
    onSuccess: (lines) => {
      qc.setQueryData(keys.budget(month), lines);
      qc.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

// Put categories on the month's plan (at zero), or take one off it
export function useAddToPlan(month: Month) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) =>
      api<{ added: number; lines: BudgetLine[] }>(`/budgets/${month}/categories`, {
        method: 'POST',
        body: { category_ids: ids },
      }),
    onSuccess: ({ lines }) => {
      qc.setQueryData(keys.budget(month), lines);
      qc.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

export function useRemoveFromPlan(month: Month) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<BudgetLine[]>(`/budgets/${month}/categories/${id}`, { method: 'DELETE' }),
    onSuccess: (lines) => {
      qc.setQueryData(keys.budget(month), lines);
      qc.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

export function useCopyPlan(month: Month) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (from: Month) =>
      api<{ copied: number; lines: BudgetLine[] }>(`/budgets/${month}/copy-from/${from}`, {
        method: 'POST',
      }),
    onSuccess: ({ lines }) => {
      qc.setQueryData(keys.budget(month), lines);
      qc.invalidateQueries({ queryKey: ['reports'] });
    },
  });
}

const useInvalidateCategories = () => {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.categories }),
      qc.invalidateQueries({ queryKey: keys.bills }),
      qc.invalidateQueries({ queryKey: ['budget'] }),
      qc.invalidateQueries({ queryKey: ['transactions'] }),
      qc.invalidateQueries({ queryKey: ['reports'] }),
    ]);
};

export function useCreateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (
      input: { name: string; kind: CategoryKind; color: string } & Partial<
        Pick<Category, 'pay_date' | 'paycheck_cents'>
      >,
    ) =>
      api<Category>('/categories', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useUpdateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: ({
      id,
      ...patch
    }: { id: string } & Partial<
      Pick<Category, 'name' | 'color' | 'archived' | 'sort_order' | 'pay_date' | 'paycheck_cents'>
    >) =>
      api<Category>(`/categories/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: invalidate,
  });
}

// Saves a new order for some categories (top first). Shows it right away and
// puts the old order back if the save fails.
export function useReorderCategories() {
  const qc = useQueryClient();
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (ids: string[]) =>
      api<Category[]>('/categories/order', { method: 'PUT', body: { ids } }),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: keys.categories });
      const previous = qc.getQueryData<Category[]>(keys.categories);
      const position = new Map(ids.map((id, i) => [id, i]));
      qc.setQueryData<Category[]>(keys.categories, (list) =>
        list?.map((c) => (position.has(c.id) ? { ...c, sort_order: position.get(c.id)! } : c)),
      );
      return { previous };
    },
    onError: (_err, _ids, ctx) => qc.setQueryData(keys.categories, ctx?.previous),
    onSettled: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/categories/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

// Cards: a change shows up on transactions and in the by-card report
const useInvalidateCards = () => {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.cards }),
      qc.invalidateQueries({ queryKey: ['transactions'] }),
      qc.invalidateQueries({ queryKey: ['reports'] }),
    ]);
};

export function useCreateCard() {
  const invalidate = useInvalidateCards();
  return useMutation({
    mutationFn: (input: Pick<CreditCard, 'name' | 'color' | 'statement_day' | 'payment_day'>) =>
      api<CreditCard>('/cards', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useUpdateCard() {
  const invalidate = useInvalidateCards();
  return useMutation({
    mutationFn: ({
      id,
      ...patch
    }: { id: string } & Partial<
      Pick<CreditCard, 'name' | 'color' | 'archived' | 'statement_day' | 'payment_day'>
    >) =>
      api<CreditCard>(`/cards/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: invalidate,
  });
}

export function useDeleteCard() {
  const invalidate = useInvalidateCards();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/cards/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

// Same as useReorderCategories: shows the new order right away, rolls back on failure
export function useReorderCards() {
  const qc = useQueryClient();
  const invalidate = useInvalidateCards();
  return useMutation({
    mutationFn: (ids: string[]) => api<CreditCard[]>('/cards/order', { method: 'PUT', body: { ids } }),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: keys.cards });
      const previous = qc.getQueryData<CreditCard[]>(keys.cards);
      const position = new Map(ids.map((id, i) => [id, i]));
      qc.setQueryData<CreditCard[]>(keys.cards, (list) =>
        list?.map((c) => (position.has(c.id) ? { ...c, sort_order: position.get(c.id)! } : c)),
      );
      return { previous };
    },
    onError: (_err, _ids, ctx) => qc.setQueryData(keys.cards, ctx?.previous),
    onSettled: invalidate,
  });
}

// Bills: a change shows up in the month's plan, the paycheck plan and on transactions
const useInvalidateBills = () => {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.bills }),
      qc.invalidateQueries({ queryKey: ['budget'] }),
      qc.invalidateQueries({ queryKey: ['transactions'] }),
      qc.invalidateQueries({ queryKey: ['reports'] }),
    ]);
};

type BillFields = Pick<Bill, 'name' | 'category_id' | 'amount_cents' | 'due_day'>;

export function useCreateBill() {
  const invalidate = useInvalidateBills();
  return useMutation({
    mutationFn: (input: BillFields) => api<Bill>('/bills', { method: 'POST', body: input }),
    onSuccess: invalidate,
  });
}

export function useUpdateBill() {
  const invalidate = useInvalidateBills();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string } & Partial<BillFields & Pick<Bill, 'archived'>>) =>
      api<Bill>(`/bills/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: invalidate,
  });
}

export function useDeleteBill() {
  const invalidate = useInvalidateBills();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/bills/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}

// Same as useReorderCategories: shows the new order right away, rolls back on failure
export function useReorderBills() {
  const qc = useQueryClient();
  const invalidate = useInvalidateBills();
  return useMutation({
    mutationFn: (ids: string[]) => api<Bill[]>('/bills/order', { method: 'PUT', body: { ids } }),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: keys.bills });
      const previous = qc.getQueryData<Bill[]>(keys.bills);
      const position = new Map(ids.map((id, i) => [id, i]));
      qc.setQueryData<Bill[]>(keys.bills, (list) =>
        list?.map((b) => (position.has(b.id) ? { ...b, sort_order: position.get(b.id)! } : b)),
      );
      return { previous };
    },
    onError: (_err, _ids, ctx) => qc.setQueryData(keys.bills, ctx?.previous),
    onSettled: invalidate,
  });
}
