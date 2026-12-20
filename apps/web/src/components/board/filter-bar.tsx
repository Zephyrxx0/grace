import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type FilterOption = { value: string; label: string };
export type FilterField = { id: string; label: string; value: string; options: FilterOption[]; onChange: (value: string) => void };

/** Options for values actually present, plus the current selection so it never vanishes from the list. */
export function presentOptions(values: Iterable<string>, label: (v: string) => string, allLabel: string, current: string): FilterOption[] {
  const set = new Set(values);
  if (current !== 'all') set.add(current);
  const rest = [...set].map((value) => ({ value, label: label(value) })).sort((a, b) => a.label.localeCompare(b.label));
  return [{ value: 'all', label: allLabel }, ...rest];
}

type Props = { idPrefix: string; fields: FilterField[]; shown: number; total: number; canReset: boolean; onReset: () => void };

export function FilterBar({ idPrefix, fields, shown, total, canReset, onReset }: Props) {
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-end gap-3">
        {fields.map((f) => (
          <div key={f.id} className="grid min-w-36 flex-1 gap-1.5">
            <Label htmlFor={`${idPrefix}-${f.id}`}>{f.label}</Label>
            <Select items={f.options} value={f.value} onValueChange={(v) => f.onChange(String(v))}>
              <SelectTrigger id={`${idPrefix}-${f.id}`} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {f.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        ))}
        <Button type="button" variant="outline" disabled={!canReset} onClick={onReset}>Reset filters</Button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">{`Showing ${shown} of ${total} loaded`}</p>
    </div>
  );
}

export function NoMatch({ message, canReset, onReset }: { message: string; canReset: boolean; onReset: () => void }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2 rounded-xl border bg-muted/40 px-5 py-6 text-center">
      <p className="font-medium">{message}</p>
      <Button type="button" variant="outline" size="sm" disabled={!canReset} onClick={onReset}>Reset filters</Button>
    </div>
  );
}
