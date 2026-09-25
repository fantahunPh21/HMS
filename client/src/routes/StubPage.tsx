export function StubPage({ title, phase }: { title: string; phase: string }) {
  return (
    <div className="card">
      <h1>{title}</h1>
      <p>Not built yet — see {phase} in docs/HMS_Development_Implementation_Guide.md.</p>
    </div>
  );
}
