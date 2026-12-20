'use client';

import { Package, Route } from 'lucide-react';

import type { TaskState, VolunteerTaskView } from '@grace/contracts';
import type { PageActions } from '@/components/common/page-actions';
import { StatusBadge, type Tone } from '@/components/common/status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { pickupTask } from '@/lib/api';
import { TASK_STATE_LABEL, formatTime, skuLabel } from '@/lib/format';
import { useSubmit } from '@/lib/use-submit';

const TONE: Record<TaskState, Tone> = {
  OPEN: 'info', CLAIMED: 'info', PICKED_UP: 'warn', PARTIALLY_RECEIVED: 'warn', DELIVERED: 'ok', CANCELLED: 'neutral',
};
const CONFLICT_CODES = ['VERSION_CONFLICT', 'INVALID_TRANSITION', 'FORBIDDEN'];

function progressText(t: VolunteerTaskView): string | null {
  switch (t.state) {
    case 'PICKED_UP':
      return 'Waiting for the shelter to confirm receipt.';
    case 'PARTIALLY_RECEIVED':
      return `${t.receivedQty} of ${t.quantity} received`
        + (t.unresolvedQty > 0 ? ` · ${t.unresolvedQty} unresolved custody` : '')
        + (t.remainingExpected === true ? ' · remaining expected' : '');
    case 'DELIVERED':
      return `Delivered — ${t.receivedQty} of ${t.quantity} received.`;
    case 'CANCELLED':
      return 'Cancelled by coordinator' + (t.cancelReason ? ` — ${t.cancelReason}` : '');
    default:
      return null;
  }
}

export function MineTaskCard({ task, actions }: { task: VolunteerTaskView; actions: PageActions }) {
  const { pending, error, run } = useSubmit();
  const sku = skuLabel(task.sku);
  const text = progressText(task);

  const pickup = () =>
    void run(
      async () => {
        await pickupTask(actions.token, task.taskId, { expectedVersion: task.version });
        await actions.refresh();
        actions.notify({ kind: 'ok', message: 'Picked up — the shelter confirms receipt.' });
      },
      (err) => {
        if (!CONFLICT_CODES.includes(err.code)) return false;
        void actions.refresh().then(() => actions.notify({ kind: 'conflict', message: err.message }));
        return true;
      },
    );

  return (
    <li className="grid gap-3 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgb(32_43_57/0.035)]">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold tracking-tight"><Route className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{`${task.pointName} → ${task.shelterName}`}</p>
        <StatusBadge label={TASK_STATE_LABEL[task.state]} tone={TONE[task.state]} />
      </div>
      <p className="flex items-center gap-3 rounded-lg bg-muted/65 p-3 text-xl font-semibold tracking-tight tabular-nums"><Package className="size-5 shrink-0 text-primary" aria-hidden="true" />{`${task.quantity} ${sku}`}</p>
      {task.claimedAt && <p className="text-sm text-muted-foreground">{`Claimed ${formatTime(task.claimedAt)}`}</p>}
      {text && <p className="text-sm">{text}</p>}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {task.state === 'CLAIMED' && (
        <Button className="min-h-11 w-full sm:w-auto" disabled={pending} onClick={pickup}
          aria-label={`Confirm pickup of ${task.quantity} ${sku} to ${task.shelterName}`}>
          {pending ? 'Saving…' : 'Confirm pickup'}
        </Button>
      )}
    </li>
  );
}
