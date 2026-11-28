'use client';

// Heart button on product cards: save a product to the Shelf (it starts on the Wishlist)
// without opening it. Tap again to remove it. A short note confirms what happened.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useProfile } from './ProfileProvider';
import { HeartIcon } from './Icons';
import { STATUS_LABEL, entryFor } from '@/lib/shelf';

export function SaveButton({ productId, name, className = '' }: { productId: string; name: string; className?: string }) {
  const { saved, toggleSaved, shelf } = useProfile();
  const isSaved = saved.includes(productId);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 2200);
    return () => clearTimeout(t);
  }, [note]);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSaved) {
      setNote(`Removed from ${STATUS_LABEL[entryFor(shelf, productId).status]}`);
    } else {
      setNote('Saved to Wishlist');
    }
    toggleSaved(productId);
  };

  return (
    <span className={`absolute z-10 flex flex-col items-end gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={isSaved}
        aria-label={isSaved ? `Remove ${name} from your shelf` : `Save ${name} to your shelf`}
        className={`flex h-10 w-10 items-center justify-center rounded-full shadow-[0_4px_12px_-4px_rgba(0,0,0,.3)] transition-transform active:scale-90 ${
          isSaved ? 'bg-[#FE3F6B] text-white' : 'bg-white text-ink hover:text-[#FE3F6B]'
        }`}
      >
        <HeartIcon size={19} filled={isSaved} />
      </button>
      <span role="status" className="sr-only">
        {note ?? ''}
      </span>
      {note && (
        <span aria-hidden className="whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
          {note}
          {note.startsWith('Saved') && (
            <Link href="/saved" onClick={(e) => e.stopPropagation()} className="ml-1.5 underline">
              Shelf
            </Link>
          )}
        </span>
      )}
    </span>
  );
}
