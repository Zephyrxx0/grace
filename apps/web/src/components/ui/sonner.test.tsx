import { act, render, screen } from '@testing-library/react';
import { toast } from 'sonner';
import { describe, expect, it } from 'vitest';
import { Toaster } from './sonner';

describe('Toaster', () => {
  it('renders without a theme provider and shows toasts', async () => {
    expect(() => render(<Toaster />)).not.toThrow();
    act(() => { toast('hello'); });
    expect(await screen.findByText('hello')).toBeTruthy();
  });
});
