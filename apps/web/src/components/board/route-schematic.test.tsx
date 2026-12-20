import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PlanView } from '@grace/contracts';
import { names, planFixture } from './plan-fixture';
import { RouteSchematic } from './route-schematic';

const caption = 'Illustrative routes · synthetic one-way distance proxy (km)';

describe('RouteSchematic', () => {
  it('lists one item per lane with km and separate SKUs', () => {
    const { container } = render(<RouteSchematic plan={planFixture} names={names} />);
    const items = within(screen.getByRole('list', { name: 'Route lanes' })).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('North Depot → Oak Shelter · 40 Blankets · 10 Jackets · 2 km (synthetic one-way proxy)');
    expect(items[1]).toHaveTextContent('North Depot → Maple Shelter · 30 Blankets · 5 km');
    expect(container.querySelectorAll('[data-testid="route-lane"]')).toHaveLength(items.length);
    expect(screen.getByText(caption)).toBeInTheDocument();
    expect(container.querySelector('svg title')).toHaveTextContent('Proposed routes');
    expect(screen.getByRole('img')).toHaveAttribute('aria-labelledby');
  });

  it.each([[[]], [undefined]])('shows unavailable distance without inventing digits (%s)', (laneDistances) => {
    render(<RouteSchematic plan={{ ...planFixture, laneDistances } as unknown as PlanView} names={names} />);
    const items = screen.getAllByRole('listitem');
    for (const li of items) {
      expect(li).toHaveTextContent('distance unavailable');
      expect(li.textContent).not.toMatch(/\d+ km/);
    }
  });

  it('renders nothing without bundles', () => {
    const { container } = render(<RouteSchematic plan={{ ...planFixture, bundles: [] }} names={names} />);
    expect(container).toBeEmptyDOMElement();
  });
});
