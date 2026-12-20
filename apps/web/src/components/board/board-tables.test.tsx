import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MovementView, NeedView, SkuSummary } from '@grace/contracts';
import { ActivityTable } from './activity-table';
import { MetricStrip } from './metric-strip';
import { NeedTable } from './need-table';
import { StockTable } from './stock-table';

const sku = (o: Partial<SkuSummary>): SkuSummary => ({
  sku: 'blanket', available: 10, reserved: 2, inTransit: 3, delivered: 4, lost: 0,
  requested: 50, committed: 5, actionable: 41, urgentActionable: 0, minCoveragePermille: 400, ...o,
});
const need: NeedView = {
  needId: 'n1', shelterId: 'shelter-a', sku: 'blanket', requested: 30, delivered: 5, committed: 10,
  actionable: 15, urgent: true, overCommitted: true, version: 1, updatedAt: '2025-01-01T10:20:30Z',
};
const move: MovementView = {
  movementId: 'm1', type: 'RECEIVE_STOCK', pointId: 'p1', pointName: 'North Depot', sku: 'jacket',
  quantity: 40, bucketDeltas: { available: 40, reserved: -40, inTransit: 0, delivered: 0, lost: 0 },
  actorId: 'u1', actorRole: 'ADMIN' as MovementView['actorRole'], actorName: 'Ada', occurredAt: '2025-01-01T10:20:30Z',
};

describe('MetricStrip', () => {
  it('shows values and keeps SKUs separate', () => {
    render(<MetricStrip summary={[sku({}), sku({ sku: 'jacket', available: 7, actionable: 9, minCoveragePermille: null })]} />);
    const blankets = within(screen.getByTestId('metric-blanket'));
    expect(blankets.getByText('Blankets')).toBeInTheDocument();
    expect(blankets.getByText('Available').nextSibling).toHaveTextContent('10');
    expect(blankets.getByText('Unmet').nextSibling).toHaveTextContent('41');
    expect(blankets.getByText('Coverage').nextSibling).toHaveTextContent('40%');
    const jackets = within(screen.getByTestId('metric-jacket'));
    expect(jackets.getByText('Jackets')).toBeInTheDocument();
    expect(jackets.getByText('Coverage').nextSibling).toHaveTextContent('—');
  });
});

describe('StockTable', () => {
  it('renders point names and numbers', () => {
    const stock = { sku: 'blanket', available: 123, reserved: 4, inTransit: 5, delivered: 6, lost: 7, receivedTotal: 0, version: 1 };
    render(<StockTable points={[{ pointId: 'p1', name: 'North Depot', order: 1, stock: [stock] }]} />);
    expect(screen.getByText('North Depot')).toBeInTheDocument();
    expect(screen.getByText('123')).toBeInTheDocument();
    expect(screen.getByText('Blankets')).toBeInTheDocument();
  });
});

describe('NeedTable', () => {
  it('shows flags and calls onEdit', async () => {
    const onEdit = vi.fn();
    render(<NeedTable shelters={[{ shelterId: 'shelter-a', name: 'Oak Shelter', order: 1, needs: [need] }]} onEdit={onEdit} />);
    expect(screen.getByText('Urgent')).toBeInTheDocument();
    expect(screen.getByText('Over-committed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Oak Shelter blanket need' }));
    expect(onEdit).toHaveBeenCalledWith(need, 'Oak Shelter');
  });
});

describe('ActivityTable', () => {
  it('shows empty state', () => {
    render(<ActivityTable movements={[]} />);
    expect(screen.getByText('No activity yet')).toBeInTheDocument();
  });

  it('shows a row with deltas', () => {
    render(<ActivityTable movements={[move]} />);
    expect(screen.getByText('Received stock')).toBeInTheDocument();
    expect(screen.getByText(/available \+40 · reserved −40/)).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
  });
});

describe('changedIds', () => {
  const stockRow = (sku: string) => ({ sku, available: 1, reserved: 0, inTransit: 0, delivered: 0, lost: 0, receivedTotal: 0, version: 1 });
  const expectMarked = (changed: HTMLElement, other: HTMLElement) => {
    expect(changed).toHaveAttribute('data-changed', 'true');
    expect(changed).toHaveClass('row-changed');
    expect(other).not.toHaveAttribute('data-changed');
    expect(other).not.toHaveClass('row-changed');
  };

  it('marks changed stock rows by pointId:sku', () => {
    const points = [{ pointId: 'p1', name: 'North Depot', order: 1, stock: [stockRow('blanket'), stockRow('jacket')] }];
    render(<StockTable points={points} changedIds={new Set(['p1:jacket'])} />);
    expectMarked(screen.getByText('Jackets').closest('tr')!, screen.getByText('Blankets').closest('tr')!);
  });

  it('marks changed need rows by needId', () => {
    const shelters = [{ shelterId: 'shelter-a', name: 'Oak Shelter', order: 1, needs: [need, { ...need, needId: 'n2', sku: 'jacket' }] }];
    render(<NeedTable shelters={shelters} onEdit={vi.fn()} changedIds={new Set(['n2'])} />);
    expectMarked(screen.getByText('Jackets').closest('tr')!, screen.getByText('Blankets').closest('tr')!);
  });

  it('marks changed activity rows by movementId', () => {
    render(<ActivityTable movements={[move, { ...move, movementId: 'm2', actorName: 'Bob' }]} changedIds={new Set(['m2'])} />);
    expectMarked(screen.getByText('Bob').closest('tr')!, screen.getByText('Ada').closest('tr')!);
  });

  it('marks nothing when changedIds is omitted', () => {
    render(<ActivityTable movements={[move]} />);
    expect(screen.getByText('Ada').closest('tr')).not.toHaveAttribute('data-changed');
  });
});
