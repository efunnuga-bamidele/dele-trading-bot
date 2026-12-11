import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { saveCreds, removeCreds, testCreds, loadCreds } from "@/lib/kraken";
import { withState } from "@/lib/state";

export const dynamic = "force-dynamic";

// Connect / disconnect Kraken from inside the app. Requires the app password again.
export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  await new Promise((r) => setTimeout(r, 400));
  if (!process.env.APP_PASSWORD || !safeEqual(String(b.password || ""), process.env.APP_PASSWORD)) {
    return NextResponse.json({ error: "Your app password is needed to change Kraken settings, and that one didn't match." }, { status: 401 });
  }
  try {
    if (b.op === "remove") {
      await removeCreds();
      await withState(async (st) => { st.accounts.live.enabled = false; });
      return NextResponse.json({ ok: true });
    }
    const apiKey = String(b.apiKey || "").trim(), apiSecret = String(b.apiSecret || "").trim();
    if (apiKey.length < 20 || apiSecret.length < 40) throw new Error("Those don't look like Kraken keys. Copy the full API key and private key from Kraken.");
    try { Buffer.from(apiSecret, "base64"); } catch { throw new Error("The private key should be the long code Kraken shows once."); }
    let gbp;
    try {
      const bal = await testCreds(apiKey, apiSecret);
      gbp = parseFloat(bal.ZGBP || bal.GBP || "0");
    } catch (e) {
      throw new Error(`Kraken didn't accept these keys (${e.message.replace("Kraken: ", "")}). Check they were copied fully and that "Query Funds" is ticked.`);
    }
    await saveCreds(apiKey, apiSecret);
    await loadCreds();
    return NextResponse.json({ ok: true, gbp });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
