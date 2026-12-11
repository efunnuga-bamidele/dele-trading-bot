"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  House, ChartCandlestick, History as HistoryIcon, Wallet, BookOpen, Settings as SettingsIcon, Bot, BellRing, Lightbulb,
  RefreshCw, ArrowUpRight, ArrowDownRight, ShieldCheck, ShieldAlert, X, ExternalLink, Check, Plus, Minus, LogOut,
  KeyRound, Eye, EyeOff, Unplug, CircleCheck, TriangleAlert, Banknote, Landmark, ChevronDown, Info, Sparkles, Lock,
} from "lucide-react";

import { fmt, gbp, signed, pct, tone, ago, when, price, initials, trendWord } from "./fmt";
import { Insights, Learn } from "./extra";

const STYLES = [
  { id: "auto", icon: Bot, label: "Automatic", note: "The bot buys and sells on its own, inside your safety limits." },
  { id: "ask", icon: BellRing, label: "Ask me", note: "The bot finds trades and waits for your Approve. Requests expire after 2 hours." },
  { id: "manual", icon: Lightbulb, label: "Suggest", note: "The bot only suggests; you decide. Stop-losses still protect open trades." },
];

async function api(path, body) {
  const r = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  if (r.status === 401 && path !== "/api/kraken") { window.location.href = "/login"; return {}; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Something went wrong (${r.status})`);
  return j;
}

/* ================= app shell ================= */
export default function App() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("home");
  const [acct, setAcct] = useState("demo");
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(null);

  const load = useCallback(async () => {
    try { setData(await api("/api/state")); setErr(""); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4200); return () => clearTimeout(t); }, [toast]);

  const notify = (text, ok = true) => setToast({ text, ok });
  const act = async (body, okMsg) => {
    setBusy(true);
    try { await api("/api/action", { account: acct, ...body }); if (okMsg) notify(okMsg); await load(); return true; }
    catch (e) { notify(e.message, false); return false; }
    finally { setBusy(false); }
  };

  if (!data) return <Loading err={err} retry={load} />;

  const A = data.accounts[acct];
  const p = { data, A, acct, act, busy, setSheet, setTab, notify, load };
  const tabs = [["home", House, "Home"], ["markets", ChartCandlestick, "Markets"], ["insights", Sparkles, "Insights"], ["history", HistoryIcon, "History"], ["funds", Wallet, "Funds"], ["settings", SettingsIcon, "More"]];

  return (
    <div className="wrap">
      <header className="head">
        <Mark />
        <div>
          <div className="title">Dele's Trading</div>
          <div className="status"><i className={`dot ${data.lastTick ? "" : "idle"}`} />Bot checked {ago(data.lastTick)}</div>
        </div>
        <div className="acct" role="tablist" aria-label="Account">
          <button role="tab" aria-selected={acct === "demo"} className={acct === "demo" ? "on" : ""} onClick={() => setAcct("demo")}>Demo</button>
          <button role="tab" aria-selected={acct === "live"} className={acct === "live" ? "on real" : ""} onClick={() => setAcct("live")}>Real £</button>
        </div>
      </header>

      {acct === "live" && !A.enabled && (
        <div className="callout warn" style={{ marginBottom: 12 }}>
          <Lock size={16} />
          <div>Real-money trading is off, so this view is read-only. {data.kraken?.connected ? "Switch it on in Settings when you're ready." : <>Connect Kraken in <a href="#" onClick={(e) => { e.preventDefault(); setTab("settings"); }}>Settings</a> first.</>}</div>
        </div>
      )}

      {tab === "home" && <Home {...p} />}
      {tab === "markets" && <Markets {...p} />}
      {tab === "history" && <History {...p} />}
      {tab === "funds" && <Funds {...p} />}
      {tab === "insights" && <Insights {...p} />}
      {tab === "settings" && <><Settings {...p} /><div className="section"><Learn /></div></>}

      <nav className="nav">
        {tabs.map(([id, Icon, label]) => (
          <button key={id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => { setTab(id); window.scrollTo(0, 0); }}>
            <Icon size={21} strokeWidth={tab === id ? 2.2 : 1.8} />{label}
          </button>
        ))}
      </nav>

      {sheet?.type === "inst" && <InstrumentSheet {...p} inst={data.instruments.find((i) => i.id === sheet.id)} close={() => setSheet(null)} />}
      {sheet?.type === "buy" && <BuySheet {...p} {...sheet} close={() => setSheet(null)} />}
      {toast && <div className="toast" role="status">{toast.ok ? <CircleCheck size={17} /> : <TriangleAlert size={17} />}{toast.text}</div>}
    </div>
  );
}

function Loading({ err, retry }) {
  return (
    <div className="wrap">
      <header className="head"><Mark /><div className="title">Dele's Trading</div></header>
      {err ? (
        <div className="surface pad" style={{ marginTop: 20 }}>
          <h2 style={{ fontSize: 17, margin: "0 0 6px" }}>Almost there</h2>
          <p className="muted">{err}</p>
          <button className="btn primary" onClick={retry}><RefreshCw size={16} />Try again</button>
        </div>
      ) : (
        <>
          <div className="skeleton" style={{ height: 250, borderRadius: 22 }} />
          <div className="skeleton" style={{ height: 70, marginTop: 18 }} />
          <div className="skeleton" style={{ height: 140, marginTop: 18 }} />
        </>
      )}
    </div>
  );
}

/* ================= graphics ================= */
function Mark() {
  return (
    <svg className="mark" viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="10" fill="#13233a" />
      <path d="M8 22a9 9 0 0 1 18 0" fill="none" stroke="#2c4466" strokeWidth="3" strokeLinecap="round" />
      <path d="M8 22a9 9 0 0 1 13.5-7.8" fill="none" stroke="#d9a441" strokeWidth="3" strokeLinecap="round" />
      <path d="M17 22 L22.5 15.5" stroke="#e9eef6" strokeWidth="2" strokeLinecap="round" />
      <circle cx="17" cy="22" r="2.2" fill="#e9eef6" />
    </svg>
  );
}

/** Pressure-gauge style dial: how much of the safety-stop allowance has been used. */
function SafetyGauge({ guard, limit }) {
  const dd = guard?.peak > 0 && guard?.current != null ? Math.max(0, 1 - guard.current / guard.peak) : 0;
  const used = Math.min(1, dd / limit);
  const a0 = Math.PI, a = Math.PI - used * Math.PI;
  const R = 34, cx = 46, cy = 44;
  const pt = (ang) => [cx + R * Math.cos(ang), cy - R * Math.sin(ang)];
  const [x1, y1] = pt(a0), [x2, y2] = pt(a);
  const [nx, ny] = [cx + (R - 9) * Math.cos(a), cy - (R - 9) * Math.sin(a)];
  const col = guard?.halted ? "var(--loss-on-plate)" : used > 0.7 ? "var(--loss-on-plate)" : "var(--brass-on-plate)";
  return (
    <div className="gauge" title="Distance to the automatic safety stop">
      <svg viewBox="0 0 92 54" width="92" height="54" aria-label={`Safety stop: ${(used * 100).toFixed(0)}% of allowance used`}>
        <path d={`M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy}`} fill="none" stroke="var(--plate-line)" strokeWidth="6" strokeLinecap="round" />
        {used > 0.005 && <path d={`M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}`} fill="none" stroke={col} strokeWidth="6" strokeLinecap="round" />}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => { const g = Math.PI - t * Math.PI; return <line key={t} x1={cx + (R + 5) * Math.cos(g)} y1={cy - (R + 5) * Math.sin(g)} x2={cx + (R + 8) * Math.cos(g)} y2={cy - (R + 8) * Math.sin(g)} stroke="var(--plate-mute)" strokeWidth="1.2" />; })}
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--plate-text)" strokeWidth="2" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="3.2" fill="var(--plate-text)" />
      </svg>
      <small>{guard?.halted ? "Safety stop on" : `${(dd * 100).toFixed(1)}% below best`}</small>
    </div>
  );
}

/** Single-series area chart with a hover/touch crosshair. */
function ValueChart({ points, onPlate = true }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  if (!points || points.length < 2) return <div className="chart-empty">The value chart fills in as the bot runs. One point is added each hour.</div>;
  const W = 340, H = 110, pad = 6;
  const vs = points.map((p) => p.v), min = Math.min(...vs), max = Math.max(...vs), rng = max - min || Math.max(1, max * 0.01);
  const x = (i) => (i / (points.length - 1)) * W;
  const y = (v) => H - pad - ((v - min) / rng) * (H - pad * 2);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const up = vs[vs.length - 1] >= vs[0];
  const col = onPlate ? (up ? "var(--gain-on-plate)" : "var(--loss-on-plate)") : up ? "var(--gain)" : "var(--loss)";
  const move = (e) => {
    const r = ref.current.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round((cx / r.width) * (points.length - 1)))));
  };
  const h = hover != null ? points[hover] : null;
  return (
    <div className="chart" ref={ref} onMouseMove={move} onTouchMove={move} onTouchStart={move} onMouseLeave={() => setHover(null)} onTouchEnd={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Account value over time">
        <defs>
          <linearGradient id="vfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={col} stopOpacity="0.32" />
            <stop offset="100%" stopColor={col} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line}L${W},${H}L0,${H}Z`} fill="url(#vfill)" />
        <path d={line} fill="none" stroke={col} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {h && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="var(--plate-mute)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      </svg>
      {h && (
        <>
          <span style={{ position: "absolute", left: `${(hover / (points.length - 1)) * 100}%`, top: `${(y(h.v) / H) * 100}%`, width: 10, height: 10, marginLeft: -5, marginTop: -5, borderRadius: "50%", background: col, boxShadow: "0 0 0 2px var(--plate)" }} />
          <div className="tip" style={{ left: `${Math.min(85, Math.max(15, (hover / (points.length - 1)) * 100))}%` }}>{gbp(h.v)}<span>{when(h.t)}</span></div>
        </>
      )}
    </div>
  );
}

