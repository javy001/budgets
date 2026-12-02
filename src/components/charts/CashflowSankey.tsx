import React from 'react';
import { sankey, sankeyLinkHorizontal, type SankeyLink, type SankeyNode } from 'd3-sankey';
import { categoryColor } from '@/lib/category';
import { formatCents } from '@/lib/money';
import { useThemeVersion } from '@/lib/theme';
import { useWidth } from '@/lib/useWidth';
import { CARRY_OUT, cashflowGraph, type CashflowNode } from '@/lib/totals';
import type { BudgetLine } from '../../types';

type Node = SankeyNode<CashflowNode, object>;
type Link = SankeyLink<CashflowNode, object>;

const nodeWidth = 10;
const rowHeight = 40; // room for a two-line label per node, plus slack for spreading

const labelGap = 30; // two lines of 12px text

// Label centers for one column of nodes: start at each node's middle, then push apart
// so no two labels overlap, keeping the column inside [top, bottom]
function spreadLabels(mids: number[], top: number, bottom: number) {
  const ys = [...mids];
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + labelGap);
  const overflow = ys.at(-1)! - bottom;
  if (overflow > 0) {
    ys[ys.length - 1] -= overflow;
    for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - labelGap);
  }
  return ys.map((y) => Math.max(y, top));
}

const nodeFill = (n: CashflowNode) => {
  if (n.kind === 'hub') return 'var(--foreground)';
  if (n.kind === 'leftover') return 'var(--leftover)';
  if (n.kind === 'shortfall' || n.over || n.id === CARRY_OUT) return 'var(--over)';
  if (n.kind === 'income') return 'var(--brand)';
  return categoryColor(n.color ?? '#71717a');
};

// Where the month's money came from and went: income (and any surplus carried
// in) -> this month -> categories (and any deficit carried in) + left over
export function CashflowSankey({ lines, carryover = 0 }: { lines: BudgetLine[]; carryover?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  useThemeVersion(); // colors are CSS variables; redraw when the theme flips


  const graph = React.useMemo(() => cashflowGraph(lines, carryover), [lines, carryover]);
  const narrow = width < 560;
  const labelWidth = narrow ? 84 : 140;
  const rightCount = graph?.nodes.filter((n) => n.kind === 'expense' || n.kind === 'leftover').length ?? 0;
  const leftCount = graph?.nodes.filter((n) => n.kind === 'income' || n.kind === 'shortfall').length ?? 0;
  const height = Math.max(200, Math.max(rightCount, leftCount) * rowHeight + 28);

  const layout = React.useMemo(() => {
    if (!graph || width === 0) return undefined;
    const generator = sankey<CashflowNode, object>()
      .nodeId((n) => n.id)
      .nodeWidth(nodeWidth)
      .nodePadding(narrow ? 18 : 14)
      .nodeSort(null) // keep the API's category order
      .extent([
        [labelWidth, 20],
        [width - labelWidth, height - 4],
      ]);
    // d3-sankey mutates its input, so hand it copies
    return generator({
      nodes: graph.nodes.map((n) => ({ ...n })),
      links: graph.links.map((l) => ({ ...l })),
    });
  }, [graph, width, height, narrow, labelWidth]);

  if (!graph) {
    return (
      <div ref={ref} className="py-10 text-center text-sm text-muted-foreground">
        Add income or spending to see where your money goes.
      </div>
    );
  }

  // Where each node's label sits (its middle, unless that would collide)
  const labelY = new Map<string, number>();
  if (layout) {
    const mid = (n: Node) => ((n.y0 ?? 0) + (n.y1 ?? 0)) / 2;
    for (const side of [['income', 'shortfall'], ['expense', 'leftover']]) {
      const column = layout.nodes.filter((n) => side.includes(n.kind)).toSorted((a, b) => mid(a) - mid(b));
      const ys = spreadLabels(column.map(mid), 14, height - 14);
      column.forEach((n, i) => labelY.set(n.id, ys[i]));
    }
  }

  const path = sankeyLinkHorizontal<CashflowNode, object>();
  const linkColor = (l: Link) => {
    const source = l.source as Node;
    const target = l.target as Node;
    return source.kind === 'hub' ? nodeFill(target) : nodeFill(source);
  };
  const describe = graph.nodes
    .filter((n) => n.kind !== 'hub')
    .map((n) => {
      const value = graph.links.find((l) => l.source === n.id || l.target === n.id)?.value ?? 0;
      return `${n.label} ${formatCents(value, { whole: true })}`;
    })
    .join(', ');

  return (
    <div ref={ref} className="w-full" data-no-month-swipe>
      {layout && (
        <svg
          role="img"
          aria-label={`Cash flow: ${describe}`}
          width={width}
          height={height}
          className="block overflow-visible"
        >
          <g fill="none">
            {layout.links.map((l, i) => (
              <path
                key={i}
                d={path(l) ?? undefined}
                style={{
                  stroke: linkColor(l),
                  strokeOpacity: 'var(--chart-link-opacity)',
                  strokeWidth: Math.max(1, l.width ?? 1),
                }}
              />
            ))}
          </g>
          {layout.nodes.map((n) => {
            const x0 = n.x0 ?? 0;
            const x1 = n.x1 ?? 0;
            const y0 = n.y0 ?? 0;
            const y1 = n.y1 ?? 0;
            const mid = labelY.get(n.id) ?? (y0 + y1) / 2;
            const nodeMid = (y0 + y1) / 2;
            const isLeft = n.kind === 'income' || n.kind === 'shortfall';
            const textX = isLeft ? x0 - 9 : x1 + 9;
            const anchor = isLeft ? 'end' : 'start';
            const warn = n.kind === 'shortfall' || n.over || n.id === CARRY_OUT;
            const emphasis = n.kind === 'leftover' || warn;
            return (
              <g key={n.id}>
                <rect
                  x={x0}
                  y={y0}
                  width={x1 - x0}
                  height={Math.max(2, y1 - y0)}
                  rx={2}
                  style={{ fill: nodeFill(n) }}
                />
                {/* Leader line when the label had to move off its node */}
                {n.kind !== 'hub' && Math.abs(mid - nodeMid) > 6 && (
                  <line
                    x1={isLeft ? x0 - 2 : x1 + 2}
                    x2={isLeft ? x0 - 6 : x1 + 6}
                    y1={nodeMid}
                    y2={mid}
                    style={{ stroke: 'var(--muted-foreground)', strokeOpacity: 0.6 }}
                  />
                )}
                {n.kind === 'hub' ? (
                  <text
                    x={(x0 + x1) / 2}
                    y={y0 - 7}
                    textAnchor="middle"
                    className="fill-foreground text-[12px] font-semibold"
                  >
                    {formatCents(n.value ?? 0, { whole: true })}
                  </text>
                ) : (
                  <text x={textX} y={mid} textAnchor={anchor} className="text-[12px]">
                    <tspan
                      x={textX}
                      dy="-0.15em"
                      className={emphasis ? 'font-semibold' : 'font-medium'}
                      style={{ fill: warn ? 'var(--over-text)' : 'var(--foreground)' }}
                    >
                      {n.label}
                    </tspan>
                    <tspan
                      x={textX}
                      dy="1.2em"
                      className="tabular"
                      style={{
                        fill: n.kind === 'leftover' ? 'var(--income-text)' : 'var(--muted-foreground)',
                      }}
                    >
                      {formatCents(n.value ?? 0, { whole: true })}
                      {n.over ? ' · over' : ''}
                    </tspan>
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
