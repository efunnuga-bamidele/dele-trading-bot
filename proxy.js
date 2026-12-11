import { NextResponse } from "next/server";
import { isAuthed } from "./lib/auth";

const OPEN = ["/login", "/api/login", "/api/tick", "/api/health"];

export async function proxy(req) {
  const { pathname } = req.nextUrl;
  if (OPEN.some((p) => pathname === p) || pathname.startsWith("/_next") || pathname === "/favicon.ico") return NextResponse.next();
  if (await isAuthed(req)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please log in" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
