// Kraken private API: real-money crypto only.
// Keys are entered in the app (Settings -> Connect Kraken) and stored encrypted in the
// database, or can be set as Vercel variables KRAKEN_API_KEY / KRAKEN_API_SECRET.
// Create the key WITHOUT withdrawal permission. This app never withdraws.
import crypto from "node:crypto";
import { db } from "./db";
import { encrypt, decrypt } from "./secrets";

let nonceBump = 0;
let CREDS = null; // { key, secret, last4, savedAt, source }

export async function loadCreds() {
  CREDS = null;
  try {
    const d = await db.getDoc("kraken_creds");
    const v = d?.value;
    if (v?.key && v?.secret) CREDS = { key: decrypt(v.key), secret: decrypt(v.secret), last4: v.last4, savedAt: v.savedAt, source: "app" };
  } catch (e) {
    console.error("kraken creds load failed", e.message);
  }
  if (!CREDS && process.env.KRAKEN_API_KEY && process.env.KRAKEN_API_SECRET) {
    CREDS = { key: process.env.KRAKEN_API_KEY, secret: process.env.KRAKEN_API_SECRET, last4: process.env.KRAKEN_API_KEY.slice(-4), source: "vercel" };
  }
  return CREDS;
}

export function krakenConfigured() {
  return Boolean(CREDS?.key && CREDS?.secret);
}

export function krakenInfo() {
  return CREDS ? { connected: true, last4: CREDS.last4, savedAt: CREDS.savedAt || null, source: CREDS.source } : { connected: false };
}

export async function saveCreds(apiKey, apiSecret) {
  const d = await db.getDoc("kraken_creds");
  const value = { key: encrypt(apiKey), secret: encrypt(apiSecret), last4: apiKey.slice(-4), savedAt: Date.now() };
  await db.putDoc("kraken_creds", value, d?.version || 0);
}

export async function removeCreds() {
  const d = await db.getDoc("kraken_creds");
  if (d) await db.putDoc("kraken_creds", { removedAt: Date.now() }, d.version);
  CREDS = null;
}

/** Check a key pair works (read-only call) without saving it. */
export async function testCreds(apiKey, apiSecret) {
  return priv("/0/private/Balance", {}, { key: apiKey, secret: apiSecret });
}

async function priv(path, params = {}, override) {
  const c = override || CREDS;
  if (!c?.key || !c?.secret) throw new Error("Kraken isn't connected yet");
  const nonce = String(Date.now() * 1000 + (nonceBump++ % 1000));
  const body = new URLSearchParams({ nonce, ...params }).toString();
  const hash = crypto.createHash("sha256").update(nonce + body).digest();
  const sig = crypto
    .createHmac("sha512", Buffer.from(c.secret, "base64"))
    .update(Buffer.concat([Buffer.from(path), hash]))
    .digest("base64");
  const r = await fetch("https://api.kraken.com" + path, {
    method: "POST",
    headers: { "API-Key": c.key, "API-Sign": sig, "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  const j = await r.json();
  if (j.error?.length) throw new Error("Kraken: " + j.error.join(", "));
  return j.result;
}

export async function balances() {
  return priv("/0/private/Balance");
}

export function gbpFromBalances(b) {
  return parseFloat(b.ZGBP || b.GBP || "0");
}

async function pairInfo(pair) {
  const r = await fetch(`https://api.kraken.com/0/public/AssetPairs?pair=${pair}`, { cache: "no-store" });
  const j = await r.json();
  if (j.error?.length) throw new Error(j.error.join(", "));
  return Object.values(j.result)[0];
}

/** Market order. volume is in coins. Returns { qty, price, gbp, fee } */
export async function marketOrder(pair, side, volume) {
  const info = await pairInfo(pair);
  const dec = info.lot_decimals ?? 8;
  const vol = Math.floor(volume * 10 ** dec) / 10 ** dec;
  const min = parseFloat(info.ordermin || "0");
  if (vol <= 0 || vol < min) throw new Error(`Order too small for Kraken (minimum ${min} coins)`);
  const res = await priv("/0/private/AddOrder", { pair, type: side, ordertype: "market", volume: vol.toFixed(dec) });
  const txid = res.txid?.[0];
  // give Kraken a moment to fill, then read the result
  for (let k = 0; k < 6; k++) {
    await new Promise((s) => setTimeout(s, 700));
    const q = await priv("/0/private/QueryOrders", { txid });
    const o = q[txid];
    if (o && (o.status === "closed" || parseFloat(o.vol_exec) > 0)) {
      const qty = parseFloat(o.vol_exec);
      const gbp = parseFloat(o.cost);
      return { qty, gbp, price: qty ? gbp / qty : parseFloat(o.price), fee: parseFloat(o.fee || "0"), txid };
    }
  }
  throw new Error(`Order ${txid} sent but not confirmed yet. Check Kraken.`);
}
