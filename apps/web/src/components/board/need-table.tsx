import type { BoardResponse, NeedView } from '@grace/contracts';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatTime, skuLabel } from '@/lib/format';

const NUM = 'text-right tabular-nums';

function Flags({ need }: { need: NeedView }) {
  if (!need.urgent && !need.overCommitted) return <>—</>;
  return (
    <span className="flex flex-wrap gap-1">
      {need.urgent && <StatusBadge label="Urgent" tone="warn" />}
      {need.overCommitted && <StatusBadge label="Over-committed" tone="danger" />}
    </span>
  );
}

type Props = {
  shelters: BoardResponse['shelters'];
  onEdit: (need: NeedView, shelterName: string) => void;
  changedIds?: ReadonlySet<string>;
};

export function NeedTable({ shelters, onEdit, changedIds }: Props) {
  const rows = shelters.flatMap((s) => s.needs.map((need) => ({ need, shelterName: s.name })));
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Shelter</TableHead>
            <TableHead>SKU</TableHead>
            {['Requested', 'Delivered', 'Committed', 'Actionable'].map((h) => (
              <TableHead key={h} className={NUM}>{h}</TableHead>
            ))}
            <TableHead>Flags</TableHead>
            <TableHead>Updated</TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ need, shelterName }) => (
            <TableRow key={need.needId} data-changed={changedIds?.has(need.needId) ? 'true' : undefined} className={changedIds?.has(need.needId) ? 'row-changed' : undefined}>
              <TableCell className="font-medium">{shelterName}</TableCell>
              <TableCell>{skuLabel(need.sku)}</TableCell>
              <TableCell className={NUM}>{need.requested}</TableCell>
              <TableCell className={NUM}>{need.delivered}</TableCell>
              <TableCell className={NUM}>{need.committed}</TableCell>
              <TableCell className={NUM}>{need.actionable}</TableCell>
              <TableCell><Flags need={need} /></TableCell>
              <TableCell className="tabular-nums">{formatTime(need.updatedAt)}</TableCell>
              <TableCell>
                <Button variant="outline" size="sm" aria-label={`Edit ${shelterName} ${need.sku} need`} onClick={() => onEdit(need, shelterName)}>
                  Edit
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
