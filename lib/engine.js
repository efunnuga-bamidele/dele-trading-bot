import { INSTRUMENTS, byId, brokerLinks, MARKETS } from "./instruments";
import { analyse, trailStop } from "./indicators";
import { makeOption, optionValue } from "./options";
import { krakenCandles, krakenPrice, yahooCandles, yahooPrice, toGbpFactor, INTERVAL } from "./market";
import * as kraken from "./kraken";
import * as L from "./learn";

const DAY = 864e5;
const uid = () => crypto.randomUUID().slice(0, 8);
const today = () => new Date().toISOString().slice(0, 10);
const gbp = (n) => `£${(+n).toFixed(2)}`;

// ---------- valuation ----------
export function posValue(st, pos) {
  if (pos.market === "option") {
    const S = st.prices[pos.underlying]?.price;
    return S ? pos.qty * optionValue(pos.option, S) : pos.lastValue ?? pos.cost;
  }
  const p = st.prices[pos.inst]?.price;
  return p != null ? pos.qty * p : pos.lastValue ?? pos.cost;
}

export function equity(st, acctId) {
  const a = st.accounts[acctId];
  return a.cash + a.positions.reduce((s, p) => s + posValue(st, p), 0);
}

// ---------- safety ----------
function guardUpdate(g, eq, s) {
  if (g.peak == null || eq > g.peak) g.peak = eq;
  if (g.day !== today()) { g.day = today(); g.dayStart = eq; }
  const dd = g.peak > 0 ? 1 - eq / g.peak : 0;
  if (!g.halted && dd >= s.maxDrawdown) {
    g.halted = true;
    g.reason = `The account fell ${(dd * 100).toFixed(1)}% from its best (${gbp(g.peak)}).`;
  }
}

function shiftGuard(g, delta) {
  if (g.peak != null) g.peak = Math.max(0, g.peak + delta);
  if (g.dayStart != null) g.dayStart = Math.max(0, g.dayStart + delta);
}

export function canOpen(st, acctId) {
  const a = st.accounts[acctId], s = st.settings, g = a.guard;
  if (acctId === "live" && !kraken.krakenConfigured()) return [false, "Kraken isn't connected yet."];
  if (acctId === "live" && !a.enabled) return [false, "Real-money trading is switched off."];
  if (g.halted) return [false, "Safety stop is on: " + g.reason];
  const eq = equity(st, acctId);
  if (g.dayStart && eq < g.dayStart * (1 - s.dailyLoss)) return [false, "Today's loss limit was reached. New trades resume tomorrow."];
  if (a.positions.length >= s.maxOpen) return [false, `${s.maxOpen} trades are already open (the maximum).`];
  return [true, ""];
}

function notice(st, ctx, account, text, type = "info") {
  st.notices.unshift({ id: uid(), ts: Date.now(), account, text, type });
  st.notices = st.notices.slice(0, 60);
  ctx.events.push({ kind: "log", account, data: { text, type } });
}

// ---------- building a trade ----------
export function buildProposal(st, acctId, inst, side, amountGbp) {
  const s = st.settings, a = st.accounts[acctId];
  const eq = equity(st, acctId);
  const cap = Math.min(eq * s.maxPositionPct, a.cash * 0.99);
  if (inst.market === "option") {
    const S = st.prices[inst.underlying]?.price;
    const an = st.analysis[inst.underlying];
    if (!S) throw new Error("No price for the underlying share yet.");
    const opt = makeOption(side, S, an?.histVol || 0.35);
    const adapt = amountGbp == null ? L.sizeMultiplier({ learn: st.learn, instId: inst.id, an }) : null;
    const size = amountGbp ?? Math.min(cap, Math.max(s.minOrder, (eq * s.riskPerTrade * adapt.mult) / 0.5));
    return { instId: inst.id, market: "option", name: inst.name, side, price: opt.premium, option: opt, stop: null, sizeGbp: size, underlyingPrice: S, adapt };
  }
  const price = st.prices[inst.id]?.price;
  if (!price) throw new Error("No price available yet.");
  let stop = st.analysis[inst.id]?.ok ? st.analysis[inst.id].stop : price * 0.95;
  if (!(stop < price)) stop = price * 0.95;
  let size = amountGbp, adapt = null;
  if (size == null) {
    const dist = (price - stop) / price;
    adapt = L.sizeMultiplier({ learn: st.learn, instId: inst.id, an: st.analysis[inst.id] });
    size = Math.min((eq * s.riskPerTrade * adapt.mult) / dist, cap);
  }
  return { instId: inst.id, market: inst.market, name: inst.name, side: "long", price, stop, sizeGbp: size, adapt };
}

