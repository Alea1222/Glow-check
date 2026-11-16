'use client';

// A simple sheet: slides up from the bottom on phones, shows as a centred panel on larger screens.
// Closes with the Close button, a tap outside, or the Escape key.

import { useEffect, useId } from 'react';
import { CloseIcon } from './Icons';

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-ink/40" tabIndex={-1} />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl bg-canvas shadow-xl md:max-w-lg md:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="h2">
            {title}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-md">
            <CloseIcon />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-8 pt-5">{children}</div>
      </div>
    </div>
  );
}
