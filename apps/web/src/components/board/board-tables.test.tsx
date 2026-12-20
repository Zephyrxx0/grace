import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MovementView, NeedView, SkuSummary } from '@grace/contracts';
import { ActivityTable } from './activity-table';
import { MetricStrip } from './metric-strip';
import { NeedTable } from './need-table';
import { StockTable } from './stock-table';
import { TaskTable } from './task-table';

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

describe('NeedTable coverage', () => {
  const bar = (n: Partial<NeedView>) => {
    const shelters = [{ shelterId: 'shelter-a', name: 'Oak Shelter', order: 1, needs: [{ ...need, ...n }] }];
    render(<NeedTable shelters={shelters} onEdit={vi.fn()} />);
    return screen.queryByRole('progressbar', { name: 'Oak Shelter blankets coverage' });
  };

  it('shows No request and no bar for zero request', () => {
    expect(bar({ requested: 0 })).toBeNull();
    expect(screen.getByText('No request')).toBeInTheDocument();
  });
  it('shows partial coverage with accessible name', () => {
    expect(bar({})).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('15 of 30 promised or delivered')).toBeInTheDocument();
  });
  it('shows complete coverage', () => {
    expect(bar({ requested: 15 })).toHaveAttribute('aria-valuenow', '100');
  });
  it('caps an over-committed bar but keeps truthful text and numbers', () => {
    expect(bar({ requested: 10, delivered: 4, committed: 12 })).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByText('16 of 10 promised or delivered')).toBeInTheDocument();
    expect(screen.getByText('Over-committed')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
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

describe('ActivityTable details', () => {
  const full: MovementView = {
    ...move, movementId: 'm9', type: 'PICKUP', actorRole: 'VOLUNTEER', actorName: 'Vi', taskId: 'task-77', planId: 'plan-5',
    note: 'Gate code 12', requestId: 'req-1',
    bucketDeltas: { available: 0, reserved: -10, inTransit: 10, delivered: 0, lost: 0 },
  };
  const opening: MovementView = {
    ...move, movementId: 'opening-stock-p1-jacket', actorRole: 'COORDINATOR', actorName: 'System', note: 'Starting stock',
  };
  const expand = async (m: MovementView) => {
    const user = userEvent.setup();
    render(<ActivityTable movements={[m]} />);
    const btn = screen.getByRole('button', { name: /^Show details for / });
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    await user.click(btn);
    return { user, region: within(document.getElementById(btn.getAttribute('aria-controls')!)!) };
  };

  it('shows time, role, deltas, note, request id and both links', async () => {
    const { region } = await expand(full);
    expect(region.getByText(new Date(full.occurredAt).toLocaleString())).toBeInTheDocument();
    expect(region.getByText('Vi (Volunteer)')).toBeInTheDocument();
    expect(region.getByText('reserved −10 · in transit +10')).toBeInTheDocument();
    expect(region.getByText('Gate code 12')).toBeInTheDocument();
    expect(region.getByText('req-1')).toBeInTheDocument();
    expect(region.getByRole('link', { name: 'Task task-77' })).toHaveAttribute('href', '#task-task-77');
    expect(region.getByRole('link', { name: 'Plan plan-5' })).toHaveAttribute('href', '#proposal');
  });

  it('names the button by event label and time, and collapses', async () => {
    const { user } = await expand(full);
    const btn = screen.getByRole('button', { name: /^Hide details for Picked up at \d\d:\d\d:\d\d$/ });
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    await user.click(btn);
    expect(screen.queryByText('Actor')).toBeNull();
  });

  it('opens with the keyboard', async () => {
    const user = userEvent.setup();
    render(<ActivityTable movements={[full]} />);
    screen.getByRole('button', { name: /^Show details/ }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Actor')).toBeInTheDocument();
  });

  it('omits the plan link when only a task is present, and omits absent note/request id', async () => {
    const { region } = await expand({ ...full, planId: undefined, note: undefined, requestId: undefined });
    expect(region.getByRole('link', { name: 'Task task-77' })).toBeInTheDocument();
    expect(region.queryByRole('link', { name: /^Plan/ })).toBeNull();
    expect(region.queryByText('Note')).toBeNull();
    expect(region.queryByText('Request ID')).toBeNull();
  });

  it('omits the task link when only a plan is present', async () => {
    const { region } = await expand({ ...full, taskId: undefined });
    expect(region.queryByRole('link', { name: /^Task/ })).toBeNull();
    expect(region.getByRole('link', { name: 'Plan plan-5' })).toBeInTheDocument();
  });

  it('opening record has a label, note, no links, and no donor', async () => {
    const { region } = await expand(opening);
    expect(region.getByText('Opening record — describes the starting stock; not a command.')).toBeInTheDocument();
    expect(region.getByText('Starting stock')).toBeInTheDocument();
    expect(region.queryAllByRole('link')).toHaveLength(0);
  });

  it('shows No stock change when all deltas are zero', async () => {
    const zero = { available: 0, reserved: 0, inTransit: 0, delivered: 0, lost: 0 };
    const { region } = await expand({ ...full, bucketDeltas: zero });
    expect(region.getByText('No stock change')).toBeInTheDocument();
  });

  it('link targets exist in the task table', () => {
    const task = {
      taskId: 'task-77', planId: 'plan-5', index: 1, pointId: 'p1', pointName: 'N', shelterId: 's1', shelterName: 'S', sku: 'blanket',
      quantity: 10, state: 'OPEN' as const, receivedQty: 0, unresolvedQty: 0, version: 1, updatedAt: '2025-01-01T10:00:00.000Z',
    };
    const ctx = { token: 't', busy: null, onBusy: vi.fn(), refresh: vi.fn(), notify: vi.fn(), names: { point: (i: string) => i, shelter: (i: string) => i } };
    render(<TaskTable tasks={[task]} ctx={ctx} />);
    expect(document.getElementById('task-task-77')).toBeInTheDocument();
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

describe('ActivityTable filters and sorting', () => {
  const mv = (id: string, o: Partial<MovementView>): MovementView => ({ ...move, movementId: id, actorName: `by-${id}`, ...o });
  const rows = [
    mv('m1', { quantity: 40, occurredAt: '2025-01-01T10:00:00Z' }),
    mv('m2', { type: 'PICKUP', quantity: 9, sku: 'blanket', occurredAt: '2025-01-01T11:00:00Z' }),
    mv('m3', { type: 'PICKUP', quantity: 100, pointId: 'p2', pointName: 'South Depot', shelterId: 's1', shelterName: 'Oak', occurredAt: '2025-01-01T09:00:00Z' }),
  ];
  const pick = async (user: ReturnType<typeof userEvent.setup>, label: string, option: string) => {
    await user.click(screen.getByRole('combobox', { name: label }));
    await user.click(await screen.findByRole('option', { name: option }));
  };
  const order = () => screen.getAllByText(/^by-m\d$/).map((e) => e.textContent);

  it('labels controls, scope and count', () => {
    render(<ActivityTable movements={rows} />);
    for (const l of ['Event type', 'Collection point', 'Shelter', 'SKU', 'Sort by']) expect(screen.getByRole('combobox', { name: l })).toBeInTheDocument();
    expect(screen.getByText(/Filters apply to the latest 3 loaded movements only/)).toBeInTheDocument();
    expect(screen.getByText('Showing 3 of 3 loaded')).toBeInTheDocument();
    expect(order()).toEqual(['by-m2', 'by-m1', 'by-m3']);
  });

  it('filters, sorts by quantity numerically, and resets', async () => {
    const user = userEvent.setup();
    render(<ActivityTable movements={rows} />);
    await pick(user, 'Event type', 'Picked up');
    expect(screen.getByText('Showing 2 of 3 loaded')).toBeInTheDocument();
    await pick(user, 'Sort by', 'Quantity (high to low)');
    expect(order()).toEqual(['by-m3', 'by-m2']);
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(order()).toEqual(['by-m2', 'by-m1', 'by-m3']);
  });

  it('shows a no-match state distinct from the empty state', async () => {
    const user = userEvent.setup();
    render(<ActivityTable movements={rows} />);
    await pick(user, 'Event type', 'Received stock');
    await pick(user, 'Shelter', 'Oak');
    expect(screen.getByText('No loaded activity matches these filters.')).toBeInTheDocument();
    expect(screen.queryByText('No activity yet')).toBeNull();
  });

  it('keeps expansion and changed highlight on the same movementId after sorting', async () => {
    const user = userEvent.setup();
    render(<ActivityTable movements={rows} changedIds={new Set(['m3'])} />);
    await user.click(screen.getAllByRole('button', { name: /^Show details/ })[2]);
    await pick(user, 'Sort by', 'Oldest first');
    const btn = screen.getByRole('button', { name: /^Hide details/ });
    const row = btn.closest('tr')!;
    expect(row).toHaveTextContent('by-m3');
    expect(row).toHaveAttribute('data-changed', 'true');
    expect(row.nextElementSibling?.firstElementChild?.id).toBe(btn.getAttribute('aria-controls'));
  });
});