// ---------- executing ----------
async function executeBuy(st, ctx, acctId, prop, reason) {
  const a = st.accounts[acctId], s = st.settings;
  const inst = byId[prop.instId];
  let size = Math.min(prop.sizeGbp, a.cash * 0.995);
  if (!(size >= s.minOrder)) throw new Error(`Not enough cash for the minimum trade (${gbp(s.minOrder)}). Available: ${gbp(a.cash)}.`);
  let fill;
  if (acctId === "demo") {
    const px = prop.price * (1 + s.slippage);
    const fee = size * s.fees[prop.market];
    fill = { qty: (size - fee) / px, price: px, gbp: size, fee };
  } else {
    if (prop.market !== "crypto") throw new Error("Real-money trading in the app is crypto only.");
    const r = await kraken.marketOrder(inst.kraken, "buy", size / prop.price);
    fill = { qty: r.qty, price: r.price, gbp: r.gbp + r.fee, fee: r.fee };
  }
  a.cash -= fill.gbp;
  const pos = {
    id: uid(), inst: prop.instId, market: prop.market, name: prop.name, side: prop.side,
    qty: fill.qty, entry: fill.price, cost: fill.gbp, stop: prop.stop, openedAt: Date.now(),
    underlying: inst.underlying, option: prop.option, reason, lastValue: fill.gbp,
    initialRisk: prop.stop ? Math.max(0, fill.price - prop.stop) : null, partialDone: false, breakevenDone: false,
  };
  a.positions.push(pos);
  const what = prop.market === "option" ? `${prop.side.toUpperCase()} option on ${byId[inst.underlying].name} (strike ${prop.option.strike.toFixed(2)})` : prop.name;
  ctx.events.push({ kind: "trade", account: acctId, data: {
    action: "BUY", inst: prop.instId, name: what, market: prop.market, qty: fill.qty, price: fill.price,
    gbp: fill.gbp, fee: fill.fee, reason, stop: prop.stop,
  } });
  notice(st, ctx, acctId, `Bought ${gbp(fill.gbp)} of ${what}. ${reason}`, "buy");
  return pos;
}

async function executeSell(st, ctx, acctId, posId, reason, fraction = 1) {
  const a = st.accounts[acctId], s = st.settings;
  const pos = a.positions.find((p) => p.id === posId);
  if (!pos) throw new Error("That trade is already closed.");
  const sellQty = fraction >= 1 ? pos.qty : pos.qty * fraction;
  const sellCost = pos.cost * (sellQty / pos.qty);
  let proceeds, fee, exitPrice;
  if (acctId === "demo") {
    const gross = posValue(st, pos) * (sellQty / pos.qty) * (1 - s.slippage);
    fee = gross * s.fees[pos.market];
    proceeds = gross - fee;
    exitPrice = gross / sellQty;
  } else {
    const inst = byId[pos.inst];
    const b = await kraken.balances();
    const avail = parseFloat(b[inst.asset] || "0");
    const r = await kraken.marketOrder(inst.kraken, "sell", Math.min(sellQty, avail || sellQty));
    fee = r.fee; proceeds = r.gbp - r.fee; exitPrice = r.price;
  }
  a.cash += proceeds;
  const pnl = proceeds - sellCost;
  a.realized = (a.realized || 0) + pnl;
  const partial = fraction < 1;
  if (partial) { pos.qty -= sellQty; pos.cost -= sellCost; pos.partialDone = true; pos.bankedPnl = (pos.bankedPnl || 0) + pnl; }
  else a.positions = a.positions.filter((p) => p.id !== posId);
  const riskGbp = pos.initialRisk && pos.entry ? (pos.initialRisk / pos.entry) * (partial ? sellCost : pos.cost + sellCost * 0) : null;
  ctx.events.push({ kind: "trade", account: acctId, data: {
    action: partial ? "SELL_PART" : "SELL", inst: pos.inst, name: pos.name + (pos.option ? ` (${pos.option.type})` : ""), market: pos.market,
    qty: sellQty, price: exitPrice, entry: pos.entry, gbp: proceeds, cost: sellCost, fee, pnl,
    pnlPct: (pnl / sellCost) * 100, reason, heldHours: (Date.now() - pos.openedAt) / 3600e3,
  } });
  if (!partial) {
    const totalPnl = pnl + (pos.bankedPnl || 0);
    const origCost = sellCost + (pos.bankedCost || 0);
    L.recordClose(st.learn, { inst: pos.inst, pnl: totalPnl, cost: origCost, riskGbp: pos.initialRisk && pos.entry ? (pos.initialRisk / pos.entry) * origCost : 0, heldHours: (Date.now() - pos.openedAt) / 3600e3, reason });
  } else { pos.bankedCost = (pos.bankedCost || 0) + sellCost; }
  notice(st, ctx, acctId, `${partial ? "Banked part of" : "Sold"} ${pos.name} for ${gbp(proceeds)} (${pnl >= 0 ? "profit" : "loss"} ${gbp(Math.abs(pnl))}). ${reason}`, pnl >= 0 ? "win" : "loss");
}

