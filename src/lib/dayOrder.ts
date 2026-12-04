// Ordering transactions by dragging them within and between day groups.
// Lists are newest day first, and within a day in their saved order (top first).

interface Dated {
  id: string;
  date: string;
}

// Where a moved transaction can land: a day, and its position among that day's
// other transactions (0 is the top)
export interface Slot {
  date: string;
  index: number;
}

// Consecutive transactions with the same date, in list order
export const groupByDay = <T extends Dated>(list: T[]): [string, T[]][] =>
  list.reduce<[string, T[]][]>((groups, tx) => {
    const last = groups.at(-1);
    if (last && last[0] === tx.date) last[1].push(tx);
    else groups.push([tx.date, [tx]]);
    return groups;
  }, []);

export const sameSlot = (a: Slot, b: Slot) => a.date === b.date && a.index === b.index;

// Where the transaction is now
export const currentSlot = (list: Dated[], id: string): Slot | undefined => {
  const tx = list.find((t) => t.id === id);
  if (!tx) return undefined;
  const day = list.filter((t) => t.date === tx.date);
  return { date: tx.date, index: day.indexOf(tx) };
};

// Every place the transaction could go, top to bottom: each day's top, then
// below each of that day's other transactions
export const slotsFor = (list: Dated[], id: string): Slot[] =>
  groupByDay(list).flatMap(([date, txs]) => {
    const others = txs.filter((t) => t.id !== id).length;
    return Array.from({ length: others + 1 }, (_, index) => ({ date, index }));
  });

// The list with the transaction moved to the slot, taking the slot's date
export const moveTransaction = <T extends Dated>(
  list: T[],
  id: string,
  slot: Slot,
): T[] => {
  const tx = list.find((t) => t.id === id);
  if (!tx) return list;
  const rest = list.filter((t) => t.id !== id);
  const day = rest.filter((t) => t.date === slot.date);
  const moved = { ...tx, date: slot.date };
  // Before the slot's transaction, or right after the day's last one
  const at =
    slot.index < day.length
      ? rest.indexOf(day[slot.index])
      : rest.indexOf(day[day.length - 1]) + 1;
  return [...rest.slice(0, at), moved, ...rest.slice(at)];
};

// What's on screen while a row is dragged: day headers and the other rows, top to
// bottom, each with the page position of its middle
export interface LayoutItem {
  date: string;
  kind: 'header' | 'row';
  mid: number;
}

// The slot a dragged row whose middle is at y would drop into
export const slotAt = (items: LayoutItem[], y: number): Slot | undefined => {
  if (items.length === 0) return undefined;
  const above = items.filter((item) => item.mid < y);
  const last = above.at(-1);
  // Above the first header is the top of the first day
  if (!last) return { date: items[0].date, index: 0 };
  if (last.kind === 'header') return { date: last.date, index: 0 };
  return {
    date: last.date,
    index: above.filter((i) => i.kind === 'row' && i.date === last.date).length,
  };
};

// A slot among the shown transactions (a filtered list) as a slot in the whole
// list: right after the shown transaction above it, or the day's top if none is.
// Hidden transactions keep their order.
export const slotInFull = (full: Dated[], shown: Dated[], id: string, slot: Slot): Slot => {
  if (slot.index === 0) return slot;
  const above = shown.filter((t) => t.date === slot.date && t.id !== id)[slot.index - 1];
  const day = full.filter((t) => t.date === slot.date && t.id !== id);
  const at = above ? day.findIndex((t) => t.id === above.id) : -1;
  return { date: slot.date, index: at < 0 ? day.length : at + 1 };
};
