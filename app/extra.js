"use client";
import { Sparkles, EyeOff, Bot, ChartCandlestick, ShieldCheck, Banknote, ChevronDown } from "lucide-react";
import { gbp, signed, tone, when } from "./fmt";

/* ================= Insights ================= */
export function Insights({ data, acct }) {
  const ins = data.insights || { markets: [], recent: [], heat: 0 };
  const skips = (data.skips || []).slice().reverse().slice(0, 8);
  const instName = Object.fromEntries(data.instruments.map((i) => [i.id, i.name]));
  const heatWord = ins.heat >= 0.5 ? "Cautious: several recent losses, so new trades are half size until a win breaks the run." : ins.heat > 0 ? "Steady: a mixed run lately, trading at normal size." : "Confident: recent trades have gone well.";
  const regimes = Object.entries(data.regimes || {}).filter(([, r]) => r.kind && r.kind !== "unknown");
  const count = (k) => regimes.filter(([, r]) => r.kind === k).length;
  return (
    <>
      <div className="section-head" style={{ marginTop: 4 }}><h2>What the bot has learned</h2></div>
      <div className="surface pad">
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div className="avatar" style={{ background: ins.heat >= 0.5 ? "var(--brass)" : "var(--gain)" }}><Sparkles size={18} /></div>
          <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>Current mood</div><div className="small muted">{heatWord}</div></div>
        </div>
        <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>The bot keeps a record for every market. Markets with a good record get bigger trades (up to 1.5x); weak ones get half size, and a market that keeps losing is rested for 36 hours. It also reads each market's mood: it sits out choppy markets and halves its size in very volatile ones.</p>
      </div>

      <div className="section">
        <div className="section-head"><h2>Market moods right now</h2></div>
        <div className="surface">
          <div className="stats">
            <div><span>Strong trends</span><b className="gain">{count("strong-trend")}</b></div>
            <div><span>Trending</span><b>{count("trending")}</b></div>
            <div><span>Choppy (sitting out)</span><b className="muted">{count("choppy")}</b></div>
            <div><span>Volatile (half size)</span><b className="loss">{count("volatile")}</b></div>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head"><h2>Track record by market</h2><span className="aside">demo</span></div>
        <div className="surface">
          {ins.markets.length === 0 && <div className="pad small muted">Nothing learned yet. The record builds as trades close.</div>}
          {ins.markets.map((m) => {
            const col = m.status === "favoured" ? "var(--gain)" : m.status === "cautious" || m.status === "resting" ? "var(--loss)" : "var(--ink-3)";
            return (
              <div className="row" key={m.id}>
                <div className="grow">
                  <div className="name">{instName[m.id] || m.id} <span className="pill flat" style={{ color: col }}>{m.status}</span></div>
                  <div className="sub">{m.trades} trades, {Math.round(m.winRate * 100)}% won{m.profitFactor != null ? `, profit factor ${m.profitFactor}` : ""}{m.streak >= 2 ? `, ${m.streak} wins in a row` : m.streak <= -2 ? `, ${-m.streak} losses in a row` : ""}</div>
                  <div className="meter" style={{ marginTop: 6, background: "var(--line-2)" }}><i style={{ width: `${50 + m.score * 50}%`, background: col }} /></div>
                </div>
                <div className="end"><b className={tone(m.pnl)}>{signed(m.pnl)}</b><span className="tiny faint">score {m.score > 0 ? "+" : ""}{m.score}</span></div>
              </div>
            );
          })}
        </div>
      </div>

      {skips.length > 0 && (
        <div className="section">
          <div className="section-head"><h2>Signals it chose to skip</h2></div>
          <div className="surface feed">
            {skips.map((k, i) => <div className="item" key={i}><div className="ic warn"><EyeOff size={14} /></div><div><time>{when(k.ts)}</time>{instName[k.inst] || k.inst}: {k.why}</div></div>)}
          </div>
        </div>
      )}
      <p className="tiny faint" style={{ margin: "10px 4px" }}>Honest note: a good record over a handful of trades can be luck. The bot only starts trusting a market's record after 4 closed trades, and weights recent results more.</p>
    </>
  );
}

