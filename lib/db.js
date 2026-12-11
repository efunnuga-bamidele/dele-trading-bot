// Talks to Supabase through token-protected database functions.
const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_KEY;
const TOKEN = process.env.TB_TOKEN;

async function rpc(fn, args) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: TOKEN, ...args }),
    cache: "no-store",
  });
  const text = await r.text();
  if (!r.ok) {
    let msg = text;
    try { msg = JSON.parse(text).message || text; } catch {}
    const e = new Error(`Database: ${msg}`);
    e.dbMessage = msg;
    throw e;
  }
  return text ? JSON.parse(text) : null;
}

export const db = {
  getDoc: (key) => rpc("tb_doc_get", { p_key: key }),
  putDoc: (key, value, version) => rpc("tb_doc_put", { p_key: key, p_value: value, p_version: version }),
  lock: (name, holder, seconds) => rpc("tb_lock", { p_name: name, p_holder: holder, p_seconds: seconds }),
  unlock: (name, holder) => rpc("tb_unlock", { p_name: name, p_holder: holder }),
  addEvent: (kind, account, data) => rpc("tb_event_add", { p_kind: kind, p_account: account, p_data: data }),
  events: (kinds, account, limit) => rpc("tb_events", { p_kinds: kinds, p_account: account ?? null, p_limit: limit }),
};

export function dbConfigured() {
  return Boolean(URL_ && KEY && TOKEN);
}
