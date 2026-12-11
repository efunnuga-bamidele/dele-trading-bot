import { NextResponse } from "next/server";
import { withState } from "@/lib/state";
import { action } from "@/lib/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  try {
    const r = await withState((st, ctx) => action(st, ctx, body));
    return NextResponse.json(r || { ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