function Spark({ values, w = 64, h = 26 }) {
  if (!values || values.length < 2) return <svg width={w} height={h} />;
  const min = Math.min(...values), max = Math.max(...values), r = max - min || 1;
  const d = values.map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - min) / r) * (h - 4)).toFixed(1)}`).join("");
  const up = values[values.length - 1] >= values[0];
  return <svg width={w} height={h} aria-hidden="true"><path d={d} fill="none" stroke={up ? "var(--gain)" : "var(--loss)"} strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}

function Avatar({ inst }) {
  return <div className={`avatar av-${inst.market}`} aria-hidden="true">{initials(inst)}</div>;
}

function Change({ n, suffix }) {
  const t = tone(n);
  const Icon = n >= 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={`pill ${t}`}>{t !== "flat" && <Icon size={13} strokeWidth={2.4} />}{suffix ? suffix(n) : pct(n)}</span>;
}

/* ================= Home ================= */
function Home({ data, A, acct, act, busy, setSheet }) {
  const [range, setRange] = useState("week");
  const pending = data.pending.filter((p) => p.account === acct);
  const notices = data.notices.filter((n) => n.account === acct).slice(0, 10);
  const points = useMemo(() => {
    const all = data.snapshots.filter((s) => s.account === acct).map((s) => ({ t: s.ts, v: s.data.equity })).reverse();
    const cut = { day: 864e5, week: 7 * 864e5, all: Infinity }[range];
    const now = Date.now();
    let pts = all.filter((p) => now - new Date(p.t).getTime() <= cut);
    if (pts.length < 2) pts = all;
    if (pts.length) pts.push({ t: new Date().toISOString(), v: A.equity });
    return pts;
  }, [data.snapshots, acct, range, A.equity]);
  const base = acct === "demo" ? A.deposited - A.withdrawn : A.equity - A.totalPnl;
  const changePct = base > 0 ? (A.totalPnl / base) * 100 : 0;
  const [pounds, pence] = fmt(A.equity).split(".");
  const style = STYLES.find((s) => s.id === A.mode) || STYLES[0];
  const instById = Object.fromEntries(data.instruments.map((i) => [i.id, i]));

  return (
    <>
      <section className="plate" aria-label="Account summary">
        <div className="plate-top">
          <div>
            <div className="plate-label">{acct === "demo" ? "Demo account (practice money)" : "Real account on Kraken"}</div>
            <div className="value">£{pounds}<span className="pence">.{pence}</span></div>
            <div className={`change on-plate ${tone(A.totalPnl)}`}>
              {A.totalPnl >= 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
              <span style={{ whiteSpace: "nowrap" }}>{signed(A.totalPnl)} ({pct(changePct)})</span>
            </div>
            <div className="plate-label" style={{ marginTop: 1 }}>{acct === "demo" ? "since you started" : "from bot trades"}</div>
          </div>
          <SafetyGauge guard={{ ...A.guard, current: A.equity }} limit={data.settings.maxDrawdown} />
        </div>
        <div className="ranges" role="tablist" aria-label="Chart range">
          {[["day", "Day"], ["week", "Week"], ["all", "All"]].map(([id, l]) => <button key={id} className={range === id ? "on" : ""} onClick={() => setRange(id)}>{l}</button>)}
        </div>
        <ValueChart points={points} />
        <div className="readouts">
          <div><span>Free cash</span><b>{gbp(A.cash)}</b></div>
          <div><span>In trades</span><b>{gbp(A.invested)}</b></div>
          <div><span>Open P/L</span><b className={`on-plate ${tone(A.unrealized)}`}>{signed(A.unrealized)}</b></div>
        </div>
      </section>

      {A.guard?.halted && (
        <div className="callout danger" style={{ marginTop: 14 }}>
          <ShieldAlert size={17} />
          <div><b>The safety stop is on.</b> {A.guard.reason} No new trades will open until you review things and clear it in Settings. Open trades keep their stop-losses.</div>
        </div>
      )}

      {pending.length > 0 && (
        <div className="section">
          <div className="section-head"><h2>Waiting for your approval</h2><span className="aside">{pending.length}</span></div>
          <div className="surface approval">
            {pending.map((p) => (
              <div key={p.id} className="pad" style={{ borderTop: "1px solid var(--line-2)" }}>
                <div style={{ fontWeight: 600 }}>{p.kind === "buy" ? "Buy" : "Sell"} {p.prop?.name || p.name}{p.prop?.option ? ` (${p.prop.side})` : ""}{p.prop ? `, about ${gbp(p.prop.sizeGbp)}` : ""}</div>
                <p className="small muted" style={{ margin: "3px 0 10px" }}>{p.why} Expires in {Math.max(1, Math.round((p.expires - Date.now()) / 60000))} min.</p>
                <div className="btns">
                  <button className="btn primary sm" disabled={busy} onClick={() => act({ type: "approve", id: p.id }, p.kind === "buy" ? "Bought" : "Sold")}><Check size={15} />Approve</button>
                  <button className="btn sm" disabled={busy} onClick={() => act({ type: "reject", id: p.id }, "Declined")}>Decline</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="section">
        <div className="section-head"><h2>Trading style</h2></div>
        <div className="surface">
          <div className="styles" role="radiogroup" aria-label="Trading style">
            {STYLES.map(({ id, icon: Icon, label }) => (
              <button key={id} role="radio" aria-checked={A.mode === id} className={A.mode === id ? "on" : ""} disabled={busy} onClick={() => A.mode !== id && act({ type: "setMode", mode: id }, `Style set to ${label}`)}>
                <Icon size={19} />{label}
              </button>
            ))}
          </div>
          <div className="styles-note">{style.note}</div>
        </div>
      </div>

      <div className="section">
        <div className="section-head"><h2>Open trades</h2><span className="aside">{A.positions.length} of {data.settings.maxOpen}</span></div>
        <div className="surface">
          {A.positions.length === 0 && <div className="pad small muted">No open trades. The bot is watching and will act when a clear trend starts.</div>}
          {A.positions.map((p) => {
            const inst = instById[p.inst] || { id: p.inst, market: p.market };
            return (
              <button key={p.id} className="row" onClick={() => setSheet({ type: "inst", id: p.inst })}>
                <Avatar inst={inst} />
                <div className="grow">
                  <div className="name">{p.name}{p.option ? ` ${p.option.type}` : ""}</div>
                  <div className="sub">Paid {gbp(p.cost)}{p.stop ? `, stop-loss ${price(inst, p.stop)}` : p.option ? `, expires ${new Date(p.option.expiry).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</div>
                </div>
                <div className="end"><b>{gbp(p.value)}</b><Change n={p.pnlPct} /></div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>Activity</h2>
          <button className="btn ghost sm" disabled={busy} onClick={() => act({ type: "runNow" }, "Markets checked")}><RefreshCw size={15} className={busy ? "spin" : ""} />Check now</button>
        </div>
        <div className="surface feed">
          {notices.length === 0 && <div className="pad small muted">The bot checks the markets every 5 minutes. What it does will show up here.</div>}
          {notices.map((n) => <FeedItem key={n.id} n={n} />)}
        </div>
      </div>
    </>
  );
}

