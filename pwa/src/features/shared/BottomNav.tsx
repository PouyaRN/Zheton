import React from 'react';
import { Icon } from '../../components/Icon';
import { QuickAddTab, TabKey } from './types';

interface BottomNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  onQuickAdd: (tab: QuickAddTab, dir: 'DEBIT' | 'CREDIT') => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  onQuickAdd,
}) => {
  return (
    <div className="fixed bottom-5 inset-x-0 z-40 px-4 pointer-events-none pb-safe">
      <nav className="pointer-events-auto w-full max-w-[380px] mx-auto h-[76px] bg-white/95 backdrop-blur-2xl rounded-full border border-gray-200/80 shadow-[0_12px_32px_-6px_rgba(31,35,43,0.1)] px-2.5 flex items-center justify-between gap-1">
        <button
          onClick={() => onSelectTab('DASHBOARD')}
          data-testid="nav-tab-dashboard"
          title="داشبورد مالی"
          aria-label="داشبورد مالی"
          className={`flex-1 flex flex-col items-center justify-center gap-1.5 h-[62px] rounded-full px-1 transition-all ${
            activeTab === 'DASHBOARD'
              ? 'text-primary font-extrabold bg-surface-container-low/80'
              : 'text-outline font-semibold hover:text-primary'
          }`}
          type="button"
        >
          <Icon name="grid_view" size={32} />
          <span className="text-[11.5px] leading-none whitespace-nowrap">داشبورد</span>
        </button>

        <button
          onClick={() => onSelectTab('ANALYTICS')}
          data-testid="nav-tab-analytics"
          title="تحلیل مخارج"
          aria-label="تحلیل مخارج"
          className={`flex-1 flex flex-col items-center justify-center gap-1.5 h-[62px] rounded-full px-1 transition-all ${
            activeTab === 'ANALYTICS'
              ? 'text-primary font-extrabold bg-surface-container-low/80'
              : 'text-outline font-semibold hover:text-primary'
          }`}
          type="button"
        >
          <Icon name="insights" size={32} />
          <span className="text-[11.5px] leading-none whitespace-nowrap">تحلیل</span>
        </button>

        <button
          onClick={() => onQuickAdd('TXN', 'DEBIT')}
          data-testid="nav-quick-add-button"
          aria-label="تراکنش جدید"
          className="w-14 h-14 shrink-0 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(31,35,43,0.28)] hover:scale-105 active:scale-95 transition-transform"
          type="button"
        >
          <Icon name="add" size={34} />
        </button>

        <button
          onClick={() => onSelectTab('COMMITMENTS')}
          data-testid="nav-tab-commitments"
          title="اقساط و چک"
          aria-label="اقساط و چک"
          className={`flex-1 flex flex-col items-center justify-center gap-1.5 h-[62px] rounded-full px-1 transition-all ${
            activeTab === 'COMMITMENTS'
              ? 'text-primary font-extrabold bg-surface-container-low/80'
              : 'text-outline font-semibold hover:text-primary'
          }`}
          type="button"
        >
          <Icon name="receipt_long" size={32} />
          <span className="text-[11.5px] leading-none whitespace-nowrap">اقساط</span>
        </button>

        <button
          onClick={() => onSelectTab('GOALS')}
          data-testid="nav-tab-goals"
          title="پس‌انداز و اهداف"
          aria-label="پس‌انداز و اهداف"
          className={`flex-1 flex flex-col items-center justify-center gap-1.5 h-[62px] rounded-full px-1 transition-all ${
            activeTab === 'GOALS'
              ? 'text-primary font-extrabold bg-surface-container-low/80'
              : 'text-outline font-semibold hover:text-primary'
          }`}
          type="button"
        >
          <Icon name="savings" size={32} />
          <span className="text-[11.5px] leading-none whitespace-nowrap">اهداف</span>
        </button>
      </nav>
    </div>
  );
};
