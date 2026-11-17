// A drawn product container, used anywhere a product has no photo yet (Shelf, Routine,
// product cards). Uses the real photo when we have one (imageUrl). The drawing is shaded
// like a real object (rounded body, gloss, cap, shadow); its shape follows the texture.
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

/** A soft pastel of the product's color, for the backdrop behind its photo or drawing. */
export function tintOf(p: Pick<Product, 'id' | 'tint'>): string {
  return mix(colorOf(p), 0.8);
}

/** Mixes a hex color toward white (amount > 0) or black (amount < 0). */
function mix(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(amount > 0 ? c + (255 - c) * amount : c * (1 + amount)));
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

type Geo = {
  vw: number;
  vh: number;
  body: { x: number; y: number; w: number; h: number; r: number; path?: string };
  cap: (id: string) => ReactNode;
  label: { y: number; h: number; inset: number };
};

// Each shape is drawn in its own small coordinate box. Caps use a shared grey "plastic" gradient.
const GEO: Record<Shape, Geo> = {
  jar: {
    vw: 80,
    vh: 72,
    body: { x: 6, y: 22, w: 68, h: 44, r: 12 },
    cap: (id) => (
      <>
        <rect x="3" y="7" width="74" height="18" rx="6" fill={`url(#cap-${id})`} />
        <rect x="3" y="21" width="74" height="3" fill="#000" opacity=".12" />
        {Array.from({ length: 11 }, (_, i) => (
          <rect key={i} x={8 + i * 6.4} y="9" width="1.2" height="12" fill="#fff" opacity=".18" />
        ))}
      </>
    ),
    label: { y: 32, h: 22, inset: 9 },
  },
  pump: {
    vw: 60,
    vh: 108,
    body: { x: 8, y: 26, w: 44, h: 78, r: 11 },
    cap: (id) => (
      <>
        <rect x="24" y="0" width="12" height="6" rx="2" fill={`url(#cap-${id})`} />
        <path d="M24 2 h-14 a3 3 0 0 0 -3 3 v3 h17 z" fill={`url(#cap-${id})`} />
        <rect x="26" y="6" width="8" height="10" fill={`url(#cap-${id})`} />
        <rect x="18" y="15" width="24" height="12" rx="3" fill={`url(#cap-${id})`} />
      </>
    ),
    label: { y: 50, h: 30, inset: 7 },
  },
  tube: {
    vw: 56,
    vh: 112,
    body: { x: 6, y: 4, w: 44, h: 84, r: 4, path: 'M6 4 h44 l-4 80 a6 6 0 0 1 -6 6 h-24 a6 6 0 0 1 -6 -6 z' },
    cap: (id) => (
      <>
        <rect x="14" y="89" width="28" height="20" rx="3" fill={`url(#cap-${id})`} />
        <rect x="6" y="4" width="44" height="5" fill="#000" opacity=".1" />
      </>
    ),
    label: { y: 30, h: 30, inset: 9 },
  },
  dropper: {
    vw: 52,
    vh: 112,
    body: { x: 7, y: 36, w: 38, h: 72, r: 8 },
    cap: (id) => (
      <>
        <rect x="17" y="0" width="18" height="22" rx="9" fill="#2A2A2A" />
        <rect x="20" y="3" width="4" height="15" rx="2" fill="#fff" opacity=".2" />
        <rect x="13" y="20" width="26" height="17" rx="2" fill={`url(#cap-${id})`} />
      </>
    ),
    label: { y: 58, h: 30, inset: 6 },
  },
};

type Props = {
  product: Pick<Product, 'id' | 'brand' | 'category' | 'texture' | 'tint' | 'imageUrl'>;
  /** How much is left (0–100): shown as a lighter empty part at the top of the body. */
  left?: number;
  /** Height in pixels. Leave out with `fluid` to size it with CSS instead. */
  height?: number;
  /** Size with className (e.g. "h-[70%] w-auto") instead of a fixed height. */
  fluid?: boolean;
  className?: string;
};

