export type AssetKind = 'CASH' | 'FIAT' | 'CRYPTO' | 'GOLD' | 'SILVER' | 'COIN' | 'STOCK';

export interface AssetType {
  id: string;
  fa: string;
  kind: AssetKind;
  unitFa: string;
  dec?: number;
  en?: string;
  icon?: string;
  iconUrl?: string;
}

export interface MarketQuote {
  id: string;
  fa: string;
  priceToman: number;
  change24hPct: number;
  sparkline: number[];
  unitFa: string;
  en: string;
  kind: AssetKind;
  coinWeightGram?: number;
  karat?: number;
}

export interface Holding {
  id: string;
  typeId: string;
  amount: number;
  label?: string;
  excluded?: boolean;
  archived?: boolean;
}

export interface BankAccount {
  id: string;
  bankKey: string;
  bankNameFa: string;
  pan: string; // 16-digit or masked
  sheba?: string; // IR...
  balanceToman: number;
  nickname: string;
  theme: string; // preset name or custom gradient
  updatedAt: number;
}

export type TxnDirection = 'DEBIT' | 'CREDIT';
export type NecessityTag = 'NEED' | 'WANT' | 'SAVINGS';

export interface Transaction {
  id: string;
  timestamp: number;
  amountToman: number;
  direction: TxnDirection;
  categoryFa: string;
  merchant: string;
  note?: string;
  accountId?: string;
  necessity: NecessityTag;
}

export type CommitmentKind = 'BNPL' | 'LOAN' | 'CHECK' | 'INSTALLMENT';

export interface Commitment {
  id: string;
  title: string;
  provider: string; // e.g. اسنپ‌پی، دیجی‌پی، تارا، بانک رسالت، چک صیادی
  kind: CommitmentKind;
  totalAmountToman: number;
  remainingAmountToman: number;
  installmentCount: number;
  paidInstallmentCount: number;
  nextDueTimestamp: number;
  note?: string;
  isSettled?: boolean;
}

export interface BudgetCap {
  categoryFa: string;
  monthlyLimitToman: number;
}

export type PaceStatusKey = 'CONSERVATIVE' | 'ON_TRACK' | 'ELEVATED_VELOCITY' | 'DEFICIT_RISK';

export interface PacingDecision {
  liquidCashToman: number;
  upcomingLiabilitiesToman: number;
  discretionaryBufferToman: number;
  safeSpendTodayToman: number;
  velocityIndex: number;
  paceStatus: {
    key: PaceStatusKey;
    labelFa: string;
    isWarning: boolean;
  };
  exhaustionCycleDay: number | null;
  daysUntilExhaustion: number | null;
  cycleDay: number;
  totalCycleDays: number;
  remainingDays: number;
}

export interface FinancialCycleConfig {
  anchorDay: number; // 1 to 31 (e.g. 25th for salary payday)
  targetMonthlyBudgetToman: number;
}

export type LotSide = 'BUY' | 'SELL';

export interface HoldingLot {
  id: string;
  side: LotSide;
  amount: number;
  unitPriceToman: number;
  totalToman: number;
  occurredAt: number;
  note?: string;
}

export interface HoldingLotSummary {
  currentQty: number;
  averageCostToman: number;
  totalCostToman: number;
  realizedPnlToman: number;
  costKnown: boolean;
  lotCount: number;
}

export interface HoldingPosition {
  qty: number;
  marketValueToman: number;
  costBasisToman: number;
  unrealizedPnlToman: number;
  unrealizedPnlPct: number;
  realizedPnlToman: number;
  totalPnlToman: number;
  costKnown: boolean;
  uncoveredAmount: number;
}

export type RatePeriod = 'WEEK' | 'MONTH' | 'MONTH_3' | 'YEAR' | 'YEAR_5';

export interface DailyClosePoint {
  day: number;
  closeToman: number;
}

export type ReminderKind = 'INSTALLMENT' | 'CHECK' | 'GOAL';

export interface QuietHours {
  enabled: boolean;
  startMinuteOfDay: number;
  endMinuteOfDay: number;
}

export interface ReminderSettings {
  enabled: boolean;
  leadDays: number;
  notifyMinuteOfDay: number;
  dailyDigestEnabled: boolean;
  quietHours: QuietHours;
}

export interface ReminderItem {
  kind: ReminderKind;
  id: string;
  title: string;
  amountToman: number;
  dueAt: number;
}

export interface ReminderFire {
  key: string;
  kind: ReminderKind;
  itemId: string;
  title: string;
  amountToman: number;
  dueAt: number;
  fireAt: number;
  overdue: boolean;
}

export interface ReminderPlan {
  oneShots: ReminderFire[];
  dailySummaryAt: number | null;
  dueSoonCount: number;
}
