// Adaptive layer: learns from closed trades and the current market regime.
//
//   recordClose(learn, trade)        -> updates per-market and account-level memory
//   marketScore(learn, instId)       -> -1..1 confidence from that market's own track record
//   accountHeat(learn)               -> 0..1 "how badly are we doing lately" (recent losses)
//   regime(analysis)                 -> { kind, adx, slope, volPct, tradeable }
//   sizeMultiplier(...)              -> 0.25..1.5 scaling on the base position size
//   adaptiveExits(...)               -> partial take-profit and breakeven rules
//
// Everything is explainable: each decision carries a plain-English `why`.

export const LEARN_DEFAULTS = {
  minTradesToTrust: 4,      // a market's record is ignored until it has this many closed trades
  pauseScore: -0.45,        // below this score, the bot stops trading that market (until it recovers)
  coolOffHours: 36,         // after a paused market, re-check its record after this long
  heatLossStreak: 3,        // this many losses in a row -> size halves
  // Tested and rejected: early partial take-profits and breakeven stops cut trend winners short.
  // The trailing ATR stop handles exits. These are kept only as switches, off by default.
  partialTakeAtR: Infinity,
  breakevenAtR: Infinity,
  minAdx: 18,               // below this ADX the market is choppy: no new entries
  maxVolPct: 9,             // ATR as % of price above this: volatile, size x0.5
};

export function emptyLearn() {
  return { markets: {}, recent: [], paused: {}, version: 1 };
}

function mkt(learn, id) {
  return (learn.markets[id] ||= { n: 0, wins: 0, pnl: 0, grossWin: 0, grossLoss: 0, rSum: 0, streak: 0, lastClosed: null, history: [] });
}

/** Call once per closed trade. trade: { inst, pnl, cost, riskGbp, heldHours, reason } */
export function recordClose(learn, t) {
  const m = mkt(learn, t.inst);
  const win = t.pnl > 0;
  const r = t.riskGbp > 0 ? t.pnl / t.riskGbp : t.pnl / Math.max(1, t.cost * 0.05);
  m.n++; if (win) m.wins++;
  m.pnl += t.pnl; m.rSum += r;
  if (win) m.grossWin += t.pnl; else m.grossLoss += Math.abs(t.pnl);
  m.streak = win ? Math.max(1, m.streak + 1) : Math.min(-1, m.streak - 1);
  m.lastClosed = Date.now();
  m.history.push({ ts: Date.now(), pnl: +t.pnl.toFixed(2), r: +r.toFixed(2), reason: t.reason?.slice(0, 40) });
  if (m.history.length > 40) m.history.shift();
  learn.recent.push({ ts: Date.now(), inst: t.inst, pnl: +t.pnl.toFixed(2), r: +r.toFixed(2) });
  if (learn.recent.length > 30) learn.recent.shift();
}

/** -1..1. Uses recent trades more heavily than old ones. */
export function marketScore(learn, id, cfg = LEARN_DEFAULTS) {
  const m = learn.markets[id];
  if (!m || m.n < cfg.minTradesToTrust) return 0;
  const h = m.history.slice(-12);
  let w = 0, s = 0;
  h.forEach((x, i) => { const wt = 1 + i / h.length; w += wt; s += wt * Math.max(-2, Math.min(2, x.r)); });
  const expectancy = s / w;                                   // average R, recency-weighted, clamped
  const profitFactor = m.grossLoss > 0 ? m.grossWin / m.grossLoss : m.grossWin > 0 ? 3 : 1;
  const pfScore = Math.max(-1, Math.min(1, (profitFactor - 1) / 1.5));
  return Math.max(-1, Math.min(1, 0.6 * Math.tanh(expectancy) + 0.4 * pfScore));
}

/** Should this market be traded right now? Returns { ok, why }. */
export function marketAllowed(learn, id, cfg = LEARN_DEFAULTS) {
  const score = marketScore(learn, id, cfg);
  const paused = learn.paused[id];
  if (paused && Date.now() < paused.until) return { ok: false, why: `${id} is resting after a poor run (score ${score.toFixed(2)}). It will be reconsidered on ${new Date(paused.until).toLocaleDateString("en-GB")}.`, score };
  if (score <= cfg.pauseScore) {
    learn.paused[id] = { until: Date.now() + cfg.coolOffHours * 3600e3, score };
    return { ok: false, why: `${id} has been losing (score ${score.toFixed(2)}), so the bot is resting it for ${cfg.coolOffHours} hours.`, score };
  }
  if (paused) delete learn.paused[id];
  return { ok: true, why: "", score };
}

/** 0..1: how much recent pain the whole account has had. */
export function accountHeat(learn, cfg = LEARN_DEFAULTS) {
  const r = learn.recent.slice(-8);
  if (!r.length) return 0;
  let streak = 0;
  for (let i = r.length - 1; i >= 0 && r[i].pnl <= 0; i--) streak++;
  const lossShare = r.filter((x) => x.pnl <= 0).length / r.length;
  return Math.min(1, Math.max(streak / (cfg.heatLossStreak * 2), lossShare - 0.5));
}

