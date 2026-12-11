/* ================= helpers ================= */
export const fmt = (n, d = 2) => Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
export const gbp = (n, d = 2) => (n == null || !isFinite(n) ? "—" : `${n < 0 ? "−" : ""}£${fmt(n, d)}`);
export const signed = (n) => (n == null || !isFinite(n) ? "—" : `${n >= 0 ? "+" : "−"}£${fmt(n)}`);
export const pct = (n) => (n == null || !isFinite(n) ? "—" : `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`);
export const tone = (n) => (n > 0.004 ? "gain" : n < -0.004 ? "loss" : "flat");
export const ago = (t) => {
  if (!t) return "not yet";
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString("en-GB");
};
export const when = (t) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export function price(inst, p) {
  if (p == null) return "—";
  if (inst.market === "forex") return p.toFixed(4);
  return p >= 1000 ? gbp(p, 0) : p >= 1 ? gbp(p) : `£${p.toPrecision(3)}`;
}
export const CUR = { GBP: "£", USD: "$", EUR: "€", JPY: "¥" };
export const initials = (i) => (i.market === "forex" ? `${CUR[i.id.slice(0, 3)]}${CUR[i.id.slice(3)]}` : (i.market === "option" ? i.underlying : i.id).replace(/[^A-Z]/g, "").slice(0, 4));
export const trendWord = (an) => (an.trend === "up" ? "Uptrend" : an.trend === "down" ? "Downtrend" : "No clear trend");

