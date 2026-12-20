'use client';

import { useState, type FormEvent } from 'react';
import type { TaskView } from '@grace/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cancelTask } from '@/lib/api';
import { skuLabel } from '@/lib/format';
import type { ActionContext } from './action-context';
import { useReturnFocus } from '@/lib/use-return-focus';
import { useSubmit } from '@/lib/use-submit';

type Props = { task: TaskView; ctx: ActionContext; onClose: () => void };

const CONFLICT_CODES = ['INVALID_TRANSITION', 'VERSION_CONFLICT', 'TASK_ALREADY_CLAIMED'];
const DEFAULT_REASON = 'Need reduced — not yet picked up';

/** Rendered by the table only while open, so each opening starts with the default reason. */
export function CancelTaskDialog({ task, ctx, onClose }: Props) {
  const [reason, setReason] = useState(DEFAULT_REASON);
  useReturnFocus();
  const { pending, error, run } = useSubmit();
  const point = ctx.names.point(task.pointId);
  const shelter = ctx.names.shelter(task.shelterId);
  const sku = skuLabel(task.sku);
  const missing = reason.trim().length === 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (missing) return;
    void run(
      async () => {
        ctx.onBusy('cancel');
        try {
          await cancelTask(ctx.token, task.taskId, { expectedVersion: task.version, reason: reason.trim() });
          onClose();
          await ctx.refresh();
          ctx.notify({ kind: 'ok', message: `Bundle cancelled — ${task.quantity} ${sku.toLowerCase()} returned to available at ${point}.` });
        } finally {
          ctx.onBusy(null);
        }
      },
      (err) => {
        if (!CONFLICT_CODES.includes(err.code)) return false;
        onClose();
        void ctx.refresh().then(() => ctx.notify({ kind: 'conflict', message: err.message }));
        return true;
      },
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !pending && !next && onClose()}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{`Cancel bundle #${task.index}`}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-3">
          <p className="text-sm">{`${point} → ${shelter} · ${task.quantity} ${sku}`}</p>
          <p className="text-sm text-muted-foreground">
            {`Returns ${task.quantity} ${sku} to available stock at ${point} and reduces ${shelter}'s committed need by ${task.quantity}.`}
          </p>
          <div className="grid gap-1.5">
            <Label htmlFor="cancel-reason">Reason</Label>
            <Textarea id="cancel-reason" maxLength={200} value={reason} disabled={pending} aria-invalid={missing || undefined}
              onChange={(e) => setReason(e.target.value)} />
            <p aria-live="polite" className="min-h-4 text-xs text-destructive">{missing ? 'Reason is required' : ''}</p>
          </div>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Keep bundle</Button>
            <Button type="submit" variant="destructive" disabled={pending || missing}>{pending ? 'Cancelling…' : 'Cancel bundle'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
