import { NextResponse, type NextRequest } from "next/server";
import { accessToken, constantTimeEqual, secretsMatch } from "@/lib/access";

/**
 * Einfacher Zugangsschutz für eine Einzelnutzer-App.
 *
 * Bewusst keine vollständige Authentifizierung: ein Nutzer, keine Rollen,
 * kein Passwort-Reset. Ein Zugangscode reicht und ist in Minuten geprüft.
 * Bei leerem APP_ACCESS_CODE ist der Schutz aus, was nur lokal sinnvoll ist.
 */
export async function middleware(request: NextRequest) {
  const code = process.env.APP_ACCESS_CODE;
  if (!code) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/login") || pathname.startsWith("/api/login")) {
    return NextResponse.next();
  }
  // Zeitgesteuerte Laeufe kommen vom Host, nicht aus dem Browser. Sie haben
  // kein Cookie, also greift der Zugangscode hier nicht.
  //
  // Sie werden trotzdem hier geprueft und nicht nur durchgelassen. Sonst waere
  // jede kuenftige Route unter /api/cron/ offen, sobald jemand vergisst, in ihr
  // selbst zu pruefen. Die Route prueft zusaetzlich noch einmal (E43).
  if (pathname.startsWith("/api/cron/")) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return new NextResponse("Nicht konfiguriert", { status: 503 });
    const header = request.headers.get("authorization") ?? "";
    if (!header.startsWith("Bearer ")) {
      return new NextResponse("Nicht berechtigt", { status: 401 });
    }
    const ok = await secretsMatch(header.slice("Bearer ".length), secret);
    return ok
      ? NextResponse.next()
      : new NextResponse("Nicht berechtigt", { status: 401 });
  }

  const cookie = request.cookies.get("access")?.value ?? "";
  if (constantTimeEqual(cookie, await accessToken(code))) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
