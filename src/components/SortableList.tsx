import React from 'react';
import { GripVertical } from 'lucide-react';
import { tapFeedback } from '@/lib/haptics';
import { cn } from '@/lib/utils';

interface Props<T> {
  items: T[];
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  onReorder: (ids: string[]) => void;
  renderItem: (item: T) => React.ReactNode;
}

interface Drag {
  id: string;
  from: number;
  startY: number;
  offset: number;
  // Each row's top and height when the drag started
  rows: { top: number; height: number }[];
}

// Where the dragged row would land, from the rows' middles
const targetIndex = (d: Drag) => {
  const row = d.rows[d.from];
  const center = row.top + row.height / 2 + d.offset;
  let to = d.from;
  d.rows.forEach((r, i) => {
    const mid = r.top + r.height / 2;
    if (i > d.from && center > mid) to = i;
    if (i < d.from && center < mid && to >= d.from) to = i;
  });
  return to;
};

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

// A list whose rows are reordered by dragging the grip on their left (mouse or
// touch), or by focusing the grip and pressing the up and down arrow keys.
export function SortableList<T>({ items, getId, getLabel, onReorder, renderItem }: Props<T>) {
  const rowRefs = React.useRef(new Map<string, HTMLLIElement>());
  const [drag, setDrag] = React.useState<Drag>();
  const [announcement, setAnnouncement] = React.useState('');
  const handleRefs = React.useRef(new Map<string, HTMLButtonElement>());
  const to = drag ? targetIndex(drag) : -1;

  const commit = (from: number, toIndex: number) => {
    if (from === toIndex) return;
    const next = move(items, from, toIndex);
    onReorder(next.map(getId));
    setAnnouncement(`${getLabel(items[from])} moved to position ${toIndex + 1} of ${items.length}`);
    tapFeedback();
  };

  const onPointerDown = (e: React.PointerEvent, id: string, from: number) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rows = items.map((it) => {
      const box = rowRefs.current.get(getId(it))!.getBoundingClientRect();
      return { top: box.top, height: box.height };
    });
    setDrag({ id, from, startY: e.clientY, offset: 0, rows });
  };

  const onPointerMove = (e: React.PointerEvent) =>
    drag && setDrag({ ...drag, offset: e.clientY - drag.startY });

  const onPointerUp = () => {
    if (!drag) return;
    commit(drag.from, targetIndex(drag));
    setDrag(undefined);
  };

  const onKeyDown = (e: React.KeyboardEvent, id: string, from: number) => {
    const toIndex = e.key === 'ArrowUp' ? from - 1 : e.key === 'ArrowDown' ? from + 1 : -1;
    if (toIndex < 0 || toIndex >= items.length) return;
    e.preventDefault();
    commit(from, toIndex);
    // The row re-renders in its new place; keep focus on its grip
    requestAnimationFrame(() => handleRefs.current.get(id)?.focus());
  };

  // How far each row is pushed while another is dragged past it
  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.offset;
    const h = drag.rows[drag.from].height;
    if (drag.from < i && i <= to) return -h;
    if (to <= i && i < drag.from) return h;
    return 0;
  };

  return (
    <>
      <ul className="m-0 mt-3 list-none p-0">
        {items.map((item, i) => {
          const id = getId(item);
          const dragging = drag?.id === id;
          return (
            <li
              key={id}
              ref={(el) => {
                if (el) rowRefs.current.set(id, el);
                else rowRefs.current.delete(id);
              }}
              className={cn(
                'relative flex items-stretch border-t bg-card',
                dragging ? 'z-10 shadow-lg' : drag && 'transition-transform duration-150',
              )}
              style={{ transform: `translateY(${shift(i)}px)` }}
            >
              <button
                type="button"
                ref={(el) => {
                  if (el) handleRefs.current.set(id, el);
                  else handleRefs.current.delete(id);
                }}
                aria-label={`Reorder ${getLabel(item)}. Use the up and down arrow keys.`}
                onPointerDown={(e) => onPointerDown(e, id, i)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => setDrag(undefined)}
                onKeyDown={(e) => onKeyDown(e, id, i)}
                className={cn(
                  'flex w-10 shrink-0 touch-none items-center justify-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 md:w-12',
                  dragging ? 'cursor-grabbing' : 'cursor-grab',
                )}
              >
                <GripVertical className="size-4" />
              </button>
              <div className="min-w-0 flex-1">{renderItem(item)}</div>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </>
  );
}
