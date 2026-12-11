import { NextResponse } from "next/server";
import { readState } from "@/lib/state";

export const dynamic = "force-dynamic";

// Public heartbeat: shows only whether the bot is running. No balances or trades.
export async function GET() {
  try {
    const { state } = await readState();
    const mins = state.lastTick ? (Date.now() - new Date(state.lastTick).getTime()) / 60000 : null;
    return NextResponse.json({
      running: mins != null && mins < 12,
      lastCheck: state.lastTick,
      minutesAgo: mins == null ? null : Math.round(mins),
      checks: state.tickCount || 0,
      feedsWithProblems: Object.keys(state.errors || {}),
    });
  } catch (e) {
    return NextResponse.json({ running: false, error: "database not reachable" }, { status: 503 });
  }
}