async function onEntrySignal(st, ctx, acctId, prop, why) {
  const a = st.accounts[acctId];
  if (a.mode === "manual") {
    notice(st, ctx, acctId, `💡 Suggestion: buy ${prop.name}${prop.option ? ` (${prop.side})` : ""}. ${why}`, "recommend");
    return;
  }
  const [ok, msg] = canOpen(st, acctId);
  if (!ok) { notice(st, ctx, acctId, `Skipped ${prop.name}: ${msg}`, "warn"); return; }
  if (a.mode === "ask") {
    if (st.pending.some((p) => p.account === acctId && p.prop.instId === prop.instId)) return;
    st.pending.push({ id: uid(), ts: Date.now(), expires: Date.now() + 2 * 3600e3, account: acctId, kind: "buy", prop, why });
    notice(st, ctx, acctId, `🔔 Waiting for your OK: buy ${prop.name}. ${why}`, "ask");
    return;
  }
  try { await executeBuy(st, ctx, acctId, prop, why); }
  catch (e) { notice(st, ctx, acctId, `Couldn't buy ${prop.name}: ${e.message}`, "error"); }
}

async function onExitSignal(st, ctx, acctId, pos, reason, protective) {
  const a = st.accounts[acctId];
  // Protective exits (stop-loss, option risk rules) always run, in every mode.
  if (protective || a.mode === "auto") {
    try { await executeSell(st, ctx, acctId, pos.id, reason); }
    catch (e) { notice(st, ctx, acctId, `Couldn't sell ${pos.name}: ${e.message}`, "error"); }
  } else if (a.mode === "ask") {
    if (st.pending.some((p) => p.posId === pos.id)) return;
    st.pending.push({ id: uid(), ts: Date.now(), expires: Date.now() + 2 * 3600e3, account: acctId, kind: "sell", posId: pos.id, name: pos.name, why: reason });
    notice(st, ctx, acctId, `🔔 Waiting for your OK: sell ${pos.name}. ${reason}`, "ask");
  } else {
    notice(st, ctx, acctId, `💡 Suggestion: sell ${pos.name}. ${reason}`, "recommend");
  }
}

// ---------- the 5-minute heartbeat ----------
/** One-off: learn from trades closed before the adaptive layer existed. */
async function backfillLearning(st, ctx, fetchTrades) {
  if (st.learn.backfilled) return;
  st.learn.backfilled = true;
  try {
    const rows = await fetchTrades();
    const sells = rows.filter((t) => t.account === "demo" && t.data.action === "SELL").reverse(); // oldest first
    for (const t of sells) L.recordClose(st.learn, { inst: t.data.inst, pnl: t.data.pnl, cost: t.data.cost, riskGbp: 0, heldHours: t.data.heldHours, reason: t.data.reason });
    if (sells.length) notice(st, ctx, "demo", `The bot has studied its ${sells.length} earlier trades and will size and choose markets using what it learned.`, "info");
  } catch (e) { st.learn.backfilled = false; }
}

