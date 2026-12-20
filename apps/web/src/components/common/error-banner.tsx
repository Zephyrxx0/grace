import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Alert variant="destructive" role="alert" className="flex items-center justify-between gap-3">
      <AlertDescription>{message}</AlertDescription>
      {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>}
    </Alert>
  );
}
