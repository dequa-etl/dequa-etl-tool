import { useState, useEffect, useRef } from 'react';

/**
 * Like useState, but persists the value in localStorage under a per-user key.
 * State survives page reloads, tab closes, browser restarts, and logout/login.
 * Different users on the same browser get independent storage (keyed by user ID).
 *
 * Key format: dequa_ps_{userId}_{key}
 */

function getUserId(): string {
  try {
    const raw = localStorage.getItem('dequa_user');
    if (raw) {
      const user = JSON.parse(raw);
      if (user?.id != null) return String(user.id);
    }
  } catch {
    // ignore
  }
  return 'guest';
}

export function usePersistedState<T>(
  key: string,
  defaultValue: T
): [T, React.Dispatch<React.SetStateAction<T>>] {
  // Compute the storage key once on mount so it stays stable even if user
  // object changes in localStorage mid-session.
  const storageKeyRef = useRef<string | null>(null);
  const getStorageKey = (): string => {
    if (!storageKeyRef.current) {
      storageKeyRef.current = `dequa_ps_${getUserId()}_${key}`;
    }
    return storageKeyRef.current;
  };

  const [state, setState] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(getStorageKey());
      if (stored !== null) return JSON.parse(stored) as T;
    } catch {
      // corrupt entry — fall through to default
    }
    return defaultValue;
  });

  useEffect(() => {
    try {
      localStorage.setItem(getStorageKey(), JSON.stringify(state));
    } catch {
      // storage full or unavailable — silently skip
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return [state, setState];
}
