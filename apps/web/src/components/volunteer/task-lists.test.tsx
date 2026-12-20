import { render, screen } from '@testing-library/react';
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
});
