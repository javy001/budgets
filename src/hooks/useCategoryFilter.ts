import { useSearchParams } from 'react-router';

// The Transactions page's category filter. Lives in the URL (?category=id) so
// other pages can link to one category's transactions; no param means any.
export function useCategoryFilter(): [string, (id: string) => void] {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || 'any';
  const setCategory = (id: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id === 'any') next.delete('category');
        else next.set('category', id);
        return next;
      },
      { replace: true },
    );
  return [category, setCategory];
}

// A link to one category's transactions, keeping the month and grouping in `search`
export function categoryTransactionsHref(search: string, categoryId: string) {
  const next = new URLSearchParams(search);
  next.set('category', categoryId);
  return `/transactions?${next}`;
}
