'use client';

// Local social state (follows, requests, rankings, your username and bio).
// Loads after the page renders, so the server and the browser HTML match. Every write is saved here.

import { useCallback, useEffect, useState } from 'react';
import { EMPTY_SOCIAL, readSocial, writeSocial, type SocialState } from '@/lib/social';

export function useSocial(): [SocialState, (next: (s: SocialState) => SocialState) => void, boolean] {
  const [state, setState] = useState<SocialState>(EMPTY_SOCIAL);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let storage: Storage | undefined;
    try {
      storage = window.localStorage;
    } catch {
      storage = undefined;
    }
    setState(readSocial(storage));
    setReady(true);
  }, []);

  const update = useCallback((next: (s: SocialState) => SocialState) => {
    setState((prev) => {
      const value = next(prev);
      if (value === prev) return prev;
      try {
        writeSocial(window.localStorage, value);
      } catch {
        // Blocked storage: the change still shows for this visit.
      }
      return value;
    });
  }, []);

  return [state, update, ready];
}
