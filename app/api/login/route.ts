import { NextResponse } from "next/server";

const YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export async function POST(request: Request) {
  const form = await request.formData();
  const code = String(form.get("code") ?? "");
  const expected = process.env.APP_ACCESS_CODE;
  const origin = new URL(request.url).origin;

  if (!expected || code !== expected) {
    return NextResponse.redirect(`${origin}/login?fehler=1`, { status: 303 });
  }

  const response = NextResponse.redirect(origin, { status: 303 });
  response.cookies.set("access", expected, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: YEAR_IN_SECONDS,
    path: "/",
  });
  return response;
}
