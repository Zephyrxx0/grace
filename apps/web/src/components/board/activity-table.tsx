import type { MovementView } from '@grace/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MOVEMENT_LABEL, formatDeltas, formatTime, skuLabel } from '@/lib/format';

function details(m: MovementView): string {
  const where = [m.pointName, m.shelterName].filter(Boolean).join(' → ');
  return [`${skuLabel(m.sku)} × ${m.quantity}`, where, formatDeltas(m.bucketDeltas)].filter(Boolean).join(' · ');
}

export function ActivityTable({ movements, changedIds }: { movements: MovementView[]; changedIds?: ReadonlySet<string> }) {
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
          </TableRow>
        </TableHeader>
        <TableBody>
          {movements.map((m) => (
            <TableRow key={m.movementId} data-changed={changedIds?.has(m.movementId) ? 'true' : undefined} className={changedIds?.has(m.movementId) ? 'row-changed' : undefined}>
              <TableCell className="tabular-nums">{formatTime(m.occurredAt)}</TableCell>
              <TableCell className="font-medium">{MOVEMENT_LABEL[m.type]}</TableCell>
              <TableCell>{details(m)}</TableCell>
              <TableCell>{m.actorName}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
