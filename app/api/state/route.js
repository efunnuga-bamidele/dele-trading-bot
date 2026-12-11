import { NextResponse } from "next/server";
import { readState } from "@/lib/state";
import { view } from "@/lib/engine";
import { db, dbConfigured } from "@/lib/db";
import { loadCreds } from "@/lib/kraken";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!dbConfigured()) return NextResponse.json({ error: "Database settings are missing on Vercel." }, { status: 500 });
  try {
    await loadCreds();
    const [{ state, version }, trades, cash, snaps] = await Promise.all([
      readState(),
      db.events(["trade"], null, 500),
      db.events(["cash"], null, 200),
      db.events(["snapshot"], null, 24 * 60),
    ]);
    return NextResponse.json({ ...view(state), initialised: version > 0, trades, cash, snapshots: snaps, serverTime: Date.now() });
  } catch (e) {
    const setup = /tb_doc_get|function|schema cache/i.test(e.message);
    return NextResponse.json({ error: setup ? "The database setup script hasn't been run yet in Supabase." : e.message }, { status: 500 });
  }
}