/** Market regime from the analysis object (needs adx, atr, close, slope). */
export function regime(an, cfg = LEARN_DEFAULTS) {
  if (!an?.ok) return { kind: "unknown", tradeable: false, why: "Not enough data yet." };
  const volPct = (an.atr / an.close) * 100;
  const adx = an.adx ?? 25;
  if (volPct > cfg.maxVolPct) return { kind: "volatile", adx, volPct, tradeable: true, sizeMult: 0.5, why: `Very volatile (${volPct.toFixed(1)}% hourly swings), so trade half-size.` };
  if (adx < cfg.minAdx) return { kind: "choppy", adx, volPct, tradeable: false, sizeMult: 0, why: `Choppy, no real direction (trend strength ${adx.toFixed(0)}/100). The bot waits.` };
  if (adx >= 35) return { kind: "strong-trend", adx, volPct, tradeable: true, sizeMult: 1.25, why: `Strong, steady trend (strength ${adx.toFixed(0)}/100).` };
  return { kind: "trending", adx, volPct, tradeable: true, sizeMult: 1, why: `A trend is forming (strength ${adx.toFixed(0)}/100).` };
}

/** Final multiplier on the base position size, with reasons. */
export function sizeMultiplier({ learn, instId, an, cfg = LEARN_DEFAULTS }) {
  const why = [];
  let m = 1;
  const rg = regime(an, cfg);
  if (rg.sizeMult != null && rg.sizeMult !== 1) { m *= rg.sizeMult; why.push(rg.why); }
  const sc = marketScore(learn, instId, cfg);
  if (sc > 0.3) { m *= 1 + 0.5 * Math.min(1, sc); why.push(`${instId} has a good record here (score ${sc.toFixed(2)}), so size is up.`); }
  else if (sc < -0.15) { m *= 0.5; why.push(`${instId} has been weak lately (score ${sc.toFixed(2)}), so size is halved.`); }
  const heat = accountHeat(learn, cfg);
  if (heat >= 0.5) { m *= 0.5; why.push("Several recent losses across the account, so size is halved until a win breaks the run."); }
  const mk = learn.markets[instId];
  if (mk && mk.streak >= 3) { m *= 1.2; why.push(`${instId} is on a ${mk.streak}-trade winning run.`); }
  return { mult: Math.max(0.25, Math.min(1.5, m)), why, regime: rg, score: sc, heat };
}

/**
 * Adaptive exit decisions for an open position.
 * pos: { entry, stop, initialRisk (price distance), qty, partialDone }
 * Returns { action: "none"|"partial"|"breakeven", fraction?, newStop?, why }
 */
export function adaptiveExits(pos, price, an, cfg = LEARN_DEFAULTS) {
  const risk = pos.initialRisk || (pos.entry - (pos.stop ?? pos.entry * 0.95));
  if (!(risk > 0)) return { action: "none" };
  const rNow = (price - pos.entry) / risk;
  if (!pos.partialDone && rNow >= cfg.partialTakeAtR) {
    return { action: "partial", fraction: 0.3, newStop: Math.max(pos.stop ?? 0, pos.entry), rNow, why: `Up ${rNow.toFixed(1)}x the risk taken, so 30% is banked and the rest can't now lose.` };
  }
  if (!pos.breakevenDone && rNow >= cfg.breakevenAtR && (pos.stop ?? 0) < pos.entry) {
    return { action: "breakeven", newStop: pos.entry, rNow, why: `Up ${rNow.toFixed(1)}x the risk, so the stop moves to the entry price: this trade can no longer lose.` };
  }
  return { action: "none", rNow };
}

/** Summary for the Insights screen. */
export function insights(learn, cfg = LEARN_DEFAULTS) {
  const rows = Object.entries(learn.markets).map(([id, m]) => ({
    id, trades: m.n, winRate: m.n ? m.wins / m.n : 0, pnl: +m.pnl.toFixed(2),
    profitFactor: m.grossLoss > 0 ? +(m.grossWin / m.grossLoss).toFixed(2) : null,
    avgR: m.n ? +(m.rSum / m.n).toFixed(2) : 0, streak: m.streak,
    score: +marketScore(learn, id, cfg).toFixed(2),
    status: learn.paused[id] && Date.now() < learn.paused[id].until ? "resting" : m.n < cfg.minTradesToTrust ? "learning" : marketScore(learn, id, cfg) > 0.3 ? "favoured" : marketScore(learn, id, cfg) < -0.15 ? "cautious" : "normal",
  })).sort((a, b) => b.score - a.score);
  return { markets: rows, heat: +accountHeat(learn, cfg).toFixed(2), recent: learn.recent.slice(-10) };
}
