import { NextResponse } from "next/server";
import { accessToken, matchesCode } from "@/lib/access";

const YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export async function POST(request: Request) {
  const form = await request.formData();
  const code = String(form.get("code") ?? "");
  const expected = process.env.APP_ACCESS_CODE;
  const origin = new URL(request.url).origin;

  if (!expected || !(await matchesCode(code, expected))) {
    return NextResponse.redirect(`${origin}/login?fehler=1`, { status: 303 });
  }

  const response = NextResponse.redirect(origin, { status: 303 });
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
