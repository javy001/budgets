import React from 'react';
import { scaleBand, scaleLinear } from 'd3-scale';
import { categoryColor } from '@/lib/category';
import { formatCents } from '@/lib/money';
import { shortMonthLabel } from '@/lib/month';
import { useThemeVersion } from '@/lib/theme';
import { useWidth } from '@/lib/useWidth';
import type { TrendReport } from '../../types';

const height = 280;
const margin = { top: 16, right: 8, bottom: 28, left: 52 };

// Stacked bars of spending by category per month, with each month's planned total as a tick
export function SpendingTrendChart({ report }: { report: TrendReport }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = React.useState<string | null>(null);
  useThemeVersion();


  const expenses = report.rows.filter((r) => r.kind === 'expense');
  // Categories in a stable order (biggest overall at the bottom of each stack)
  const categories = [...new Map(expenses.map((r) => [r.category_id, r])).values()]
    .map((r) => ({
      id: r.category_id,
      name: r.name,
      color: r.color,
      total: expenses.filter((x) => x.category_id === r.category_id).reduce((a, x) => a + x.total_cents, 0),
    }))
    .toSorted((a, b) => b.total - a.total);

  const months = report.months.map((month) => {
    let y = 0;
    const segments = categories.map((c) => {
      const value = expenses.find((r) => r.month === month && r.category_id === c.id)?.total_cents ?? 0;
      const seg = { ...c, value, y0: y, y1: y + value };
      y += value;
      return seg;
    });
    const planned = report.planned.find((p) => p.month === month)?.planned_cents ?? 0;
    return { month, segments, total: y, planned };
  });

  const max = Math.max(1, ...months.map((m) => Math.max(m.total, m.planned)));
  const x = scaleBand<string>()
    .domain(report.months)
    .range([margin.left, Math.max(margin.left + 1, width - margin.right)])
    .padding(0.3);
  const y = scaleLinear()
    .domain([0, max])
    .nice()
    .range([height - margin.bottom, margin.top]);
  const ticks = y.ticks(4);
  const activeMonth = months.find((m) => m.month === active);

  return (
    <div className="flex flex-col gap-4">
      <div ref={ref} className="relative w-full" data-no-month-swipe>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`Monthly spending: ${months
              .map((m) => `${shortMonthLabel(m.month)} ${formatCents(m.total, { whole: true })}`)
              .join(', ')}`}
            className="block"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={margin.left}
                  x2={width - margin.right}
                  y1={y(t)}
                  y2={y(t)}
                  style={{ stroke: 'var(--border)' }}
                />
                <text
                  x={margin.left - 8}
                  y={y(t)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground text-[11px] tabular"
                >
                  {t >= 100_000 ? `$${Math.round(t / 100_000)}k` : formatCents(t, { whole: true })}
                </text>
              </g>
            ))}
            {months.map((m) => {
              const bx = x(m.month) ?? 0;
              const bw = x.bandwidth();
              const dim = active !== null && active !== m.month;
              return (
                <g
                  key={m.month}
                  onPointerEnter={() => setActive(m.month)}
                  onPointerLeave={() => setActive(null)}
                  onClick={() => setActive((a) => (a === m.month ? null : m.month))}
                  style={{ opacity: dim ? 0.45 : 1, transition: 'opacity 150ms' }}
                >
                  {/* Whole-column hit area */}
                  <rect x={bx} y={margin.top} width={bw} height={height - margin.top - margin.bottom} fill="transparent" />
                  {m.segments
                    .filter((s) => s.value > 0)
                    .map((s) => (
                      <rect
                        key={s.id}
                        x={bx}
                        y={y(s.y1)}
                        width={bw}
                        height={Math.max(0, y(s.y0) - y(s.y1) - 1)}
                        style={{ fill: categoryColor(s.color) }}
                      />
                    ))}
                  {m.planned > 0 && (
                    <line
                      x1={bx - 4}
                      x2={bx + bw + 4}
                      y1={y(m.planned)}
                      y2={y(m.planned)}
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      style={{ stroke: 'var(--foreground)' }}
                    />
                  )}
                  <text
                    x={bx + bw / 2}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[11px]"
                  >
                    {shortMonthLabel(m.month)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Legend, or the tapped month's breakdown */}
      {activeMonth ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <div className="flex justify-between font-semibold">
            <span>{shortMonthLabel(activeMonth.month)}</span>
            <span className="tabular">
              {formatCents(activeMonth.total)}
              {activeMonth.planned > 0 && (
                <span className="font-normal text-muted-foreground"> of {formatCents(activeMonth.planned)} planned</span>
              )}
            </span>
          </div>
          {activeMonth.segments
            .filter((s) => s.value > 0)
            .toReversed()
            .map((s) => (
              <div key={s.id} className="flex justify-between text-muted-foreground">
                <span className="inline-flex items-center gap-2">
                  <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: categoryColor(s.color) }} />
                  {s.name}
                </span>
                <span className="tabular">{formatCents(s.value)}</span>
              </div>
            ))}
        </div>
      ) : (
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[13px] text-muted-foreground">
          {categories.map((c) => (
            <li key={c.id} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: categoryColor(c.color) }} />
              {c.name}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5">
            <svg width="16" height="4" aria-hidden="true">
              <line x1="0" x2="16" y1="2" y2="2" strokeWidth="2" strokeDasharray="4 3" style={{ stroke: 'var(--foreground)' }} />
            </svg>
            Planned
          </li>
        </ul>
      )}
    </div>
  );
}
