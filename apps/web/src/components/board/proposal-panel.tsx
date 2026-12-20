'use client';

import { useState } from 'react';
import { ClipboardCheck, RefreshCw, LoaderCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { BoardResponse, PlanView } from '@grace/contracts';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { generatePlan } from '@/lib/api';
import { isApiError, messageOf } from '@/lib/errors';
import { formatTime } from '@/lib/format';
import type { ActionContext } from './action-context';
import { ApprovePlanDialog } from './approve-plan-dialog';
import { PlanDetails } from './plan-details';

type Props = {
  draft: PlanView | null; approved: PlanView | null; campaign: BoardResponse['campaign'];
  points: BoardResponse['points']; shelters: BoardResponse['shelters']; ctx: ActionContext;
};

function makeGenerate(campaign: Props['campaign'], ctx: ActionContext) {
  return async () => {
    ctx.onBusy('generate');
    try {
      await generatePlan(ctx.token, {});
      await ctx.refresh();
      ctx.notify({ kind: 'ok', message: `Draft generated from revision ${campaign.revision}.` });
    } catch (err) {
      ctx.notify({ kind: 'conflict', message: isApiError(err) ? err.message : messageOf(err) });
    } finally {
      ctx.onBusy(null);
    }
  };
}

export function ProposalPanel({ draft, approved, campaign, points, shelters, ctx }: Props) {
  const [approveOpen, setApproveOpen] = useState(false);
  const generate = makeGenerate(campaign, ctx);
  const stale = !!draft && (draft.effectiveStatus === 'STALE' || draft.inputRevision !== campaign.revision);
  const empty = !!draft && draft.bundles.length === 0;
  const hint = stale ? 'Stale — regenerate first' : empty ? 'No bundles to approve — all actionable needs are covered or no stock is available.' : null;

  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={ctx.busy !== null} onClick={() => void generate()}>
            {ctx.busy === 'generate' ? <LoaderCircle data-icon="inline-start" className="animate-spin" /> : <RefreshCw data-icon="inline-start" />}
            {ctx.busy === 'generate' ? 'Generating…' : draft ? 'Regenerate' : 'Generate proposal'}
          </Button>
          {draft && <Button type="button" variant="outline" disabled={stale || empty || ctx.busy !== null} onClick={() => setApproveOpen(true)}><ClipboardCheck data-icon="inline-start" />Approve plan</Button>}
          {draft && hint && <span className="text-sm text-muted-foreground">{hint}</span>}
        </div>
        {!draft && <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-4"><ClipboardCheck className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" /><p className="text-sm text-muted-foreground">Generate a proposal from current stock and needs.</p></div>}
        {draft && <DraftCard draft={draft} stale={stale} revision={campaign.revision} ctx={ctx} />}
        {approved && approved.approvedAt && (
          <p className="text-xs text-muted-foreground">Last approved plan: {approved.bundles.length} bundles · approved {formatTime(approved.approvedAt)}</p>
        )}
        {approveOpen && draft && (
          <ApprovePlanDialog draft={draft} revision={campaign.revision} points={points} shelters={shelters} ctx={ctx} onClose={() => setApproveOpen(false)} onRegenerate={() => void generate()} />
        )}
      </CardContent>
    </Card>
  );
}

function DraftCard({ draft, stale, revision, ctx }: { draft: PlanView; stale: boolean; revision: number; ctx: ActionContext }) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge label={stale ? 'STALE — regenerate' : 'DRAFT'} tone={stale ? 'warn' : 'info'} />
        <span>Input revision {draft.inputRevision} · current revision {revision} · {formatTime(draft.createdAt)}</span>
      </div>
      {stale && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
          Planning inputs changed (revision {draft.inputRevision} → {revision}). Generate a new proposal before approving.
        </p>
      )}
      <PlanDetails plan={draft} names={ctx.names} />
    </div>
  );
}
