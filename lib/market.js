// Live market data: Kraken (crypto, GBP prices) and Yahoo Finance (stocks, forex).
const HOUR = 3600e3;
const UA = { "User-Agent": "Mozilla/5.0 (compatible; DeleTradingBot/1.0)", Accept: "application/json" };

async function getJson(url, ms = 9000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: UA, cache: "no-store", signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export function closedOnly(candles, intervalMs = HOUR, now = Date.now()) {
  return candles.filter((c) => c.ts + intervalMs <= now);
}

// ---- Kraken ----
export async function krakenCandles(pair) {
  const j = await getJson(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=60`);
  if (j.error?.length) throw new Error(j.error.join(", "));
  const key = Object.keys(j.result).find((k) => k !== "last");
  const rows = j.result[key].map((r) => ({ ts: r[0] * 1000, open: +r[1], high: +r[2], low: +r[3], close: +r[4] }));
  const last = rows[rows.length - 1];
  return { candles: closedOnly(rows), price: last.close, currency: "GBP" };
}

export async function krakenPrice(pair) {
  const j = await getJson(`https://api.kraken.com/0/public/Ticker?pair=${pair}`);
  if (j.error?.length) throw new Error(j.error.join(", "));
  const key = Object.keys(j.result)[0];
  return { price: +j.result[key].c[0], currency: "GBP" };
}

// ---- Yahoo Finance ----
async function yahooChart(symbol, range, interval) {
  const hosts = ["query1", "query2"];
  let lastErr;
  for (const h of hosts) {
    try {
      const j = await getJson(`https://${h}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false`);
      const res = j?.chart?.result?.[0];
      if (!res) throw new Error(j?.chart?.error?.description || "no data");
      return res;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export async function yahooCandles(symbol) {
  const res = await yahooChart(symbol, "6mo", "1h");
  const q = res.indicators?.quote?.[0] || {};
  const rows = [];
  (res.timestamp || []).forEach((t, i) => {
    const c = q.close?.[i];
    if (c == null) return;
    rows.push({ ts: t * 1000, open: q.open[i] ?? c, high: q.high[i] ?? c, low: q.low[i] ?? c, close: c });
  });
  return {
    candles: closedOnly(rows),
    price: res.meta?.regularMarketPrice ?? rows[rows.length - 1]?.close,
    currency: res.meta?.currency || "USD",
  };
}

export async function yahooPrice(symbol) {
  const res = await yahooChart(symbol, "1d", "5m");
  return { price: res.meta?.regularMarketPrice, currency: res.meta?.currency || "USD" };
}

/** Multiplier that turns a price in `currency` into pounds. fx = { USD: gbpPerUsd, EUR: gbpPerEur } */
export function toGbpFactor(currency, fx) {
  if (currency === "GBP") return 1;
  if (currency === "GBp" || currency === "GBX") return 0.01;
  if (currency === "USD") return fx.USD;
  if (currency === "EUR") return fx.EUR;
  return fx[currency] || 1;
}

export const INTERVAL = HOUR;
