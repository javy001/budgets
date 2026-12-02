import type { CSSProperties } from 'react';

// A category's stored color, lightened in dark mode (--cat-tint) so it reads on dark cards
export const categoryColor = (color: string) =>
  `color-mix(in oklab, ${color}, white var(--cat-tint))`;

export const swatchStyle = (color: string): CSSProperties => ({
  backgroundColor: categoryColor(color),
});

// The palette offered when creating or recoloring a category
export const categoryPalette = [
  '#2563eb',
  '#0ea5e9',
  '#6366f1',
  '#9333ea',
  '#db2777',
  '#dc2626',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0d9488',
  '#0891b2',
  '#71717a',
];

// A soft fill of the category color behind foreground text (readable in both themes)
export const tintStyle = (color: string): CSSProperties => ({
  backgroundColor: `color-mix(in oklab, ${categoryColor(color)} 22%, var(--card))`,
});
