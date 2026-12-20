'use client';

import { useCallback, useState } from 'react';
import { Plus } from 'lucide-react';
import type { NeedView } from '@grace/contracts';
import { ErrorBanner } from '@/components/common/error-banner';
import { LoadingRows } from '@/components/common/loading-rows';
import { NoticeBanner } from '@/components/common/notice-banner';
import { Section } from '@/components/common/section';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { getBoard } from '@/lib/api';
import { usePoll } from '@/lib/polling';
import type { Session } from '@/lib/session';
import { useRequiredSession } from '@/lib/use-session';
import { ActivityTable } from './activity-table';
import { EditNeedDialog } from './edit-need-dialog';
import { MetricStrip } from './metric-strip';
import { NeedTable } from './need-table';
import { ProposalPanel } from './proposal-panel';
import { ReceiveStockDialog } from './receive-stock-dialog';
import { StockTable } from './stock-table';
import { TaskTable } from './task-table';
import { useNotice } from '@/components/common/use-notice';
import { useActionContext } from './use-board-actions';
import { useBoardChanges } from './use-board-changes';

function BoardContent({ session }: { session: Session }) {
  const { token, persona } = session;
  const { changes, onBackgroundUpdate } = useBoardChanges();
  const board = usePoll(() => getBoard(token).then((r) => r.data), token, { onBackgroundUpdate });
  const { notice, setNotice } = useNotice();
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [editing, setEditing] = useState<{ need: NeedView; shelterName: string } | null>(null);
  const data = board.data;
  const refresh = board.refresh;
  const ctx = useActionContext(token, data, refresh, setNotice);

  const done = useCallback((message: string) => { setNotice({ kind: 'ok', message }); void refresh(); }, [refresh, setNotice]);
  const conflict = useCallback((message: string) => { setNotice({ kind: 'conflict', message }); void refresh(); }, [refresh, setNotice]);

  return (
    <>
      <AppHeader title={data?.campaign.name ?? 'Winter Blanket Run'} persona={persona} revision={data?.campaign.revision} updatedAt={board.lastUpdatedAt} />
      <PageContainer workspace="coordinator" title="Distribution overview" description={data?.campaign.name ?? "Winter Blanket Run"} ready={!!data} action={data && <Button onClick={() => setReceiveOpen(true)} disabled={ctx.busy !== null}><Plus data-icon="inline-start" />Receive donation</Button>}>
        {board.error && <ErrorBanner message={`Connection problem: ${board.error.message} Retrying…`} onRetry={() => void refresh()} />}
        {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
        {!data ? <LoadingRows rows={6} /> : (
          <>
            <Section id="summary" title="Supply & demand"><MetricStrip summary={data.summaryBySku} /></Section>
            <Section id="points" title="Collection points" description="Stock balances at each depot.">
              <StockTable points={data.points} changedIds={changes.stock} />
            </Section>
            <Section id="needs" title="Shelters & needs" description="Review requests, priorities and outstanding needs.">
              <NeedTable shelters={data.shelters} changedIds={changes.needs} onEdit={(need, shelterName) => setEditing({ need, shelterName })} />
            </Section>
            <Section id="proposal" title="Allocation proposal">
              <ProposalPanel draft={data.plans.latestDraft} approved={data.plans.latestApproved} campaign={data.campaign} points={data.points} shelters={data.shelters} ctx={ctx} />
            </Section>
            <Section id="tasks" title="Pickup bundles"><TaskTable tasks={data.tasks} ctx={ctx} changedIds={changes.tasks} /></Section>
            <Section id="activity" title="Recent activity" description="Latest 50 stock and delivery movements."><ActivityTable movements={data.activity} changedIds={changes.activity} /></Section>
            <ReceiveStockDialog open={receiveOpen} onOpenChange={setReceiveOpen} points={data.points} token={token} onDone={done} onConflict={conflict} />
            <EditNeedDialog need={editing?.need ?? null} shelterName={editing?.shelterName ?? ''} token={token} onClose={() => setEditing(null)} onDone={done} onConflict={conflict} />
          </>
        )}
      </PageContainer>
    </>
  );
}

export function BoardView() {
  const session = useRequiredSession('COORDINATOR');
  if (!session) return <PageContainer><LoadingRows rows={4} /></PageContainer>;
  return <BoardContent session={session} />;
}
