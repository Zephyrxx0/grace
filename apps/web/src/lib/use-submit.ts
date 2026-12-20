'use client';

import { useCallback, useState } from 'react';
import { ApiError } from '@/lib/api';

/**
 * Shared pending/error handling for commands run from dialogs and inline forms.
 * `onApiError` may return true when it fully handled the error (e.g. a conflict that closes the dialog).
 */
export function useSubmit() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (action: () => Promise<void>, onApiError?: (err: ApiError) => boolean) => {
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      if (!(apiErr && onApiError?.(apiErr))) {
        setError(err instanceof Error ? err.message : 'Something went wrong');
      }
    } finally {
      setPending(false);
    }
  }, []);

  const reset = useCallback(() => {
    setPending(false);
    setError(null);
  }, []);

  return { pending, error, run, reset };
}
