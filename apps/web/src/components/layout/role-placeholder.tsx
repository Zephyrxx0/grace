'use client';

import type { Role } from '@grace/contracts';
import { LoadingRows } from '@/components/common/loading-rows';
import { useRequiredSession } from '@/lib/use-session';
import { AppHeader } from './app-header';
import { PageContainer } from './page-container';

/** Role-guarded stand-in until the real view lands. */
export function RolePlaceholder({ role, title }: { role: Role; title: string }) {
  const session = useRequiredSession(role);
  if (!session) return <PageContainer><LoadingRows rows={3} /></PageContainer>;
  return (
    <>
      <AppHeader title={title} persona={session.persona} />
      <PageContainer><p className="text-sm text-muted-foreground">This view arrives in a later part.</p></PageContainer>
    </>
  );
}
