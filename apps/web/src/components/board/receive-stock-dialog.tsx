'use client';

import { useState, type FormEvent } from 'react';
import { SKUS } from '@grace/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { receiveStock } from '@/lib/api';
import { SKU_LABEL, SKU_SINGULAR, skuLabel } from '@/lib/format';
import { useReturnFocus } from '@/lib/use-return-focus';
import { useSubmit } from '@/lib/use-submit';

type Point = { pointId: string; name: string };

export type ReceiveStockDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  points: Point[];
  token: string;
  onDone: (message: string) => void;
  onConflict: (message: string) => void;
};

const DUPLICATE_MSG = 'That request was already processed. Board refreshed.';
const VERSION_MSG = 'Stock changed while saving. Board refreshed — check the new quantity before retrying.';
const QTY_MSG = 'Enter a whole number from 1 to 10000.';

const parseQty = (raw: string): number | null => {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 10000 ? n : null;
};

const unitLabel = (sku: string, qty: number) =>
  qty === 1 ? (SKU_SINGULAR[sku] ?? sku) : (SKU_LABEL[sku] ?? sku).toLowerCase();

/** Mounts the form only while open, so every opening starts with fresh fields and a new requestId. */
export function ReceiveStockDialog(props: ReceiveStockDialogProps) {
  return props.open ? <ReceiveStockForm {...props} /> : null;
}

function ReceiveStockForm({ open, onOpenChange, points, token, onDone, onConflict }: ReceiveStockDialogProps) {
  const [pointId, setPointId] = useState(points[0]?.pointId ?? '');
  const [sku, setSku] = useState<string>('blanket');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [qtyError, setQtyError] = useState<string | null>(null);
  // Reused across retries of this opening; a replay is rejected by the server as DUPLICATE_REQUEST.
  const [requestId] = useState(() => crypto.randomUUID());
  useReturnFocus();
  const { pending, error, run } = useSubmit();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const qty = parseQty(quantity);
    if (qty === null) return setQtyError(QTY_MSG);
    setQtyError(null);
    const pointName = points.find((p) => p.pointId === pointId)?.name ?? pointId;
    void run(
      async () => {
        await receiveStock(token, { pointId, sku, quantity: qty, requestId, reason: reason.trim() || undefined });
        onDone(`+${qty} ${unitLabel(sku, qty)} received at ${pointName}`);
        onOpenChange(false);
      },
      (err) => {
        const msg = err.code === 'DUPLICATE_REQUEST' ? DUPLICATE_MSG : err.code === 'VERSION_CONFLICT' ? VERSION_MSG : null;
        if (!msg) return false;
        onConflict(msg);
        onOpenChange(false);
        return true;
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>Receive donation</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="receive-point">Point</Label>
            <Select items={points.map((p) => ({ value: p.pointId, label: p.name }))} value={pointId} onValueChange={(v) => setPointId(String(v))} disabled={pending}>
              <SelectTrigger id="receive-point" autoFocus className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {points.map((p) => <SelectItem key={p.pointId} value={p.pointId}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="receive-sku">SKU</Label>
            <Select items={SKUS.map((s) => ({ value: s, label: skuLabel(s) }))} value={sku} onValueChange={(v) => setSku(String(v))} disabled={pending}>
              <SelectTrigger id="receive-sku" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SKUS.map((s) => <SelectItem key={s} value={s}>{skuLabel(s)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="receive-qty">Quantity</Label>
            <Input id="receive-qty" type="number" min={1} max={10000} step={1} value={quantity} disabled={pending}
              aria-invalid={qtyError ? true : undefined} onChange={(e) => setQuantity(e.target.value)} />
            <p aria-live="polite" className="min-h-4 text-xs text-destructive">{qtyError}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="receive-reason">Reason (optional)</Label>
            <Input id="receive-reason" maxLength={200} value={reason} disabled={pending} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Receive'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
