import React from 'react';
import { Icon } from '../../components/Icon';
import { TabKey } from './types';

interface AppHeaderProps {
  activeTab: TabKey;
  displayedDateLabel: string;
  themeMode?: 'light' | 'dark';
  hasFamilySession: boolean;
  hasUrgentReminders: boolean;
  onNextDay: () => void;
  onResetDay: () => void;
  onPrevDay: () => void;
  onOpenCalc: () => void;
  onToggleTheme: () => void;
  onOpenSecurityExport: () => void;
  onOpenFamilySync: () => void;
  onOpenBackup: () => void;
  onNotificationClick: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  activeTab,
  displayedDateLabel,
  themeMode,
  hasFamilySession,
  hasUrgentReminders,
  onNextDay,
  onResetDay,
  onPrevDay,
  onOpenCalc,
  onToggleTheme,
  onOpenSecurityExport,
  onOpenFamilySync,
  onOpenBackup,
  onNotificationClick,
}) => {
  return (
    <header className="fixed top-0 inset-x-0 z-40 bg-background/85 backdrop-blur-xl pt-safe px-2 sm:px-3 pb-2 transition-all">
      <div className="h-14 flex items-center justify-between gap-1.5 max-w-md mx-auto">
        {activeTab === 'DASHBOARD' ? (
          <div className="flex items-center gap-0.5 bg-white border border-gray-200/80 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] px-1 py-0.5 rounded-full shrink-0 min-w-0">
            <button
              aria-label="روز بعد"
              onClick={onNextDay}
              className="w-5 h-5 flex items-center justify-center rounded-full text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
              type="button"
            >
              <Icon name="chevron_right" size={15} />
            </button>
            <button
              onClick={onResetDay}
              className="text-[11px] font-bold text-gray-900 px-0.5 whitespace-nowrap"
              type="button"
            >
              {displayedDateLabel}
            </button>
            <button
              aria-label="روز قبل"
              onClick={onPrevDay}
              className="w-5 h-5 flex items-center justify-center rounded-full text-gray-500 hover:text-black hover:bg-gray-100 transition-colors"
              type="button"
            >
              <Icon name="chevron_left" size={15} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 bg-surface-container-lowest shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] px-2.5 py-1 rounded-full shrink-0 min-w-0">
            <span className="w-2 h-2 rounded-full bg-secondary-container animate-pulse" />
            <h1 className="text-[11px] font-bold text-on-surface px-0.5 tracking-tight whitespace-nowrap">
              {activeTab === 'ANALYTICS'
                ? 'تحلیل مخارج'
                : activeTab === 'COMMITMENTS'
                ? 'اقساط و چک'
                : 'پس‌انداز و اهداف'}
            </h1>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onOpenCalc}
            aria-label="دستیار هوشمند گرداول"
            className="flex items-center justify-center gap-1 w-7 h-7 sm:w-auto sm:h-8 sm:px-2.5 bg-surface-container-lowest hover:bg-surface-container-low border border-gray-200/60 rounded-full shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] text-on-surface text-[11px] font-semibold transition-all active:scale-95 whitespace-nowrap"
            type="button"
          >
            {activeTab === 'DASHBOARD' && (
              <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            )}
            <span className="hidden sm:inline">هوشمند</span>
            <Icon name="auto_awesome" size={14} className="text-secondary-container" />
          </button>

          <button
            onClick={onToggleTheme}
            data-testid="theme-toggle-button"
            aria-label="تغییر پوسته"
            title="تغییر پوسته"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-surface-container-lowest border border-gray-200/60 flex items-center justify-center text-on-surface shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] active:scale-95 transition-all"
            type="button"
          >
            <Icon name={themeMode === 'dark' ? 'light_mode' : 'dark_mode'} size={15} />
          </button>

          <button
            onClick={onOpenSecurityExport}
            data-testid="security-export-button"
            aria-label="امنیت و خروجی گزارش"
            title="امنیت و خروجی گزارش"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-surface-container-lowest border border-gray-200/60 flex items-center justify-center text-on-surface shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] active:scale-95 transition-all"
            type="button"
          >
            <Icon name="lock" size={15} />
          </button>

          <button
            onClick={onOpenFamilySync}
            data-testid="family-sync-button"
            aria-label="همگام‌سازی خانواده و آیفون"
            title="همگام‌سازی خانواده و آیفون"
            className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-surface-container-lowest border border-gray-200/60 flex items-center justify-center text-on-surface shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] active:scale-95 transition-all"
            type="button"
          >
            <Icon name="sync" size={15} />
            {hasFamilySession && (
              <span className="absolute top-0.5 left-0.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-surface-container-lowest" />
            )}
          </button>

          <button
            onClick={onOpenBackup}
            data-testid="backup-modal-button"
            aria-label="پشتیبان‌گیری رمزنگاری‌شده"
            title="پشتیبان‌گیری رمزنگاری‌شده"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-surface-container-lowest border border-gray-200/60 flex items-center justify-center text-on-surface shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] active:scale-95 transition-all"
            type="button"
          >
            <Icon name="shield_lock" size={15} />
          </button>

          <button
            onClick={onNotificationClick}
            aria-label="اعلان‌ها"
            className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-surface-container-lowest border border-gray-200/60 flex items-center justify-center text-on-surface shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] active:scale-95 transition-all"
            type="button"
          >
            <Icon name="notifications" size={16} />
            {hasUrgentReminders && (
              <span className="absolute top-0.5 left-0.5 w-2 h-2 bg-on-tertiary-container rounded-full ring-2 ring-surface-container-lowest" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
