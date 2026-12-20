import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { useReturnFocus } from './use-return-focus';

function Panel({ onClose }: { onClose: () => void }) {
  useReturnFocus();
  return <button onClick={onClose}>Close panel</button>;
}

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open panel</button>
      {open && <Panel onClose={() => setOpen(false)} />}
    </>
  );
}

describe('useReturnFocus', () => {
  it('returns focus to the opener when the component unmounts', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open panel' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(opener).toHaveFocus();
  });
});
