export type MarketType = "forex" | "cfd" | "futures" | "crypto" | "indices";

export interface InstrumentOption {
  symbol: string;
  label: string;
  marketType: MarketType;
}

export interface InstrumentGroup {
  label: string;
  options: InstrumentOption[];
}

export const INSTRUMENT_GROUPS: InstrumentGroup[] = [
  {
    label: "Métaux",
    options: [
      { symbol: "XAUUSD", label: "XAUUSD · Or", marketType: "cfd" },
      { symbol: "XAGUSD", label: "XAGUSD · Argent", marketType: "cfd" },
    ],
  },
  {
    label: "Cryptomonnaies",
    options: [
      { symbol: "BTCUSD", label: "BTCUSD · Bitcoin", marketType: "crypto" },
      { symbol: "ETHUSD", label: "ETHUSD · Ethereum", marketType: "crypto" },
      { symbol: "SOLUSD", label: "SOLUSD · Solana", marketType: "crypto" },
    ],
  },
  {
    label: "Contrats à terme",
    options: [
      { symbol: "MNQ", label: "MNQ · Micro E-mini Nasdaq", marketType: "futures" },
      { symbol: "MES", label: "MES · Micro E-mini S&P 500", marketType: "futures" },
      { symbol: "NQ", label: "NQ · E-mini Nasdaq", marketType: "futures" },
      { symbol: "ES", label: "ES · E-mini S&P 500", marketType: "futures" },
      { symbol: "MYM", label: "MYM · Micro E-mini Dow", marketType: "futures" },
      { symbol: "YM", label: "YM · E-mini Dow", marketType: "futures" },
      { symbol: "M2K", label: "M2K · Micro E-mini Russell 2000", marketType: "futures" },
      { symbol: "RTY", label: "RTY · E-mini Russell 2000", marketType: "futures" },
      { symbol: "MGC", label: "MGC · Micro Gold", marketType: "futures" },
      { symbol: "GC", label: "GC · Gold", marketType: "futures" },
      { symbol: "CL", label: "CL · Pétrole brut", marketType: "futures" },
    ],
  },
  {
    label: "Indices",
    options: [
      { symbol: "NAS100", label: "NAS100 · Nasdaq 100", marketType: "indices" },
      { symbol: "US30", label: "US30 · Dow Jones", marketType: "indices" },
      { symbol: "SPX500", label: "SPX500 · S&P 500", marketType: "indices" },
      { symbol: "GER40", label: "GER40 · DAX", marketType: "indices" },
    ],
  },
  {
    label: "Forex",
    options: [
      { symbol: "EURUSD", label: "EURUSD", marketType: "forex" },
      { symbol: "GBPUSD", label: "GBPUSD", marketType: "forex" },
      { symbol: "USDJPY", label: "USDJPY", marketType: "forex" },
      { symbol: "AUDUSD", label: "AUDUSD", marketType: "forex" },
      { symbol: "USDCAD", label: "USDCAD", marketType: "forex" },
      { symbol: "USDCHF", label: "USDCHF", marketType: "forex" },
      { symbol: "NZDUSD", label: "NZDUSD", marketType: "forex" },
      { symbol: "EURGBP", label: "EURGBP", marketType: "forex" },
      { symbol: "GBPJPY", label: "GBPJPY", marketType: "forex" },
      { symbol: "EURJPY", label: "EURJPY", marketType: "forex" },
    ],
  },
];

export const OTHER_INSTRUMENT = "__other__";

export function findInstrument(symbol: string) {
  for (const group of INSTRUMENT_GROUPS) {
    const match = group.options.find((option) => option.symbol === symbol);
    if (match) return match;
  }
  return null;
}
