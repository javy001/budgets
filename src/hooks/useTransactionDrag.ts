import React from 'react';
import {
  currentSlot,
  sameSlot,
  slotAt,
  slotsFor,
  type LayoutItem,
  type Slot,
} from '@/lib/dayOrder';
import type { Transaction } from '../types';

// Markup the hook reads when a drag starts: a [data-tx-list] holding one
// [data-day="YYYY-MM-DD"] per day, each with a [data-day-header] and its
// [data-tx-id] rows. The grips carry [data-grip=id].
interface Drag {
  id: string;
  // Positions in the scrolling content (scroll included) when the drag started
  startY: number;
  rowMid: number;
  items: LayoutItem[];
  // Pointer, in the viewport, and how far the content is scrolled
  clientY: number;
  scrollY: number;
}

// The element the page scrolls in (AppLayout's main column), or the document
const scrollParent = (el: HTMLElement): HTMLElement => {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === 'auto' || overflowY === 'scroll') return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
};

const EDGE = 110; // px from the top or bottom of the window where dragging scrolls the page
const MAX_SPEED = 14; // px per frame

// Dragging transactions by their grip, within a day or onto another day, and
// moving them with the arrow keys. onMove gets where it was dropped.
export function useTransactionDrag(
  list: Transaction[],
  onMove: (id: string, slot: Slot) => void,
) {
  const [drag, setDrag] = React.useState<Drag>();
  const pointerY = React.useRef(0);
  // Edge scrolling waits until the pointer has moved, so pressing a row near an edge doesn't scroll
  const moved = React.useRef(false);
  const scroller = React.useRef<HTMLElement | null>(null);

  const offset = drag ? drag.clientY + drag.scrollY - drag.startY : 0;
  const target = drag && slotAt(drag.items, drag.rowMid + offset);
  const from = drag && currentSlot(list, drag.id);
  const moving = target && from && !sameSlot(target, from) ? target : undefined;

  // Where the drop line shows: under a day's header, or under one of its other rows
  let lineAfter: string | undefined;
  if (drag && moving) {
    const others = list.filter((t) => t.date === moving.date && t.id !== drag.id);
    lineAfter = moving.index === 0 ? `day:${moving.date}` : others[moving.index - 1]?.id;
  }

  // While dragging, keep up with page scroll, and scroll when the pointer is near an edge
  const dragging = drag !== undefined;
  React.useEffect(() => {
    if (!dragging) return;
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => setDrag((d) => d && { ...d, scrollY: el.scrollTop });
    el.addEventListener('scroll', onScroll, { passive: true });
    // The document scrolls with events on window, not on its element
    if (el === document.scrollingElement)
      window.addEventListener('scroll', onScroll, { passive: true });
    let frame = 0;
    const tick = () => {
      const y = pointerY.current;
      if (!moved.current) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const fromBottom = window.innerHeight - y;
      if (y < EDGE) el.scrollBy(0, -MAX_SPEED * (1 - y / EDGE));
      else if (fromBottom < EDGE) el.scrollBy(0, MAX_SPEED * (1 - fromBottom / EDGE));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [dragging]);

  const focusGrip = (container: Element | null, id: string) =>
    requestAnimationFrame(() =>
      container?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(id)}"]`)?.focus(),
    );

  const gripProps = (id: string) => ({
    'data-grip': id,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const container = e.currentTarget.closest<HTMLElement>('[data-tx-list]');
      if (!container) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      scroller.current = scrollParent(container);
      const scrollY = scroller.current.scrollTop;
      const items: LayoutItem[] = [];
      let rowMid = 0;
      // Headers stick while scrolling, so a header's place comes from its day's box
      container.querySelectorAll<HTMLElement>('[data-day]').forEach((day) => {
        const date = day.dataset.day!;
        const header = day.querySelector<HTMLElement>('[data-day-header]');
        items.push({
          date,
          kind: 'header',
          mid:
            day.getBoundingClientRect().top + scrollY + (header?.offsetHeight ?? 0) / 2,
        });
        day.querySelectorAll<HTMLElement>('[data-tx-id]').forEach((row) => {
          const box = row.getBoundingClientRect();
          const mid = box.top + scrollY + box.height / 2;
          if (row.dataset.txId === id) rowMid = mid;
          else items.push({ date, kind: 'row', mid });
        });
      });
      pointerY.current = e.clientY;
      moved.current = false;
      setDrag({
        id,
        startY: e.clientY + scrollY,
        rowMid,
        items,
        clientY: e.clientY,
        scrollY,
      });
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.abs(e.clientY - pointerY.current) > 6) moved.current = true;
      if (moved.current) pointerY.current = e.clientY;
      setDrag((d) => d && { ...d, clientY: e.clientY });
    },
    onPointerUp: () => {
      if (drag && moving) onMove(drag.id, moving);
      setDrag(undefined);
    },
    onPointerCancel: () => setDrag(undefined),
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      const slots = slotsFor(list, id);
      const now = currentSlot(list, id);
      const i = now ? slots.findIndex((s) => sameSlot(s, now)) : -1;
      const next = slots[i + step];
      if (i < 0 || !next) return;
      onMove(id, next);
      focusGrip(e.currentTarget.closest('[data-tx-list]'), id);
    },
  });

  return {
    draggingId: drag?.id,
    // How far the dragged row has moved from where it was
    offset,
    lineAfter,
    gripProps,
  };
}
