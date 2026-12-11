# Dele's Trading Bot

A Next.js trading bot and dashboard for Kraken: market data, indicators, a trading engine with learning, options, and a single-user login. The **Dele's Trading** Android app is a WebView of the deployed site.

## Run it
```bash
npm install
npm run dev
```

## Environment variables (set in Vercel, never committed)
- `APP_PASSWORD`: the login password
- `SESSION_SECRET`: signs the login cookie
- `ENCRYPTION_KEY`: 32 random bytes, base64; encrypts the Kraken API keys stored in the database
- plus the database connection used by `lib/db.js`

## Source
Recovered on 11 Dec 2026 from this app's latest Vercel deployment, after the original project folder was lost with a reformatted laptop. No secrets are included.
