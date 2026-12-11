// Simple single-user login: password in APP_PASSWORD, signed cookie.
export const COOKIE = "tb_session";

async function hmac(text) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(process.env.SESSION_SECRET || "missing"),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const sessionValue = () => hmac("ok:" + (process.env.APP_PASSWORD || ""));

export async function isAuthed(req) {
  const v = req.cookies.get(COOKIE)?.value;
  return Boolean(v && process.env.APP_PASSWORD && v === (await sessionValue()));
}

export function safeEqual(a = "", b = "") {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
