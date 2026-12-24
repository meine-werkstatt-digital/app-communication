import { NextResponse } from "next/server";
import { accessToken, matchesCode } from "@/lib/access";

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
  const form = await request.formData();
  const code = String(form.get("code") ?? "");
  const expected = process.env.APP_ACCESS_CODE;

  if (!expected || !(await matchesCode(code, expected))) {
    return goTo("/login?fehler=1");
  }

  const response = goTo("/");
  // Im Cookie steht der Hash, nicht der Code selbst.
  response.cookies.set("access", await accessToken(expected), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: YEAR_IN_SECONDS,
    path: "/",
  });
  return response;
}
