import { NextResponse } from "next/server";
import { withState } from "@/lib/state";
import { tick } from "@/lib/engine";
import { safeEqual } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req) {
  const secret = req.headers.get("x-cron-secret") || "";
  if (!process.env.CRON_SECRET || !safeEqual(secret, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const r = await withState((st, ctx) => tick(st, ctx, { fetchTrades: () => db.events(["trade"], "demo", 1000) }), { wait: 5000 });
    console.log("tick ok", JSON.stringify({ problems: Object.keys(r?.errors || {}) }));
    return NextResponse.json(r);
  } catch (e) {
    console.error("tick failed", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
