import type { Bundle } from '@grace/contracts';
import { skuLabel } from '@/lib/format';
import type { ActionContext } from './action-context';

export type Names = ActionContext['names'];

export const bundleText = (b: Bundle, names: Names) =>
  `#${b.index} ${names.point(b.pointId)} → ${names.shelter(b.shelterId)} · ${b.quantity} ${skuLabel(b.sku)}`;

export function BundleList({ bundles, names }: { bundles: Bundle[]; names: Names }) {
  if (bundles.length === 0) return null;
  return (
    <ul aria-label="Proposed bundles" className="grid gap-1 text-sm">
      {bundles.map((b) => <li key={b.index}>{bundleText(b, names)}</li>)}
    </ul>
  );
}
