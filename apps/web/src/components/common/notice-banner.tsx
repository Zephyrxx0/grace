import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export type NoticeAction = { label: string; run: () => void };
export type Notice = { kind: 'ok' | 'conflict'; message: string; action?: NoticeAction };

/** Dismissible status line: green for success, red only for verified conflicts. */
export function NoticeBanner({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  const tone = notice.kind === 'conflict' ? 'border-red-300 bg-red-50 text-red-900' : 'border-green-300 bg-green-50 text-green-900';
  return (
    <Alert role="status" className={`flex flex-wrap items-center justify-between gap-3 ${tone}`}>
      <AlertDescription className="min-w-0 flex-1 basis-56 text-inherit">{notice.message}</AlertDescription>
      <div className="ml-auto flex flex-wrap gap-2">
        {notice.action && (
          <Button size="sm" variant="outline" onClick={() => { notice.action?.run(); onDismiss(); }}>{notice.action.label}</Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDismiss} aria-label="Dismiss message">Dismiss</Button>
      </div>
    </Alert>
  );
}