/** A product standing up, with a soft shadow. Decorative: the parent gives the accessible name. */
export function Bottle({ product: p, left, height = 96, fluid = false, className = '' }: Props) {
  if (p.imageUrl) {
    return (
      <span className="relative inline-flex items-end" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.imageUrl} alt="" style={fluid ? undefined : { height }} className={`relative w-auto object-contain mix-blend-multiply ${className}`} />
        {/* soft shadow where it stands */}
        <span className="absolute -bottom-1 left-[12%] right-[12%] h-2 rounded-[50%] bg-black/20 blur-[3px]" />
      </span>
    );
  }
  const shape = shapeOf(p);
  const g = GEO[shape];
  const c = colorOf(p);
  const id = `${p.id}-${shape}`.replace(/[^a-z0-9-]/gi, '');
  const b = g.body;
  const bodyEl = (fill: string) => (b.path ? <path d={b.path} fill={fill} /> : <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={b.r} fill={fill} />);
  const top = b.y + (shape === 'tube' ? 5 : 0);
  const bottom = b.y + b.h;
  const emptyTo = left === undefined ? top : bottom - ((bottom - top) * Math.max(4, left)) / 100;
  const lx = b.x + g.label.inset;
  const lw = b.w - g.label.inset * 2;
  const brandSize = Math.min(8, (lw - 4) / (p.brand.length * 0.56));
  const pad = 6; // room for the shadow under the product
  const sizeProps = fluid ? {} : { height, width: (height * g.vw) / (g.vh + pad) };

  return (
    <svg viewBox={`0 0 ${g.vw} ${g.vh + pad}`} {...sizeProps} aria-hidden className={className}>
      <defs>
        <linearGradient id={`body-${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={mix(c, -0.28)} />
          <stop offset=".18" stopColor={c} />
          <stop offset=".38" stopColor={mix(c, 0.28)} />
          <stop offset=".62" stopColor={c} />
          <stop offset="1" stopColor={mix(c, -0.34)} />
        </linearGradient>
        <linearGradient id={`cap-${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#4A4A4A" />
          <stop offset=".35" stopColor="#9A9A9A" />
          <stop offset=".5" stopColor="#C9C9C9" />
          <stop offset="1" stopColor="#3C3C3C" />
        </linearGradient>
        <linearGradient id={`label-${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#E9E9E6" />
          <stop offset=".4" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DADAD6" />
        </linearGradient>
        <clipPath id={`clip-${id}`}>{bodyEl('#000')}</clipPath>
        <filter id={`soft-${id}`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>

      {/* shadow on the shelf */}
      <ellipse cx={g.vw / 2} cy={g.vh + 1} rx={g.vw * 0.42} ry="3.2" fill="#000" opacity=".22" filter={`url(#soft-${id})`} />

      {bodyEl(`url(#body-${id})`)}
      <g clipPath={`url(#clip-${id})`}>
        {/* empty part, then gloss and a soft bottom shade */}
        {emptyTo > top && <rect x="0" y={top} width={g.vw} height={emptyTo - top} fill="#fff" opacity=".45" />}
        <rect x={b.x + b.w * 0.2} y={b.y + 3} width={b.w * 0.07} height={b.h - 8} rx="2" fill="#fff" opacity=".45" />
        <rect x={b.x + b.w * 0.3} y={b.y + 3} width={b.w * 0.025} height={b.h - 8} rx="1" fill="#fff" opacity=".3" />
        <rect x="0" y={bottom - 6} width={g.vw} height="6" fill="#000" opacity=".08" />
      </g>
      {g.cap(id)}

      {/* label */}
      <rect x={lx} y={g.label.y} width={lw} height={g.label.h} rx="2" fill={`url(#label-${id})`} opacity=".96" />
      <text x={g.vw / 2} y={g.label.y + g.label.h * 0.42} dominantBaseline="central" textAnchor="middle" fontSize={brandSize} fontWeight="800" fill="#111" fontFamily="Inter, system-ui, sans-serif">
        {p.brand}
      </text>
      <rect x={g.vw / 2 - lw * 0.28} y={g.label.y + g.label.h * 0.7} width={lw * 0.56} height="1.4" fill="#111" opacity=".35" />
    </svg>
  );
}
