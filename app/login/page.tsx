export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ fehler?: string }>;
}) {
  const { fehler } = await searchParams;
  return (
    <main>
      <h2>Zugang</h2>
      {fehler && <div className="notice">Code stimmt nicht.</div>}
      <div className="card">
        <form method="post" action="/api/login">
          <label htmlFor="code">Zugangscode</label>
          <input id="code" name="code" type="password" autoFocus required />
          <p style={{ marginTop: 16 }}>
            <button type="submit">Öffnen</button>
          </p>
        </form>
      </div>
    </main>
  );
}