export async function tick(st, ctx, deps = {}) {
  const s = st.settings;
  if (deps.fetchTrades) await backfillLearning(st, ctx, deps.fetchTrades);
  st.errors = {};
  const enabled = INSTRUMENTS.filter((i) => s.enabled[i.id] !== false);
  const need = new Set();
  enabled.forEach((i) => need.add(i.market === "option" ? i.underlying : i.id));
  for (const a of Object.values(st.accounts)) a.positions.forEach((p) => need.add(p.underlying || p.inst));

  try {
    const [u, e] = await Promise.all([yahooPrice("GBPUSD=X"), yahooPrice("EURGBP=X")]);
    st.fx = { USD: 1 / u.price, EUR: e.price };
  } catch (e) { st.errors.fx = e.message; }

  const newCandle = {};
  await Promise.all([...need].map(async (id) => {
    const inst = byId[id];
    try {
      const last = st.lastCandle[id];
      const wantCandles = !last || !st.analysis[id]?.ok || Date.now() >= last + 2 * INTERVAL;
      const res = inst.kraken
        ? await (wantCandles ? krakenCandles(inst.kraken) : krakenPrice(inst.kraken))
        : await (wantCandles ? yahooCandles(inst.yahoo) : yahooPrice(inst.yahoo));
      const f = inst.market === "forex" ? 1 : toGbpFactor(res.currency, st.fx);
      st.prices[id] = { price: res.price * f, raw: res.price, currency: inst.market === "forex" ? "rate" : res.currency, ts: Date.now() };
      if (res.candles) {
        const c = f === 1 ? res.candles : res.candles.map((x) => ({ ts: x.ts, open: x.open * f, high: x.high * f, low: x.low * f, close: x.close * f }));
        const an = analyse(c);
        const lastTs = c.length ? c[c.length - 1].ts : null;
        if (an.ok && lastTs !== last) newCandle[id] = true;
        st.lastCandle[id] = lastTs;
        st.analysis[id] = { ...an, at: Date.now() };
      }
    } catch (e) { st.errors[id] = e.message; }
  }));

  // Real-money balance
  const live = st.accounts.live;
  if (live.enabled && kraken.krakenConfigured()) {
    try { live.cash = kraken.gbpFromBalances(await kraken.balances()); live.balanceAt = Date.now(); live.error = null; }
    catch (e) { live.error = e.message; }
  }

  // Expire old approval requests
  const now = Date.now();
  st.pending = st.pending.filter((p) => {
    if (p.expires > now) return true;
    notice(st, ctx, p.account, `Approval request for ${p.prop?.name || p.name} expired (not answered within 2 hours).`, "warn");
    return false;
  });

  for (const acctId of ["demo", "live"]) {
    const a = st.accounts[acctId];
    if (acctId === "live" && !(a.enabled && kraken.krakenConfigured())) continue;
    guardUpdate(a.guard, equity(st, acctId), s);

    for (const pos of [...a.positions]) {
      pos.lastValue = posValue(st, pos);
      let reason = null, protective = false;
      if (pos.market === "option") {
        const an = st.analysis[pos.underlying];
        const daysLeft = (pos.option.expiry - now) / DAY;
        if (pos.lastValue <= pos.cost * 0.5) { reason = "The option lost half its value, so the loss is cut here."; protective = true; }
        else if (pos.lastValue >= pos.cost * 2) { reason = "The option doubled, so the profit is taken."; protective = true; }
        else if (daysLeft < 1) { reason = "The option is about to expire."; protective = true; }
        else if (newCandle[pos.underlying] && an?.ok && (pos.option.type === "call" ? an.exitLong : an.exitShort)) reason = "The trend turned against this option.";
      } else {
        const price = st.prices[pos.inst]?.price;
        if (price != null && pos.stop && price <= pos.stop) { reason = `Stop-loss reached (${gbp(pos.stop)}), protecting the account.`; protective = true; }
        else {
          if (price != null && pos.market !== "option") {
            const ex = L.adaptiveExits(pos, price, st.analysis[pos.inst]);
            if (ex.action === "partial") {
              try { await executeSell(st, ctx, acctId, pos.id, ex.why, ex.fraction); pos.stop = Math.max(pos.stop ?? 0, ex.newStop); pos.breakevenDone = true; }
              catch (e) { notice(st, ctx, acctId, `Couldn't bank part of ${pos.name}: ${e.message}`, "error"); }
            } else if (ex.action === "breakeven") {
              pos.stop = ex.newStop; pos.breakevenDone = true;
              notice(st, ctx, acctId, `${pos.name}: ${ex.why}`, "info");
            }
          }
          if (newCandle[pos.inst] && st.analysis[pos.inst]?.ok) {
            const an = st.analysis[pos.inst];
            pos.stop = trailStop(pos.stop, an.close, an.atr);
            if (an.exitLong) reason = "The uptrend has ended.";
          }
        }
      }
      if (reason) await onExitSignal(st, ctx, acctId, pos, reason, protective);
    }

    for (const inst of enabled) {
      if (acctId === "live" && !MARKETS[inst.market].realMoney) continue;
      if (a.positions.some((p) => p.inst === inst.id)) continue;
      const dataId = inst.market === "option" ? inst.underlying : inst.id;
      const an = st.analysis[dataId];
      if (!newCandle[dataId] || !an?.ok) continue;
      let side = null;
      if (inst.market === "option") side = an.newUp ? "call" : an.newDown ? "put" : null;
      else if (an.newUp) side = "long";
      if (!side) continue;
      const rg = L.regime(an);
      if (!rg.tradeable) { if (acctId === "demo") st.skips = [...(st.skips || []).slice(-19), { ts: now, inst: inst.id, why: rg.why }]; continue; }
      const allowed = L.marketAllowed(st.learn, inst.id);
      if (!allowed.ok) { notice(st, ctx, acctId, `Skipped ${inst.name}: ${allowed.why}`, "warn"); continue; }
      try {
        const prop = buildProposal(st, acctId, inst, side);
        if (prop.sizeGbp < s.minOrder) { notice(st, ctx, acctId, `Signal on ${inst.name}, but the trade would be under ${gbp(s.minOrder)}, so it was skipped.`, "warn"); continue; }
        let why = side === "put" ? "A new downtrend started on the share price. A put option gains if the price keeps falling." : side === "call" ? "A new uptrend started on the share price. A call option gains if the price keeps rising." : "A new uptrend just started.";
        if (prop.adapt?.why?.length) why += " " + prop.adapt.why.join(" ");
        await onEntrySignal(st, ctx, acctId, prop, why);
      } catch (e) { notice(st, ctx, acctId, `Signal on ${inst.name} couldn't be processed: ${e.message}`, "error"); }
    }
  }

  if (now - (st.lastSnapshot || 0) >= 3600e3) {
    st.lastSnapshot = now;
    ctx.events.push({ kind: "snapshot", account: "demo", data: { equity: equity(st, "demo") } });
    if (live.enabled && kraken.krakenConfigured()) ctx.events.push({ kind: "snapshot", account: "live", data: { equity: equity(st, "live") } });
  }
  st.lastTick = new Date().toISOString();
  st.tickCount = (st.tickCount || 0) + 1;
  return { ok: true, errors: st.errors };
}

