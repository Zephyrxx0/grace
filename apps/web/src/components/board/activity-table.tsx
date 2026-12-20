import { Fragment, useState } from 'react';
import type { MovementView } from '@grace/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MovementDetails, movementDetailsId } from './movement-details';
import { MOVEMENT_LABEL, formatDeltas, formatTime, skuLabel } from '@/lib/format';

function details(m: MovementView): string {
  const where = [m.pointName, m.shelterName].filter(Boolean).join(' → ');
  return [`${skuLabel(m.sku)} × ${m.quantity}`, where, formatDeltas(m.bucketDeltas)].filter(Boolean).join(' · ');
}

export function ActivityTable({ movements, changedIds }: { movements: MovementView[]; changedIds?: ReadonlySet<string> }) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  if (movements.length === 0) return <EmptyState title="No activity yet" />;
  return (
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
          {movements.map((m) => (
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
  );
}
