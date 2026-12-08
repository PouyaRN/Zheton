import {
  BankAccount,
  BudgetCap,
  Commitment,
  FinancialCycleConfig,
  Holding,
  HoldingLot,
  ReminderSettings,
  Transaction,
} from '../types';

import {
  clearIdbState,
  readIdbState,
  type StoredStateEnvelope,
  writeIdbState,
} from '../storage/idbStateStore';
import {
  clearOpfsState,
  readOpfsState,
  writeOpfsState,
} from '../storage/opfsMirror';

const STORAGE_KEY = 'zheton_state_v2';
const LEGACY_STORAGE_KEY = 'chandtoman_state_v1';
const STATE_META_KEY = 'zheton_state_meta_v2';

export interface AppPersistedState {
  accounts: BankAccount[];
  holdings: Holding[];
  transactions: Transaction[];
  commitments: Commitment[];
  budgetCaps: BudgetCap[];
  cycleConfig: FinancialCycleConfig;
  privacyMode: boolean;
  hasSeenOnboarding: boolean;
  themeMode?: 'light' | 'dark';
  holdingLots?: Record<string, HoldingLot[]>;
  reminderSettings?: ReminderSettings;
  firedReminderKeys?: string[];
  dailyRates?: Record<string, Record<number, number>>;
}

export const INITIAL_STATE: AppPersistedState = {
  privacyMode: false,
  hasSeenOnboarding: false,
  themeMode: 'light',
  cycleConfig: {
    anchorDay: 1,
    targetMonthlyBudgetToman: 0,
  },
  accounts: [],
  holdings: [],
  transactions: [],
  commitments: [],
  budgetCaps: [],
  holdingLots: {},
  firedReminderKeys: [],
  dailyRates: {},
};

const now = Date.now();
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

export function getDemoState(): AppPersistedState {
  return {
    privacyMode: false,
    hasSeenOnboarding: true,
    cycleConfig: {
      anchorDay: 25,
      targetMonthlyBudgetToman: 32000000,
    },
    accounts: [
      {
        id: 'acc_blu',
        bankKey: 'BLU',
        bankNameFa: 'بلو بانک',
        pan: '6219861945128834',
        sheba: 'IR420560611828005419283701',
        balanceToman: 18450000,
        nickname: 'حساب روزمره و خرج‌کرد',
        theme: 'default',
        updatedAt: now - 2 * HOUR,
      },
      {
        id: 'acc_mellat',
        bankKey: 'MELLAT',
        bankNameFa: 'بانک ملت',
        pan: '6104337891024415',
        sheba: 'IR880120020000008941256312',
        balanceToman: 34200000,
        nickname: 'حساب حقوق و پس‌انداز',
        theme: 'default',
        updatedAt: now - 18 * HOUR,
      },
    ],
    holdings: [
      {
        id: 'h_gold18',
        typeId: 'gold18',
        amount: 24.5,
        label: 'طلای آب‌شده و زینتی',
        excluded: false,
      },
      {
        id: 'h_emami',
        typeId: 'coin_emami',
        amount: 2,
        label: 'سکه امامی بانکی',
        excluded: false,
      },
    ],
    transactions: [
      {
        id: 'tx_1',
        timestamp: now - 1.5 * HOUR,
        amountToman: 285000,
        direction: 'DEBIT',
        categoryFa: 'رستوران و کافه',
        merchant: 'کافه لمیز',
        note: 'قهوه و کروسان صبحگاهی',
        accountId: 'acc_blu',
        necessity: 'WANT',
      },
      {
        id: 'tx_2',
        timestamp: now - 22 * HOUR,
        amountToman: 1890000,
        direction: 'DEBIT',
        categoryFa: 'خواربار',
        merchant: 'هایپراستار',
        note: 'خرید هفتگی منزل',
        accountId: 'acc_mellat',
        necessity: 'NEED',
      },
    ],
    commitments: [
      {
        id: 'cm_snapp',
        title: 'خرید اقساطی اسنپ‌پی',
        provider: 'اسنپ‌پی',
        kind: 'BNPL',
        totalAmountToman: 4000000,
        remainingAmountToman: 2000000,
        installmentCount: 4,
        paidInstallmentCount: 2,
        nextDueTimestamp: now + 5 * DAY,
        note: 'قسط سوم اسنپ‌پی',
        isSettled: false,
      },
    ],
    budgetCaps: [
      { categoryFa: 'خواربار', monthlyLimitToman: 9000000 },
      { categoryFa: 'رستوران و کافه', monthlyLimitToman: 3500000 },
    ],
  };
}

