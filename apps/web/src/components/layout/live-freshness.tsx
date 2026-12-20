'use client';

import { useEffect, useState } from 'react';
import { formatDateTime, formatRelativeTime } from '@/lib/format';

type Props = { updatedAt: string | null | undefined };

/** Client fetch freshness (not campaign.asOf); ticks every second while mounted. */
export function LiveFreshness({ updatedAt }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!updatedAt) return <span aria-live="polite" className="text-muted-foreground">Connecting…</span>;
  // A newer prop must never read as older than the last tick.
  const shown = Math.max(now, Date.parse(updatedAt) || 0);
  return (
    <time dateTime={updatedAt} title={formatDateTime(updatedAt)}>
      Live · updated {formatRelativeTime(updatedAt, shown)}
    </time>
  );
}
