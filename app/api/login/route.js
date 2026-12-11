import { NextResponse } from "next/server";
import { COOKIE, sessionValue, safeEqual } from "@/lib/auth";

export async function POST(req) {
  const { password } = await req.json().catch(() => ({}));
  await new Promise((r) => setTimeout(r, 600)); // slows down guessing
  if (!process.env.APP_PASSWORD || !safeEqual(String(password || ""), process.env.APP_PASSWORD)) {
    return NextResponse.json({ error: "That password isn't right. Please try again." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await sessionValue(), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
