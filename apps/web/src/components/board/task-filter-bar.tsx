import type { TaskState, TaskView } from '@grace/contracts';
import { TASK_STATE_LABEL, skuLabel } from '@/lib/format';
import { FilterBar, presentOptions, type FilterField } from './filter-bar';
import { DEFAULT_TASK_FILTERS, DEFAULT_TASK_SORT, TASK_SORT_LABEL, isDefaultTaskView, type TaskFilters, type TaskNames, type TaskSort } from './task-filters';

type Props = {
  tasks: TaskView[];
  filters: TaskFilters;
  sort: TaskSort;
  names: TaskNames;
  shown: number;
  onChange: (filters: TaskFilters, sort: TaskSort) => void;
};

export function TaskFilterBar({ tasks, filters, sort, names, shown, onChange }: Props) {
  const set = (patch: Partial<TaskFilters>) => onChange({ ...filters, ...patch }, sort);
  const fields: FilterField[] = [
    { id: 'state', label: 'State', value: filters.state, onChange: (v) => set({ state: v as TaskState | 'all' }),
      options: presentOptions(tasks.map((t) => t.state), (s) => TASK_STATE_LABEL[s as TaskState], 'All states', filters.state) },
    { id: 'shelter', label: 'Shelter', value: filters.shelterId, onChange: (v) => set({ shelterId: v }),
      options: presentOptions(tasks.map((t) => t.shelterId), names.shelter, 'All shelters', filters.shelterId) },
    { id: 'sku', label: 'SKU', value: filters.sku, onChange: (v) => set({ sku: v }),
      options: presentOptions(tasks.map((t) => t.sku), skuLabel, 'All SKUs', filters.sku) },
    { id: 'sort', label: 'Sort by', value: sort, onChange: (v) => onChange(filters, v as TaskSort),
      options: (Object.keys(TASK_SORT_LABEL) as TaskSort[]).map((value) => ({ value, label: TASK_SORT_LABEL[value] })) },
  ];
  return (
    <FilterBar idPrefix="task-filter" fields={fields} shown={shown} total={tasks.length}
      canReset={!isDefaultTaskView(filters, sort)} onReset={() => onChange(DEFAULT_TASK_FILTERS, DEFAULT_TASK_SORT)} />
  );
}
