import { Fragment, useMemo, useState } from 'react';
import type { MovementView } from '@grace/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ActivityFilterBar } from './activity-filter-bar';
import { DEFAULT_ACTIVITY_FILTERS, DEFAULT_ACTIVITY_SORT, filterMovements, sortMovements, type ActivityFilters, type ActivitySort } from './activity-filters';
import { NoMatch } from './filter-bar';
import { MovementDetails, movementDetailsId } from './movement-details';
import { MOVEMENT_LABEL, formatDeltas, formatTime, skuLabel } from '@/lib/format';

function details(m: MovementView): string {
  const where = [m.pointName, m.shelterName].filter(Boolean).join(' → ');
  return [`${skuLabel(m.sku)} × ${m.quantity}`, where, formatDeltas(m.bucketDeltas)].filter(Boolean).join(' · ');
}

export function ActivityTable({ movements, changedIds }: { movements: MovementView[]; changedIds?: ReadonlySet<string> }) {
  const [filters, setFilters] = useState<ActivityFilters>(DEFAULT_ACTIVITY_FILTERS);
  const [sort, setSort] = useState<ActivitySort>(DEFAULT_ACTIVITY_SORT);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const visible = useMemo(() => sortMovements(filterMovements(movements, filters), sort), [movements, filters, sort]);
  const change = (f: ActivityFilters, s: ActivitySort) => { setFilters(f); setSort(s); };
  const reset = () => change(DEFAULT_ACTIVITY_FILTERS, DEFAULT_ACTIVITY_SORT);
  if (movements.length === 0) return <EmptyState title="No activity yet" />;
  return (
    <div className="grid min-w-0 gap-3">
      <ActivityFilterBar movements={movements} filters={filters} sort={sort} shown={visible.length} onChange={change} />
      <p className="text-xs text-muted-foreground">
        {`Filters apply to the latest ${movements.length} loaded movements only. Filtering and sorting never change data.`}
      </p>
      {visible.length === 0 ? (
        <NoMatch message="No loaded activity matches these filters." canReset onReset={reset} />
      ) : (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Time</TableHead>
            <TableHead>Event</TableHead>
            <TableHead>Details</TableHead>
            <TableHead>By</TableHead>
            <TableHead><span className="sr-only">Details</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((m) => (
            <Fragment key={m.movementId}>
            <TableRow data-changed={changedIds?.has(m.movementId) ? 'true' : undefined} className={changedIds?.has(m.movementId) ? 'row-changed' : undefined}>
              <TableCell className="tabular-nums">{formatTime(m.occurredAt)}</TableCell>
              <TableCell className="font-medium">{MOVEMENT_LABEL[m.type]}</TableCell>
              <TableCell>{details(m)}</TableCell>
              <TableCell>{m.actorName}</TableCell>
              <TableCell>
                <Button variant="ghost" size="sm" aria-label={`${expanded.has(m.movementId) ? 'Hide' : 'Show'} details for ${MOVEMENT_LABEL[m.type]} at ${formatTime(m.occurredAt)}`} aria-expanded={expanded.has(m.movementId)} aria-controls={movementDetailsId(m.movementId)}
                  onClick={() => toggle(m.movementId)}>
                  {expanded.has(m.movementId) ? 'Hide' : 'Show'}
                </Button>
              </TableCell>
            </TableRow>
            {expanded.has(m.movementId) && <MovementDetails movement={m} colSpan={5} />}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
      )}
    </div>
  );
}
