'use client';

import { useMemo } from 'react';
import type { ShelterResponse } from '@grace/contracts';
import { ErrorBanner } from '@/components/common/error-banner';
import { LoadingRows } from '@/components/common/loading-rows';
import { NoticeBanner } from '@/components/common/notice-banner';
import type { PageActions } from '@/components/common/page-actions';
import { Section } from '@/components/common/section';
import { useNotice } from '@/components/common/use-notice';
import { EmptyState } from '@/components/common/empty-state';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { Card, CardContent } from '@/components/ui/card';
import { getShelter } from '@/lib/api';
import { toast } from 'sonner';
import { diffShelter } from '@/components/common/poll-change';
import { usePoll } from '@/lib/polling';
import type { Session } from '@/lib/session';
import { useRequiredSession } from '@/lib/use-session';
import { ExplanationBlock } from './explanation-block';
import { NeedCard } from './need-card';
import { ShelterTaskCard } from './shelter-task-card';

/** Passive toast when a background poll sees a new planning version (shelter reads carry one). */
function notifyShelterChange(previous: ShelterResponse, next: ShelterResponse) {
  const { revisionChanged, revision } = diffShelter(previous, next);
  if (revisionChanged) toast(`Your shelter view was updated (planning version ${revision}).`, { id: 'shelter-revision' });
}

function ShelterContent({ session }: { session: Session }) {
  const { token, persona } = session;
  const poll = usePoll(() => getShelter(token).then((r) => r.data), token, { onBackgroundUpdate: notifyShelterChange });
  const { notice, setNotice } = useNotice();
  const { refresh } = poll;
  const actions: PageActions = useMemo(() => ({ token, refresh, notify: setNotice }), [token, refresh, setNotice]);
  const data = poll.data;

  return (
    <>
      <AppHeader title={data?.shelter.name ?? 'Shelter'} persona={persona} revision={data?.revision} updatedAt={poll.lastUpdatedAt} />
      <PageContainer workspace="shelter" title={data?.shelter.name ?? "Shelter"} description="Manage your supply requests and confirm incoming deliveries." ready={!!data}>
        {poll.error && <ErrorBanner message={`Connection problem: ${poll.error.message} Retrying…`} onRetry={() => void refresh()} />}
        {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
        {!data ? <LoadingRows rows={5} /> : (
          <>
            <Section id="needs" title="Your needs">
              {data.needs.length === 0 && <EmptyState title="No needs recorded yet" />}
              <div className="grid gap-4 md:grid-cols-2">{data.needs.map((need) => <NeedCard key={`${need.needId}:${need.version}`} need={need} actions={actions} />)}</div>
            </Section>
            <Section id="incoming" title="Incoming and recent bundles">
              {data.tasks.length === 0 && <EmptyState title="No bundles yet" body="Bundles appear here after the coordinator approves a plan." />}
              {data.tasks.map((task) => <ShelterTaskCard key={task.taskId} task={task} actions={actions} need={data.needs.find((n) => n.needId === `${task.shelterId}__${task.sku}`)} />)}
            </Section>
            <Section id="why" title="Why this amount">
              <Card><CardContent><ExplanationBlock explanation={data.explanation} needs={data.needs} revision={data.revision} /></CardContent></Card>
            </Section>
          </>
        )}
      </PageContainer>
    </>
  );
}

export function ShelterView() {
  const session = useRequiredSession('SHELTER');
  if (!session) return <PageContainer><LoadingRows rows={4} /></PageContainer>;
  return <ShelterContent session={session} />;
}
