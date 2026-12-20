import { render, screen } from '@testing-library/react';
import type { NeedView, ShelterResponse } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { ExplanationBlock } from './explanation-block';

const needs: NeedView[] = [{
  needId: 'n1', shelterId: 'shelter-a', sku: 'blanket', requested: 100, delivered: 10, committed: 20,
  actionable: 70, urgent: false, overCommitted: false, version: 1, updatedAt: '2025-01-01T00:00:00Z',
}];
const explanation = (over: object = {}): NonNullable<ShelterResponse['explanation']> => ({
  planId: 'p', effectiveStatus: 'DRAFT', inputRevision: 5, stale: false,
  rows: [{ shelterId: 'shelter-a', sku: 'blanket', requested: 100, delivered: 0, committed: 0, actionable: 100,
    proposed: 40, remainingUnmet: 30, reasonCodes: ['URGENT_FIRST'], explanation: 'You get 40 blankets.' }],
  ...over,
} as never);

describe('ExplanationBlock', () => {
  it('handles a missing plan', () => {
    render(<ExplanationBlock explanation={null} needs={needs} revision={5} />);
    expect(screen.getByText('No plan has been proposed yet.')).toBeInTheDocument();
  });

  it('shows plan status, sentence, live numbers and policy', () => {
    render(<ExplanationBlock explanation={explanation()} needs={needs} revision={5} />);
    expect(screen.getByText('Plan DRAFT · revision 5')).toBeInTheDocument();
    expect(screen.getByText('You get 40 blankets.')).toBeInTheDocument();
    expect(screen.getByText(/now: requested 100 · delivered 10 · committed 20 · actionable 70 · proposed 40 · unmet 30/)).toBeInTheDocument();
    expect(screen.getByText(/Policy: urgent needs first/)).toBeInTheDocument();
  });

  it('shows the stale label', () => {
    render(<ExplanationBlock explanation={explanation({ stale: true, effectiveStatus: 'STALE' })} needs={needs} revision={9} />);
    expect(screen.getByText('A newer update exists; this explanation reflects the last plan at revision 5.')).toBeInTheDocument();
  });
});
