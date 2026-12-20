import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomNav } from './bottom-nav';
import { NAVIGATION, type Workspace } from './workspace-nav';

const workspaces = Object.keys(NAVIGATION) as Workspace[];

describe('BottomNav', () => {
  it.each(workspaces)('renders every shared %s link with a section href', (ws) => {
    render(<BottomNav links={NAVIGATION[ws]} active={NAVIGATION[ws][0].id} ready onSelect={() => {}} />);
    const nav = screen.getByRole('navigation', { name: 'Workspace sections (mobile)' });
    const anchors = nav.querySelectorAll('a');
    expect(anchors).toHaveLength(NAVIGATION[ws].length);
    NAVIGATION[ws].forEach((link, i) => {
      expect(anchors[i]).toHaveAttribute('href', `#${link.id}`);
      expect(anchors[i]).toHaveTextContent(link.shortLabel ?? link.label);
    });
  });

  it('uses the six short coordinator labels', () => {
    render(<BottomNav links={NAVIGATION.coordinator} active="summary" ready onSelect={() => {}} />);
    ['Overview', 'Points', 'Needs', 'Plan', 'Bundles', 'Activity'].forEach((name) => expect(screen.getByRole('link', { name })).toBeInTheDocument());
  });

  it('marks only the active link with aria-current=location', () => {
    render(<BottomNav links={NAVIGATION.coordinator} active="tasks" ready onSelect={() => {}} />);
    const current = screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current'));
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAttribute('aria-current', 'location');
    expect(current[0]).toHaveAttribute('href', '#tasks');
  });

  it('disables links without href while not ready', () => {
    const onSelect = vi.fn();
    render(<BottomNav links={NAVIGATION.volunteer} active="open" ready={false} onSelect={onSelect} />);
    const nav = screen.getByRole('navigation', { name: 'Workspace sections (mobile)' });
    nav.querySelectorAll('a').forEach((a) => {
      expect(a).not.toHaveAttribute('href');
      expect(a).toHaveAttribute('aria-disabled', 'true');
      expect(a.className).toContain('pointer-events-none');
      fireEvent.click(a);
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('calls onSelect and keeps the clicked tab active', () => {
    function Harness() {
      const [active, setActive] = useState('summary');
      return <BottomNav links={NAVIGATION.coordinator} active={active} ready onSelect={setActive} />;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('link', { name: 'Bundles' }));
    expect(screen.getByRole('link', { name: 'Bundles' })).toHaveAttribute('aria-current', 'location');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });
});
