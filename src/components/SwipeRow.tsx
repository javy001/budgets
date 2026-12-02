import React from 'react';
import { Trash2 } from 'lucide-react';

const ACTION_WIDTH = 88;
const FULL_SWIPE = 0.55; // past this share of the row width, a swipe deletes outright

interface Props {
  onDelete: () => void;
  deleteLabel: string;
  children: React.ReactNode;
}

// iOS-style row: swipe left to reveal Delete, or swipe all the way to delete.
// Touch only; mouse and keyboard users use the edit sheet's Delete button.
export function SwipeRow({ onDelete, deleteLabel, children }: Props) {
  const [offset, setOffset] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const rowRef = React.useRef<HTMLDivElement>(null);
  const start = React.useRef<{ x: number; y: number; base: number; locked?: 'x' | 'y' } | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, base: offset };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x;
    const dy = e.touches[0].clientY - s.y;
    // Decide once per gesture whether this is a horizontal swipe or a scroll
    if (!s.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (s.locked === 'y') return;
    setDragging(true);
    setOffset(Math.min(0, s.base + dx));
  };

  const onTouchEnd = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.locked !== 'x') return;
    setDragging(false);
    const width = rowRef.current?.offsetWidth ?? 375;
    if (-offset > width * FULL_SWIPE) {
      setOffset(-width);
      onDelete();
    } else {
      setOffset(-offset > ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0);
    }
  };

  // A tap elsewhere closes an open row
  React.useEffect(() => {
    if (offset === 0) return;
    const close = (e: PointerEvent) => {
      if (!rowRef.current?.contains(e.target as Node)) setOffset(0);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [offset]);

  return (
    <div ref={rowRef} data-swipe-row className="relative overflow-hidden">
      <button
        type="button"
        tabIndex={offset === 0 ? -1 : 0}
        aria-hidden={offset === 0}
        aria-label={deleteLabel}
        onClick={onDelete}
        className="absolute inset-y-0 right-0 flex items-center justify-end bg-destructive pr-7 text-white"
        style={{ width: Math.max(ACTION_WIDTH, -offset) }}
      >
        <Trash2 className="size-5" />
      </button>
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        className="relative bg-card"
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragging ? 'none' : 'transform 200ms ease-out',
          touchAction: 'pan-y',
        }}
      >
        {children}
      </div>
    </div>
  );
}
