// Everything the app can watch or trade.
// realMoney: true  -> can be traded with real money through Kraken from inside the app
// realMoney: false -> demo inside the app; "Buy for real" opens a broker website instead

export const MARKETS = {
  crypto: { label: "Crypto", emoji: "🪙", realMoney: true },
  stock: { label: "Stocks & ETFs", emoji: "📈", realMoney: false },
  forex: { label: "Forex", emoji: "💱", realMoney: false },
  option: { label: "Options", emoji: "🎯", realMoney: false },
};

export const INSTRUMENTS = [
  { id: "BTC", market: "crypto", name: "Bitcoin", kraken: "XBTGBP", asset: "XXBT", link: "https://pro.kraken.com/app/trade/btc-gbp" },
  { id: "ETH", market: "crypto", name: "Ethereum", kraken: "ETHGBP", asset: "XETH", link: "https://pro.kraken.com/app/trade/eth-gbp" },
  { id: "SOL", market: "crypto", name: "Solana", kraken: "SOLGBP", asset: "SOL", link: "https://pro.kraken.com/app/trade/sol-gbp" },
  { id: "XRP", market: "crypto", name: "XRP", kraken: "XRPGBP", asset: "XXRP", link: "https://pro.kraken.com/app/trade/xrp-gbp" },

  { id: "AAPL", market: "stock", name: "Apple", yahoo: "AAPL" },
  { id: "MSFT", market: "stock", name: "Microsoft", yahoo: "MSFT" },
  { id: "NVDA", market: "stock", name: "Nvidia", yahoo: "NVDA" },
  { id: "VUSA", market: "stock", name: "Vanguard S&P 500 ETF (London)", yahoo: "VUSA.L" },
  { id: "BARC", market: "stock", name: "Barclays (London)", yahoo: "BARC.L" },

  { id: "GBPUSD", market: "forex", name: "Pound → US Dollar", yahoo: "GBPUSD=X" },
  { id: "EURGBP", market: "forex", name: "Euro → Pound", yahoo: "EURGBP=X" },
  { id: "GBPJPY", market: "forex", name: "Pound → Japanese Yen", yahoo: "GBPJPY=X" },

  { id: "AAPL-OPT", market: "option", name: "Apple options", underlying: "AAPL" },
  { id: "NVDA-OPT", market: "option", name: "Nvidia options", underlying: "NVDA" },
  { id: "MSFT-OPT", market: "option", name: "Microsoft options", underlying: "MSFT" },
];

export const byId = Object.fromEntries(INSTRUMENTS.map((i) => [i.id, i]));

export function brokerLinks(inst) {
  const yahoo = (s) => `https://finance.yahoo.com/quote/${encodeURIComponent(s)}`;
  switch (inst.market) {
    case "crypto":
      return [{ label: "Trade on Kraken", url: inst.link }];
    case "stock":
      return [
        { label: "Trading 212", url: "https://www.trading212.com/" },
        { label: "Freetrade", url: "https://freetrade.io/" },
        { label: "Research (Yahoo)", url: yahoo(inst.yahoo) },
      ];
    case "forex":
      return [
        { label: "IG Forex", url: "https://www.ig.com/uk/forex" },
        { label: "Research (Yahoo)", url: yahoo(inst.yahoo) },
      ];
    case "option":
      return [
        { label: "IG Options", url: "https://www.ig.com/uk/options-trading" },
        { label: "Interactive Brokers", url: "https://www.interactivebrokers.co.uk/" },
      ];
    default:
      return [];
  }
}

// Kraken pages for real-money funding (deposits/withdrawals happen on Kraken itself)
export const KRAKEN_FUNDING = "https://pro.kraken.com/app/home";
