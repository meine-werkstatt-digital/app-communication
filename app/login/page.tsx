import { returnPath } from "@/lib/access";

export const metadata = { title: "Zugang" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ fehler?: string; weiter?: string }>;
}) {
  const { fehler, weiter } = await searchParams;
  return (
    <main>
      <h2>Zugang</h2>
      {fehler && (
        <div className="notice" role="alert" id="fehler">
          {fehler === "https"
            ? "Der Code stimmt, aber der Browser merkt sich die Anmeldung nur über https. Rufe die App über ihre https-Adresse auf."
            : fehler === "zuviel"
              ? "Zu viele Versuche. In 15 Minuten geht es wieder."
              : "Code stimmt nicht."}
        </div>
      )}
      <div className="card">
        <form method="post" action="/api/login">
          <input type="hidden" name="weiter" value={returnPath(weiter)} />
          <label htmlFor="code">Zugangscode</label>
          <input
            id="code"
            name="code"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            // Der Fokus steht gleich im Feld. So nennt ein Vorleseprogramm dort auch den Grund.
            aria-invalid={fehler ? true : undefined}
            aria-describedby={fehler ? "fehler" : undefined}
          />
          <p style={{ marginTop: 16 }}>
            <button type="submit">Öffnen</button>
          </p>
        </form>
      </div>
    </main>
  );
}
