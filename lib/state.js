import { db } from "./db";
import { INSTRUMENTS } from "./instruments";
import { loadCreds } from "./kraken";
import { emptyLearn } from "./learn";

export const DEFAULT_SETTINGS = {
  riskPerTrade: 0.02,   // a stop-out loses ~2% of the account
  maxPositionPct: 0.25, // one trade can use at most 25% of the account
  maxOpen: 5,           // at most 5 trades open at once
  minOrder: 5,          // smallest trade, in pounds
  dailyLoss: 0.05,      // down 5% today -> no new trades until tomorrow
  maxDrawdown: 0.25,    // down 25% from the best -> safety stop (kill switch)
  slippage: 0.001,
  fees: { crypto: 0.004, stock: 0.0015, forex: 0.0005, option: 0.01 },
  enabled: Object.fromEntries(INSTRUMENTS.map((i) => [i.id, true])),
};

const guard = () => ({ peak: null, day: null, dayStart: null, halted: false, reason: "" });

export function defaultState() {
  return {
    accounts: {
      demo: { cash: 50, deposited: 50, withdrawn: 0, realized: 0, positions: [], mode: "auto", guard: guard() },
      live: { cash: 0, realized: 0, positions: [], mode: "ask", enabled: false, guard: guard(), balanceAt: null, error: null },
    },
    settings: DEFAULT_SETTINGS,
    prices: {}, analysis: {}, lastCandle: {},
    pending: [], notices: [],
    fx: { USD: 0.79, EUR: 0.85 },
    lastTick: null, tickCount: 0, lastSnapshot: 0, errors: {},
    learn: emptyLearn(), skips: [],
  };
}

function merge(def, val) {
  const st = { ...def, ...val };
  st.accounts = {
    demo: { ...def.accounts.demo, ...(val.accounts?.demo || {}) },
    live: { ...def.accounts.live, ...(val.accounts?.live || {}) },
  };
  st.learn = { ...emptyLearn(), ...(val.learn || {}) };
  st.settings = {
    ...def.settings, ...(val.settings || {}),
    fees: { ...def.settings.fees, ...(val.settings?.fees || {}) },
    enabled: { ...def.settings.enabled, ...(val.settings?.enabled || {}) },
  };
  return st;
}

export async function readState() {
  const d = await db.getDoc("state");
  if (!d) return { state: defaultState(), version: 0 };
  return { state: merge(defaultState(), d.value), version: d.version };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Run fn(state, ctx) under a lock, then save. ctx.events are written to history. */
export async function withState(fn, { wait = 20000 } = {}) {
  const holder = crypto.randomUUID();
  const start = Date.now();
  while (!(await db.lock("state", holder, 55))) {
    if (Date.now() - start > wait) throw new Error("The bot is busy right now. Please try again in a moment.");
    await sleep(800);
  }
  try {
    await loadCreds();
    const { state, version } = await readState();
    const ctx = { events: [] };
    let result, err;
    try {
      result = await fn(state, ctx);
    } catch (e) {
      err = e; // still save whatever already happened (e.g. a filled order)
    }
    for (const e of ctx.events) await db.addEvent(e.kind, e.account, e.data).catch(() => {});
    state.updatedAt = new Date().toISOString();
    await db.putDoc("state", state, version);
    if (err) throw err;
    return result;
  } finally {
    await db.unlock("state", holder).catch(() => {});
  }
}
