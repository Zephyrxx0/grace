'use client';

import { useMemo, useState } from 'react';
import type { BoardResponse } from '@grace/contracts';
import type { Notice } from '@/components/common/notice-banner';
import type { ActionContext } from './action-context';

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
