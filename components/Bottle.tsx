// A drawn product container for the Shelf and Routine. Uses the real product photo when we
// have one (imageUrl); otherwise a simple drawing whose shape follows the product's texture.
// The colors are decoration only, not the real packaging.

import type { ReactNode } from 'react';
import type { Product } from '@/lib/types';

type Shape = 'jar' | 'pump' | 'tube' | 'dropper';

const PALETTE = ['#4C8FE0', '#9DB8D6', '#E2A13B', '#6FC2B8', '#E8B7C8', '#B9A3E3', '#E9DC6A', '#C9B8A6', '#8CC7A1', '#E59A84'];

export function shapeOf(p: Pick<Product, 'texture' | 'category'>): Shape {
  const t = `${p.texture} ${p.category}`.toLowerCase();
  if (t.includes('serum') || t.includes('oil')) return 'dropper';
  if (t.includes('lotion') || t.includes('cleanser') || t.includes('wash')) return 'pump';
  if (t.includes('gel') || t.includes('cream') || t.includes('balm') || t.includes('butter')) return 'jar';
  return 'tube';
}

/** A steady color per product: its own tint if set, otherwise picked from its id. */
export function colorOf(p: Pick<Product, 'id' | 'tint'>): string {
  if (p.tint) return p.tint;
  let h = 2166136261; // FNV-1a: spreads similar ids across the palette
  for (const c of p.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return PALETTE[h % PALETTE.length];
}

const SHAPES: Record<Shape, { viewBox: string; body: (c: string) => ReactNode; label: { x: number; y: number; w: number } }> = {
  jar: {
    viewBox: '0 0 64 64',
    body: (c) => (
      <>
        <rect x="6" y="20" width="52" height="42" rx="10" fill={c} />
        <rect x="3" y="8" width="58" height="15" rx="5" fill={c} />
        <rect x="3" y="8" width="58" height="15" rx="5" fill="#fff" opacity=".3" />
      </>
    ),
    label: { x: 12, y: 32, w: 40 },
  },
  pump: {
    viewBox: '0 0 64 100',
    body: (c) => (
      <>
        <rect x="27" y="0" width="10" height="10" rx="2" fill="#555" />
        <rect x="16" y="3" width="24" height="6" rx="2" fill="#555" />
        <rect x="24" y="9" width="16" height="10" fill="#777" />
        <rect x="10" y="19" width="44" height="80" rx="10" fill={c} />
      </>
    ),
    label: { x: 15, y: 50, w: 34 },
  },
  tube: {
    viewBox: '0 0 64 100',
    body: (c) => (
      <>
        <path d="M10 4 h44 l-5 78 a6 6 0 0 1 -6 6 h-22 a6 6 0 0 1 -6 -6 z" fill={c} />
        <path d="M10 4 h44 v6 h-44 z" fill="#fff" opacity=".35" />
        <rect x="21" y="88" width="22" height="11" rx="2" fill="#666" />
      </>
    ),
    label: { x: 16, y: 38, w: 32 },
  },
  dropper: {
    viewBox: '0 0 64 100',
    body: (c) => (
      <>
        <rect x="24" y="0" width="16" height="16" rx="7" fill="#333" />
        <rect x="21" y="14" width="22" height="12" rx="2" fill="#222" />
        <rect x="12" y="26" width="40" height="73" rx="8" fill={c} />
      </>
    ),
    label: { x: 16, y: 54, w: 32 },
  },
};

/**
 * A product standing up. `left` (0–100) shows how much is left as a lighter empty part at the top.
 * Decorative: the parent gives the accessible name.
 */
export function Bottle({ product: p, left, height = 96, className = '' }: { product: Product; left?: number; height?: number; className?: string }) {
  if (p.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={p.imageUrl} alt="" aria-hidden style={{ height }} className={`w-auto object-contain ${className}`} />;
  }
  const shape = shapeOf(p);
  const s = SHAPES[shape];
  const [, , vw, vh] = s.viewBox.split(' ').map(Number);
  const width = (height * vw) / vh;
  const id = `clip-${p.id}-${shape}`;
  const top = shape === 'jar' ? 20 : shape === 'pump' ? 19 : shape === 'dropper' ? 26 : 4;
  const bottom = shape === 'tube' ? 88 : vh - 1;
  const emptyTo = left === undefined ? top : bottom - ((bottom - top) * Math.max(4, left)) / 100;
  // Fit the whole brand name on the label: smaller type for longer names.
  const fontSize = Math.min(7.5, (s.label.w - 4) / (p.brand.length * 0.56));

  return (
    <svg width={width} height={height} viewBox={s.viewBox} aria-hidden className={className}>
      <defs>
        <clipPath id={id}>{s.body('#000')}</clipPath>
      </defs>
      {s.body(colorOf(p))}
      {emptyTo > top && <rect x="0" y={top} width={vw} height={emptyTo - top} fill="#fff" opacity=".5" clipPath={`url(#${id})`} />}
      <rect x={s.label.x} y={s.label.y} width={s.label.w} height="15" rx="2" fill="#fff" opacity=".92" />
      <text x={vw / 2} y={s.label.y + 7.5} dominantBaseline="central" textAnchor="middle" fontSize={fontSize} fontWeight="700" fill="#111" fontFamily="Inter, system-ui, sans-serif">
        {p.brand}
      </text>
    </svg>
  );
}
