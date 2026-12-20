export function PagePlaceholder({ title }: { title: string }) {
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">
        Synthetic demo — no real people, stock or locations.
      </p>
    </section>
  );
}
