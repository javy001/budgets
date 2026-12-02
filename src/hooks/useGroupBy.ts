import { useSearchParams } from 'react-router';

export type GroupBy = 'category' | 'card';

// Whether spending is grouped by category or by credit card. Lives in the URL
// (?group=card) like the month, so it carries between Overview and Budget.
export function useGroupBy(): [GroupBy, (g: GroupBy) => void] {
  const [params, setParams] = useSearchParams();
  const group: GroupBy = params.get('group') === 'card' ? 'card' : 'category';
  const setGroup = (g: GroupBy) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (g === 'category') next.delete('group');
        else next.set('group', g);
        return next;
      },
      { replace: true },
    );
  return [group, setGroup];
}
