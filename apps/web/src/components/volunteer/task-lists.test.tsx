import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeActions, makeTask } from './fixtures';
import { MineTaskList } from './mine-task-list';
import { OpenTaskList } from './open-task-list';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, claimTask: vi.fn() };
});
import { claimTask } from '@/lib/api';

describe('task lists', () => {
  beforeEach(() => vi.mocked(claimTask).mockReset());

  it('OpenTaskList empty state', () => {
    render(<OpenTaskList tasks={[]} actions={makeActions().actions} />);
    expect(screen.getByText('No open bundles right now')).toBeInTheDocument();
    expect(screen.getByText('New bundles appear when the coordinator approves a plan.')).toBeInTheDocument();
  });

  it('MineTaskList empty state', () => {
    render(<MineTaskList tasks={[]} actions={makeActions().actions} />);
    expect(screen.getByText('You have not claimed any bundles yet')).toBeInTheDocument();
  });

  it('MineTaskList renders a card per task', () => {
    const tasks = [makeTask({ taskId: 'a', state: 'CLAIMED' }), makeTask({ taskId: 'b', state: 'PICKED_UP' })];
    render(<MineTaskList tasks={tasks} actions={makeActions().actions} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('a pending claim locks every card', async () => {
    let release!: () => void;
    vi.mocked(claimTask).mockReturnValue(new Promise((r) => { release = () => r({ data: {} }); }) as never);
    const tasks = [makeTask({ taskId: 'a', shelterName: 'Oak Shelter' }), makeTask({ taskId: 'b', shelterName: 'Maple Shelter' })];
    render(<OpenTaskList tasks={tasks} actions={makeActions().actions} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /to Oak Shelter/ }));
    expect(await screen.findByRole('button', { name: /to Maple Shelter/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /to Oak Shelter/ })).toHaveTextContent('Claiming…');
    release();
  });

  it('groups by collection point with per-SKU and distance summaries', () => {
    const tasks = [
      makeTask({ taskId: 'a', pointId: 'p2', pointName: 'South Hub', distanceKm: 1.5 }),
      makeTask({ taskId: 'b', pointId: 'p1', quantity: 10, distanceKm: 2 }),
      makeTask({ taskId: 'c', pointId: 'p1', sku: 'jacket', quantity: 5, distanceKm: null }),
    ];
    render(<OpenTaskList tasks={tasks} actions={makeActions().actions} />);
    const heads = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(heads).toEqual(['South Hub', 'North Depot']);
    const north = within(screen.getByRole('region', { name: 'North Depot' }));
    expect(north.getByText('2 bundles · 10 Blankets · 5 Jackets')).toBeInTheDocument();
    expect(north.getByText('Sum of one-way proxy distances: 2 km (not a planned route or round trip)')).toBeInTheDocument();
    expect(north.getByText('some distances unavailable')).toBeInTheDocument();
    const south = within(screen.getByRole('region', { name: 'South Hub' }));
    expect(south.getByText(/1\.5 km \(not a planned/)).toBeInTheDocument();
    expect(south.queryByText('some distances unavailable')).toBeNull();
  });

  it('omits the sum when no task has a distance', () => {
    render(<OpenTaskList tasks={[makeTask({ distanceKm: null })]} actions={makeActions().actions} />);
    expect(screen.queryByText(/Sum of one-way/)).toBeNull();
  });

  it('a pending claim locks cards in other groups', async () => {
    let release!: () => void;
    vi.mocked(claimTask).mockReturnValue(new Promise((r) => { release = () => r({ data: {} }); }) as never);
    const tasks = [makeTask({ taskId: 'a', shelterName: 'Oak Shelter' }), makeTask({ taskId: 'b', pointId: 'p2', pointName: 'South Hub', shelterName: 'Maple Shelter' })];
    render(<OpenTaskList tasks={tasks} actions={makeActions().actions} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /to Oak Shelter/ }));
    expect(await screen.findByRole('button', { name: /to Maple Shelter/ })).toBeDisabled();
    release();
  });
});