function FeedItem({ n }) {
  const I = { buy: Plus, win: ArrowUpRight, loss: ArrowDownRight, ask: BellRing, recommend: Lightbulb, warn: TriangleAlert, error: TriangleAlert }[n.type] || Info;
  return (
    <div className="item">
      <div className={`ic ${n.type}`}><I size={14} /></div>
      <div><time>{when(n.ts)}</time>{n.text}</div>
    </div>
  );
}

/* ================= Markets ================= */
function Markets({ data, setSheet }) {
  const [m, setM] = useState("all");
  const list = data.instruments.filter((i) => m === "all" || i.market === m);
  return (
    <>
      <div className="filters" role="tablist" aria-label="Market type">
        <button className={m === "all" ? "on" : ""} onClick={() => setM("all")}>All</button>
        {Object.entries(data.markets).map(([k, v]) => <button key={k} className={m === k ? "on" : ""} onClick={() => setM(k)}>{v.label}</button>)}
      </div>
      <div className="surface">
        {list.map((i) => {
          const an = i.analysis;
          return (
            <button key={i.id} className="row" onClick={() => setSheet({ type: "inst", id: i.id })} style={{ opacity: i.enabled ? 1 : 0.5 }}>
              <Avatar inst={i} />
              <div className="grow">
                <div className="name">{i.name}</div>
                <div className="sub">{an?.ok ? trendWord(an) : i.error ? "Price feed paused" : "Gathering data"}{an?.ok && data.regimes?.[i.market === "option" ? i.underlying : i.id]?.kind === "choppy" ? ", choppy" : ""}{i.realMoney ? "" : ", demo"}</div>
              </div>
              <Spark values={an?.spark} w={52} />
              <div className="end" style={{ minWidth: 78 }}>
                <b>{price(i, i.price)}</b>
                {an?.ok ? <Change n={an.change24} /> : <span className="pill flat">—</span>}
              </div>
            </button>
          );
        })}
      </div>
      <p className="tiny faint" style={{ margin: "10px 4px" }}>The outlook describes the current price trend. Markets can turn at any time, which is why every trade carries a safety exit.</p>
    </>
  );
}