function readLocalSavedAt(): number {
  try {
    if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
      return 0;
    }
    const raw = localStorage.getItem(STATE_META_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { savedAt?: unknown };
    return typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt)
      ? parsed.savedAt
      : 0;
  } catch {
    return 0;
  }
}

export function loadPersistedState(): AppPersistedState {
  try {
    if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
      return INITIAL_STATE;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...INITIAL_STATE,
        ...parsed,
      };
    }
    // Check legacy storage
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      // If user had existing data in legacy, migrate it and mark onboarding done
      return {
        ...INITIAL_STATE,
        ...parsed,
        hasSeenOnboarding: true,
      };
    }
    return INITIAL_STATE;
  } catch {
    return INITIAL_STATE;
  }
}

export function savePersistedState(state: AppPersistedState): void {
  const savedAt = Date.now();
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      localStorage.setItem(STATE_META_KEY, JSON.stringify({ savedAt }));
    }
  } catch {
    // Ignore storage quota errors
  }

  const envelope: StoredStateEnvelope = { savedAt, version: 1, state };
  void writeIdbState(envelope);
  void writeOpfsState(envelope);
}

/**
 * Reconciles synchronous localStorage state against durable IndexedDB and OPFS snapshots.
 * Returns a recovered state only when localStorage was evicted or holds an older timestamp;
 * returns null when localStorage is already authoritative (including externally seeded tests).
 */
export async function hydrateDurableState(): Promise<AppPersistedState | null> {
  try {
    const hasLocalStorage =
      typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
    const rawLocal = hasLocalStorage ? localStorage.getItem(STORAGE_KEY) : null;
    const localSavedAt = hasLocalStorage ? readLocalSavedAt() : 0;

    const [idbEnv, opfsEnv] = await Promise.all([readIdbState(), readOpfsState()]);
    const durable = [idbEnv, opfsEnv]
      .filter((env): env is StoredStateEnvelope => env !== null)
      .sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;

    if (!rawLocal) {
      if (!durable) return null;
      const recovered: AppPersistedState = { ...INITIAL_STATE, ...durable.state };
      if (hasLocalStorage) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(recovered));
          localStorage.setItem(STATE_META_KEY, JSON.stringify({ savedAt: durable.savedAt }));
        } catch {
          // Ignore quota error
        }
      }
      return recovered;
    }

    if (durable && localSavedAt > 0 && durable.savedAt > localSavedAt) {
      const recovered: AppPersistedState = { ...INITIAL_STATE, ...durable.state };
      if (hasLocalStorage) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(recovered));
          localStorage.setItem(STATE_META_KEY, JSON.stringify({ savedAt: durable.savedAt }));
        } catch {
          // Ignore quota error
        }
      }
      return recovered;
    }

    // localStorage is present and either newer or seeded directly without meta; mirror forward.
    const parsedLocal = JSON.parse(rawLocal) as Partial<AppPersistedState>;
    const current: AppPersistedState = { ...INITIAL_STATE, ...parsedLocal };
    const forwardEnvelope: StoredStateEnvelope = {
      savedAt: localSavedAt > 0 ? localSavedAt : Date.now(),
      version: 1,
      state: current,
    };
    void writeIdbState(forwardEnvelope);
    void writeOpfsState(forwardEnvelope);
    return null;
  } catch {
    return null;
  }
}

export function resetPersistedState(): AppPersistedState {
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.removeItem(STATE_META_KEY);
    }
  } catch {
    // Ignore
  }
  void clearIdbState();
  void clearOpfsState();
  return INITIAL_STATE;
}
