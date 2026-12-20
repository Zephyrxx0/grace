'use client';

import { useMemo } from 'react';
import { ErrorBanner } from '@/components/common/error-banner';
import { LoadingRows } from '@/components/common/loading-rows';
import { NoticeBanner } from '@/components/common/notice-banner';
import type { PageActions } from '@/components/common/page-actions';
import { Section } from '@/components/common/section';
import { useNotice } from '@/components/common/use-notice';
import { EmptyState } from '@/components/common/empty-state';
import { AppHeader } from '@/components/layout/app-header';
import { getShelter } from '@/lib/api';
import { usePoll } from '@/lib/polling';
import type { Session } from '@/lib/session';
import { useRequiredSession } from '@/lib/use-session';
import { ExplanationBlock } from './explanation-block';
import { NeedCard } from './need-card';
import { ShelterTaskCard } from './shelter-task-card';

function ShelterContent({ session }: { session: Session }) {
  const { token, persona } = session;
  const poll = usePoll(() => getShelter(token).then((r) => r.data), token);
  const { notice, setNotice } = useNotice();
  const { refresh } = poll;
  const actions: PageActions = useMemo(() => ({ token, refresh, notify: setNotice }), [token, refresh, setNotice]);
  const data = poll.data;

  return (
    <>
      <AppHeader title={data?.shelter.name ?? 'Shelter'} persona={persona} revision={data?.revision} updatedAt={poll.lastUpdatedAt} />
      <main className="mx-auto w-full max-w-xl space-y-6 px-4 py-6">
        {poll.error && <ErrorBanner message={`Connection problem: ${poll.error.message} Retrying…`} onRetry={() => void refresh()} />}
        {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
        {!data ? <LoadingRows rows={5} /> : (
          <>
            <Section id="needs" title="Your needs">
              {data.needs.length === 0 && <EmptyState title="No needs recorded yet" />}
              {data.needs.map((need) => <NeedCard key={`${need.needId}:${need.version}`} need={need} actions={actions} />)}
            </Section>
            <Section id="incoming" title="Incoming and recent bundles">
              {data.tasks.length === 0 && <EmptyState title="No bundles yet" body="Bundles appear here after the coordinator approves a plan." />}
              {data.tasks.map((task) => <ShelterTaskCard key={task.taskId} task={task} actions={actions} />)}
            </Section>
            <Section id="why" title="Why this amount">
              <ExplanationBlock explanation={data.explanation} needs={data.needs} revision={data.revision} />
            </Section>
          </>
        )}
      </main>
    </>
  );
}

export function ShelterView() {
  const session = useRequiredSession('SHELTER');
  if (!session) return <main className="mx-auto max-w-xl px-4 py-6"><LoadingRows rows={4} /></main>;
  return <ShelterContent session={session} />;
}
