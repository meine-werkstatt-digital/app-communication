import { NextResponse, type NextRequest } from "next/server";

/**
 * Einfacher Zugangsschutz fuer eine Einzelnutzer-App.
 *
 * Bewusst keine vollstaendige Authentifizierung: ein Nutzer, keine Rollen,
 * kein Passwort-Reset. Ein Zugangscode reicht und ist in Minuten geprueft.
 * Bei leerem APP_ACCESS_CODE ist der Schutz aus, was nur lokal sinnvoll ist.
 */
export function middleware(request: NextRequest) {
  const code = process.env.APP_ACCESS_CODE;
  if (!code) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/login") || pathname.startsWith("/api/login")) {
    return NextResponse.next();
  }

  if (request.cookies.get("access")?.value === code) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
