'use client';

import { useEffect, useState } from 'react';
import type { Notice } from './notice-banner';

const OK_NOTICE_MS = 5000;

/** Notice state; success notices clear themselves, conflicts stay until dismissed. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (notice?.kind !== 'ok') return;
    const timer = window.setTimeout(() => setNotice(null), OK_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return { notice, setNotice };
}