function InstrumentSheet({ inst, data, A, acct, act, busy, setSheet, close }) {
  if (!inst) return null;
  const an = inst.analysis;
  const held = A.positions.find((p) => p.inst === inst.id);
  const tradeable = acct === "demo" || (inst.realMoney && A.enabled);
  const tcol = an?.trend === "up" ? "var(--gain)" : an?.trend === "down" ? "var(--loss)" : "var(--brass)";
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={inst.name}>
        <div className="grabber" />
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <Avatar inst={inst} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 650, fontSize: 17 }}>{inst.name}</div>
            <div className="small muted">{data.markets[inst.market].label}{inst.realMoney ? ", real money via Kraken" : ", demo in the app"}</div>
          </div>
          <button className="icon-btn" onClick={close} aria-label="Close"><X size={18} /></button>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", gap: 10, margin: "16px 0 6px" }}>
          <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.03em" }}>{price(inst, inst.price)}</div>
          {an?.ok && <div style={{ marginBottom: 6 }}><Change n={an.change24} /></div>}
          {inst.market === "option" && <div className="small muted" style={{ marginBottom: 7 }}>share price</div>}
        </div>
        {an?.ok && <Spark values={an.spark} w={340} h={64} />}

        {an?.ok ? (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, marginBottom: 5 }}>
              <b style={{ color: tcol }}>{an.outlook}</b><span className="muted">signal strength {an.strength}/100</span>
            </div>
            <div className="meter"><i style={{ width: `${an.strength}%`, background: tcol }} /></div>
            <p className="small muted" style={{ marginTop: 12 }}>{an.explain}</p>
            {(() => { const rg = data.regimes?.[inst.market === "option" ? inst.underlying : inst.id]; const ins = data.insights?.markets?.find((m) => m.id === inst.id);
              return <>
                {rg?.why && <div className={`callout ${rg.tradeable ? "info" : "warn"}`} style={{ marginTop: 6 }}><Info size={16} /><div><b>Market mood:</b> {rg.why}</div></div>}
                {ins && ins.trades > 0 && <p className="small muted" style={{ marginTop: 10 }}><b style={{ color: "var(--ink)" }}>The bot's record here:</b> {ins.trades} trades, {Math.round(ins.winRate * 100)}% won, {signed(ins.pnl)} overall. Status: <b>{ins.status}</b>{ins.status === "favoured" ? " (sizes up to 1.5x)" : ins.status === "cautious" ? " (half size)" : ins.status === "resting" ? " (no new trades for now)" : ins.status === "learning" ? " (needs a few more trades to judge)" : ""}.</p>}
              </>; })()}
            {inst.market !== "option" && <p className="small muted">A trade opened now would get a stop-loss around <b style={{ color: "var(--ink)" }}>{price(inst, an.stop)}</b>.</p>}
            {inst.market === "option" && <p className="small muted">Demo options are priced with the Black-Scholes model from the live share price, so treat them as close estimates.</p>}
          </div>
        ) : (
          <div className="callout info" style={{ marginTop: 12 }}><Info size={16} /><div>{inst.error ? `The price feed is paused: ${inst.error}. It retries every 5 minutes.` : an?.reason || "The bot is still gathering enough price history."}</div></div>
        )}

        {held && (
          <div className="callout ok" style={{ marginTop: 12 }}><Check size={16} /><div>You hold this in {acct === "demo" ? "demo" : "your real account"}: {gbp(held.value)} ({signed(held.pnl)}).</div></div>
        )}

        <div className="btns" style={{ marginTop: 16 }}>
          {held && (
            <button className="btn danger" disabled={busy || (acct === "live" && !A.enabled)} onClick={async () => { if (confirm(`Close ${held.name} at the market price?`) && await act({ type: "sell", posId: held.id }, "Trade closed")) close(); }}>Close trade</button>
          )}
          {tradeable && !held && inst.market !== "option" && (
            <button className={`btn ${acct === "live" ? "brass" : "primary"}`} disabled={busy} onClick={() => setSheet({ type: "buy", inst })}><Plus size={16} />Buy {acct === "demo" ? "in demo" : "with real £"}</button>
          )}
          {tradeable && !held && inst.market === "option" && <>
            <button className="btn primary" disabled={busy} onClick={() => setSheet({ type: "buy", inst, side: "call" })}><ArrowUpRight size={16} />Buy call</button>
            <button className="btn primary" disabled={busy} onClick={() => setSheet({ type: "buy", inst, side: "put" })}><ArrowDownRight size={16} />Buy put</button>
          </>}
          <button className="btn" disabled={busy} onClick={() => act({ type: "toggleInstrument", instId: inst.id, enabled: !inst.enabled }, inst.enabled ? "The bot will ignore this market" : "The bot will watch this market")}>
            {inst.enabled ? <><Eye size={16} />Bot is watching</> : <><EyeOff size={16} />Bot is ignoring</>}
          </button>
        </div>

        <div style={{ marginTop: 18 }}>
          <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>{inst.realMoney ? "Trade it yourself" : "Buy it for real"}</div>
          <div className="btns">
            {inst.links.map((l) => <a key={l.url} className="btn sm" href={l.url} target="_blank" rel="noreferrer">{l.label}<ExternalLink size={13} /></a>)}
          </div>
          {!inst.realMoney && <p className="tiny faint" style={{ marginTop: 8 }}>These open the broker's own website, where you place the trade yourself.</p>}
        </div>
      </div>
    </div>
  );
}

