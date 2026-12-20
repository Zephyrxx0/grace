'use client';

import { useEffect, useMemo, useState } from 'react';
import type { BoardResponse } from '@grace/contracts';
import type { Notice } from '@/components/common/notice-banner';
import type { ActionContext } from './action-context';

const OK_NOTICE_MS = 6000;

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

/** Builds the context every board panel receives: token, busy lock, refresh, notify and name lookups. */
export function useActionContext(
  token: string,
  data: BoardResponse | null,
  refresh: () => Promise<void>,
  notify: (notice: Notice) => void,
): ActionContext {
  const [busy, setBusy] = useState<string | null>(null);
  return useMemo(() => {
    const points = new Map((data?.points ?? []).map((p) => [p.pointId, p.name]));
    const shelters = new Map((data?.shelters ?? []).map((s) => [s.shelterId, s.name]));
    return {
      token, busy, onBusy: setBusy, refresh, notify,
      names: { point: (id) => points.get(id) ?? id, shelter: (id) => shelters.get(id) ?? id },
    };
  }, [token, busy, data, refresh, notify]);
}
