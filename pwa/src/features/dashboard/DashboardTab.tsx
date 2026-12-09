import React from 'react';
import { Icon } from '../../components/Icon';
import { AppPersistedState } from '../../services/storageService';
import { Commitment, MarketQuote, TxnDirection } from '../../types';
import { formatToman, toFaDigits } from '../../utils/format';
import { QuickAddTab, TabKey } from '../shared/types';

interface DashboardTabProps {
  state: AppPersistedState;
  quotes: MarketQuote[];
  totalCombinedBalanceToman: number;
  monthlyCashflowToman: number;
  remainingCommitmentsToman: number;
  urgentCommitment: Commitment | null;
  onTogglePrivacy: () => void;
  onOpenQuickAdd: (tab: QuickAddTab, dir?: TxnDirection) => void;
  onOpenTransferDrawer: () => void;
  onOpenMarketDrawer: () => void;
  onSelectTab: (tab: TabKey) => void;
  onShowToast: (msg: string) => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  state,
  quotes,
  totalCombinedBalanceToman,
  monthlyCashflowToman,
  remainingCommitmentsToman,
  urgentCommitment,
  onTogglePrivacy,
  onOpenQuickAdd,
  onOpenTransferDrawer,
  onOpenMarketDrawer,
  onSelectTab,
  onShowToast,
}) => {
  return (
    <div className="flex flex-col gap-4">
      <section className="relative overflow-hidden rounded-3xl bg-white border border-gray-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-5">
        <div className="absolute -top-12 -left-12 w-36 h-36 bg-blue-50/70 rounded-full blur-2xl pointer-events-none" />
        <div className="relative flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-900 font-bold">
                <Icon name="account_balance_wallet" size={18} />
              </div>
              <span className="text-[13px] font-semibold text-gray-500">موجودی کل تجمیعی</span>
            </div>
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100/80">
              <Icon name="trending_up" size={14} />
              <span className="text-[12px] font-bold dir-ltr">+۸.۴٪</span>
              <span className="text-[10px] text-emerald-600 font-medium">ماهانه</span>
            </div>
          </div>

          <div className="flex items-baseline justify-between pt-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[34px] font-black text-gray-950 tracking-tight leading-none num-tabular">
                {state.privacyMode ? '••••••••' : formatToman(totalCombinedBalanceToman)}
              </span>
              <span className="text-[14px] font-bold text-gray-500">تومان</span>
            </div>
            <button
              onClick={onTogglePrivacy}
              aria-label="پنهان‌سازی موجودی"
              className="w-8 h-8 rounded-full bg-gray-50 hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors flex items-center justify-center"
              type="button"
            >
              <Icon name={state.privacyMode ? 'visibility_off' : 'visibility'} size={18} />
            </button>
          </div>

          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-gray-50/90 border border-gray-100">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-[12px] text-gray-500 font-medium">
                سود محقق‌شده این ماه:
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[13px] font-extrabold text-emerald-600 num-tabular">
                {state.privacyMode
                  ? '••••••'
                  : `${monthlyCashflowToman >= 0 ? '+' : ''}${formatToman(monthlyCashflowToman)}`}
              </span>
              <span className="text-[11px] font-semibold text-gray-500">تومان</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-1">
            <button
              onClick={() => onOpenQuickAdd('TXN', 'CREDIT')}
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-gray-900 hover:bg-black text-white active:scale-95 transition-all shadow-xs"
              type="button"
            >
              <Icon name="add" size={20} />
              <span className="text-[11px] font-bold">واریز</span>
            </button>

            <button
              onClick={() => onOpenQuickAdd('TXN', 'DEBIT')}
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-gray-100 hover:bg-gray-200/70 text-gray-900 active:scale-95 transition-all"
              type="button"
            >
              <Icon name="edit_note" size={20} />
              <span className="text-[11px] font-bold">ثبت تراکنش</span>
            </button>

            <button
              onClick={onOpenTransferDrawer}
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-gray-100 hover:bg-gray-200/70 text-gray-900 active:scale-95 transition-all"
              type="button"
            >
              <Icon name="send_money" size={20} />
              <span className="text-[11px] font-bold">انتقال</span>
            </button>

            <button
              onClick={() => onOpenQuickAdd('SMS')}
              className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-gray-100 hover:bg-gray-200/70 text-gray-900 active:scale-95 transition-all"
              type="button"
            >
              <Icon name="document_scanner" size={20} />
              <span className="text-[11px] font-bold">اسکن قبض</span>
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div
          onClick={() => onSelectTab('ANALYTICS')}
          className="cursor-pointer rounded-3xl bg-white border border-gray-100 p-4 shadow-[0_4px_20px_rgb(0,0,0,0.03)] flex flex-col justify-between active:scale-[0.99] transition"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold text-gray-500">بودجه ماه جاری</span>
            <span className="w-6 h-6 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center text-[11px]">
              <Icon name="pie_chart" size={14} />
            </span>
          </div>
          <div className="flex items-center gap-3 my-1">
            <div className="relative w-12 h-12 flex-shrink-0 flex items-center justify-center">
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-gray-100"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                />
                <path
                  className="text-rose-500"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeDasharray="65, 100"
                  strokeLinecap="round"
                  strokeWidth="3.5"
                />
              </svg>
              <span className="absolute text-[11px] font-black text-gray-900 dir-ltr">۶۵٪</span>
            </div>
            <div>
              <div className="text-[16px] font-black text-gray-900 leading-tight">
                {state.privacyMode ? '•••' : '۵.۲ م'}
              </div>
              <div className="text-[11px] text-gray-400 font-medium">از ۸ م تومان</div>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-gray-50 text-[11px] font-semibold text-rose-600 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            <span>۱۰ روز زودتر از موعد</span>
          </div>
        </div>

        <div
          onClick={() => onSelectTab('COMMITMENTS')}
          className="cursor-pointer rounded-3xl bg-white border border-gray-100 p-4 shadow-[0_4px_20px_rgb(0,0,0,0.03)] flex flex-col justify-between active:scale-[0.99] transition"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold text-gray-500">اقساط و چک‌ها</span>
            <span className="w-6 h-6 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center text-[11px]">
              <Icon name="receipt_long" size={14} />
            </span>
          </div>
          <div className="my-1">
            <div className="text-[18px] font-black text-gray-900 leading-tight num-tabular">
              {state.privacyMode ? '••••••' : formatToman(remainingCommitmentsToman)}
            </div>
            <div className="text-[11px] text-gray-400 font-medium">
              {toFaDigits(state.commitments.filter((c) => !c.isSettled).length)} تعهد فعال پیش‌رو
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-gray-50">
            <div className="inline-flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-800">
              <Icon name="alarm" size={12} className="text-amber-600" />
              <span>
                {urgentCommitment
                  ? `سررسید: ${urgentCommitment.title}`
                  : 'بدون سررسید فوری'}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-white border border-gray-100 p-4 shadow-[0_4px_20px_rgb(0,0,0,0.03)] relative overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Icon name="psychology" size={16} />
            </div>
            <span className="text-[13px] font-extrabold text-gray-900">
              پیشنهاد هوشمند سرمایه‌بان
            </span>
          </div>
          <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full">
            مخصوص تو
          </span>
        </div>
        <p className="text-[12.5px] leading-relaxed text-gray-600 mb-3">
          با کنترل هزینه کافه و سوپرمارکت در هفته آتی، امکان پس‌انداز اضافی{' '}
          <span className="font-bold text-gray-900">۱٬۵۰۰٬۰۰۰ تومان</span> و خرید صندوق طلا
          فراهم می‌شود.
        </p>
        <button
          onClick={() => {
            onShowToast('بودجه هفتگی هوشمند تنظیم و فعال شد');
            onSelectTab('GOALS');
          }}
          className="w-full py-2.5 px-4 rounded-full bg-gray-900 hover:bg-black text-white text-[12px] font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          type="button"
        >
          <Icon name="tune" size={16} />
          <span>تنظیم خودکار بودجه هفتگی</span>
        </button>
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[13px] font-extrabold text-gray-900">نبض بازارها</span>
          </div>
          <button
            onClick={onOpenMarketDrawer}
            className="flex items-center gap-1 text-[11px] font-bold text-secondary hover:underline"
            type="button"
          >
            <Icon name="schedule" size={13} />
            <span>۱۴:۳۵ • همه نرخ‌ها</span>
          </button>
        </div>

        <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar py-0.5 px-0.5">
          {[
            {
              id: 'gold18',
              title: 'طلا ۱۸ عیار',
              price: formatToman(
                quotes.find((q) => q.id === 'gold18')?.priceToman ?? 3450000,
              ),
              unit: 'تومان / گرم',
              delta: '+۱.۱٪',
              up: true,
              width: 'w-36',
            },
            {
              id: 'coin_emami',
              title: 'سکه امامی',
              price: formatToman(
                quotes.find((q) => q.id === 'coin_emami')?.priceToman ?? 41200000,
              ),
              unit: 'تومان',
              delta: '+۰.۸٪',
              up: true,
              width: 'w-36',
            },
            {
              id: 'usdt',
              title: 'تتر (USDT)',
              price: formatToman(quotes.find((q) => q.id === 'usdt')?.priceToman ?? 59850),
              unit: 'تومان',
              delta: '+۰.۲٪',
              up: true,
              width: 'w-32',
            },
            {
              id: 'usd',
              title: 'دلار آزاد',
              price: formatToman(quotes.find((q) => q.id === 'usd')?.priceToman ?? 59400),
              unit: 'تومان',
              delta: '-۰.۴٪',
              up: false,
              width: 'w-32',
            },
            {
              id: 'btc',
              title: 'بیت‌کوین',
              price: '۶۴٬۲۰۰',
              unit: 'دلار',
              delta: '+۲.۵٪',
              up: true,
              width: 'w-32',
            },
          ].map((m) => (
            <div
              key={m.id}
              onClick={onOpenMarketDrawer}
              className={`cursor-pointer flex-shrink-0 ${m.width} p-3 rounded-2xl bg-white border border-gray-100 shadow-xs flex flex-col justify-between active:scale-95 transition`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-bold text-gray-500">{m.title}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full dir-ltr ${
                    m.up ? 'text-emerald-600 bg-emerald-50' : 'text-rose-600 bg-rose-50'
                  }`}
                >
                  {m.delta}
                </span>
              </div>
              <div className="text-[15px] font-black text-gray-950 num-tabular">{m.price}</div>
              <span className="text-[10px] text-gray-400 mt-0.5">{m.unit}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[13px] font-extrabold text-gray-900">تراکنش‌های اخیر</span>
          <button
            onClick={() => onSelectTab('ANALYTICS')}
            className="text-[12px] font-bold text-gray-500 hover:text-black transition-colors"
            type="button"
          >
            مشاهده همه
          </button>
        </div>

        <div className="rounded-3xl bg-white border border-gray-100 p-2 shadow-[0_4px_20px_rgb(0,0,0,0.03)] flex flex-col divide-y divide-gray-50">
          {state.transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center text-gray-400 gap-2">
              <Icon name="receipt_long" size={32} className="text-gray-300" />
              <span className="text-[13px] font-bold text-gray-700">هنوز تراکنشی ثبت نشده است</span>
              <span className="text-[11px] text-gray-400">
                با دریافت پیامک‌های بانکی یا دکمه «واریز» / «ثبت تراکنش» تراکنش جدید ثبت کنید.
              </span>
            </div>
          ) : (
            state.transactions.slice(0, 6).map((tx, idx) => {
              const isCredit = tx.direction === 'CREDIT';
              const isGold = tx.categoryFa.includes('سرمایه') || tx.merchant.includes('طلا');
              const isCafe = tx.categoryFa.includes('کافه');
              const iconName = isCredit
                ? 'payments'
                : isGold
                ? 'diamond'
                : isCafe
                ? 'local_cafe'
                : 'shopping_bag';
              const iconStyle = isCredit
                ? 'bg-emerald-50 text-emerald-600'
                : isGold
                ? 'bg-amber-50 text-amber-600'
                : 'bg-gray-100 text-gray-700';

              return (
                <div
                  key={tx.id || idx}
                  className="p-3 flex items-center justify-between hover:bg-gray-50/70 rounded-2xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full ${iconStyle} flex items-center justify-center flex-shrink-0`}
                    >
                      <Icon name={iconName} size={20} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13px] font-bold text-gray-900 truncate">
                        {tx.merchant}
                      </span>
                      <span className="text-[11px] text-gray-400">
                        ۲۵ آبان • {tx.categoryFa}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end flex-shrink-0">
                    <span
                      className={`text-[13px] font-black dir-ltr num-tabular ${
                        isCredit ? 'text-emerald-600' : 'text-gray-900'
                      }`}
                    >
                      {state.privacyMode
                        ? '••••••'
                        : `${isCredit ? '+' : '-'}${formatToman(tx.amountToman)}`}
                    </span>
                    <span className="text-[10px] text-gray-400">تومان</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