function BuySheet({ inst, side, acct, A, act, busy, close, data }) {
  const s = data.settings;
  const suggested = Math.max(s.minOrder, Math.min(A.equity * s.maxPositionPct, A.cash * 0.99));
  const [amt, setAmt] = useState(suggested > 0 ? suggested.toFixed(2) : "10");
  const n = Number(amt) || 0;
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Buy">
        <div className="grabber" />
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar inst={inst} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 650, fontSize: 17 }}>Buy {inst.name}{side ? ` ${side}` : ""}</div>
            <span className={`pill ${acct === "live" ? "brass" : "flat"}`}>{acct === "live" ? "Real money" : "Demo"}</span>
          </div>
          <button className="icon-btn" onClick={close} aria-label="Close"><X size={18} /></button>
        </div>
        {side && <div className="callout info" style={{ marginTop: 14 }}><Info size={16} /><div>{side === "call" ? "A call gains if the share price rises over the next 30 days." : "A put gains if the share price falls over the next 30 days."} The most you can lose is what you pay.</div></div>}
        <label htmlFor="amt">Amount to spend</label>
        <div className="amount"><span>£</span><input id="amt" type="number" inputMode="decimal" min="1" step="0.01" value={amt} onChange={(e) => setAmt(e.target.value)} /></div>
        <div className="chips">{[5, 10, 25].map((v) => <button key={v} onClick={() => setAmt(String(v))}>£{v}</button>)}<button onClick={() => setAmt(suggested.toFixed(2))}>Suggested</button></div>
        <p className="help">Free cash {gbp(A.cash)}. Estimated fee {gbp(s.fees[inst.market] * n)}.{inst.market !== "option" ? " A stop-loss is set automatically." : ""}{acct === "live" ? " This places a real market order on Kraken." : ""}</p>
        <button className={`btn block ${acct === "live" ? "brass" : "primary"}`} style={{ marginTop: 14 }} disabled={busy || !(n > 0)} onClick={async () => { if (await act({ type: "buy", instId: inst.id, side, amount: n }, `Bought ${gbp(n)} of ${inst.name}`)) close(); }}>
          {busy ? "Placing order…" : `Buy ${gbp(n)}`}
        </button>
      </div>
    </div>
  );
}

