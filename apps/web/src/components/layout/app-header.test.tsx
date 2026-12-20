import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PublicPersona } from '@grace/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeader } from './app-header';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/session', () => ({ clearSession: vi.fn() }));
import { clearSession } from '@/lib/session';

const persona = { id: 'p1', displayName: 'Dana Reyes (Coordinator)', role: 'COORDINATOR' } as unknown as PublicPersona;

beforeEach(() => vi.clearAllMocks());

describe('AppHeader', () => {
  it('shows persona and version', () => {
    render(<AppHeader title="Board" persona={persona} revision={3} updatedAt={null} />);
    expect(screen.getAllByText('Dana Reyes').length).toBeGreaterThan(0);
    expect(screen.getByText('Planning version 3')).toBeTruthy();
  });

  it('shows Connecting… without a timestamp and Live when set', () => {
    const { rerender } = render(<AppHeader title="Board" persona={persona} updatedAt={null} />);
    expect(screen.getAllByText('Connecting…').length).toBeGreaterThan(0);
    rerender(<AppHeader title="Board" persona={persona} updatedAt={new Date().toISOString()} />);
    expect(screen.getAllByText(/Live · updated/).length).toBeGreaterThan(0);
  });

  it('sign out clears the session and returns home', async () => {
    render(<AppHeader title="Board" persona={persona} />);
    await userEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(clearSession).toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith('/');
  });
});
