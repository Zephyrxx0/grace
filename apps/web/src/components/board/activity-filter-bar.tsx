import type { MovementType, MovementView } from '@grace/contracts';
import { MOVEMENT_LABEL, skuLabel } from '@/lib/format';
import { FilterBar, presentOptions, type FilterField } from './filter-bar';
import { ACTIVITY_SORT_LABEL, DEFAULT_ACTIVITY_FILTERS, DEFAULT_ACTIVITY_SORT, isDefaultActivityView, type ActivityFilters, type ActivitySort } from './activity-filters';

type Props = {
  movements: MovementView[];
  filters: ActivityFilters;
  sort: ActivitySort;
  shown: number;
  onChange: (filters: ActivityFilters, sort: ActivitySort) => void;
};

/** Names come from the movements themselves; ids are the fallback label. */
const nameOf = (list: MovementView[], key: 'pointId' | 'shelterId', name: 'pointName' | 'shelterName') => (id: string) =>
  list.find((m) => m[key] === id && m[name])?.[name] ?? id;

export function ActivityFilterBar({ movements, filters, sort, shown, onChange }: Props) {
  const set = (patch: Partial<ActivityFilters>) => onChange({ ...filters, ...patch }, sort);
  const ids = (key: 'pointId' | 'shelterId') => movements.flatMap((m) => (m[key] ? [m[key] as string] : []));
  const fields: FilterField[] = [
    { id: 'type', label: 'Event type', value: filters.type, onChange: (v) => set({ type: v as MovementType | 'all' }),
      options: presentOptions(movements.map((m) => m.type), (t) => MOVEMENT_LABEL[t as MovementType], 'All events', filters.type) },
    { id: 'point', label: 'Collection point', value: filters.pointId, onChange: (v) => set({ pointId: v }),
      options: presentOptions(ids('pointId'), nameOf(movements, 'pointId', 'pointName'), 'All collection points', filters.pointId) },
    { id: 'shelter', label: 'Shelter', value: filters.shelterId, onChange: (v) => set({ shelterId: v }),
      options: presentOptions(ids('shelterId'), nameOf(movements, 'shelterId', 'shelterName'), 'All shelters', filters.shelterId) },
    { id: 'sku', label: 'SKU', value: filters.sku, onChange: (v) => set({ sku: v }),
      options: presentOptions(movements.map((m) => m.sku), skuLabel, 'All SKUs', filters.sku) },
    { id: 'sort', label: 'Sort by', value: sort, onChange: (v) => onChange(filters, v as ActivitySort),
      options: (Object.keys(ACTIVITY_SORT_LABEL) as ActivitySort[]).map((value) => ({ value, label: ACTIVITY_SORT_LABEL[value] })) },
  ];
  return (
    <FilterBar idPrefix="activity-filter" fields={fields} shown={shown} total={movements.length}
      canReset={!isDefaultActivityView(filters, sort)} onReset={() => onChange(DEFAULT_ACTIVITY_FILTERS, DEFAULT_ACTIVITY_SORT)} />
  );
}
