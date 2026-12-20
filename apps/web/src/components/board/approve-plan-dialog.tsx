'use client';

import type { BoardResponse, PlanView } from '@grace/contracts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { approvePlan, type ApiError } from '@/lib/api';
import { currentRevisionOf, isApiError } from '@/lib/errors';
import type { ActionContext } from './action-context';
import { summarizeApproval } from './approval-summary';
import { ApprovalConsequences } from './approval-consequences';
import { BundleList } from './plan-bundles';
import { useReturnFocus } from '@/lib/use-return-focus';
import { useSubmit } from '@/lib/use-submit';

export type ApprovePlanDialogProps = {
  draft: PlanView;
  revision: number;
  points: BoardResponse['points'];
  shelters: BoardResponse['shelters'];
  ctx: ActionContext;
  onClose: () => void;
  onRegenerate: () => void;
};

/** Parent renders this only while open, so every opening starts clean. */
export function ApprovePlanDialog({ draft, revision, points, shelters, ctx, onClose, onRegenerate }: ApprovePlanDialogProps) {
  useReturnFocus();
  const { pending, error, run } = useSubmit();
  const n = draft.bundles.length;
  const summary = summarizeApproval(draft.bundles, points, shelters);

  // Closes, re-reads the board, then reports the conflict. Returns true = handled.
  const conflict = async (err: ApiError) => {
    const stale = err.code === 'STALE_PLAN';
    const known = stale || ['INVALID_TRANSITION', 'INSUFFICIENT_STOCK', 'EMPTY_PLAN'].includes(err.code);
    if (!known) return false;
    onClose();
    await ctx.refresh();
    if (stale) {
      const message = `Planning inputs changed (now revision ${currentRevisionOf(err)}). The old proposal was not committed. Generate a new proposal.`;
      ctx.notify({ kind: 'conflict', message, action: { label: 'Regenerate', run: onRegenerate } });
    } else {
      ctx.notify({ kind: 'conflict', message: err.code === 'EMPTY_PLAN' ? 'Plan has no bundles to approve.' : err.message });
    }
    return true;
  };

  const confirm = () =>
    void run(async () => {
      ctx.onBusy('approve');
      try {
        const res = await approvePlan(ctx.token, draft.planId, { expectedRevision: revision });
        onClose();
        await ctx.refresh();
        ctx.notify({ kind: 'ok', message: `Plan approved — ${res.data.summary.tasksCreated} tasks created` });
      } catch (err) {
        if (!(isApiError(err) && (await conflict(err)))) throw err;
      } finally {
        ctx.onBusy(null);
      }
    });

  return (
    <Dialog open onOpenChange={(next) => !pending && !next && onClose()}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader><DialogTitle>Approve proposal</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">planning version {revision}</p>
        <BundleList bundles={draft.bundles} names={ctx.names} />
        <ApprovalConsequences summary={summary} names={ctx.names} />
        <p className="text-sm">Approving reserves stock and creates {n} pickup tasks. This is atomic: if anything changed, nothing is written.</p>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={confirm}>{pending ? 'Approving…' : 'Approve & create tasks'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
