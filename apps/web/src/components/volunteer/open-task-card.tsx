'use client';

import { Package, Route } from 'lucide-react';

import type { VolunteerTaskView } from '@grace/contracts';
import type { PageActions } from '@/components/common/page-actions';
import { Button } from '@/components/ui/button';
import { ApiError, claimTask } from '@/lib/api';
import { messageOf } from '@/lib/errors';
import { skuLabel } from '@/lib/format';
import { useSubmit } from '@/lib/use-submit';

type Props = {
  task: VolunteerTaskView;
  actions: PageActions;
  claimLocked: boolean;
  onClaiming: (taskId: string | null) => void;
};

const REFRESH_CODES = ['VERSION_CONFLICT', 'INVALID_TRANSITION'];
const TAKEN = 'Another volunteer just claimed this bundle. The list has been refreshed.';

/** Conflicts refresh first so the list is current when the notice appears. */
async function reportFailure(e: unknown, { refresh, notify }: PageActions) {
  if (e instanceof ApiError && e.code === 'TASK_ALREADY_CLAIMED') {
    await refresh();
    notify({ kind: 'conflict', message: TAKEN });
  } else if (e instanceof ApiError && REFRESH_CODES.includes(e.code)) {
    await refresh();
    notify({ kind: 'conflict', message: e.message });
  } else {
    notify({ kind: 'conflict', message: messageOf(e) });
  }
}

export function OpenTaskCard({ task, actions, claimLocked, onClaiming }: Props) {
  const { pending, run } = useSubmit();
  const sku = skuLabel(task.sku);

  const claim = () =>
    void run(async () => {
      onClaiming(task.taskId);
      try {
        await claimTask(actions.token, task.taskId, { expectedVersion: task.version });
        await actions.refresh();
        actions.notify({ kind: 'ok', message: 'Bundle claimed — pick it up and confirm pickup.' });
      } catch (e) {
        await reportFailure(e, actions);
      } finally {
        onClaiming(null);
      }
    });

  return (
    <li className="grid gap-3 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(32_43_57/0.035)]">
      <p className="flex items-center gap-2 font-semibold tracking-tight"><Route className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{`${task.pointName} → ${task.shelterName}`}</p>
      <p className="flex items-center gap-3 rounded-lg bg-muted/65 p-3 text-xl font-semibold tracking-tight tabular-nums"><Package className="size-5 shrink-0 text-primary" aria-hidden="true" />{`${task.quantity} ${sku}`}</p>
      {task.distanceKm !== null && <p className="text-sm text-muted-foreground">{`${task.distanceKm} km (est. one-way)`}</p>}
      <Button className="min-h-11 w-full sm:w-auto" disabled={pending || claimLocked}
        aria-label={`Claim ${task.quantity} ${sku} bundle to ${task.shelterName}`} onClick={claim}>
        {pending ? 'Claiming…' : 'Claim'}
      </Button>
    </li>
  );
}
