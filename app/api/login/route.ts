import { NextResponse } from "next/server";
import { accessToken, matchesCode, returnPath } from "@/lib/access";

const YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

/**
 * Bewusst ein relatives Ziel. Hinter einem Proxy oder im Container kennt der
 * Server nur seine innere Adresse, eine absolute Weiterleitung landet dann auf
 * localhost statt auf der App.
 */
function goTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { location: path } });
}

export async function POST(request: Request) {
  const form = await request.formData().catch(() => new FormData());
  // Handytastaturen hängen beim Vervollständigen gern ein Leerzeichen an.
  const code = String(form.get("code") ?? "").trim();
  const expected = process.env.APP_ACCESS_CODE;
  const back = returnPath(form.get("weiter"));
  const again = (fehler: string) =>
    goTo(`/login?${new URLSearchParams({ fehler, ...(back === "/" ? {} : { weiter: back }) })}`);

  if (!expected || !(await matchesCode(code, expected.trim()))) {
    return again("1");
  }

  // Ohne https verwirft der Browser das Cookie, und die Anmeldeseite käme
  // kommentarlos wieder. `Origin` sendet der Browser selbst, der Wert stimmt
  // also auch hinter einem Proxy.
  const secure = process.env.NODE_ENV === "production";
  const origin = request.headers.get("origin") ?? "";
  if (secure && /^http:\/\/(?!(?:localhost|127\.0\.0\.1|\[::1\])(?::|$))/.test(origin)) {
    return again("https");
  }

  const response = goTo(back);
  // Im Cookie steht der Hash, nicht der Code selbst.
  response.cookies.set("access", await accessToken(expected), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    maxAge: YEAR_IN_SECONDS,
    path: "/",
  });
  return response;
}
