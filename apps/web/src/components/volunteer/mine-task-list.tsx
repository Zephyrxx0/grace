import type { VolunteerTaskView } from '@grace/contracts';
import { EmptyState } from '@/components/common/empty-state';
import type { PageActions } from '@/components/common/page-actions';
import { MineTaskCard } from './mine-task-card';

export function MineTaskList({ tasks, actions }: { tasks: VolunteerTaskView[]; actions: PageActions }) {
  if (tasks.length === 0) return <EmptyState title="You have not claimed any bundles yet" />;
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {tasks.map((t) => <MineTaskCard key={t.taskId} task={t} actions={actions} />)}
    </ul>
  );
}
