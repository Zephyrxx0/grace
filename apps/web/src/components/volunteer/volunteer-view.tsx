'use client';

import { useMemo } from 'react';
import { ErrorBanner } from '@/components/common/error-banner';
import { LoadingRows } from '@/components/common/loading-rows';
import { NoticeBanner } from '@/components/common/notice-banner';
import type { PageActions } from '@/components/common/page-actions';
import { Section } from '@/components/common/section';
import { useNotice } from '@/components/common/use-notice';
import { AppHeader } from '@/components/layout/app-header';
import { PageContainer } from '@/components/layout/page-container';
import { getVolunteerTasks } from '@/lib/api';
import { usePoll } from '@/lib/polling';
import type { Session } from '@/lib/session';
import { useRequiredSession } from '@/lib/use-session';
import { MineTaskList } from './mine-task-list';
import { OpenTaskList } from './open-task-list';

function VolunteerContent({ session }: { session: Session }) {
  const { token, persona } = session;
  const poll = usePoll(() => getVolunteerTasks(token).then((r) => r.data), token);
  const { notice, setNotice } = useNotice();
  const { refresh } = poll;
  const actions: PageActions = useMemo(() => ({ token, refresh, notify: setNotice }), [token, refresh, setNotice]);
  const data = poll.data;

  return (
    <>
      <AppHeader title="Volunteer tasks" persona={persona} updatedAt={poll.lastUpdatedAt} />
      <PageContainer workspace="volunteer" title="Volunteer deliveries" description="Claim available bundles and manage your pickups." ready={!!data}>
        {poll.error && <ErrorBanner message={`Connection problem: ${poll.error.message} Retrying…`} onRetry={() => void refresh()} />}
        {notice && <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />}
        {!data ? <LoadingRows rows={4} /> : (
          <>
            <Section id="open" title={`Available bundles (${data.open.length})`}><OpenTaskList tasks={data.open} actions={actions} /></Section>
            <Section id="mine" title={`My tasks (${data.mine.length})`}><MineTaskList tasks={data.mine} actions={actions} /></Section>
          </>
        )}
      </PageContainer>
    </>
  );
}

export function VolunteerView() {
  const session = useRequiredSession('VOLUNTEER');
  if (!session) return <PageContainer><LoadingRows rows={4} /></PageContainer>;
  return <VolunteerContent session={session} />;
}
