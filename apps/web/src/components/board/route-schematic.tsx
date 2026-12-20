import { useId } from 'react';
import type { PlanView } from '@grace/contracts';
import { buildRouteLanes, distanceText, layoutRoutes, NODE_W, quantitiesText, VIEW_W, type RouteNames } from './route-layout';

export const ROUTE_CAPTION = 'Illustrative routes · synthetic one-way distance proxy (km)';

const halo = { paintOrder: 'stroke' } as const;

function Node({ y, label, side }: { y: number; label: string; side: 'left' | 'right' }) {
  return (
    <g>
      <circle cx={side === 'left' ? NODE_W : VIEW_W - NODE_W} cy={y} r={5} className="fill-primary" />
      <text x={side === 'left' ? NODE_W - 10 : VIEW_W - NODE_W + 10} y={y + 4} textAnchor={side === 'left' ? 'end' : 'start'} fontSize={11} className="fill-foreground font-medium">
        {label.length > 14 ? `${label.slice(0, 13)}…` : label}
      </text>
    </g>
  );
}

export function RouteSchematic({ plan, names }: { plan: PlanView; names: RouteNames }) {
  const id = useId();
  const route = buildRouteLanes(plan);
  if (route.lanes.length === 0) return null;
  const { height, geometry, pointY, shelterY } = layoutRoutes(route);
  const lines = route.lanes.map((l) => `${names.point(l.pointId)} → ${names.shelter(l.shelterId)} · ${quantitiesText(l)} · ${distanceText(l)}`);
  return (
    <figure className="grid gap-2 rounded-lg border p-3">
      <svg viewBox={`0 0 ${VIEW_W} ${height}`} width="100%" role="img" aria-labelledby={`${id}t ${id}d`} className="h-auto w-full">
        <title id={`${id}t`}>Proposed routes</title>
        <desc id={`${id}d`}>{`${route.lanes.length} lanes from collection points to shelters. ${ROUTE_CAPTION}. Details are listed below.`}</desc>
        {geometry.map((g, i) => (
          <line key={i} data-testid="route-lane" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} strokeWidth={2} className="stroke-muted-foreground/60" />
        ))}
        {route.points.map((p, i) => <Node key={p} y={pointY[i]} label={names.point(p)} side="left" />)}
        {route.shelters.map((s, i) => <Node key={s} y={shelterY[i]} label={names.shelter(s)} side="right" />)}
        {geometry.map((g, i) => (
          <text key={i} x={g.labelX} y={g.labelY - 3} textAnchor="middle" fontSize={8} strokeWidth={3} style={halo} className="fill-foreground stroke-background">
            {quantitiesText(route.lanes[i])} · {distanceText(route.lanes[i])}
          </text>
        ))}
      </svg>
      <ul aria-label="Route lanes" className="grid gap-1 text-sm">
        {lines.map((t, i) => <li key={i}>{t}{route.lanes[i].distanceKm === null ? '' : ' (synthetic one-way proxy)'}</li>)}
      </ul>
      <figcaption className="text-xs text-muted-foreground">{ROUTE_CAPTION}</figcaption>
    </figure>
  );
}
