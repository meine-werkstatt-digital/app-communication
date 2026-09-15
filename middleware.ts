import { NextResponse, type NextRequest } from "next/server";
import { accessToken, constantTimeEqual } from "@/lib/access";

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
  // Der Aufbewahrungslauf kommt vom Zeitplan des Hosts, nicht aus dem Browser.
  // Er hat kein Cookie und prueft sein eigenes Geheimnis (E43).
  if (pathname.startsWith("/api/cron/")) return NextResponse.next();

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
