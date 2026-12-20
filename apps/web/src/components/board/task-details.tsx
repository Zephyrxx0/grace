import type { TaskView } from '@grace/contracts';
import { TableCell, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';

export const detailsId = (taskId: string) => `task-details-${taskId}`;

type Field = [label: string, value: string];

function claimFields(t: TaskView): Field[] {
  const who = t.claimedByName ?? t.claimedBy;
  const out: Field[] = [];
  if (who || t.claimedAt) out.push(['Claimed by', [who, t.claimedAt && formatDateTime(t.claimedAt)].filter(Boolean).join(' at ')]);
  if (t.pickedUpAt) out.push(['Picked up', formatDateTime(t.pickedUpAt)]);
  return out;
}

function custodyFields(t: TaskView): Field[] {
  const out: Field[] = [];
  if (t.receivedQty > 0 || t.receivedAt) {
    out.push(['Received', [`${t.receivedQty} of ${t.quantity}`, t.receivedAt && formatDateTime(t.receivedAt)].filter(Boolean).join(' at ')]);
  }
  if (t.unresolvedQty > 0) out.push(['Unresolved custody', String(t.unresolvedQty)]);
  if (t.state === 'PARTIALLY_RECEIVED' && typeof t.remainingExpected === 'boolean') {
    out.push(['Remaining expected', t.remainingExpected ? 'yes' : 'no']);
  }
  return out;
}

function endFields(t: TaskView): Field[] {
  const out: Field[] = [];
  const cancel = [t.cancelledAt && formatDateTime(t.cancelledAt), t.cancelledBy && `by ${t.cancelledBy}`, t.cancelReason && `reason: ${t.cancelReason}`];
  if (cancel.some(Boolean)) out.push(['Cancelled', cancel.filter(Boolean).join(' · ')]);
  if (t.resolvedAt) out.push(['Resolved', formatDateTime(t.resolvedAt)]);
  return out;
}

export function taskFields(t: TaskView): Field[] {
  return [
    ['Task ID', t.taskId],
    ['Plan ID', t.planId],
    ...claimFields(t),
    ...custodyFields(t),
    ...endFields(t),
    ['Version', String(t.version)],
    ['Last updated', formatDateTime(t.updatedAt)],
  ];
}

export function TaskDetails({ task, colSpan }: { task: TaskView; colSpan: number }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} id={detailsId(task.taskId)} className="bg-muted/30 whitespace-normal">
        <p className="mb-2 text-xs text-muted-foreground">Current lifecycle milestones from the task record — not a full event log.</p>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          {taskFields(task).map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </TableCell>
    </TableRow>
  );
}
