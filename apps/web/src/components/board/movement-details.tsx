import type { MovementView } from '@grace/contracts';
import { TableCell, TableRow } from '@/components/ui/table';
import { ROLE_LABEL, formatDateTime, formatDeltas } from '@/lib/format';

export const movementDetailsId = (movementId: string) => `movement-details-${movementId}`;
export const isOpeningRecord = (m: MovementView) => m.type === 'RECEIVE_STOCK' && m.movementId.startsWith('opening-stock-');

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

function Links({ m }: { m: MovementView }) {
  if (isOpeningRecord(m) || (!m.taskId && !m.planId)) return null;
  return (
    <Row label="Related">
      <span className="flex gap-3">
        {m.taskId && <a className="underline" href={`#task-${m.taskId}`}>{`Task ${m.taskId}`}</a>}
        {m.planId && <a className="underline" href="#proposal">{`Plan ${m.planId}`}</a>}
      </span>
    </Row>
  );
}

export function MovementDetails({ movement: m, colSpan }: { movement: MovementView; colSpan: number }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} id={movementDetailsId(m.movementId)} className="bg-muted/30 whitespace-normal">
        {isOpeningRecord(m) && (
          <p className="mb-2 text-xs text-muted-foreground">Opening record — describes the starting stock; not a command.</p>
        )}
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          <Row label="Time">{formatDateTime(m.occurredAt)}</Row>
          <Row label="Actor">{`${m.actorName} (${ROLE_LABEL[m.actorRole]})`}</Row>
          <Row label="Stock change">{formatDeltas(m.bucketDeltas) || 'No stock change'}</Row>
          {m.note && <Row label="Note">{m.note}</Row>}
          {m.requestId && <Row label="Request ID">{m.requestId}</Row>}
          <Links m={m} />
        </dl>
      </TableCell>
    </TableRow>
  );
}
