import type { PublicPersona } from '@grace/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SHELTER_LABEL } from '@/lib/format';

const GROUPS: { title: string; role: PublicPersona['role'] }[] = [
  { title: 'Coordinator', role: 'COORDINATOR' },
  { title: 'Shelter operators', role: 'SHELTER' },
  { title: 'Volunteers', role: 'VOLUNTEER' },
];

type Props = {
  personas: PublicPersona[];
  pendingId: string | null;
  onSelect: (personaId: string) => void;
};

export function PersonaGroups({ personas, pendingId, onSelect }: Props) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {GROUPS.map((g) => (
        <Card key={g.role}>
          <CardHeader><CardTitle>{g.title}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {personas.filter((p) => p.role === g.role).map((p) => (
              <Button
                key={p.personaId}
                variant="outline"
                className="h-auto min-h-11 justify-start whitespace-normal py-2 text-left"
                disabled={pendingId !== null}
                onClick={() => onSelect(p.personaId)}
              >
                <span>
                  <span className="block font-medium">{pendingId === p.personaId ? 'Signing in…' : p.displayName}</span>
                  {p.shelterId && <span className="block text-xs text-muted-foreground">{SHELTER_LABEL[p.shelterId] ?? p.shelterId}</span>}
                </span>
              </Button>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
