import { useEffect, useMemo, useState } from 'react';
import { BackupModal } from './components/BackupModal';
import { CalculatorsModal } from './components/CalculatorsModal';
import { FamilySyncModal, FamilySyncTab } from './components/FamilySyncModal';
import { Icon } from './components/Icon';
import { IosInstallBanner } from './components/IosInstallBanner';
import { MarketDrawer } from './components/MarketDrawer';
import { OnboardingModal } from './components/OnboardingModal';
import { PrintReport } from './components/PrintReport';
import { SecurityExportModal } from './components/SecurityExportModal';
import type { Pairing } from './crypto';
import { commitmentsToReminderItems, localDay, planReminders } from './domain/reminderPlanner';
import { AnalyticsTab } from './features/analytics/AnalyticsTab';
import { CommitmentsTab } from './features/commitments/CommitmentsTab';
import { DashboardTab } from './features/dashboard/DashboardTab';
import { GoalsTab } from './features/goals/GoalsTab';
import {
  NewCardInput, NewCommitmentInput, NewGoalInput, NewHoldingInput, NewTxnInput, QuickAddModal,
} from './features/quickAdd/QuickAddModal';
import { TransferDrawer } from './features/quickAdd/TransferDrawer';
import { AppHeader } from './features/shared/AppHeader';
import { BottomNav } from './features/shared/BottomNav';
import { MarketStatusBanner } from './features/shared/MarketStatusBanner';
import { INITIAL_SAVINGS_GOALS, QuickAddTab, SavingsGoal, TabKey } from './features/shared/types';
import { consumeSmsFromWindow } from './platform/smsBridge';
import {
  LoadedFamilySession, loadFamilySession, mergeSyncedTransactions, parsePairingInput, publishPwaTransaction,
} from './security/syncClient';
import { fetchVerifiedMarketState, getInitialMarketState, VerifiedMarketState } from './services/marketService';
import { getDemoState, hydrateDurableState, loadPersistedState, savePersistedState } from './services/storageService';
import { requestPersistentStorage } from './storage/persistenceGuard';
import { AssetKind, BankAccount, Commitment, Holding, Transaction, TxnDirection } from './types';
import { getJalaliDate, toFaDigits } from './utils/format';
import { detectBankByPan, IRANIAN_BANKS } from './utils/shetabKit';
import { parseBankSms, SAMPLE_BANK_SMS } from './utils/smsParser';

