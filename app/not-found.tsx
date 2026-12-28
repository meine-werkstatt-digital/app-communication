// Die Vorlage aus dem Layout gilt erst für Unterseiten, deshalb hier ausgeschrieben.
export const metadata = { title: { absolute: "Nicht gefunden · Kommunikationstraining" } };

export default function NotFound() {
  return (
    <main>
      <h2>Das gibt es hier nicht</h2>
      <p>Die Seite oder das Gespräch existiert nicht oder wurde gelöscht.</p>
      <a className="button" href="/">
        Zur Startseite
      </a>
    </main>
  );
}
