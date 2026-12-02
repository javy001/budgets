import { useSearchParams } from 'react-router';
import { currentMonth, type Month } from '@/lib/month';
import { isMonth } from '@/validation';

// The month being viewed lives in the URL (?month=YYYY-MM) so it survives reloads,
// back/forward, and switching tabs; no param means this month
export function useMonth(): [Month, (m: Month) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get('month');
  const month = isMonth(raw) ? raw : currentMonth();
  const setMonth = (m: Month) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (m === currentMonth()) next.delete('month');
        else next.set('month', m);
        return next;
      },
      { replace: true },
    );
  return [month, setMonth];
}
