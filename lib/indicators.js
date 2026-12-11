// Trend-following signals: EMA crossover + long-term trend filter + ATR stop.
export const STRAT = { fast: 20, slow: 50, trend: 200, atrPeriod: 14, atrMult: 2.5 };

export function ema(values, n) {
  const k = 2 / (n + 1);
  const out = new Array(values.length);
  let prev;
  for (let i = 0; i < values.length; i++) {
    prev = i === 0 ? values[i] : values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function atr(c, n) {
  const out = new Array(c.length);
  let prev;
  for (let i = 0; i < c.length; i++) {
    const { high: h, low: l } = c[i];
    const pc = i ? c[i - 1].close : c[i].close;
    const tr = i ? Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)) : h - l;
    prev = i === 0 ? tr : prev + (tr - prev) / n;
    out[i] = prev;
  }
  return out;
}

/** Average Directional Index: 0-100 trend strength regardless of direction. */
export function adx(c, n = 14) {
  if (c.length < n * 2 + 2) return 25;
  let trS = 0, pS = 0, mS = 0, adxv = null, dxs = [];
  for (let i = 1; i < c.length; i++) {
    const up = c[i].high - c[i - 1].high, dn = c[i - 1].low - c[i].low;
    const pdm = up > dn && up > 0 ? up : 0, mdm = dn > up && dn > 0 ? dn : 0;
    const tr = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    if (i <= n) { trS += tr; pS += pdm; mS += mdm; if (i < n) continue; }
    else { trS = trS - trS / n + tr; pS = pS - pS / n + pdm; mS = mS - mS / n + mdm; }
    const pdi = trS ? (100 * pS) / trS : 0, mdi = trS ? (100 * mS) / trS : 0;
    const dx = pdi + mdi ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0;
    dxs.push(dx);
    if (dxs.length === n) adxv = dxs.reduce((a, b) => a + b, 0) / n;
    else if (dxs.length > n) adxv = (adxv * (n - 1) + dx) / n;
  }
  return adxv ?? 25;
}

const fmt = (n) => (n >= 100 ? n.toFixed(2) : n >= 1 ? n.toFixed(4) : n.toPrecision(4));

/** candles: closed candles, oldest first: [{ts, open, high, low, close}] */
export function analyse(candles, s = STRAT) {
  if (!candles || candles.length < s.trend + 10) {
    return { ok: false, reason: `Needs ${s.trend + 10} hourly candles of history (has ${candles?.length || 0}).` };
  }
  const closes = candles.map((c) => c.close);
  const f = ema(closes, s.fast), sl = ema(closes, s.slow), t = ema(closes, s.trend), a = atr(candles, s.atrPeriod);
  const i = closes.length - 1, p = i - 1;
  const up = (j) => f[j] > sl[j] && closes[j] > t[j];
  const down = (j) => f[j] < sl[j] && closes[j] < t[j];
  const trend = up(i) ? "up" : down(i) ? "down" : "mixed";
  const strength = Math.round(100 * Math.min(1, Math.abs(f[i] - sl[i]) / (a[i] || 1) / 1.5));
  const back = Math.max(0, i - 24);
  const change24 = (closes[i] / closes[back] - 1) * 100;
  const close = closes[i];
  const adxv = adx(candles.slice(-120), s.atrPeriod);
  const slope = ((t[i] - t[Math.max(0, i - 24)]) / t[i]) * 100; // 200-EMA slope over a day, in %

  let outlook, explain;
  if (trend === "up") {
    outlook = strength > 60 ? "Leaning up (strong)" : "Leaning up";
    explain = `The 20-hour average (${fmt(f[i])}) is above the 50-hour average (${fmt(sl[i])}), and the price is above its 200-hour trend line (${fmt(t[i])}). That pattern is an uptrend. The bot buys when an uptrend begins and protects the trade with a stop-loss.`;
  } else if (trend === "down") {
    outlook = strength > 60 ? "Leaning down (strong)" : "Leaning down";
    explain = `The 20-hour average (${fmt(f[i])}) is below the 50-hour average (${fmt(sl[i])}), and the price is under its 200-hour trend line (${fmt(t[i])}). That pattern is a downtrend. The bot does not buy here (for options it may buy a "put", which gains when prices fall).`;
  } else {
    outlook = "Unclear";
    explain = `The averages disagree: the short-term and long-term signals point different ways. The bot waits for a clear trend before acting. Waiting is often the wisest move.`;
  }

  return {
    ok: true,
    ts: candles[i].ts,
    close,
    atr: a[i],
    emaFast: f[i], emaSlow: sl[i], emaTrend: t[i],
    trend, strength, outlook, explain, change24, adx: adxv, slope,
    newUp: up(i) && !up(p),
    newDown: down(i) && !down(p),
    exitLong: f[i] < sl[i],
    exitShort: f[i] > sl[i],
    stop: close - s.atrMult * a[i],
    histVol: histVol(closes.slice(-500)),
    spark: closes.slice(-48).map((x) => +x.toPrecision(6)),
  };
}

// Annualised volatility from hourly closes (used to price demo options)
export function histVol(closes, barsPerYear = 252 * 7) {
  const r = [];
  for (let i = 1; i < closes.length; i++) r.push(Math.log(closes[i] / closes[i - 1]));
  if (r.length < 10) return 0.3;
  const m = r.reduce((x, y) => x + y, 0) / r.length;
  const v = r.reduce((x, y) => x + (y - m) ** 2, 0) / (r.length - 1);
  return Math.min(2, Math.max(0.1, Math.sqrt(v * barsPerYear)));
}

export function trailStop(stop, close, atrv, s = STRAT) {
  return Math.max(stop, close - s.atrMult * atrv);
}
