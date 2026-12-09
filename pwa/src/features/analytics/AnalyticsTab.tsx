import React, { useState } from 'react';
import { Icon } from '../../components/Icon';
import { AppPersistedState } from '../../services/storageService';
import { TxnDirection } from '../../types';
import { formatToman } from '../../utils/format';
import { QuickAddTab } from '../shared/types';

interface AnalyticsTabProps {
  state: AppPersistedState;
  onOpenCalc: () => void;
  onOpenQuickAdd: (tab: QuickAddTab, dir?: TxnDirection) => void;
  onShowToast: (msg: string) => void;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({
  state,
  onOpenCalc,
  onOpenQuickAdd,
  onShowToast,
}) => {
  const [analyticsPeriod, setAnalyticsPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly');
  const [txnFilterModalOpen, setTxnFilterModalOpen] = useState(false);
  const [txnSearchQuery, setTxnSearchQuery] = useState('');

  const periodLabelFa =
    analyticsPeriod === 'daily'
      ? 'امروز ۲۵ آبان'
      : analyticsPeriod === 'weekly'
      ? 'هفته ۲۴ بهار'
      : analyticsPeriod === 'monthly'
      ? 'آبان ۱۴۰۳'
      : 'سال ۱۴۰۳';

  return (
    <div className="flex flex-col w-full gap-4">
      <section className="flex items-center justify-between gap-1.5 p-1 bg-surface-container-lowest rounded-full shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)]">
        {(
          [
            { id: 'daily', label: 'روزانه' },
            { id: 'weekly', label: 'هفتگی' },
            { id: 'monthly', label: 'ماهانه' },
            { id: 'yearly', label: 'سالانه' },
          ] as const
        ).map((p) => {
          const active = analyticsPeriod === p.id;
          return (
            <button
              key={p.id}
              onClick={() => setAnalyticsPeriod(p.id)}
              className={`flex-1 py-2 rounded-full text-label-md transition-all ${
                active
                  ? 'bg-primary-container text-on-primary shadow-[0_4px_12px_rgba(31,35,43,0.18)] font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
              type="button"
            >
              {p.label}
            </button>
          );
        })}
      </section>

      <section className="relative bg-surface-container-lowest rounded-[28px] p-5 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04),0_2px_6px_-1px_rgba(31,35,43,0.02)] overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed">
              <Icon name="query_stats" size={18} />
            </span>
            <div>
              <span className="block text-label-sm text-on-surface-variant">وضعیت تراز</span>
              <span className="block text-headline-sm text-on-surface font-bold">
                {periodLabelFa}
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low text-label-sm text-secondary-container font-semibold">
            <Icon name="bolt" size={14} />
            به‌روز شد
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="bg-surface-container-low/60 rounded-[22px] p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-label-sm text-on-surface-variant">مجموع مخارج</span>
              <span className="w-6 h-6 rounded-full bg-tertiary-fixed flex items-center justify-center text-on-tertiary-container">
                <Icon name="arrow_outward" size={14} />
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-[26px] leading-tight text-on-surface font-extrabold tracking-tight num-tabular">
                  {state.privacyMode
                    ? '•••••'
                    : formatToman(
                        state.transactions
                          .filter((t) => t.direction === 'DEBIT')
                          .reduce((s, t) => s + t.amountToman, 0),
                      )}
                </span>
                <span className="text-label-sm text-on-surface-variant">تومان</span>
              </div>
              <div className="inline-flex items-center gap-1 mt-1 text-on-tertiary-container text-label-sm">
                <Icon name="trending_down" size={14} />
                <span>۱۲٪ کمتر از دوره پیش</span>
              </div>
            </div>
          </div>

          <div className="bg-surface-container-low/60 rounded-[22px] p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-label-sm text-on-surface-variant">دریافتی ناخالص</span>
              <span className="w-6 h-6 rounded-full bg-secondary-fixed flex items-center justify-center text-secondary">
                <Icon name="south_west" size={14} />
              </span>
            </div>
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-[26px] leading-tight text-on-surface font-extrabold tracking-tight num-tabular">
                  {state.privacyMode
                    ? '•••••'
                    : formatToman(
                        state.transactions
                          .filter((t) => t.direction === 'CREDIT')
                          .reduce((s, t) => s + t.amountToman, 0),
                      )}
                </span>
                <span className="text-label-sm text-on-surface-variant">تومان</span>
              </div>
              <div className="inline-flex items-center gap-1 mt-1 text-secondary text-label-sm">
                <Icon name="verified" size={14} />
                <span>۲ واریزی موفق</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3">
          <div className="flex items-center justify-between mb-3">
            <span className="text-label-sm text-on-surface-variant font-medium">
              ریتم جریان نقدینگی روزانه
            </span>
            <span className="text-label-sm text-on-surface-variant">میانگین: ۲.۶ م</span>
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-32 px-1">
            {[
              { day: 'ش', h: '38%', peak: false },
              { day: 'ی', h: '55%', peak: false },
              { day: 'د', h: '28%', peak: false },
              { day: 'س', h: '68%', peak: false },
              { day: 'چ', h: '45%', peak: false },
              { day: 'پ', h: '95%', peak: true },
              { day: 'ج', h: '32%', peak: false },
            ].map((bar) => (
              <div
                key={bar.day}
                className="relative flex flex-col items-center gap-1.5 h-full justify-end group"
              >
                {bar.peak && (
                  <span className="absolute -top-6 px-1.5 py-0.5 rounded-full bg-on-tertiary-container text-on-tertiary text-[9px] font-bold shadow-sm whitespace-nowrap animate-bounce">
                    اوج هفته
                  </span>
                )}
                <div
                  style={{ height: bar.h }}
                  className={`w-full rounded-full transition-all ${
                    bar.peak
                      ? 'bg-primary-container shadow-[0_4px_12px_rgba(31,35,43,0.2)]'
                      : 'bg-surface-container-high group-hover:bg-secondary-container'
                  }`}
                />
                <span
                  className={`text-label-sm ${
                    bar.peak ? 'text-on-surface font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  {bar.day}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative bg-surface-container-lowest rounded-[28px] p-5 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-secondary-fixed flex items-center justify-center text-secondary">
              <Icon name="psychology" size={20} />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-fixed/50 text-secondary text-label-sm font-bold">
                مخصوص تو
              </span>
              <h2 className="text-headline-sm text-on-surface font-bold mt-0.5">
                فرصت صرفه‌جویی ۷۵۰ هزار تومانی
              </h2>
            </div>
          </div>
          <div className="w-12 h-12 rounded-full shrink-0 bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Icon name="savings" size={26} />
          </div>
        </div>
        <p className="text-body-sm text-on-surface-variant leading-relaxed mb-4">
          سفارش‌های کافه‌گردی شما در روزهای پنج‌شنبه ۴۰٪ فراتر از حد تعادل ثبت شده است. با فعال‌سازی
          سقف هوشمند هفتگی، پس‌انداز ماهانه شما به ۳,۱۰۰,۰۰۰ تومان افزایش می‌یابد.
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onShowToast('سقف هوشمند بودجه کافه و تفریح فعال شد')}
            className="flex-1 py-2.5 px-4 rounded-full bg-primary-container text-on-primary text-label-md font-semibold flex items-center justify-center gap-1.5 shadow-[0_4px_14px_rgba(31,35,43,0.15)] active:scale-95 transition-all"
            type="button"
          >
            <Icon name="tune" size={16} />
            <span>فعال‌سازی سقف بودجه</span>
          </button>
          <button
            onClick={onOpenCalc}
            aria-label="تنظیمات بیشتر"
            className="py-2.5 px-3.5 rounded-full bg-surface-container-low text-on-surface text-label-md flex items-center justify-center hover:bg-surface-container transition-all"
            type="button"
          >
            <Icon name="more_horiz" size={18} />
          </button>
        </div>
      </section>

      <section className="bg-surface-container-lowest rounded-[28px] p-5 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="text-label-sm text-on-surface-variant block">تقسیم‌بندی سبد مخارج</span>
            <h3 className="text-headline-sm text-on-surface font-bold">دسته‌بندی‌های فعال</h3>
          </div>
          <button
            onClick={onOpenCalc}
            className="text-label-sm text-secondary-container font-semibold flex items-center gap-0.5"
            type="button"
          >
            <span>گزارش کامل</span>
            <Icon name="chevron_left" size={16} />
          </button>
        </div>

        <div className="flex items-center justify-center py-2 mb-4">
          <div className="relative w-40 h-40 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle
                className="text-surface-container-low"
                cx="60"
                cy="60"
                fill="none"
                r="48"
                stroke="currentColor"
                strokeWidth="12"
              />
              <circle
                cx="60"
                cy="60"
                fill="none"
                r="48"
                stroke="#1f232b"
                strokeDasharray="105.5 301.6"
                strokeDashoffset="0"
                strokeLinecap="round"
                strokeWidth="12"
              />
              <circle
                cx="60"
                cy="60"
                fill="none"
                r="48"
                stroke="#ea5c3c"
                strokeDasharray="72.4 301.6"
                strokeDashoffset="-108"
                strokeLinecap="round"
                strokeWidth="12"
              />
              <circle
                cx="60"
                cy="60"
                fill="none"
                r="48"
                stroke="#2170e4"
                strokeDasharray="45.2 301.6"
                strokeDashoffset="-182"
                strokeLinecap="round"
                strokeWidth="12"
              />
              <circle
                cx="60"
                cy="60"
                fill="none"
                r="48"
                stroke="#f59e0b"
                strokeDasharray="42.2 301.6"
                strokeDashoffset="-230"
                strokeLinecap="round"
                strokeWidth="12"
              />
              <circle
                cx="60"
                cy="60"
                fill="none"
                r="48"
                stroke="#14b8a6"
                strokeDasharray="36.2 301.6"
                strokeDashoffset="-274"
                strokeLinecap="round"
                strokeWidth="12"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-label-sm text-on-surface-variant font-medium">سهم اعظم</span>
              <span className="text-headline-md text-on-surface font-black mt-0.5">۳۵٪</span>
              <span className="text-label-sm text-on-surface font-semibold">مسکن و قبوض</span>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {[
            {
              title: 'مسکن، اجاره و قبوض',
              amount: '۶,۴۱۰,۰۰۰ تومان',
              pct: '۳۵٪',
              icon: 'apartment',
              iconClass: 'bg-primary-container text-on-primary',
              badgeClass: 'bg-primary-container text-on-primary',
            },
            {
              title: 'خوراک و سوپرمارکت',
              amount: '۴,۳۹۶,۰۰۰ تومان',
              pct: '۲۴٪',
              icon: 'restaurant',
              iconClass: 'bg-tertiary-fixed text-on-tertiary-container',
              badgeClass: 'bg-tertiary-fixed text-on-tertiary-container',
            },
            {
              title: 'تعهدات، قسط و بیمه',
              amount: '۲,۷۴۸,۰۰۰ تومان',
              pct: '۱۵٪',
              icon: 'account_balance_wallet',
              iconClass: 'bg-secondary-fixed text-secondary',
              badgeClass: 'bg-secondary-fixed text-secondary',
            },
            {
              title: 'حمل‌ونقل و سوخت',
              amount: '۲,۵۶۴,۰۰۰ تومان',
              pct: '۱۴٪',
              icon: 'directions_car',
              iconClass: 'bg-surface-container-high text-on-surface',
              badgeClass: 'bg-surface-container text-on-surface',
            },
            {
              title: 'تفریح و سرگرمی',
              amount: '۲,۱۹۸,۰۰۰ تومان',
              pct: '۱۲٪',
              icon: 'attractions',
              iconClass: 'bg-surface-container-high text-on-surface',
              badgeClass: 'bg-surface-container text-on-surface',
            },
          ].map((cat) => (
            <div
              key={cat.title}
              className="flex items-center justify-between p-2.5 rounded-2xl bg-surface-container-low/50"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-8 h-8 rounded-full ${cat.iconClass} flex items-center justify-center`}
                >
                  <Icon name={cat.icon} size={16} />
                </span>
                <div>
                  <span className="block text-body-sm text-on-surface font-bold">{cat.title}</span>
                  <span className="block text-label-sm text-on-surface-variant num-tabular">
                    {state.privacyMode ? '•••••• تومان' : cat.amount}
                  </span>
                </div>
              </div>
              <span className={`px-2.5 py-1 rounded-full ${cat.badgeClass} text-label-sm font-bold`}>
                {cat.pct}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section
        onClick={() => onOpenQuickAdd('SMS')}
        className="cursor-pointer bg-surface-container-lowest rounded-[28px] p-4 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] flex items-center justify-between gap-3 active:scale-[0.99] transition"
      >
        <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 bg-surface-container-low">
          <img
            className="w-full h-full object-cover"
            alt="Bank SMS Sync"
            src="https://lh3.googleusercontent.com/aida-public/AB6AXuApjXCHnnzBe6tqnz9nVCtcT3fiAMrHsg4ejZLkUY4aXXuTMDx-dwr_mNG7MQACbZli_qqAj1wD2qdeWcBmyyLubB8cDljwr3nyUYBODdr_Iv84eag2D1iVo1oVPvwolhLI-BLEXUVH8MJvn1DNYVj5j_za9jsfJ6qxLbdjG9GeG-NzAQAhA97-ucSjjp6b0-IlmQSd1pVZyHM-uJsNUMIOxYBAdt13-kFItBc7mJVY"
          />
        </div>
        <div className="flex-1 min-w-0">
          <span className="block text-body-sm text-on-surface font-bold truncate">
            ثبت آسان تراکنش اسنپ و فاکتور
          </span>
          <span className="block text-label-sm text-on-surface-variant">
            همگام‌سازی پیامک‌های بانکی در ثانیه
          </span>
        </div>
        <button
          className="w-10 h-10 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface hover:bg-surface-container active:scale-95 transition-all shrink-0"
          type="button"
        >
          <Icon name="sync" size={20} />
        </button>
      </section>

      <section className="bg-surface-container-lowest rounded-[28px] p-5 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] mb-2">
        <div className="flex items-center justify-between mb-4">
          <div>
            <span className="text-label-sm text-on-surface-variant block">ردگیری جریان پول</span>
            <h3 className="text-headline-sm text-on-surface font-bold">
              تراکنش‌های عمده این هفته
            </h3>
          </div>
          <button
            onClick={() => setTxnFilterModalOpen((v) => !v)}
            aria-label="فیلتر تراکنش‌ها"
            className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface"
            type="button"
          >
            <Icon name="filter_list" size={18} />
          </button>
        </div>

        {txnFilterModalOpen && (
          <div className="mb-3">
            <input
              type="text"
              value={txnSearchQuery}
              onChange={(e) => setTxnSearchQuery(e.target.value)}
              placeholder="جستجو در نام فروشگاه یا دسته‌بندی..."
              className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2 text-xs text-on-surface focus:outline-none"
            />
          </div>
        )}

        <div className="space-y-3">
          {[
            {
              title: 'هایپرمی پالادیوم',
              sub: 'پنج‌شنبه ۲۴ خرداد • ۱۸:۴۵',
              amount: '-۱,۴۵۰,۰۰۰',
              icon: 'local_mall',
            },
            {
              title: 'کافه روبرتو (دورهمی کاری)',
              sub: 'چهارشنبه ۲۳ خرداد • ۲۰:۱۵',
              amount: '-۵۸۰,۰۰۰',
              icon: 'coffee',
            },
            {
              title: 'جایگاه سوخت ولنجک',
              sub: 'سه‌شنبه ۲۲ خرداد • ۰۹:۳۰',
              amount: '-۲۲۰,۰۰۰',
              icon: 'local_gas_station',
            },
            ...state.transactions.slice(0, 3).map((t) => ({
              title: t.merchant,
              sub: `امروز • ${t.categoryFa}`,
              amount: `${t.direction === 'CREDIT' ? '+' : '-'}${formatToman(t.amountToman)}`,
              icon: t.direction === 'CREDIT' ? 'payments' : 'receipt',
            })),
          ]
            .filter((item) =>
              txnSearchQuery.trim() === '' ? true : item.title.includes(txnSearchQuery),
            )
            .map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-2 rounded-2xl hover:bg-surface-container-low/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface">
                    <Icon name={item.icon} size={20} />
                  </div>
                  <div>
                    <span className="block text-body-sm text-on-surface font-bold">
                      {item.title}
                    </span>
                    <span className="block text-label-sm text-on-surface-variant">{item.sub}</span>
                  </div>
                </div>
                <div className="text-left">
                  <span className="block text-body-lg text-on-surface font-extrabold tracking-tight num-tabular dir-ltr">
                    {state.privacyMode ? '••••••' : item.amount}
                  </span>
                  <span className="block text-label-sm text-on-surface-variant">تومان</span>
                </div>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
};
