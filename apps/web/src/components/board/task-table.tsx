'use client';

import { Fragment, useMemo, useState } from 'react';
import type { TaskState, TaskView } from '@grace/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { StatusBadge, type Tone } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { TASK_STATE_LABEL, formatTime, skuLabel } from '@/lib/format';
import type { ActionContext } from './action-context';
import { CancelTaskDialog } from './cancel-task-dialog';
import { ResolveTaskDialog } from './resolve-task-dialog';
import { NoMatch } from './filter-bar';
import { TaskFilterBar } from './task-filter-bar';
import { DEFAULT_TASK_FILTERS, DEFAULT_TASK_SORT, filterTasks, sortTasks, type TaskFilters, type TaskSort } from './task-filters';
import { TaskDetails, detailsId } from './task-details';

const NUM = 'text-right tabular-nums';
const TONE: Record<TaskState, Tone> = {
  OPEN: 'info',
  CLAIMED: 'info',
  PICKED_UP: 'warn',
  PARTIALLY_RECEIVED: 'warn',
  DELIVERED: 'ok',
  CANCELLED: 'neutral',
};

const canCancel = (t: TaskView) => t.state === 'OPEN' || t.state === 'CLAIMED';
const canResolve = (t: TaskView) =>
  t.state === 'PARTIALLY_RECEIVED' && t.unresolvedQty > 0 && t.remainingExpected === false;
const custody = (t: TaskView) =>
  t.receivedQty > 0 || t.unresolvedQty > 0 ? `received ${t.receivedQty} / unresolved ${t.unresolvedQty}` : '—';

type Open = { kind: 'cancel' | 'resolve'; task: TaskView } | null;

export function TaskTable({ tasks, ctx, changedIds }: { tasks: TaskView[]; ctx: ActionContext; changedIds?: ReadonlySet<string> }) {
  const [open, setOpen] = useState<Open>(null);
  const [filters, setFilters] = useState<TaskFilters>(DEFAULT_TASK_FILTERS);
  const [sort, setSort] = useState<TaskSort>(DEFAULT_TASK_SORT);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const visible = useMemo(() => sortTasks(filterTasks(tasks, filters), sort, ctx.names), [tasks, filters, sort, ctx.names]);
  const change = (f: TaskFilters, s: TaskSort) => { setFilters(f); setSort(s); };
  const reset = () => change(DEFAULT_TASK_FILTERS, DEFAULT_TASK_SORT);
  if (tasks.length === 0) return <EmptyState title="No bundles yet" body="Approve a proposal to create pickup tasks." />;
  const disabled = ctx.busy !== null;
  const close = () => setOpen(null);
  return (
    <div className="grid min-w-0 gap-3">
      <TaskFilterBar tasks={tasks} filters={filters} sort={sort} names={ctx.names} shown={visible.length} onChange={change} />
      <p className="text-xs text-muted-foreground">Filtering and sorting only change this view. They never change bundles or stock.</p>
      {visible.length === 0 ? (
        <NoMatch message="No bundles match these filters." canReset onReset={reset} />
      ) : (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            {['Bundle', 'Route', 'SKU'].map((h) => <TableHead key={h}>{h}</TableHead>)}
            <TableHead className={NUM}>Qty</TableHead>
            {['State', 'Claimed by', 'Received/Unresolved', 'Updated'].map((h) => <TableHead key={h}>{h}</TableHead>)}
            <TableHead><span className="sr-only">Details</span></TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((t) => (
            <Fragment key={t.taskId}>
            <TableRow id={`task-${t.taskId}`} className={cn('scroll-mt-24', changedIds?.has(t.taskId) && 'row-changed')} data-changed={changedIds?.has(t.taskId) ? 'true' : undefined}>
              <TableCell title={t.taskId}>{`#${t.index}`}</TableCell>
              <TableCell className="font-medium">{`${ctx.names.point(t.pointId)} → ${ctx.names.shelter(t.shelterId)}`}</TableCell>
              <TableCell>{skuLabel(t.sku)}</TableCell>
              <TableCell className={NUM}>{t.quantity}</TableCell>
              <TableCell><StatusBadge label={TASK_STATE_LABEL[t.state]} tone={TONE[t.state]} /></TableCell>
              <TableCell>{t.claimedByName ?? '—'}</TableCell>
              <TableCell>{custody(t)}</TableCell>
              <TableCell className="tabular-nums">{formatTime(t.updatedAt)}</TableCell>
              <TableCell>
                <Button variant="ghost" size="sm" aria-label={`${expanded.has(t.taskId) ? 'Hide' : 'Show'} details for bundle #${t.index}`} aria-expanded={expanded.has(t.taskId)} aria-controls={detailsId(t.taskId)}
                  onClick={() => toggle(t.taskId)}>
                  {expanded.has(t.taskId) ? 'Hide' : 'Show'}
                </Button>
              </TableCell>
              <TableCell>
                <span className="flex gap-2">
                  {canCancel(t) && (
                    <Button variant="outline" size="sm" disabled={disabled} aria-label={`Cancel bundle #${t.index}`}
                      onClick={() => setOpen({ kind: 'cancel', task: t })}>Cancel</Button>
                  )}
                  {canResolve(t) && (
                    <Button variant="outline" size="sm" disabled={disabled} aria-label={`Resolve bundle #${t.index}`}
                      onClick={() => setOpen({ kind: 'resolve', task: t })}>Resolve</Button>
                  )}
                </span>
              </TableCell>
            </TableRow>
            {expanded.has(t.taskId) && <TaskDetails task={t} colSpan={10} />}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
      )}
      {open?.kind === 'cancel' && <CancelTaskDialog task={open.task} ctx={ctx} onClose={close} />}
      {open?.kind === 'resolve' && <ResolveTaskDialog task={open.task} ctx={ctx} onClose={close} />}
    </div>
  );
}
