import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageContainer } from './page-container';
import { NAVIGATION, type Workspace } from './workspace-nav';

describe('PageContainer navigation', () => {
  it.each(Object.keys(NAVIGATION) as Workspace[])('renders sidebar and bottom nav for %s from one definition', (ws) => {
    render(<PageContainer workspace={ws} title="T"><p>content</p></PageContainer>);
    const side = screen.getByRole('navigation', { name: 'Workspace sections' });
    const bottom = screen.getByRole('navigation', { name: 'Workspace sections (mobile)' });
    expect(side).not.toBe(bottom);
    const ids = (nav: HTMLElement) => [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(ids(side)).toEqual(NAVIGATION[ws].map((l) => `#${l.id}`));
    expect(ids(bottom)).toEqual(ids(side));
  });

  it('hides the top strip and shows the bottom bar at opposite breakpoints', () => {
    render(<PageContainer workspace="coordinator" title="T"><p>x</p></PageContainer>);
    expect(screen.getByRole('navigation', { name: 'Workspace sections' }).closest('aside')).toHaveClass('hidden', 'lg:block');
    expect(screen.getByRole('navigation', { name: 'Workspace sections (mobile)' })).toHaveClass('lg:hidden');
  });

  it('pads main for the bottom bar and safe area', () => {
    render(<PageContainer workspace="shelter" title="T"><p>x</p></PageContainer>);
    expect(screen.getByRole('main').className).toContain('pb-[calc(5.5rem+env(safe-area-inset-bottom))]');
  });

  it('disables both navs while not ready', () => {
    render(<PageContainer workspace="volunteer" title="T" ready={false}><p>x</p></PageContainer>);
    expect(document.querySelectorAll('a[href^="#"]')).toHaveLength(0);
  });

  it('renders no nav without a workspace', () => {
    render(<PageContainer><p>x</p></PageContainer>);
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
