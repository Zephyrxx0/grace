import { Warehouse } from 'lucide-react';
import type { BoardResponse } from '@grace/contracts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { skuLabel } from '@/lib/format';

const NUM = 'text-right tabular-nums';
const COLUMNS = ['Available', 'Reserved', 'In transit', 'Delivered', 'Lost'];

export function StockTable({ points, changedIds }: { points: BoardResponse['points']; changedIds?: ReadonlySet<string> }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {points.map((p) => (
        <Card key={p.pointId}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Warehouse className="size-5 text-muted-foreground" aria-hidden="true" />{p.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>SKU</TableHead>
                    {COLUMNS.map((c) => (
                      <TableHead key={c} className={NUM}>{c}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {p.stock.map((s) => (
                    <TableRow key={s.sku} data-changed={changedIds?.has(`${p.pointId}:${s.sku}`) ? 'true' : undefined} className={changedIds?.has(`${p.pointId}:${s.sku}`) ? 'row-changed' : undefined}>
                      <TableCell className="font-medium">{skuLabel(s.sku)}</TableCell>
                      {[s.available, s.reserved, s.inTransit, s.delivered, s.lost].map((n, i) => (
                        <TableCell key={COLUMNS[i]} className={NUM}>{n}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
