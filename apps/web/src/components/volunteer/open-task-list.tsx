'use client';

import { useState } from 'react';
import type { VolunteerTaskView } from '@grace/contracts';
import { EmptyState } from '@/components/common/empty-state';
import type { PageActions } from '@/components/common/page-actions';
import { OpenTaskCard } from './open-task-card';

/** One claim at a time: any pending claim locks every card's button. */
export function OpenTaskList({ tasks, actions }: { tasks: VolunteerTaskView[]; actions: PageActions }) {
  const [claimingId, setClaimingId] = useState<string | null>(null);
  if (tasks.length === 0) {
    return <EmptyState title="No open bundles right now" body="New bundles appear when the coordinator approves a plan." />;
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {tasks.map((t) => (
        <OpenTaskCard key={t.taskId} task={t} actions={actions} claimLocked={claimingId !== null} onClaiming={setClaimingId} />
      ))}
    </ul>
  );
}