// ---------- your buttons ----------
const ACCTS = ["demo", "live"];
function money(x) {
  const n = Number(x);
  if (!Number.isFinite(n) || n <= 0 || n > 1e6) throw new Error("Please enter a valid amount.");
  return Math.round(n * 100) / 100;
}

export async function action(st, ctx, body) {
  const acctId = ACCTS.includes(body.account) ? body.account : "demo";
  const a = st.accounts[acctId];
  switch (body.type) {
    case "setMode":
      if (!["auto", "ask", "manual"].includes(body.mode)) throw new Error("Unknown mode");
      a.mode = body.mode;
      notice(st, ctx, acctId, `Trading style changed to ${({ auto: "Automatic", ask: "Ask me", manual: "Suggest" })[body.mode]}.`, "info");
      return { ok: true };

    case "approve": case "reject": {
      const p = st.pending.find((x) => x.id === body.id);
      if (!p) throw new Error("That request has already been handled or expired.");
      st.pending = st.pending.filter((x) => x.id !== body.id);
      if (body.type === "reject") { notice(st, ctx, p.account, `You declined: ${p.kind} ${p.prop?.name || p.name}.`, "info"); return { ok: true }; }
      if (p.kind === "sell") { await executeSell(st, ctx, p.account, p.posId, "Approved by you. " + p.why); return { ok: true }; }
      const [ok, msg] = canOpen(st, p.account);
      if (!ok) throw new Error(msg);
      const inst = byId[p.prop.instId];
      const fresh = buildProposal(st, p.account, inst, p.prop.side, p.prop.sizeGbp);
      await executeBuy(st, ctx, p.account, fresh, "Approved by you. " + p.why);
      return { ok: true };
    }

    case "buy": {
      const inst = byId[body.instId];
      if (!inst) throw new Error("Unknown market");
      if (acctId === "live" && !MARKETS[inst.market].realMoney) throw new Error("Real-money trading in the app is crypto only. Use the broker link for this one.");
      const [ok, msg] = canOpen(st, acctId);
      if (!ok) throw new Error(msg);
      const side = inst.market === "option" ? (body.side === "put" ? "put" : "call") : "long";
      const prop = buildProposal(st, acctId, inst, side, money(body.amount));
      await executeBuy(st, ctx, acctId, prop, "Opened by you.");
      return { ok: true };
    }

    case "sell":
      await executeSell(st, ctx, acctId, body.posId, "Closed by you.");
      return { ok: true };

    case "deposit": {
      if (acctId !== "demo") throw new Error("Real money is added on Kraken (bank transfer). The app picks it up automatically.");
      const amt = money(body.amount);
      a.cash += amt; a.deposited += amt; shiftGuard(a.guard, amt);
      ctx.events.push({ kind: "cash", account: "demo", data: { type: "deposit", amount: amt } });
      notice(st, ctx, "demo", `Added ${gbp(amt)} of demo money.`, "info");
      return { ok: true };
    }

    case "withdraw": {
      if (acctId !== "demo") throw new Error("Real money is withdrawn on Kraken.");
      const amt = body.all ? Math.floor(a.cash * 100) / 100 : money(body.amount);
      if (amt > a.cash + 1e-9) throw new Error(`Only ${gbp(a.cash)} is free. Close some trades first or use Cash out.`);
      if (amt <= 0) throw new Error("There's no free cash to withdraw.");
      a.cash -= amt; a.withdrawn += amt; shiftGuard(a.guard, -amt);
      ctx.events.push({ kind: "cash", account: "demo", data: { type: "withdraw", amount: amt } });
      notice(st, ctx, "demo", `Withdrew ${gbp(amt)} of demo money.`, "info");
      return { ok: true };
    }

    case "cashOut": {
      const ids = a.positions.map((p) => p.id);
      for (const id of ids) await executeSell(st, ctx, acctId, id, "Cash out.");
      st.pending = st.pending.filter((p) => p.account !== acctId);
      if (acctId === "demo") {
        const amt = Math.floor(a.cash * 100) / 100;
        if (amt > 0) {
          a.cash -= amt; a.withdrawn += amt; shiftGuard(a.guard, -amt);
          ctx.events.push({ kind: "cash", account: "demo", data: { type: "withdraw", amount: amt, cashOut: true } });
        }
        notice(st, ctx, "demo", `Cash out complete: all trades closed and ${gbp(amt)} withdrawn.`, "info");
      } else {
        notice(st, ctx, "live", `Cash out complete: everything is back in pounds on Kraken (${gbp(a.cash)}). Withdraw it to your bank on Kraken.`, "info");
      }
      return { ok: true };
    }

    case "resetDemo": {
      const amt = money(body.amount || 50);
      st.accounts.demo = { cash: amt, deposited: amt, withdrawn: 0, realized: 0, positions: [], mode: a.mode || "auto", guard: { peak: null, day: null, dayStart: null, halted: false, reason: "" } };
      st.pending = st.pending.filter((p) => p.account !== "demo");
      ctx.events.push({ kind: "cash", account: "demo", data: { type: "reset", amount: amt } });
      notice(st, ctx, "demo", `Demo account restarted with ${gbp(amt)}.`, "info");
      return { ok: true };
    }

    case "clearHalt":
      a.guard.halted = false; a.guard.reason = ""; a.guard.peak = equity(st, acctId);
      notice(st, ctx, acctId, "Safety stop cleared. The bot may open trades again.", "info");
      return { ok: true };

    case "enableLive":
      if (body.enabled && !kraken.krakenConfigured()) throw new Error("Connect Kraken first (Settings → Connect Kraken).");
      st.accounts.live.enabled = !!body.enabled;
      notice(st, ctx, "live", body.enabled ? "Real-money trading switched ON." : "Real-money trading switched OFF.", body.enabled ? "warn" : "info");
      return { ok: true };

    case "toggleInstrument":
      if (!byId[body.instId]) throw new Error("Unknown market");
      st.settings.enabled[body.instId] = !!body.enabled;
      return { ok: true };

    case "settings": {
      const allowed = { riskPerTrade: [0.005, 0.05], maxPositionPct: [0.05, 1], maxOpen: [1, 15], minOrder: [1, 1000], dailyLoss: [0.01, 0.5], maxDrawdown: [0.05, 0.9] };
      for (const [k, [lo, hi]] of Object.entries(allowed)) {
        if (body.settings?.[k] == null) continue;
        const v = Number(body.settings[k]);
        if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${k} must be between ${lo} and ${hi}`);
        st.settings[k] = v;
      }
      return { ok: true };
    }

    case "runNow":
      return tick(st, ctx);

    default:
      throw new Error("Unknown action");
  }
}

// ---------- what the screen shows ----------
export function view(st) {
  const accounts = {};
  for (const id of ACCTS) {
    const a = st.accounts[id];
    const positions = a.positions.map((p) => {
      const value = posValue(st, p);
      const price = p.market === "option" ? value / p.qty : st.prices[p.inst]?.price;
      const rNow = p.initialRisk && price ? (price - p.entry) / p.initialRisk : null;
      return { ...p, value, pnl: value - p.cost + (p.bankedPnl || 0), pnlPct: ((value - p.cost) / p.cost) * 100, price, rNow };
    });
    const invested = positions.reduce((s, p) => s + p.value, 0);
    const unrealized = positions.reduce((s, p) => s + p.pnl, 0);
    const eq = a.cash + invested;
    const [ok, why] = canOpen(st, id);
    accounts[id] = {
      id, mode: a.mode, cash: a.cash, invested, equity: eq, unrealized, realized: a.realized || 0,
      totalPnl: id === "demo" ? eq - (a.deposited - a.withdrawn) : (a.realized || 0) + unrealized,
      deposited: a.deposited, withdrawn: a.withdrawn, positions, guard: a.guard, canOpen: ok, blockedReason: why,
      enabled: id === "demo" ? true : a.enabled, connected: id === "demo" ? true : kraken.krakenConfigured(),
      error: a.error || null, balanceAt: a.balanceAt || null,
    };
  }
  const instruments = INSTRUMENTS.map((i) => {
    const dataId = i.market === "option" ? i.underlying : i.id;
    return {
      ...i, enabled: st.settings.enabled[i.id] !== false,
      price: st.prices[dataId]?.price ?? null, priceTs: st.prices[dataId]?.ts ?? null,
      analysis: st.analysis[dataId] || null, error: st.errors?.[dataId] || null,
      links: brokerLinks(i), realMoney: MARKETS[i.market].realMoney,
    };
  });
  return {
    accounts, instruments, markets: MARKETS, settings: st.settings, pending: st.pending, notices: st.notices,
    lastTick: st.lastTick, tickCount: st.tickCount, errors: st.errors, fx: st.fx,
    kraken: kraken.krakenInfo(),
    insights: L.insights(st.learn), skips: st.skips || [],
    regimes: Object.fromEntries(Object.entries(st.analysis).map(([k, an]) => [k, L.regime(an)])),
  };
}