export default function App() {
  const [state, setState] = useState(() => loadPersistedState());
  const [marketState, setMarketState] = useState<VerifiedMarketState>(() => getInitialMarketState());
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const quotes = marketState.quotes;

  const [activeTab, setActiveTab] = useState<TabKey>('DASHBOARD');
  const [dayOffset, setDayOffset] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>(INITIAL_SAVINGS_GOALS);

  // Modals & Drawers
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [isSecurityExportOpen, setIsSecurityExportOpen] = useState(false);
  const [isFamilySyncOpen, setIsFamilySyncOpen] = useState(false);
  const [familySyncInitialTab, setFamilySyncInitialTab] = useState<FamilySyncTab>('FAMILY');
  const [familySession, setFamilySession] = useState<LoadedFamilySession | null>(null);
  const [pendingPairing, setPendingPairing] = useState<Pairing | null>(null);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddTab, setQuickAddTab] = useState<QuickAddTab>('TXN');
  const [quickAddInitialDirection, setQuickAddInitialDirection] = useState<TxnDirection>('DEBIT');
  const [smsRaw, setSmsRaw] = useState(SAMPLE_BANK_SMS[0].text);
  const [isTransferDrawerOpen, setIsTransferDrawerOpen] = useState(false);
  const [isMarketDrawerOpen, setIsMarketDrawerOpen] = useState(false);
  const [marketFilter, setMarketFilter] = useState<'ALL' | AssetKind>('ALL');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2600);
  };

  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  useEffect(() => {
    let active = true;
    void requestPersistentStorage();
    void hydrateDurableState().then((recovered) => {
      if (active && recovered) {
        setState(recovered);
      }
    });

    const incomingSms = consumeSmsFromWindow();
    if (incomingSms) {
      setSmsRaw(incomingSms.rawSms);
      setQuickAddTab('SMS');
      setIsQuickAddOpen(true);
      showToast('پیامک دریافتی آماده بررسی و ثبت است');
    }

    if (typeof window !== 'undefined' && window.location.hash) {
      const pairing = parsePairingInput(window.location.hash, window.location.origin);
      if (pairing) {
        try {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}`,
          );
        } catch {
          // Safe fallback when history.replaceState is restricted
        }
        setPendingPairing(pairing);
        setFamilySyncInitialTab('FAMILY');
        setIsFamilySyncOpen(true);
      }
    }

    void loadFamilySession()
      .then((loaded) => {
        if (active) setFamilySession(loaded);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const isDark = state.themeMode === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#070a0f' : '#f8f9fc');
    }
  }, [state.themeMode]);

  const handleRefreshRates = async () => {
    if (isRefreshingRates) return;
    setIsRefreshingRates(true);
    try {
      const next = await fetchVerifiedMarketState();
      setMarketState(next);
    } finally {
      setIsRefreshingRates(false);
    }
  };

  useEffect(() => {
    let active = true;
    const refreshRates = async () => {
      const next = await fetchVerifiedMarketState();
      if (active) setMarketState(next);
    };
    void refreshRates();
    const timer = setInterval(refreshRates, 15 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  // Derived metrics & planner summaries
  const displayedDateLabel = useMemo(() => {
    const targetDate = new Date(Date.now() + dayOffset * 24 * 3600 * 1000);
    const j = getJalaliDate(targetDate);
    const dayAndMonth = j.formatted.split(' ').slice(0, 2).join(' ');
    if (dayOffset === 0) return `امروز، ${dayAndMonth}`;
    if (dayOffset === -1) return `دیروز، ${dayAndMonth}`;
    if (dayOffset === 1) return `فردا، ${dayAndMonth}`;
    return j.formatted;
  }, [dayOffset]);

  const urgentCommitment = useMemo(() => {
    const now = Date.now();
    const sevenDays = 7 * 24 * 3600 * 1000;
    return (
      state.commitments
        .filter(
          (c) =>
            !c.isSettled &&
            c.nextDueTimestamp > 0 &&
            c.nextDueTimestamp - now >= 0 &&
            c.nextDueTimestamp - now <= sevenDays,
        )
        .sort((a, b) => a.nextDueTimestamp - b.nextDueTimestamp)[0] ?? null
    );
  }, [state.commitments]);

  const reminderPlan = useMemo(
    () =>
      planReminders(
        commitmentsToReminderItems(state.commitments),
        state.reminderSettings,
        Date.now(),
        state.firedReminderKeys ?? [],
      ),
    [state.commitments, state.reminderSettings, state.firedReminderKeys],
  );

  const hasUrgentReminders =
    reminderPlan.dueSoonCount > 0 || reminderPlan.oneShots.some((o) => o.overdue);

  const totalCommitmentsToman = useMemo(
    () => state.commitments.reduce((sum, c) => sum + c.totalAmountToman, 0),
    [state.commitments],
  );
  const remainingCommitmentsToman = useMemo(
    () =>
      state.commitments
        .filter((c) => !c.isSettled)
        .reduce((sum, c) => sum + c.remainingAmountToman, 0),
    [state.commitments],
  );
  const paidCommitmentsToman = Math.max(0, totalCommitmentsToman - remainingCommitmentsToman);
  const commitmentsProgressPct =
    totalCommitmentsToman > 0
      ? Math.round((paidCommitmentsToman / totalCommitmentsToman) * 100)
      : 0;

  const liquidBalanceToman = useMemo(
    () => state.accounts.reduce((acc, item) => acc + item.balanceToman, 0),
    [state.accounts],
  );
  const portfolioValueToman = useMemo(
    () =>
      state.holdings.reduce((sum, h) => {
        if (h.excluded || h.archived) return sum;
        const q = quotes.find((item) => item.id === h.typeId);
        return sum + Math.round(h.amount * (q ? q.priceToman : 0));
      }, 0),
    [state.holdings, quotes],
  );
  const totalCombinedBalanceToman = liquidBalanceToman + portfolioValueToman;
  const totalSavingsMillion = useMemo(
    () => savingsGoals.reduce((s, g) => s + g.currentMillion, 0),
    [savingsGoals],
  );
  const monthlyCashflowToman = useMemo(() => {
    const credits = state.transactions
      .filter((t) => t.direction === 'CREDIT')
      .reduce((s, t) => s + t.amountToman, 0);
    const debits = state.transactions
      .filter((t) => t.direction === 'DEBIT')
      .reduce((s, t) => s + t.amountToman, 0);
    return credits - debits;
  }, [state.transactions]);

  // Actions
  const openQuickAdd = (tab: QuickAddTab, dir?: TxnDirection) => {
    if (dir) setQuickAddInitialDirection(dir);
    setQuickAddTab(tab);
    setIsQuickAddOpen(true);
  };

  const handleCopy = (text: string, id: string, label: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    showToast(`${label} در حافظه کپی شد`);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleNotificationClick = () => {
    setActiveTab('COMMITMENTS');
    const nextFire = reminderPlan.oneShots[0];
    if (nextFire) {
      const daysLeft = localDay(nextFire.dueAt) - localDay(Date.now());
      if (daysLeft < 0) {
        showToast(`سررسید «${nextFire.title}» ${toFaDigits(Math.abs(daysLeft))} روز گذشته است`);
      } else if (daysLeft === 0) {
        showToast(`سررسید «${nextFire.title}» امروز است`);
      } else {
        showToast(`سررسید «${nextFire.title}» ${toFaDigits(daysLeft)} روز دیگر است`);
      }
    } else if (reminderPlan.dueSoonCount > 0) {
      showToast(`${toFaDigits(reminderPlan.dueSoonCount)} تعهد پیش‌رو در ۷ روز آینده دارید`);
    } else {
      showToast('یادآور معوق یا نزدیک سررسیدی ثبت نشده است');
    }
  };

  const handleAddTransaction = (input: NewTxnInput) => {
    const newTx: Transaction = {
      id: `tx_${Date.now()}`,
      timestamp: Date.now(),
      amountToman: input.amountToman,
      direction: input.direction,
      categoryFa: input.categoryFa,
      merchant: input.merchant,
      note: input.note,
      accountId: input.accountId,
      necessity: input.necessity,
    };

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((acc) => {
        if (acc.id !== input.accountId) return acc;
        const delta = input.direction === 'DEBIT' ? -input.amountToman : input.amountToman;
        return {
          ...acc,
          balanceToman: Math.max(0, acc.balanceToman + delta),
          updatedAt: Date.now(),
        };
      }),
      transactions: [newTx, ...prev.transactions],
    }));
    showToast('تراکنش با موفقیت ثبت شد');
    if (familySession) {
      void publishPwaTransaction(familySession, newTx).catch(() => {});
    }
  };

  const handleParseAndSaveSms = () => {
    const parsed = parseBankSms(smsRaw);
    if (!parsed) return;
    const matchedAccount =
      state.accounts.find((a) => a.bankNameFa.includes(parsed.bankNameFa)) ?? state.accounts[0];

    const newTx: Transaction = {
      id: `tx_sms_${Date.now()}`,
      timestamp: Date.now(),
      amountToman: parsed.amountToman,
      direction: parsed.direction,
      categoryFa: parsed.categoryFa,
      merchant: parsed.merchant,
      note: `ثبت خودکار از پیامک ${parsed.bankNameFa}`,
      accountId: matchedAccount?.id,
      necessity: parsed.necessity,
    };

    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((acc) => {
        if (acc.id !== matchedAccount?.id) return acc;
        const nextBal =
          parsed.balanceToman !== null
            ? parsed.balanceToman
            : Math.max(
                0,
                acc.balanceToman +
                  (parsed.direction === 'DEBIT' ? -parsed.amountToman : parsed.amountToman),
              );
        return { ...acc, balanceToman: nextBal, updatedAt: Date.now() };
      }),
      transactions: [newTx, ...prev.transactions],
    }));

    setIsQuickAddOpen(false);
    showToast(`پیامک ${parsed.bankNameFa} استخراج و ثبت شد`);
    if (familySession) {
      void publishPwaTransaction(familySession, newTx).catch(() => {});
    }
  };

  const handleAddHolding = (input: NewHoldingInput) => {
    const newHolding: Holding = {
      id: `h_${Date.now()}`,
      typeId: input.typeId,
      amount: input.amount,
      label: input.label,
      excluded: false,
    };
    setState((prev) => ({ ...prev, holdings: [newHolding, ...prev.holdings] }));
    showToast('دارایی جدید به سبد اضافه شد');
  };

  const handleAddCard = (input: NewCardInput) => {
    const detected = detectBankByPan(input.panDigits) ?? IRANIAN_BANKS[0];
    const newAcc: BankAccount = {
      id: `acc_${Date.now()}`,
      bankKey: detected.key,
      bankNameFa: detected.fa,
      pan: input.panDigits.padEnd(16, '0').slice(0, 16),
      sheba: input.sheba || undefined,
      balanceToman: input.balanceToman,
      nickname: input.nickname || `کارت ${detected.fa}`,
      theme: 'default',
      updatedAt: Date.now(),
    };
    setState((prev) => ({ ...prev, accounts: [...prev.accounts, newAcc] }));
    showToast(`کارت ${detected.fa} اضافه شد`);
  };

  const handleAddCommitment = (input: NewCommitmentInput) => {
    const newCm: Commitment = {
      id: `cm_${Date.now()}`,
      title: input.title,
      provider: input.provider,
      kind: input.kind,
      totalAmountToman: input.totalAmountToman,
      remainingAmountToman: input.totalAmountToman,
      installmentCount: input.installmentCount,
      paidInstallmentCount: 0,
      nextDueTimestamp: Date.now() + input.dueDays * 24 * 3600 * 1000,
      isSettled: false,
    };
    setState((prev) => ({ ...prev, commitments: [newCm, ...prev.commitments] }));
    showToast('قسط / تعهد جدید ثبت شد');
  };

  const handleToggleCommitmentSettled = (commitmentId: string) => {
    const target = state.commitments.find((c) => c.id === commitmentId);
    setState((prev) => ({
      ...prev,
      commitments: prev.commitments.map((item) =>
        item.id === commitmentId ? { ...item, isSettled: !item.isSettled } : item,
      ),
    }));
    showToast(
      target?.isSettled ? 'به حالت در جریان برگشت' : 'به عنوان تسویه‌شده علامت‌گذاری شد',
    );
  };

  const handleAddGoal = (input: NewGoalInput) => {
    const goal: SavingsGoal = {
      id: `goal_${Date.now()}`,
      title: input.title,
      currentMillion: input.currentMillion,
      targetMillion: input.targetMillion,
      category: input.category,
      etaLabel: `${toFaDigits(
        Math.max(1, Math.ceil((input.targetMillion - input.currentMillion) / 9)),
      )} ماه تا تکمیل`,
    };
    setSavingsGoals((prev) => [goal, ...prev]);
    showToast('هدف پس‌انداز جدید تعریف شد');
  };

  const handleDepositToGoal = (goalId: string, addMillion = 5) => {
    setSavingsGoals((prev) =>
      prev.map((g) =>
        g.id === goalId
          ? { ...g, currentMillion: Math.min(g.targetMillion, g.currentMillion + addMillion) }
          : g,
      ),
    );
    showToast(`${toFaDigits(addMillion)} میلیون تومان به هدف واریز شد`);
  };

  return (
    <div className="bg-background text-on-surface flex flex-col min-h-screen overflow-x-clip selection:bg-primary selection:text-on-primary antialiased">
      {toastMessage && (
        <div className="fixed top-20 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div className="bg-primary text-on-primary px-4 py-2.5 rounded-full shadow-[0_8px_24px_rgba(9,13,21,0.22)] flex items-center gap-2 text-[12px] font-bold animate-bounce">
            <Icon name="check_circle" size={16} className="text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      <AppHeader
        activeTab={activeTab}
        displayedDateLabel={displayedDateLabel}
        themeMode={state.themeMode}
        hasFamilySession={Boolean(familySession)}
        hasUrgentReminders={hasUrgentReminders}
        onNextDay={() => setDayOffset((d) => d + 1)}
        onResetDay={() => setDayOffset(0)}
        onPrevDay={() => setDayOffset((d) => d - 1)}
        onOpenCalc={() => setIsCalcOpen(true)}
        onToggleTheme={() =>
          setState((prev) => ({
            ...prev,
            themeMode: prev.themeMode === 'dark' ? 'light' : 'dark',
          }))
        }
        onOpenSecurityExport={() => setIsSecurityExportOpen(true)}
        onOpenFamilySync={() => {
          setFamilySyncInitialTab('FAMILY');
          setIsFamilySyncOpen(true);
        }}
        onOpenBackup={() => setIsBackupOpen(true)}
        onNotificationClick={handleNotificationClick}
      />

      <main className="flex flex-col relative w-full pt-20 pb-32 px-4 max-w-md mx-auto min-h-[100dvh]">
        <MarketStatusBanner
          marketState={marketState}
          quotesCount={quotes.length}
          isRefreshingRates={isRefreshingRates}
          onRefreshRates={handleRefreshRates}
        />
        <IosInstallBanner />

        {activeTab === 'DASHBOARD' && (
          <DashboardTab
            state={state}
            quotes={quotes}
            totalCombinedBalanceToman={totalCombinedBalanceToman}
            monthlyCashflowToman={monthlyCashflowToman}
            remainingCommitmentsToman={remainingCommitmentsToman}
            urgentCommitment={urgentCommitment}
            onTogglePrivacy={() =>
              setState((prev) => ({ ...prev, privacyMode: !prev.privacyMode }))
            }
            onOpenQuickAdd={openQuickAdd}
            onOpenTransferDrawer={() => setIsTransferDrawerOpen(true)}
            onOpenMarketDrawer={() => setIsMarketDrawerOpen(true)}
            onSelectTab={setActiveTab}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'ANALYTICS' && (
          <AnalyticsTab
            state={state}
            onOpenCalc={() => setIsCalcOpen(true)}
            onOpenQuickAdd={openQuickAdd}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'COMMITMENTS' && (
          <CommitmentsTab
            state={state}
            totalCommitmentsToman={totalCommitmentsToman}
            remainingCommitmentsToman={remainingCommitmentsToman}
            paidCommitmentsToman={paidCommitmentsToman}
            commitmentsProgressPct={commitmentsProgressPct}
            urgentCommitment={urgentCommitment}
            copiedId={copiedId}
            onCopy={handleCopy}
            onToggleCommitmentSettled={handleToggleCommitmentSettled}
            onOpenQuickAdd={openQuickAdd}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'GOALS' && (
          <GoalsTab
            state={state}
            quotes={quotes}
            savingsGoals={savingsGoals}
            totalSavingsMillion={totalSavingsMillion}
            onDepositToGoal={handleDepositToGoal}
            onOpenQuickAdd={openQuickAdd}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickAdd={(tab, dir) => openQuickAdd(tab, dir)}
      />

      <TransferDrawer
        isOpen={isTransferDrawerOpen}
        accounts={state.accounts}
        privacyMode={state.privacyMode}
        onClose={() => setIsTransferDrawerOpen(false)}
        onCopy={handleCopy}
        onOpenAddCard={() => openQuickAdd('CARD')}
      />

      <MarketDrawer
        isOpen={isMarketDrawerOpen}
        onClose={() => setIsMarketDrawerOpen(false)}
        marketState={marketState}
        quotes={quotes}
        marketFilter={marketFilter}
        onFilterChange={setMarketFilter}
        onRefreshRates={handleRefreshRates}
        isRefreshingRates={isRefreshingRates}
      />

      <QuickAddModal
        isOpen={isQuickAddOpen}
        quickAddTab={quickAddTab}
        initialDirection={quickAddInitialDirection}
        smsRaw={smsRaw}
        accounts={state.accounts}
        quotes={quotes}
        onTabChange={setQuickAddTab}
        onSmsRawChange={setSmsRaw}
        onClose={() => setIsQuickAddOpen(false)}
        onAddTransaction={handleAddTransaction}
        onSaveParsedSms={handleParseAndSaveSms}
        onAddHolding={handleAddHolding}
        onAddCard={handleAddCard}
        onAddCommitment={handleAddCommitment}
        onAddGoal={handleAddGoal}
        onOpenIosShortcuts={() => {
          setFamilySyncInitialTab('IOS_SMS');
          setIsFamilySyncOpen(true);
        }}
        onShowToast={showToast}
      />

      <OnboardingModal
        isOpen={!state.hasSeenOnboarding}
        onComplete={() => setState((prev) => { const next = { ...prev, hasSeenOnboarding: true }; savePersistedState(next); return next; })}
        onLoadDemo={() => { const demo = getDemoState(); setState(demo); savePersistedState(demo); showToast('اطلاعات نمونه نمایشی بارگذاری شد'); }}
      />
      <CalculatorsModal isOpen={isCalcOpen} onClose={() => setIsCalcOpen(false)} quotes={quotes} />
      <BackupModal
        isOpen={isBackupOpen}
        onClose={() => setIsBackupOpen(false)}
        state={state}
        onRestoreState={(next) => { setState(next); savePersistedState(next); }}
        onNotify={showToast}
      />
      <FamilySyncModal
        isOpen={isFamilySyncOpen}
        initialTab={familySyncInitialTab}
        state={state}
        session={familySession}
        pendingPairing={pendingPairing}
        onClose={() => setIsFamilySyncOpen(false)}
        onSessionChange={setFamilySession}
        onClearPendingPairing={() => setPendingPairing(null)}
        onMergedSyncedTransactions={(synced, sent, received) => {
          setState((prev) => { const next = { ...prev, transactions: mergeSyncedTransactions(prev.transactions, synced).merged }; savePersistedState(next); return next; });
          showToast(`همگام‌سازی انجام شد (${toFaDigits(sent)} ارسال، ${toFaDigits(received)} دریافت)`);
        }}
        onRestoreState={(next) => { setState(next); savePersistedState(next); }}
        onOpenSmsText={(smsText) => { setSmsRaw(smsText); setQuickAddTab('SMS'); setIsQuickAddOpen(true); }}
        onNotify={showToast}
      />
      <SecurityExportModal
        isOpen={isSecurityExportOpen}
        onClose={() => setIsSecurityExportOpen(false)}
        state={state}
        onRequestPrint={() => window.print()}
        onNotify={showToast}
      />
      {isSecurityExportOpen && <PrintReport state={state} nowMs={Date.now()} />}
    </div>
  );
}
