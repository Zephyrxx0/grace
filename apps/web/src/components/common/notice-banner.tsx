import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

export type Notice = { kind: 'ok' | 'conflict'; message: string };

/** Dismissible status line: green for success, red only for verified conflicts. */
export function NoticeBanner({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  const tone = notice.kind === 'conflict' ? 'border-red-300 bg-red-50 text-red-900' : 'border-green-300 bg-green-50 text-green-900';
  return (
    <Alert role="status" className={`flex items-center justify-between gap-3 ${tone}`}>
      <AlertDescription className="text-inherit">{notice.message}</AlertDescription>
      <Button size="sm" variant="ghost" onClick={onDismiss} aria-label="Dismiss message">Dismiss</Button>
    </Alert>
  );
}
