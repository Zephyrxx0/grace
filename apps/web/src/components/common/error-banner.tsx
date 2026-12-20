import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Alert variant="destructive" role="alert" className="flex flex-wrap items-center justify-between gap-3">
      <AlertDescription className="min-w-0 flex-1 basis-48">{message}</AlertDescription>
      {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>}
    </Alert>
  );
}
