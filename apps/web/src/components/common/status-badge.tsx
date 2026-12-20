import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type Tone = 'neutral' | 'info' | 'warn' | 'danger' | 'ok';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-secondary text-secondary-foreground',
  info: 'bg-sky-100 text-sky-900',
  warn: 'bg-amber-100 text-amber-900',
  danger: 'bg-red-100 text-red-900',
  ok: 'bg-green-100 text-green-900',
};

/** A status is always shown as text; the tone only adds emphasis. */
export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return <Badge variant="outline" className={cn('border-transparent font-medium', TONE_CLASS[tone])}>{label}</Badge>;
}