/* ================= History ================= */
function History({ data, acct }) {
  const [sel, setSel] = useState(null);
  const trades = data.trades.filter((t) => t.account === acct);
  const sells = trades.filter((t) => t.data.action === "SELL");
  const wins = sells.filter((t) => t.data.pnl > 0);
  const total = sells.reduce((s, t) => s + t.data.pnl, 0);
  const fees = trades.reduce((s, t) => s + (t.data.fee || 0), 0);
  const best = sells.reduce((b, t) => (b == null || t.data.pnl > b ? t.data.pnl : b), null);
  const worst = sells.reduce((b, t) => (b == null || t.data.pnl < b ? t.data.pnl : b), null);
  const cash = data.cash.filter((c) => c.account === acct);
  const bars = sells.slice(0, 30).reverse();
  const maxAbs = Math.max(0.01, ...bars.map((b) => Math.abs(b.data.pnl)));
  const unreal = data.accounts[acct].unrealized;
  return (
    <>
      <div className="section-head" style={{ marginTop: 4 }}><h2>Profit and loss</h2><span className="aside">{acct === "demo" ? "Demo" : "Real"}</span></div>
      <div className="surface">
        <div className="stats">
          <div><span>Closed trades</span><b className={tone(total)}>{signed(total)}</b></div>
          <div><span>Open trades</span><b className={tone(unreal)}>{signed(unreal)}</b></div>
          <div><span>Win rate</span><b>{sells.length ? `${Math.round((wins.length / sells.length) * 100)}%` : "—"}</b> <span className="tiny faint" style={{ display: "inline" }}>{wins.length} of {sells.length}</span></div>
          <div><span>Fees paid</span><b>{gbp(fees)}</b></div>
          <div><span>Best trade</span><b className="gain">{best != null ? signed(best) : "—"}</b></div>
          <div><span>Worst trade</span><b className="loss">{worst != null ? signed(worst) : "—"}</b></div>
        </div>
        {bars.length > 0 && (
          <div className="pad" style={{ borderTop: "1px solid var(--line-2)" }}>
            <div className="small muted" style={{ marginBottom: 6 }}>Last {bars.length} closed trades</div>
            <svg viewBox={`0 0 ${bars.length * 12} 80`} width="100%" height="80" preserveAspectRatio="none" role="img" aria-label="Profit or loss of each closed trade">
              <line x1="0" x2={bars.length * 12} y1="40" y2="40" stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              {bars.map((b, i) => {
                const h = Math.max(2, (Math.abs(b.data.pnl) / maxAbs) * 36);
                const up = b.data.pnl >= 0;
                return (
                  <g key={b.id} onClick={() => setSel(b)} style={{ cursor: "pointer" }}>
                    <rect x={i * 12} y="0" width="12" height="80" fill="transparent" />
                    <rect x={i * 12 + 2} y={up ? 40 - h : 40} width="8" height={h} rx="2" fill={up ? "var(--gain)" : "var(--loss)"} opacity={sel && sel.id !== b.id ? 0.4 : 1} />
                  </g>
                );
              })}
            </svg>
            <div className="tiny muted" style={{ minHeight: 18, marginTop: 4 }}>{sel ? `${sel.data.name}: ${signed(sel.data.pnl)} (${pct(sel.data.pnlPct)}), ${when(sel.ts)}` : "Tap a bar to see that trade."}</div>
          </div>
        )}
      </div>
      {sells.length > 0 && sells.length < 20 && <p className="tiny faint" style={{ margin: "8px 4px 0" }}>A handful of trades says very little. Results become meaningful after 20 to 30 trades.</p>}

      <div className="section">
        <div className="section-head"><h2>All trades</h2><span className="aside">{trades.length}</span></div>
        <div className="surface">
          {trades.length === 0 && <div className="pad small muted">No trades yet. Each buy and sell will be listed here with its result.</div>}
          {trades.map((t) => {
            const buy = t.data.action === "BUY";
            return (
              <div className="row" key={t.id}>
                <div className={`avatar av-${t.data.market}`} style={{ width: 32, height: 32, borderRadius: 10 }}>{buy ? <Plus size={15} /> : <Minus size={15} />}</div>
                <div className="grow">
                  <div className="name">{buy ? "Bought" : "Sold"} {t.data.name}</div>
                  <div className="sub">{when(t.ts)}, {t.data.reason}</div>
                </div>
                <div className="end">
                  {buy ? <b>{gbp(t.data.gbp)}</b> : <><b className={tone(t.data.pnl)}>{signed(t.data.pnl)}</b><span className="tiny faint">{pct(t.data.pnlPct)}</span></>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {acct === "demo" && (
        <div className="section">
          <div className="section-head"><h2>Money in and out</h2></div>
          <div className="surface">
            {cash.length === 0 && <div className="pad small muted">No deposits or withdrawals yet. The demo started with £50.</div>}
            {cash.map((c) => (
              <div className="row" key={c.id}>
                <div className="grow"><div className="name">{({ deposit: "Added funds", withdraw: c.data.cashOut ? "Cashed out" : "Withdrew", reset: "Restarted demo" })[c.data.type]}</div><div className="sub">{when(c.ts)}</div></div>
                <div className="end"><b>{c.data.type === "withdraw" ? "−" : "+"}{gbp(c.data.amount)}</b></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/* ================= Funds ================= */
function Funds({ data, A, acct, act, busy, setTab }) {
  const [amt, setAmt] = useState("50");
  if (acct === "demo") {
    return (
      <>
        <div className="section-head" style={{ marginTop: 4 }}><h2>Demo money</h2><span className="aside">{gbp(A.equity)}</span></div>
        <div className="surface pad">
          <p className="small muted">Practice money with real prices. Add or take out as much as you like.</p>
          <label htmlFor="damt">Amount</label>
          <div className="amount"><span>£</span><input id="damt" type="number" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} /></div>
          <div className="chips">{[10, 50, 100, 500].map((v) => <button key={v} onClick={() => setAmt(String(v))}>£{v}</button>)}</div>
          <div className="btns" style={{ marginTop: 14 }}>
            <button className="btn primary" disabled={busy} onClick={() => act({ type: "deposit", amount: Number(amt) }, `Added ${gbp(Number(amt))}`)}><Plus size={16} />Add funds</button>
            <button className="btn" disabled={busy} onClick={() => act({ type: "withdraw", amount: Number(amt) }, `Withdrew ${gbp(Number(amt))}`)}><Minus size={16} />Withdraw</button>
          </div>
          <p className="help">Free cash available to withdraw: {gbp(A.cash)}.</p>
        </div>

        <div className="section">
          <div className="surface pad">
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div className="avatar" style={{ background: "var(--brass)" }}><Banknote size={19} /></div>
              <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>Cash out everything</div><div className="small muted">Closes every trade and withdraws it all, profit included.</div></div>
            </div>
            <button className="btn brass block" style={{ marginTop: 12 }} disabled={busy} onClick={() => confirm("Close all demo trades and withdraw everything?") && act({ type: "cashOut" }, "Cashed out")}>Cash out {gbp(A.equity)}</button>
          </div>
        </div>

        <div className="section">
          <button className="btn ghost" disabled={busy} onClick={() => confirm(`Restart the demo with £${amt}? Trade history is kept.`) && act({ type: "resetDemo", amount: Number(amt) }, "Demo restarted")}><RefreshCw size={15} />Restart the demo with £{amt}</button>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="section-head" style={{ marginTop: 4 }}><h2>Real money on Kraken</h2></div>
      <div className="surface">
        <div className="stats">
          <div><span>Pounds on Kraken</span><b>{gbp(A.cash)}</b></div>
          <div><span>In bot trades</span><b>{gbp(A.invested)}</b></div>
        </div>
        {(A.balanceAt || A.error) && <div className="pad tiny" style={{ borderTop: "1px solid var(--line-2)" }}>{A.error ? <span className="loss">Kraken said: {A.error}</span> : <span className="faint">Balance checked {ago(A.balanceAt)}</span>}</div>}
      </div>
      {!data.kraken?.connected && <div className="callout warn" style={{ marginTop: 12 }}><KeyRound size={16} /><div>Kraken isn't connected yet. <a href="#" onClick={(e) => { e.preventDefault(); setTab("settings"); }}>Connect it in Settings</a>.</div></div>}

      <div className="section">
        <div className="surface pad">
          <div style={{ fontWeight: 600 }}>Cash out to pounds</div>
          <p className="small muted" style={{ marginTop: 3 }}>Sells everything the bot bought back into pounds on Kraken, in one tap.</p>
          <button className="btn brass block" disabled={busy || !A.enabled} onClick={() => confirm("Sell all real-money bot trades into pounds now?") && act({ type: "cashOut" }, "Everything sold into pounds")}><Banknote size={16} />Cash out</button>
        </div>
      </div>

      <div className="section">
        <div className="surface">
          <a className="row" href="https://pro.kraken.com/app/home" target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
            <div className="avatar" style={{ background: "var(--ink)" }}><Landmark size={18} /></div>
            <div className="grow"><div className="name">Withdraw to your bank</div><div className="sub">On Kraken: Withdraw, then GBP, then your bank</div></div>
            <ExternalLink size={16} className="faint" />
          </a>
          <a className="row" href="https://pro.kraken.com/app/home" target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
            <div className="avatar" style={{ background: "var(--gain)" }}><Plus size={18} /></div>
            <div className="grow"><div className="name">Add funds</div><div className="sub">On Kraken: Deposit, then GBP bank transfer</div></div>
            <ExternalLink size={16} className="faint" />
          </a>
        </div>
        <p className="tiny faint" style={{ margin: "8px 4px" }}>Money only ever leaves through Kraken, behind your Kraken login and 2-step check. Even if someone got into this app, they couldn't send your money anywhere.</p>
      </div>
    </>
  );
}

/* ================= Settings ================= */
function Settings({ data, acct, act, busy, notify, load }) {
  const s = data.settings;
  const [f, setF] = useState({ riskPerTrade: s.riskPerTrade * 100, maxPositionPct: s.maxPositionPct * 100, maxOpen: s.maxOpen, minOrder: s.minOrder, dailyLoss: s.dailyLoss * 100, maxDrawdown: s.maxDrawdown * 100 });
  const live = data.accounts.live, A = data.accounts[acct];
  const field = (k, label, help, unit) => (
    <div>
      <label htmlFor={k}>{label}{unit ? ` (${unit})` : ""}</label>
      <input id={k} type="number" inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      {help && <div className="help">{help}</div>}
    </div>
  );
  return (
    <>
      <KrakenCard data={data} live={live} act={act} busy={busy} notify={notify} load={load} />

      {A.guard?.halted && (
        <div className="section">
          <div className="callout danger">
            <ShieldAlert size={17} />
            <div>
              <b>Safety stop ({acct === "demo" ? "demo" : "real"})</b><br />{A.guard.reason} Have a look at History first. When you're comfortable, clear it.
              <div style={{ marginTop: 10 }}><button className="btn sm" disabled={busy} onClick={() => act({ type: "clearHalt" }, "Safety stop cleared")}>Clear safety stop</button></div>
            </div>
          </div>
        </div>
      )}

      <div className="section">
        <div className="section-head"><h2>Safety limits</h2><span className="aside">Both accounts</span></div>
        <div className="surface pad">
          {field("riskPerTrade", "Risk per trade", "How much one stop-loss may lose. 1 to 2% is careful.", "%")}
          {field("maxPositionPct", "Largest single trade", "Keeps money spread across trades.", "% of account")}
          {field("maxOpen", "Most trades open at once", null)}
          {field("minOrder", "Smallest trade", "Very small trades lose a large share to fees.", "£")}
          {field("dailyLoss", "Daily loss limit", "Pauses new trades for the rest of the day.", "%")}
          {field("maxDrawdown", "Safety stop", "Pauses the bot after this fall from its best.", "%")}
          <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy} onClick={() => act({ type: "settings", settings: { riskPerTrade: f.riskPerTrade / 100, maxPositionPct: f.maxPositionPct / 100, maxOpen: Number(f.maxOpen), minOrder: Number(f.minOrder), dailyLoss: f.dailyLoss / 100, maxDrawdown: f.maxDrawdown / 100 } }, "Limits saved")}>Save limits</button>
        </div>
      </div>

      <div className="section">
        <div className="surface pad small muted">
          <p>The bot checks the markets every 5 minutes. Last check {ago(data.lastTick)}; {data.tickCount || 0} checks so far.</p>
          <p className="tiny faint">A personal tool for learning and automation, not financial advice.</p>
          <button className="btn sm" onClick={async () => { await fetch("/api/logout", { method: "POST" }); window.location.href = "/login"; }}><LogOut size={15} />Log out</button>
        </div>
      </div>
    </>
  );
}

function KrakenCard({ data, live, act, busy, notify, load }) {
  const k = data.kraken || { connected: false };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ apiKey: "", apiSecret: "", password: "" });
  const [show, setShow] = useState(false);
  const [working, setWorking] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (op) => {
    setWorking(true); setErr("");
    try {
      const r = await api("/api/kraken", { op, ...form });
      notify(op === "remove" ? "Kraken disconnected" : `Kraken connected. Balance ${gbp(r.gbp || 0)}`);
      setForm({ apiKey: "", apiSecret: "", password: "" }); setOpen(false); await load();
    } catch (e) { setErr(e.message); }
    finally { setWorking(false); }
  };
  return (
    <>
      <div className="section-head" style={{ marginTop: 4 }}><h2>Real money</h2><span className="aside">Kraken</span></div>
      <div className="surface pad">
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div className="avatar" style={{ background: k.connected ? "var(--gain)" : "var(--ink-3)" }}>{k.connected ? <Check size={19} /> : <KeyRound size={18} />}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{k.connected ? "Kraken connected" : "Kraken not connected"}</div>
            <div className="small muted">{k.connected ? `Key ending ${k.last4}${k.savedAt ? `, added ${new Date(k.savedAt).toLocaleDateString("en-GB")}` : ""}` : "Add your Kraken API key to trade with real money."}</div>
          </div>
        </div>

        {k.connected && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line-2)" }}>
            <div><div style={{ fontWeight: 600 }}>Real-money trading</div><div className="small muted">{live.enabled ? "On. The bot follows your Real account's style." : "Off. Nothing real is bought or sold."}</div></div>
            <button className={`btn sm ${live.enabled ? "danger" : "brass"}`} disabled={busy} onClick={() => (live.enabled || confirm("Switch on real-money trading? We suggest the 'Ask me' style to begin with.")) && act({ type: "enableLive", account: "live", enabled: !live.enabled }, live.enabled ? "Real trading switched off" : "Real trading switched on")}>{live.enabled ? "Switch off" : "Switch on"}</button>
          </div>
        )}

        {!open && (
          <button className="btn block" style={{ marginTop: 14 }} onClick={() => setOpen(true)}>{k.connected ? <><KeyRound size={16} />Replace or remove key</> : <><KeyRound size={16} />Connect Kraken</>}</button>
        )}

        {open && (
          <div style={{ marginTop: 10 }}>
            <div className="callout info" style={{ marginTop: 6 }}>
              <Info size={16} />
              <div>On Kraken, go to <b>Settings, API, Create key</b>. Tick only <b>Query Funds</b>, <b>Query Open Orders & Trades</b>, <b>Query Closed Orders & Trades</b> and <b>Create & Modify Orders</b>. Leave <b>Withdraw</b> unticked.</div>
            </div>
            <label htmlFor="kk">API key</label>
            <input id="kk" autoComplete="off" spellCheck="false" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder="Paste the API key" />
            <label htmlFor="ks">Private key</label>
            <div style={{ position: "relative" }}>
              <input id="ks" type={show ? "text" : "password"} autoComplete="off" spellCheck="false" value={form.apiSecret} onChange={(e) => setForm({ ...form, apiSecret: e.target.value })} placeholder="Paste the private key" style={{ paddingRight: 44 }} />
              <button className="btn ghost sm" style={{ position: "absolute", right: 4, top: 4 }} onClick={() => setShow(!show)} aria-label={show ? "Hide private key" : "Show private key"}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            <label htmlFor="kp">Your app password</label>
            <input id="kp" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Confirms it's you" />
            <div className="help">The keys are checked with Kraken, then stored encrypted. They are never shown again.</div>
            {err && <div className="callout danger" style={{ marginTop: 10 }}><TriangleAlert size={16} /><div>{err}</div></div>}
            <div className="btns" style={{ marginTop: 14 }}>
              <button className="btn primary" disabled={working || !form.apiKey || !form.apiSecret || !form.password} onClick={() => submit("save")}>{working ? "Checking with Kraken…" : k.connected ? "Replace key" : "Connect Kraken"}</button>
              {k.connected && k.source === "app" && <button className="btn danger" disabled={working || !form.password} onClick={() => confirm("Remove the Kraken key? Real-money trading will switch off.") && submit("remove")}><Unplug size={16} />Remove key</button>}
              <button className="btn ghost" onClick={() => { setOpen(false); setErr(""); }}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
