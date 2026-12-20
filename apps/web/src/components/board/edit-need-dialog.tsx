'use client';

import { useState, type FormEvent } from 'react';
import type { NeedCommandResponse, NeedView } from '@grace/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { patchNeed } from '@/lib/api';
import { skuLabel } from '@/lib/format';
import { useReturnFocus } from '@/lib/use-return-focus';
import { useSubmit } from '@/lib/use-submit';

export type EditNeedDialogProps = {
  need: NeedView | null;
  shelterName: string;
  token: string;
  onClose: () => void;
  onDone: (message: string) => void;
  onConflict: (message: string) => void;
};

const CONFLICT_MSG = 'This need was changed by someone else. Board refreshed — review before editing again.';
const OVER_MSG = ' Requested less than what is already promised. The coordinator must review cancellations; nothing was removed automatically.';
const REQ_MSG = 'Enter a whole number from 0 to 10000.';

export function doneMessage(res: NeedCommandResponse): string {
  const { impact } = res;
  const base = !impact
    ? 'Saved.'
    : impact.newActionable !== impact.previousActionable
      ? `Actionable changed ${impact.previousActionable} → ${impact.newActionable}. ${impact.note}`
      : `Saved. ${impact.note}`;
  return res.overCommitted ? base + OVER_MSG : base;
}

const parseRequested = (raw: string): number | null => {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 10000 ? n : null;
};

/** Mounts the form only while a need is selected, so each need starts with its own current values. */
export function EditNeedDialog(props: EditNeedDialogProps) {
  return props.need ? <EditNeedForm key={props.need.needId} {...props} need={props.need} /> : null;
}

function EditNeedForm({ need, shelterName, token, onClose, onDone, onConflict }: EditNeedDialogProps & { need: NeedView }) {
  const [requested, setRequested] = useState(String(need.requested));
  const [urgent, setUrgent] = useState(need.urgent);
  const [reqError, setReqError] = useState<string | null>(null);
  useReturnFocus();
  const { pending, error, run } = useSubmit();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = parseRequested(requested);
    if (value === null) return setReqError(REQ_MSG);
    setReqError(null);
    void run(
      async () => {
        const { data } = await patchNeed(token, need.needId, { requested: value, urgent, expectedVersion: need.version });
        onDone(doneMessage(data));
        onClose();
      },
      (err) => {
        if (err.code !== 'VERSION_CONFLICT' && err.code !== 'NOT_FOUND') return false;
        onConflict(CONFLICT_MSG);
        onClose();
        return true;
      },
    );
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !pending && onClose()}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{`Edit ${shelterName} ${skuLabel(need.sku)} need`}</DialogTitle>
          <DialogDescription>Changing a need does not move stock or cancel tasks. In-transit bundles stay locked.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="need-requested">Requested</Label>
            <Input id="need-requested" type="number" min={0} max={10000} step={1} autoFocus value={requested} disabled={pending}
              aria-invalid={reqError ? true : undefined} onChange={(e) => setRequested(e.target.value)} />
            <p aria-live="polite" className="min-h-4 text-xs text-destructive">{reqError}</p>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="need-urgent" checked={urgent} disabled={pending} onCheckedChange={(c) => setUrgent(c === true)} />
            <Label htmlFor="need-urgent">Urgent</Label>
          </div>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
