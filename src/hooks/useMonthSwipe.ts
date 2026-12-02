import React from 'react';
import { shiftMonth } from '@/lib/month';
import { useMonth } from './useMonth';

// Horizontal swipe on a page changes month, like paging through a calendar app.
// Ignores mostly-vertical drags (scrolling) and swipes that start on a swipeable row.
export function useMonthSwipe() {
  const [month, setMonth] = useMonth();
  const start = React.useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      if ((e.target as HTMLElement).closest('[data-swipe-row], [data-no-month-swipe]')) {
        start.current = null;
        return;
      }
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.x;
      const dy = e.changedTouches[0].clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 2) {
        setMonth(shiftMonth(month, dx < 0 ? 1 : -1));
      }
    },
  };
}
