'use client';

import { useCallback, useEffect, useState } from 'react';
import { initialJourneyProgress, JOURNEY_PROGRESS_KEY, parseJourneyProgress, type JourneyProgress } from './skill-journey-progress';

export function useJourneyProgress() {
  const [progress, setProgress] = useState(initialJourneyProgress);
  const [ready, setReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (cancelled) return;
      try { setProgress(parseJourneyProgress(localStorage.getItem(JOURNEY_PROGRESS_KEY))); } catch { setStorageAvailable(false); }
      setReady(true);
    };
    queueMicrotask(load);
    const storage = (event: StorageEvent) => { if (event.key === JOURNEY_PROGRESS_KEY || event.key === null) load(); };
    window.addEventListener('storage', storage);
    return () => { cancelled = true; window.removeEventListener('storage', storage); };
  }, []);
  const save = useCallback((next: JourneyProgress) => {
    setProgress(next);
    try { localStorage.setItem(JOURNEY_PROGRESS_KEY, JSON.stringify(next)); } catch { setStorageAvailable(false); }
  }, []);
  return { progress, ready, storageAvailable, save };
}
