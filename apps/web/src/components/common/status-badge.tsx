import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type Tone = 'neutral' | 'info' | 'warn' | 'danger' | 'ok';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-secondary text-secondary-foreground',
  info: 'bg-secondary text-primary',
  warn: 'bg-[var(--demo-bg)] text-[var(--demo-fg)]',
  danger: 'bg-destructive/10 text-destructive',
  ok: 'bg-[#e8f0eb] text-[#315b46]',
};

/** A status is always shown as text; the tone only adds emphasis. */
export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return <Badge variant="outline" className={cn('border-transparent font-medium', TONE_CLASS[tone])}>{label}</Badge>;
}
