import { Alert, AlertDescription } from '@/components/ui/alert';

export function SyntheticBanner() {
  return (
    <Alert role="status" className="rounded-none border-x-0 border-t-0">
      <AlertDescription>
        <strong>SYNTHETIC DEMO</strong> — no real people, stock or locations.
      </AlertDescription>
    </Alert>
  );
}
