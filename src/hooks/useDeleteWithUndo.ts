import { toast } from 'sonner';
import { tapFeedback } from '@/lib/haptics';
import { useDeleteTransaction, useSaveTransaction } from './useBudgetData';
import type { Transaction } from '../types';

// Delete right away, with an Undo in the toast that puts the transaction back
export function useDeleteWithUndo() {
  const remove = useDeleteTransaction();
  const save = useSaveTransaction();
  return (tx: Transaction) =>
    remove.mutate(tx.id, {
      onSuccess: () => {
        tapFeedback();
        toast(`Deleted ${tx.payee ?? tx.category_name}`, {
          action: {
            label: 'Undo',
            onClick: () =>
              save.mutate(
                {
                  input: {
                    date: tx.date,
                    amount_cents: tx.amount_cents,
                    category_id: tx.category_id,
                    card_id: tx.card_id,
                    bill_id: tx.bill_id,
                    payee: tx.payee,
                    note: tx.note,
                  },
                },
                { onError: (err) => toast.error(err.message) },
              ),
          },
        });
      },
      onError: (err) => toast.error(err.message),
    });
}
