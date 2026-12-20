'use client';

import { useState, type FormEvent } from 'react';
import type { TaskView } from '@grace/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { resolveTask } from '@/lib/api';
import { skuLabel } from '@/lib/format';
import type { ActionContext } from './action-context';
import { useReturnFocus } from '@/lib/use-return-focus';
import { useSubmit } from '@/lib/use-submit';

type Props = { task: TaskView; ctx: ActionContext; onClose: () => void };
type Outcome = 'RETURNED' | 'LOST' | 'DELIVERED';

const CONFLICT_CODES = ['INVALID_TRANSITION', 'VERSION_CONFLICT'];
const OPTIONS: { value: Outcome; text: string }[] = [
  { value: 'RETURNED', text: 'Returned to stock: in transit → available.' },
  { value: 'LOST', text: 'Lost: in transit → lost.' },
  { value: 'DELIVERED', text: 'Actually delivered: in transit → delivered and recorded as received by the shelter.' },
];

/** Rendered by the table only while open, so each opening starts with nothing selected. */
export function ResolveTaskDialog({ task, ctx, onClose }: Props) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useReturnFocus();
  const { pending, error, run } = useSubmit();
  const qty = task.unresolvedQty;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!outcome) return;
    void run(
      async () => {
        ctx.onBusy('resolve');
        try {
          await resolveTask(ctx.token, task.taskId, { outcome, expectedVersion: task.version });
          onClose();
          await ctx.refresh();
          ctx.notify({ kind: 'ok', message: `Resolved ${qty} units as ${outcome.toLowerCase()}.` });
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
          <DialogTitle>{`Resolve bundle #${task.index}`}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-3">
          <p className="text-sm">{`${qty} units of ${skuLabel(task.sku)} in unresolved custody for ${ctx.names.shelter(task.shelterId)}`}</p>
          <fieldset className="grid gap-2" disabled={pending}>
            <legend className="mb-1 text-sm font-medium">What happened to these units?</legend>
            <RadioGroup value={outcome ?? ''} onValueChange={(v) => setOutcome(v as Outcome)} disabled={pending}>
              {OPTIONS.map((o) => (
                <div key={o.value} className="flex items-start gap-2">
                  <RadioGroupItem id={`resolve-${o.value}`} value={o.value} />
                  <Label htmlFor={`resolve-${o.value}`} className="font-normal">{o.text}</Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Close</Button>
            <Button type="submit" disabled={pending || !outcome}>{pending ? 'Resolving…' : `Resolve ${qty} units`}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
