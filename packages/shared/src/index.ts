export type TradingMode = "paper";
export type TradeSide = "LONG" | "SHORT";
export type DecisionAction = TradeSide | "HOLD" | "NO_TRADE";
export type OrderStatus =
  | "PENDING"
  | "OPEN"
  | "PARTIALLY_FILLED"
  | "FILLED"
  | "CANCELLED"
  | "REJECTED";

export interface MarketSnapshot {
  symbol: string;
  source: string;
  observedAt: string;
  price: string | null;
  openInterest: string | null;
  fundingRate: string | null;
}

export interface StrategyDecision {
  id: string;
  strategyKey: string;
  symbol: string;
  action: DecisionAction;
  rationale: string;
  inputs: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface PaperOrder {
  id: string;
  idempotencyKey: string;
  symbol: string;
  side: TradeSide;
  status: OrderStatus;
  quantity: string;
  requestedPrice: string | null;
  averageFillPrice: string | null;
  createdAt: string;
}

export interface ServiceStatus {
  service: "bitrade-v2-api";
  tradingMode: TradingMode;
  liveTradingEnabled: false;
}