/* ================= Learn ================= */
export function Learn() {
  const topics = [
    [Sparkles, "How the bot decides", <>
      <p>It follows trends. It compares a short-term average price (20 hours) with a longer one (50 hours), and checks the price is above its 200-hour trend line.</p>
      <ul><li><b>Buy</b> when a fresh uptrend begins.</li><li><b>Stop-loss:</b> an automatic exit below the price that limits a loss. It rises with the price and never moves down.</li><li><b>Sell</b> when the uptrend fades or the stop-loss is reached.</li></ul>
      <p>Trend-following usually has more small losses than wins and relies on fewer, bigger wins. A run of small losses is normal.</p></>],
    [Bot, "The three trading styles", <ul><li><b>Automatic:</b> trades on its own, inside your limits.</li><li><b>Ask me:</b> prepares trades and waits for your Approve.</li><li><b>Suggest:</b> recommends only; you decide.</li><li>In every style, stop-losses on open trades still run, because they protect you.</li></ul>],
    [ChartCandlestick, "Crypto", <p>Digital currencies such as Bitcoin. They trade around the clock and can move 5 to 10% in a day. This is the one market the app trades with real money, through Kraken, in pounds.</p>],
    [ChartCandlestick, "Stocks and ETFs", <><p>A share is a small piece of a company; an ETF is a basket of many shares, such as the S&P 500. Prices move only while markets are open (US 2:30pm to 9pm UK time, London 8am to 4:30pm).</p><p>In the app these are demo-only. To buy for real, use a UK broker such as Trading 212 or Freetrade. Inside a Stocks and Shares ISA, gains are tax-free.</p></>],
    [ChartCandlestick, "Forex", <p>Trading one currency against another; GBP/USD is how many dollars £1 buys. Daily moves are small, so real forex brokers offer leverage, which multiplies gains and losses alike. Most retail forex accounts lose money, so practise in demo first.</p>],
    [ChartCandlestick, "Options: calls and puts", <><ul><li>An option is a contract on where a share price goes before a date, its <b>expiry</b> (30 days here).</li><li>A <b>call</b> gains if the price rises above the <b>strike</b>; a <b>put</b> gains if it falls below.</li><li>You pay a <b>premium</b> up front, and that's the most you can lose.</li><li>Options lose value as time passes, so being right too slowly can still lose.</li></ul><p>The bot buys a call when a share starts an uptrend and a put when it starts a downtrend. It cuts a loss at half the premium, takes profit when it doubles, and closes before expiry. UK rules ban crypto options for everyday investors.</p></>],
    [ShieldCheck, "Your safety limits", <ul><li>Each trade risks about 2% of the account if its stop-loss is hit.</li><li>No single trade uses more than 25% of the account, and at most 5 are open at once.</li><li>Down 5% in a day: no new trades until tomorrow.</li><li>Down 25% from the best: the safety stop pauses everything until you review it. The dial on Home shows how close you are.</li></ul>],
    [Banknote, "Fees and honest expectations", <p>Every trade costs a fee, about 0.4% each way for crypto on Kraken, so on a small account fees take a real share of any profit. No bot can promise profit. The aim is to learn, protect your money, and improve with time. Please only use money you could afford to lose.</p>],
  ];
  return (
    <>
      <div className="section-head" style={{ marginTop: 4 }}><h2>Learn the basics</h2></div>
      <div className="surface">
        {topics.map(([Icon, title, body], i) => (
          <details key={title} open={i === 0}>
            <summary><Icon size={18} className="faint" />{title}<ChevronDown size={18} className="chev" /></summary>
            <div className="body">{body}</div>
          </details>
        ))}
      </div>
    </>
  );
}
