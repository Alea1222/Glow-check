'use client';

// Manual entry for a product that isn't in Glow Check. Only what the user types is saved.
// Optional fields stay empty when left blank; nothing is filled in for them.

import { useState } from 'react';
import { CUSTOM_CATEGORIES, validateCustom, type CustomInput } from '@/lib/custom';

export function ProductForm({
  initial,
  submitLabel = 'Save product',
  onSubmit,
  onCancel,
}: {
  initial?: Partial<CustomInput>;
  submitLabel?: string;
  onSubmit: (input: CustomInput) => void;
  onCancel?: () => void;
}) {
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? '');
  const [size, setSize] = useState(initial?.size ?? '');
  const [ingredients, setIngredients] = useState((initial?.ingredients ?? []).join(', '));
  const [error, setError] = useState<string | null>(null);

  const field = 'h-12 w-full rounded-md border border-line bg-white px-4 text-base text-ink outline-none focus:border-ink';

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const input: CustomInput = {
          brand,
          name,
          category,
          size,
          ingredients: ingredients
            .split(/[,\n]/)
            .map((s) => s.trim())
            .filter(Boolean),
        };
        const problem = validateCustom(input);
        if (problem) return setError(problem);
        setError(null);
        onSubmit(input);
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Brand *</span>
        <input className={field} value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Glossier" autoComplete="off" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Product name *</span>
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cloud Paint" autoComplete="off" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Category *</span>
        <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Choose a category</option>
          {CUSTOM_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="flex flex-col gap-4 rounded-md bg-soft p-4">
        <legend className="px-1 text-sm font-semibold">Optional — only if you know it</legend>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Size</span>
          <input className={field} value={size} onChange={(e) => setSize(e.target.value)} placeholder="e.g. 1.7 oz" autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Ingredients</span>
          <textarea
            className="min-h-24 w-full rounded-md border border-line bg-white px-4 py-3 text-base text-ink outline-none focus:border-ink"
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
            placeholder="Copy the list from the box, separated by commas"
          />
          <span className="text-xs text-muted">Leave this empty if you don’t have it. Routine checks will say they can’t check this product.</span>
        </label>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm font-semibold text-warn">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        {onCancel ? (
          <button type="button" onClick={onCancel} className="text-sm font-semibold text-muted underline underline-offset-4">
            Cancel
          </button>
        ) : (
          <span />
        )}
        <button type="submit" className="btn-primary px-8">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
