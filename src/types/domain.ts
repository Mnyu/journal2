export type DistributionPoint = {
  returnPercent: number;
  numberOfTrades: number;
};

export type MonthEdgeWinRate = {
  month: string;
  edge: number;
  winRate: number;
};

export type YearDistribution = {
  returnPercent: number;
  year: number;
  numberOfTrades: number;
};

export type Trajectory = {
  period: string;
  noOfTrades: number;
  wins: number;
  losses: number;
  avgGain: number;
  avgLoss: number;
  winRate: number;
  riskReward: number;
  edge: number;
};

export type Alert = {
  id: string;
  userId: string;
  symbol: string;
  instrumentToken: number | null;
  triggerPrice: number;
  // buyPrice: number;
  stopLoss: number;
  targetPrice: number;
  status: string;
  triggeredAt: Date | null;
  triggeredPrice: number | null;
  triggerType: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AppConfig = {
  key: string;
  value: string;
  category: string;
  description: string | null;
  updatedAt: Date;
};

export interface AuthenticatedAPIUser {
  userId: string;
  apiKeyId: string;
  permissions?: { [key: string]: string[] } | null | undefined;
}
