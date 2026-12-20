'use client';

import { useState, type FormEvent } from 'react';
import type { NeedView, TaskView } from '@grace/contracts';
import type { PageActions } from '@/components/common/page-actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { receiveTask } from '@/lib/api';
import { projectReceipt, type ReceiptProjection } from '@/lib/projections';
import { useSubmit } from '@/lib/use-submit';

type Choice = 'yes' | 'no' | '';

const HELP: Record<'yes' | 'no', string> = {
  yes: 'The rest is still on its way; it stays committed.',
  no: 'The rest is not expected; it becomes unresolved custody and your unmet need reopens. Nothing is marked delivered unless received.',
};

function successMessage(t: TaskView, before: TaskView): string {
  if (t.unresolvedQty > 0 && t.remainingExpected === false) {
    return `${t.receivedQty} delivered, ${t.unresolvedQty} unresolved custody. The coordinator must resolve them; your unmet need reopens for ${t.unresolvedQty}.`;
  }
  if (t.unresolvedQty > 0) return `${t.receivedQty - before.receivedQty} received; ${t.unresolvedQty} still expected and still committed.`;
  return `Receipt confirmed — ${t.receivedQty} delivered.`;
}

function Estimate({ p, choice }: { p: ReceiptProjection | null; choice: Choice }) {
  const k = p ? (choice === 'yes' ? p.stillExpected : p.unresolvedAfter) : 0;
  return (
    <div aria-live="polite" className="grid gap-1 rounded-md border bg-background p-3 text-sm">
      {!p || choice === '' ? (
        <p className="text-xs text-muted-foreground">Enter a valid quantity and choose Yes or No to see an estimate.</p>
      ) : (
        <>
          <p className="text-xs font-medium">Estimate — the server confirms the result</p>
          <p>{`delivered +${p.delivered}`}</p>
          {k > 0 && <p>{choice === 'yes' ? `${k} still expected and stays committed` : `${k} become unresolved custody — your unmet need reopens for ${k}`}</p>}
          <p>{`commitment released ${p.committedReleased}`}</p>
          <p>{`unmet need after: ${p.projectedActionable}`}</p>
        </>
      )}
    </div>
  );
}

/** Receipt form. Mount with key `${taskId}:${version}` so requestId and inputs reset when the task changes. */
export function ReceiveForm({ task, actions, need }: { task: TaskView; actions: PageActions; need?: NeedView }) {
  const outstanding = task.quantity - task.receivedQty;
  const [requestId] = useState(() => crypto.randomUUID());
  const [qty, setQty] = useState(String(outstanding));
  const [choice, setChoice] = useState<Choice>('');
  const [qtyError, setQtyError] = useState<string | null>(null);
  const { pending, error, run } = useSubmit();
  const entered = qty.trim() === '' ? NaN : Number(qty);
  const projection = need && choice !== '' ? projectReceipt(task, need, entered, choice === 'yes') : null;
  const id = `received-${task.taskId}`;

  const conflict = (message: string) => {
    void actions.refresh().then(() => actions.notify({ kind: 'conflict', message }));
    return true;
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(qty);
    if (qty.trim() === '' || !Number.isInteger(n) || n < 0 || n > outstanding) {
      return setQtyError(`Enter a whole number from 0 to ${outstanding}.`);
    }
    if (choice === '') return;
    setQtyError(null);
    void run(
      async () => {
        const { data } = await receiveTask(actions.token, task.taskId, {
          receivedQuantity: n, remainingExpected: choice === 'yes', expectedVersion: task.version, requestId,
        });
        await actions.refresh();
        actions.notify({ kind: 'ok', message: successMessage(data.task, task) });
      },
      (err) => {
        if (err.code === 'DUPLICATE_REQUEST') return conflict('That receipt was already recorded. Refreshed.');
        if (err.code === 'VERSION_CONFLICT' || err.code === 'INVALID_TRANSITION') return conflict(err.message);
        return false;
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 rounded-lg border bg-muted/30 p-4">
      <div className="grid gap-1.5">
        <Label htmlFor={id}>{`Received quantity of ${task.quantity}`}</Label>
        <Input id={id} type="number" inputMode="numeric" min={0} max={outstanding} step={1} value={qty} disabled={pending}
          className="min-h-11 w-full text-base" aria-invalid={qtyError ? true : undefined} onChange={(e) => setQty(e.target.value)} />
        <p aria-live="polite" className="min-h-4 text-xs text-destructive">{qtyError}</p>
      </div>
      <fieldset className="grid gap-2" disabled={pending}>
        <legend className="mb-1 text-sm font-medium">Remaining expected?</legend>
        <RadioGroup name={`remaining-${task.taskId}`} value={choice} onValueChange={(v) => setChoice(v as Choice)} required>
          {(['yes', 'no'] as const).map((v) => (
            <Label key={v} htmlFor={`remaining-${task.taskId}-${v}`} className="min-h-11">
              <RadioGroupItem id={`remaining-${task.taskId}-${v}`} value={v} />
              {v === 'yes' ? 'Yes' : 'No'}
            </Label>
          ))}
        </RadioGroup>
        <p className="text-xs text-muted-foreground">{choice === '' ? 'Choose Yes or No to continue.' : HELP[choice]}</p>
      </fieldset>
      {need && <Estimate p={projection} choice={choice} />}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <Button type="submit" disabled={pending || choice === ''} className="min-h-11 w-full sm:w-auto">
        {pending ? 'Saving…' : 'Confirm receipt'}
      </Button>
    </form>
  );
}
