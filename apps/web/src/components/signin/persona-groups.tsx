import type { PublicPersona } from '@grace/contracts';
import { ArrowUpRight, ClipboardList, House, Truck, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { SHELTER_LABEL } from '@/lib/format';

const GROUPS = [
  { title: 'Coordinator', role: 'COORDINATOR', icon: ClipboardList, description: 'Manage stock, plan allocations and oversee deliveries.' },
  { title: 'Shelter operators', role: 'SHELTER', icon: House, description: 'Update supply needs and confirm receipts.' },
  { title: 'Volunteers', role: 'VOLUNTEER', icon: Truck, description: 'Claim bundles and confirm pickups.' },
] as const;

type Props = {
  personas: PublicPersona[];
  pendingId: string | null;
  onSelect: (personaId: string) => void;
};

export function PersonaGroups({ personas, pendingId, onSelect }: Props) {
  return (
    <div className="grid gap-3">
      {GROUPS.map(({ role, title, description, icon: Icon }) => {
        const members = personas.filter((p) => p.role === role);
        if (!members.length) return null;
        return (
          <Card key={role} className="persona-group transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/25">
            <CardHeader>
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" aria-hidden="true" /></span>
                <div><CardTitle>{title}</CardTitle><CardDescription className="mt-0.5">{description}</CardDescription></div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2">
              {members.map((p) => (
                <Button key={p.personaId} variant="outline" className="h-auto min-h-14 justify-between gap-3 whitespace-normal bg-background/70 py-2.5 text-left transition-colors hover:border-primary/30 hover:bg-secondary" disabled={pendingId !== null} onClick={() => onSelect(p.personaId)}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-primary">{p.displayName[0]}</span>
                    <span><span className="block font-medium">{pendingId === p.personaId ? 'Signing in…' : p.displayName}</span>{p.shelterId && <span className="block text-xs text-muted-foreground">{SHELTER_LABEL[p.shelterId] ?? p.shelterId}</span>}</span>
                  </span>
                  {pendingId === p.personaId ? <LoaderCircle className="animate-spin" data-icon="inline-end" /> : <ArrowUpRight data-icon="inline-end" />}
                </Button>
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
