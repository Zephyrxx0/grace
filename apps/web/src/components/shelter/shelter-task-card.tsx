'use client';

import type { NeedView, TaskState, TaskView } from '@grace/contracts';
import type { PageActions } from '@/components/common/page-actions';
import { StatusBadge, type Tone } from '@/components/common/status-badge';
import { Card, CardContent } from '@/components/ui/card';
import { TASK_STATE_LABEL, formatTime, skuLabel } from '@/lib/format';
import { ReceiveForm } from './receive-form';

const TONE: Record<TaskState, Tone> = {
  OPEN: 'info', CLAIMED: 'info', PICKED_UP: 'warn', PARTIALLY_RECEIVED: 'warn', DELIVERED: 'ok', CANCELLED: 'neutral',
};

const canReceive = (t: TaskView) =>
  t.state === 'PICKED_UP' || (t.state === 'PARTIALLY_RECEIVED' && t.remainingExpected === true);

function Body({ task, actions, need }: { task: TaskView; actions: PageActions; need?: NeedView }) {
  if (canReceive(task)) return <ReceiveForm key={`${task.taskId}:${task.version}`} task={task} actions={actions} need={need} />;
  switch (task.state) {
    case 'OPEN':
      return <p>Waiting for a volunteer</p>;
    case 'CLAIMED':
      return <p>{`Claimed by ${task.claimedByName ?? 'a volunteer'} — not yet picked up`}</p>;
    case 'PARTIALLY_RECEIVED':
      return task.remainingExpected === false && task.unresolvedQty > 0
        ? <p>{`received ${task.receivedQty} of ${task.quantity} · ${task.unresolvedQty} unresolved custody — contact your coordinator.`}</p>
        : null;
    case 'DELIVERED':
      return <p>{`Delivered — ${task.receivedQty} of ${task.quantity} received.`}</p>;
    case 'CANCELLED':
      return <p>{task.cancelReason ? `Cancelled by coordinator — ${task.cancelReason}` : 'Cancelled by coordinator'}</p>;
    default:
      return null;
  }
}

export function ShelterTaskCard({ task, actions, need }: { task: TaskView; actions: PageActions; need?: NeedView }) {
  const times: [string, string | undefined][] = [
    ['Picked up', task.pickedUpAt], ['Received', task.receivedAt], ['Cancelled', task.cancelledAt],
  ];
  return (
    <Card>
      <CardContent className="grid gap-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold tracking-tight">{`${task.pointName} → ${task.shelterName}`}</p>
          <StatusBadge label={TASK_STATE_LABEL[task.state]} tone={TONE[task.state]} />
        </div>
        <p className="text-xl font-semibold tracking-tight tabular-nums">{`${task.quantity} ${skuLabel(task.sku)}`}</p>
        <p className="text-muted-foreground">{`Claimed by: ${task.claimedByName ?? '—'}`}</p>
        {times.map(([label, iso]) => iso && <p key={label} className="text-xs text-muted-foreground">{`${label} ${formatTime(iso)}`}</p>)}
        <Body task={task} actions={actions} need={need} />
      </CardContent>
    </Card>
  );
}
