import { describe, expect, it } from 'vitest';
import {
  currentSlot,
  groupByDay,
  moveTransaction,
  slotAt,
  slotInFull,
  slotsFor,
  type LayoutItem,
} from './dayOrder';

// Newest day first: the 5th has a, b, c; the 3rd has d, e
const list = [
  { id: 'a', date: '2026-12-05' },
  { id: 'b', date: '2026-12-05' },
  { id: 'c', date: '2026-12-05' },
  { id: 'd', date: '2026-12-03' },
  { id: 'e', date: '2026-12-03' },
];
const ids = (l: { id: string; date: string }[]) =>
  l.map((t) => `${t.id}@${t.date.slice(8)}`).join(' ');

describe('groupByDay', () => {
  it('groups consecutive days in order', () => {
    expect(groupByDay(list).map(([date, txs]) => [date, txs.map((t) => t.id)])).toEqual([
      ['2026-12-05', ['a', 'b', 'c']],
      ['2026-12-03', ['d', 'e']],
    ]);
  });
});

describe('moveTransaction', () => {
  it('reorders within a day', () => {
    expect(ids(moveTransaction(list, 'c', { date: '2026-12-05', index: 0 }))).toBe(
      'c@05 a@05 b@05 d@03 e@03',
    );
    expect(ids(moveTransaction(list, 'a', { date: '2026-12-05', index: 2 }))).toBe(
      'b@05 c@05 a@05 d@03 e@03',
    );
  });

  it('moves to another day and takes its date', () => {
    expect(ids(moveTransaction(list, 'b', { date: '2026-12-03', index: 1 }))).toBe(
      'a@05 c@05 d@03 b@03 e@03',
    );
    expect(ids(moveTransaction(list, 'd', { date: '2026-12-05', index: 3 }))).toBe(
      'a@05 b@05 c@05 d@05 e@03',
    );
  });

  it('can take the last transaction out of a day', () => {
    const two = [list[0], list[3]];
    expect(ids(moveTransaction(two, 'a', { date: '2026-12-03', index: 1 }))).toBe(
      'd@03 a@03',
    );
  });
});

describe('currentSlot and slotsFor', () => {
  it('lists every place, each day top to bottom', () => {
    expect(currentSlot(list, 'e')).toEqual({ date: '2026-12-03', index: 1 });
    expect(slotsFor(list, 'a')).toEqual([
      { date: '2026-12-05', index: 0 },
      { date: '2026-12-05', index: 1 },
      { date: '2026-12-05', index: 2 },
      { date: '2026-12-03', index: 0 },
      { date: '2026-12-03', index: 1 },
      { date: '2026-12-03', index: 2 },
    ]);
  });
});

describe('slotAt', () => {
  // Dragging b: header 5th, a, c, header 3rd, d, e
  const items: LayoutItem[] = [
    { date: '2026-12-05', kind: 'header', mid: 10 },
    { date: '2026-12-05', kind: 'row', mid: 40 },
    { date: '2026-12-05', kind: 'row', mid: 100 },
    { date: '2026-12-03', kind: 'header', mid: 140 },
    { date: '2026-12-03', kind: 'row', mid: 170 },
    { date: '2026-12-03', kind: 'row', mid: 230 },
  ];

  it('finds the slot from the dragged row’s middle', () => {
    expect(slotAt(items, 0)).toEqual({ date: '2026-12-05', index: 0 });
    expect(slotAt(items, 30)).toEqual({ date: '2026-12-05', index: 0 });
    expect(slotAt(items, 70)).toEqual({ date: '2026-12-05', index: 1 });
    expect(slotAt(items, 120)).toEqual({ date: '2026-12-05', index: 2 });
    expect(slotAt(items, 150)).toEqual({ date: '2026-12-03', index: 0 });
    expect(slotAt(items, 200)).toEqual({ date: '2026-12-03', index: 1 });
    expect(slotAt(items, 999)).toEqual({ date: '2026-12-03', index: 2 });
  });
});

describe('slotInFull', () => {
  // b and d are hidden by a filter
  const shown = list.filter((t) => t.id !== 'b' && t.id !== 'd');

  it('puts it right after the shown transaction above the drop', () => {
    // c dropped below a, among the shown a, c: lands before the hidden b
    const slot = slotInFull(list, shown, 'c', { date: '2026-12-05', index: 1 });
    expect(slot).toEqual({ date: '2026-12-05', index: 1 });
    expect(ids(moveTransaction(list, 'c', slot))).toBe('a@05 c@05 b@05 d@03 e@03');
  });

  it('dropped first goes to the top of the whole day', () => {
    const slot = slotInFull(list, shown, 'e', { date: '2026-12-03', index: 0 });
    expect(ids(moveTransaction(list, 'e', slot))).toBe('a@05 b@05 c@05 e@03 d@03');
  });

  it('onto another day, after the shown transaction above', () => {
    // a dropped below e on the 3rd: after e, the hidden d stays above
    const slot = slotInFull(list, shown, 'a', { date: '2026-12-03', index: 1 });
    expect(ids(moveTransaction(list, 'a', slot))).toBe('b@05 c@05 d@03 e@03 a@03');
  });

  it('changes nothing when nothing is hidden', () => {
    expect(slotInFull(list, list, 'a', { date: '2026-12-05', index: 2 })).toEqual({
      date: '2026-12-05',
      index: 2,
    });
  });
});
