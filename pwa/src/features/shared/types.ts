export type TabKey = 'DASHBOARD' | 'ANALYTICS' | 'COMMITMENTS' | 'GOALS';

export type QuickAddTab = 'TXN' | 'SMS' | 'HOLDING' | 'CARD' | 'COMMITMENT' | 'GOAL';

export interface SavingsGoal {
  id: string;
  title: string;
  currentMillion: number;
  targetMillion: number;
  category: 'short' | 'long' | 'emergency';
  etaLabel: string;
  imageUrl?: string;
}

export const INITIAL_SAVINGS_GOALS: SavingsGoal[] = [];
