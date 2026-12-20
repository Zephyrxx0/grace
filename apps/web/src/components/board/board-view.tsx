'use client';

import { useEffect, useState } from 'react';
import type { NeedView } from '@grace/contracts';
import { ErrorBanner } from '@/components/common/error-banner';
import { LoadingRows } from '@/components/common/loading-rows';
import { NoticeBanner, type Notice } from '@/components/common/notice-banner';
import { Section } from '@/components/common/section';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { getBoard } from '@/lib/api';
import { usePoll } from '@/lib/polling';
import { useRequiredSession } from '@/lib/use-session';
import type { Session } from '@/lib/session';
import { ActivityTable } from './activity-table';
import { EditNeedDialog } from './edit-need-dialog';
import { MetricStrip } from './metric-strip';
import { NeedTable } from './need-table';
import { ReceiveStockDialog } from './receive-stock-dialog';
import { StockTable } from './stock-table';

const OK_NOTICE_MS = 6000;

function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (notice?.kind !== 'ok') return;
    const t = window.setTimeout(() => setNotice(null), OK_NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [notice]);
  return { notice, setNotice };
}

function BoardContent({ session }: { session: Session }) {
  const { token, persona } = session;
  const board = usePoll(() => getBoard(token).then((r) => r.data), token);
  const { notice, setNotice } = useNotice();
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [editing, setEditing] = useState<{ need: NeedView; shelterName: string } | null>(null);
  const data = board.data;

  const done = (message: string) => { setNotice({ kind: 'ok', message }); void board.refresh(); };
  const conflict = (message: string) => { setNotice({ kind: 'conflict', message }); void board.refresh(); };

  return (
    <>
      <AppHeader title={`Grace · ${data?.campaign.name ?? 'Winter Blanket Run'}`} persona={persona} revision={data?.campaign.revision} updatedAt={board.lastUpdatedAt} />
      <PageContainer>
        {board.error && <ErrorBanner message={`Connection problem: ${board.error.message} Retrying…`} onRetry={() => void board.refresh()} />}
        {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
        {!data ? <LoadingRows rows={6} /> : (
          <>
            <Section id="summary" title="Summary"><MetricStrip summary={data.summaryBySku} /></Section>
            <Section id="points" title="Collection points" action={<Button onClick={() => setReceiveOpen(true)}>Receive donation</Button>}>
              <StockTable points={data.points} />
            </Section>
            <Section id="needs" title="Shelters & needs">
              <NeedTable shelters={data.shelters} onEdit={(need, shelterName) => setEditing({ need, shelterName })} />
            </Section>
            <Section id="proposal" title="Proposal"><p className="text-sm text-muted-foreground">The proposal panel arrives in the next part.</p></Section>
            <Section id="tasks" title="Tasks"><p className="text-sm text-muted-foreground">The task list arrives in the next part.</p></Section>
            <Section id="activity" title="Activity (latest 50)"><ActivityTable movements={data.activity} /></Section>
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
