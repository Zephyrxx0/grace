import { useEffect, useState } from 'react';
import { Activity, ClipboardList, House, Info, LayoutDashboard, Package, Route, Truck, type LucideIcon } from 'lucide-react';

export type NavLink = { id: string; label: string; shortLabel?: string; icon: LucideIcon };

export const NAVIGATION = {
  coordinator: [
    { id: 'summary', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
    { id: 'points', label: 'Collection points', shortLabel: 'Points', icon: Package },
    { id: 'needs', label: 'Shelters & needs', shortLabel: 'Needs', icon: House },
    { id: 'proposal', label: 'Proposal', shortLabel: 'Plan', icon: ClipboardList },
    { id: 'tasks', label: 'Pickup bundles', shortLabel: 'Bundles', icon: Truck },
    { id: 'activity', label: 'Activity', shortLabel: 'Activity', icon: Activity },
  ],
  shelter: [
    { id: 'needs', label: 'Your needs', shortLabel: 'Needs', icon: Package },
    { id: 'incoming', label: 'Incoming bundles', shortLabel: 'Incoming', icon: Truck },
    { id: 'why', label: 'Allocation details', shortLabel: 'Details', icon: Info },
  ],
  volunteer: [
    { id: 'open', label: 'Available bundles', shortLabel: 'Available', icon: Route },
    { id: 'mine', label: 'My tasks', shortLabel: 'Mine', icon: Truck },
  ],
} satisfies Record<string, NavLink[]>;

export type Workspace = keyof typeof NAVIGATION;

export function useActiveSection(links: readonly NavLink[] | undefined, ready: boolean) {
  const [active, setActive] = useState(links?.[0].id);

  useEffect(() => {
    if (!links || !ready) return;
    const update = () => {
      const threshold = window.innerWidth < 640 ? 190 : 150;
      const current = [...links].reverse().find(({ id }) => {
        const element = document.getElementById(id);
        return element && element.getBoundingClientRect().top <= threshold;
      });
      const atBottom = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setActive(atBottom ? links[links.length - 1].id : current?.id ?? links[0].id);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [links, ready]);

  return [active, setActive] as const;
}
