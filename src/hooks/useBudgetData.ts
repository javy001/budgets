import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Month } from '@/lib/month';
import type {
  BudgetLine,
  Category,
  CategoryKind,
  TrendReport,
  Transaction,
  TransactionInput,
} from '../types';

// Query keys. Every write invalidates what it can affect.
export const keys = {
  categories: ['categories'] as const,
  transactions: (month: Month) => ['transactions', month] as const,
  budget: (month: Month) => ['budget', month] as const,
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
      qc.invalidateQueries({ queryKey: ['reports'] }),
      qc.invalidateQueries({ queryKey: keys.categories }),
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
      qc.invalidateQueries({ queryKey: ['budget'] }),
      qc.invalidateQueries({ queryKey: ['transactions'] }),
      qc.invalidateQueries({ queryKey: ['reports'] }),
    ]);
};

export function useCreateCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (input: { name: string; kind: CategoryKind; color: string }) =>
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
    }: { id: string } & Partial<Pick<Category, 'name' | 'color' | 'archived' | 'sort_order'>>) =>
      api<Category>(`/categories/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/categories/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
