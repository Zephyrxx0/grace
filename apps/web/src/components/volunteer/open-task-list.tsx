'use client';

import { useState } from 'react';
import type { VolunteerTaskView } from '@grace/contracts';
import { EmptyState } from '@/components/common/empty-state';
import type { PageActions } from '@/components/common/page-actions';
import { groupTasksByPoint } from './group-tasks';
import { OpenTaskCard } from './open-task-card';
import { TaskGroupSummary } from './task-group-summary';

/** One claim at a time: any pending claim locks every card's button. */
export function OpenTaskList({ tasks, actions }: { tasks: VolunteerTaskView[]; actions: PageActions }) {
  const [claimingId, setClaimingId] = useState<string | null>(null);
  if (tasks.length === 0) {
    return <EmptyState title="No open bundles right now" body="New bundles appear when the coordinator approves a plan." />;
  }
  return (
    <div className="grid gap-6">
      {groupTasksByPoint(tasks).map((g) => (
        <section key={g.pointId} aria-labelledby={`point-${g.pointId}`} className="grid gap-3">
          <div className="grid gap-1">
            <h3 id={`point-${g.pointId}`} className="font-semibold tracking-tight">{g.pointName}</h3>
            <TaskGroupSummary group={g} />
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {g.tasks.map((t) => (
              <OpenTaskCard key={t.taskId} task={t} actions={actions} claimLocked={claimingId !== null} onClaiming={setClaimingId} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
