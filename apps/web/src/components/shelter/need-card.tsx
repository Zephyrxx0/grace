'use client';

import { useState, type FormEvent } from 'react';
import { Layers, Shirt } from 'lucide-react';
import type { NeedView } from '@grace/contracts';
import type { PageActions } from '@/components/common/page-actions';
import { StatusBadge } from '@/components/common/status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { patchNeed } from '@/lib/api';
import { skuLabel } from '@/lib/format';
import { useSubmit } from '@/lib/use-submit';

const REQ_MSG = 'Enter a whole number from 0 to 10000.';
const CONFLICT_MSG = 'Your need changed elsewhere. Refreshed — review before saving again.';
const OVER_MSG = 'You asked for less than what is already promised. The coordinator must review cancellations; nothing was removed automatically.';

const parseRequested = (raw: string): number | null => {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 10000 ? n : null;
};

/** Inline editor for one need. The page remounts it (key needId:version) after each refresh. */
export function NeedCard({ need, actions }: { need: NeedView; actions: PageActions }) {
  const [requested, setRequested] = useState(String(need.requested));
  const [urgent, setUrgent] = useState(need.urgent);
  const [reqError, setReqError] = useState<string | null>(null);
  const { pending, error, run } = useSubmit();
  const id = `requested-${need.needId}`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = parseRequested(requested);
    if (value === null) return setReqError(REQ_MSG);
    setReqError(null);
    void run(
      async () => {
        const { data } = await patchNeed(actions.token, need.needId, { requested: value, urgent, expectedVersion: need.version });
        await actions.refresh();
        const base = data.impact ? `Actionable ${data.impact.previousActionable} → ${data.impact.newActionable}. ${data.impact.note}` : 'Saved.';
        actions.notify(data.overCommitted ? { kind: 'conflict', message: `${base} ${OVER_MSG}` } : { kind: 'ok', message: base });
      },
      (err) => {
        if (err.code !== 'VERSION_CONFLICT' && err.code !== 'NOT_FOUND') return false;
        void actions.refresh().then(() => actions.notify({ kind: 'conflict', message: CONFLICT_MSG }));
        return true;
      },
    );
  };

  const Icon = need.sku === 'jacket' ? Shirt : Layers;

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-lg bg-secondary text-primary"><Icon className="size-5" aria-hidden="true" /></span>{skuLabel(need.sku)}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={id}>Requested</Label>
            <Input id={id} type="number" inputMode="numeric" min={0} max={10000} step={1} value={requested} disabled={pending}
              className="min-h-11 w-full text-base" aria-invalid={reqError ? true : undefined}
              onChange={(e) => setRequested(e.target.value)} />
            <p aria-live="polite" className="min-h-4 text-xs text-destructive">{reqError}</p>
          </div>
          <div className="flex min-h-11 items-center gap-2 rounded-lg border px-3">
            <Checkbox id={`urgent-${need.needId}`} checked={urgent} disabled={pending} onCheckedChange={(c) => setUrgent(c === true)} />
            <Label htmlFor={`urgent-${need.needId}`}>Urgent</Label>
          </div>
          <p className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/70 p-3 text-sm text-muted-foreground">
            {`delivered ${need.delivered} · committed ${need.committed} · actionable ${need.actionable}`}
            {need.overCommitted && <StatusBadge label="Over-committed" tone="danger" />}
          </p>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <Button type="submit" disabled={pending} className="min-h-11 w-full sm:w-auto">{pending ? 'Saving…' : 'Save'}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
