// Black-Scholes pricing for DEMO options (simulated prices from the real share price).
function normCdf(x) {
  // Abramowitz-Stegun approximation
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

/** S: share price, K: strike, T: years left, vol: annual volatility, r: interest rate */
export function bsPrice(type, S, K, T, vol, r = 0.04) {
  if (T <= 0) return Math.max(0, type === "call" ? S - K : K - S);
  const sq = vol * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + (vol * vol) / 2) * T) / sq;
  const d2 = d1 - sq;
  return type === "call"
    ? S * normCdf(d1) - K * Math.exp(-r * T) * normCdf(d2)
    : K * Math.exp(-r * T) * normCdf(-d2) - S * normCdf(-d1);
}

export const OPTION_DAYS = 30;

/** Build a 30-day at-the-money option on the current share price */
export function makeOption(type, S, vol, now = Date.now()) {
  const step = S > 200 ? 5 : S > 50 ? 1 : 0.5;
  const strike = Math.round(S / step) * step;
  const expiry = now + OPTION_DAYS * 86400e3;
  return { type, strike, expiry, vol, premium: bsPrice(type, S, strike, OPTION_DAYS / 365, vol) };
}

export function optionValue(opt, S, now = Date.now()) {
  const T = Math.max(0, (opt.expiry - now) / (365 * 86400e3));
  return bsPrice(opt.type, S, opt.strike, T, opt.vol);
}
