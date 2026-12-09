import React, { useState } from 'react';
import { Icon } from '../../components/Icon';
import { AppPersistedState } from '../../services/storageService';
import { MarketQuote, TxnDirection } from '../../types';
import {
  formatNumberWithDecimals,
  formatPercent,
  formatToman,
  toFaDigits,
} from '../../utils/format';
import { QuickAddTab, SavingsGoal } from '../shared/types';

interface GoalsTabProps {
  state: AppPersistedState;
  quotes: MarketQuote[];
  savingsGoals: SavingsGoal[];
  totalSavingsMillion: number;
  onDepositToGoal: (goalId: string, addMillion?: number) => void;
  onOpenQuickAdd: (tab: QuickAddTab, dir?: TxnDirection) => void;
}

export const GoalsTab: React.FC<GoalsTabProps> = ({
  state,
  quotes,
  savingsGoals,
  totalSavingsMillion,
  onDepositToGoal,
  onOpenQuickAdd,
}) => {
  const [roundupActive, setRoundupActive] = useState(true);
  const [goalFilter, setGoalFilter] = useState<'all' | 'short' | 'long' | 'emergency' | 'portfolio'>('all');
  const [simTargetMillion, setSimTargetMillion] = useState(80);
  const [simMonthlyMillion, setSimMonthlyMillion] = useState(9);

  const simMonthsNeeded = Math.max(1, Math.ceil(simTargetMillion / Math.max(1, simMonthlyMillion)));

  return (
    <div className="flex flex-col w-full gap-4">
      <section className="bg-surface-container-lowest rounded-lg p-5 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] relative overflow-hidden transition-all">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-secondary-fixed flex items-center justify-center text-secondary">
              <Icon name="account_balance_wallet" size={18} />
            </span>
            <span className="text-label-md text-on-surface-variant">کل موجودی پس‌انداز و رشد</span>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low text-secondary text-label-sm">
            <Icon name="trending_up" size={14} />
            <span>+۲۸.۴٪ بازدهی</span>
          </span>
        </div>

        <div className="flex items-baseline gap-1.5 mb-4">
          <span className="text-display-hero-mobile text-primary tracking-tight num-tabular">
            {state.privacyMode ? '••••••••' : `${toFaDigits(totalSavingsMillion)},۰۰۰,۰۰۰`}
          </span>
          <span className="text-label-md text-outline">تومان</span>
        </div>

        <div className="space-y-2">
          <div className="w-full h-3 bg-surface-container-high rounded-full overflow-hidden flex flex-row-reverse p-0.5 gap-0.5">
            <div
              className="h-full bg-on-tertiary-container rounded-full transition-all duration-500"
              style={{ width: '42%' }}
              title="طلا و سکه ۴۲٪"
            />
            <div
              className="h-full bg-secondary-container rounded-full transition-all duration-500"
              style={{ width: '33%' }}
              title="درآمد ثابت ۳۳٪"
            />
            <div
              className="h-full bg-secondary-fixed-dim rounded-full transition-all duration-500"
              style={{ width: '15%' }}
              title="صندوق سهام ۱۵٪"
            />
            <div
              className="h-full bg-primary-container rounded-full transition-all duration-500"
              style={{ width: '10%' }}
              title="رمزارز ۱۰٪"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-on-surface-variant text-label-sm">
            <div className="flex items-center justify-between bg-surface-container-low px-2.5 py-1.5 rounded-full">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-on-tertiary-container" />
                <span>طلا و سکه</span>
              </div>
              <span className="text-label-md text-primary">۴۲٪</span>
            </div>
            <div className="flex items-center justify-between bg-surface-container-low px-2.5 py-1.5 rounded-full">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-secondary-container" />
                <span>درآمد ثابت</span>
              </div>
              <span className="text-label-md text-primary">۳۳٪</span>
            </div>
            <div className="flex items-center justify-between bg-surface-container-low px-2.5 py-1.5 rounded-full">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-secondary-fixed-dim" />
                <span>صندوق سهام</span>
              </div>
              <span className="text-label-md text-primary">۱۵٪</span>
            </div>
            <div className="flex items-center justify-between bg-surface-container-low px-2.5 py-1.5 rounded-full">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary-container" />
                <span>رمزارز</span>
              </div>
              <span className="text-label-md text-primary">۱۰٪</span>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-surface-container-lowest rounded-lg p-5 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] relative">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-tertiary-fixed flex items-center justify-center text-tertiary shadow-sm">
              <Icon name="savings" size={24} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-headline-sm text-primary">قلک خودکار خرده‌خریدها</h2>
                <span className="px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant text-label-sm">
                  هوشمند
                </span>
              </div>
              <p className="text-body-sm text-on-surface-variant mt-0.5">
                گرد کردن مانده کارت تا سقف ده هزار تومان
              </p>
            </div>
          </div>

          <button
            onClick={() => setRoundupActive((v) => !v)}
            aria-label="فعال یا غیرفعال سازی قلک خودکار"
            className={`w-12 h-7 rounded-full p-1 transition-colors duration-300 relative flex items-center focus:outline-none ${
              roundupActive ? 'bg-primary' : 'bg-outline-variant'
            }`}
            type="button"
          >
            <span
              className={`w-5 h-5 bg-surface-container-lowest rounded-full shadow-md transform transition-transform duration-300 flex items-center justify-center text-primary ${
                roundupActive ? '-translate-x-5' : 'translate-x-0'
              }`}
            >
              <Icon name="done" size={13} />
            </span>
          </button>
        </div>

        <div className="mt-4 pt-3.5 bg-surface-container-low rounded-xl p-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="magic_button" size={20} className="text-secondary" />
            <span className="text-label-md text-on-surface">پس‌انداز نامحسوس این ماه:</span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-headline-sm text-primary num-tabular">
              {roundupActive ? '۴۲۰,۰۰۰' : '۰'}
            </span>
            <span className="text-label-sm text-outline">تومان طلا</span>
          </div>
        </div>
      </section>

      <section className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {[
          { id: 'all', label: `همه اهداف (${toFaDigits(savingsGoals.length)})` },
          { id: 'short', label: 'کوتاه‌مدت' },
          { id: 'long', label: 'بزرگ و آینده‌ساز' },
          { id: 'emergency', label: 'اضطراری' },
          { id: 'portfolio', label: `سبد دارایی (${toFaDigits(state.holdings.length)})` },
        ].map((c) => {
          const active = goalFilter === c.id;
          return (
            <button
              key={c.id}
              onClick={() =>
                setGoalFilter(c.id as 'all' | 'short' | 'long' | 'emergency' | 'portfolio')
              }
              className={`px-4 py-2 rounded-full text-label-md shadow-sm whitespace-nowrap active:scale-95 transition-all ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-lowest text-on-surface-variant hover:text-primary'
              }`}
              type="button"
            >
              {c.label}
            </button>
          );
        })}
      </section>

      {goalFilter !== 'portfolio' ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-headline-sm text-primary">اهداف فعال</h3>
            <button
              onClick={() => setGoalFilter('portfolio')}
              className="text-label-md text-secondary hover:underline"
              type="button"
            >
              مشاهده سبد دارایی‌ها
            </button>
          </div>

          {savingsGoals.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 bg-surface-container-lowest rounded-lg text-center gap-3">
              <Icon name="flag" size={36} className="text-outline" />
              <h3 className="text-body-lg text-on-surface font-bold">
                هنوز هدف پس‌اندازی تعریف نشده است
              </h3>
              <p className="text-body-sm text-outline max-w-xs">
                برای پس‌انداز خرید خودرو، مسکن، سفر یا صندوق اضطراری، هدف مالی خود را مشخص کنید تا مسیر پیشرفت آن تحلیل شود.
              </p>
              <button
                onClick={() => onOpenQuickAdd('GOAL')}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-label-md font-semibold"
                type="button"
              >
                + تعریف اولین هدف پس‌انداز
              </button>
            </div>
          ) : (
            savingsGoals
              .filter((g) => (goalFilter === 'all' ? true : g.category === goalFilter))
              .map((goal) => {
                const pct = Math.min(
                  100,
                  Math.round((goal.currentMillion / Math.max(1, goal.targetMillion)) * 100),
                );
                const circumference = 113.1;
                const dashOffset = circumference - (pct / 100) * circumference;

                if (goal.category === 'emergency' && !goal.imageUrl) {
                  return (
                    <div
                      key={goal.id}
                      className="bg-surface-container-lowest rounded-lg p-4 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
                          <svg className="w-full h-full -rotate-90" viewBox="0 0 44 44">
                            <circle
                              className="text-surface-container"
                              cx="22"
                              cy="22"
                              fill="transparent"
                              r="18"
                              stroke="currentColor"
                              strokeWidth="4.5"
                            />
                            <circle
                              className="text-secondary-container transition-all duration-500"
                              cx="22"
                              cy="22"
                              fill="transparent"
                              r="18"
                              stroke="currentColor"
                              strokeDasharray={circumference}
                              strokeDashoffset={dashOffset}
                              strokeLinecap="round"
                              strokeWidth="4.5"
                            />
                          </svg>
                          <span className="absolute text-label-md text-primary">
                            {toFaDigits(pct)}٪
                          </span>
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-body-lg text-primary truncate">{goal.title}</h4>
                          <p className="text-body-sm text-on-surface-variant mt-0.5">
                            {toFaDigits(goal.currentMillion)} از {toFaDigits(goal.targetMillion)} میلیون تومان
                          </p>
                          <span className="inline-block mt-1 text-label-sm text-secondary bg-surface-container-low px-2 py-0.5 rounded-full">
                            {goal.etaLabel}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => onDepositToGoal(goal.id, 5)}
                        className="shrink-0 px-3.5 py-2 bg-primary text-on-primary rounded-full text-label-md flex items-center gap-1 active:scale-95 transition-all"
                        type="button"
                      >
                        <Icon name="add" size={16} />
                        <span>واریز</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={goal.id}
                    className="bg-surface-container-lowest rounded-lg p-4 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        {goal.imageUrl ? (
                          <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-surface-container-low">
                            <img
                              className="w-full h-full object-cover"
                              alt={goal.title}
                              src={goal.imageUrl}
                            />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-secondary-fixed flex items-center justify-center text-secondary shrink-0">
                            <Icon name="flag" size={22} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="text-body-lg text-primary truncate">{goal.title}</h4>
                          <p className="text-body-sm text-on-surface-variant mt-0.5">
                            {toFaDigits(goal.currentMillion)} از {toFaDigits(goal.targetMillion)} میلیون تومان
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-surface-container-low text-primary text-label-md">
                        {toFaDigits(pct)}٪
                      </span>
                    </div>
                    <div className="w-full bg-surface-container-high h-2.5 rounded-full overflow-hidden flex flex-row-reverse">
                      <div
                        className="bg-on-tertiary-container h-full rounded-full transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-on-surface-variant text-label-sm pt-0.5">
                      <span className="flex items-center gap-1">
                        <Icon name="timelapse" size={14} />
                        <span>{goal.etaLabel}</span>
                      </span>
                      <button
                        onClick={() => onDepositToGoal(goal.id, 10)}
                        className="text-secondary text-label-md hover:underline"
                        type="button"
                      >
                        + افزایش موجودی هدف
                      </button>
                    </div>
                  </div>
                );
              })
          )}
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-headline-sm text-primary">سبد طلا، ارز و صندوق‌ها</h3>
            <button
              onClick={() => onOpenQuickAdd('HOLDING')}
              className="text-label-md text-secondary font-bold"
              type="button"
            >
              + دارایی جدید
            </button>
          </div>
          {state.holdings.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 bg-surface-container-lowest rounded-lg text-center gap-3">
              <Icon name="diamond" size={36} className="text-outline" />
              <h3 className="text-body-lg text-on-surface font-bold">سبد دارایی خالی است</h3>
              <p className="text-body-sm text-outline max-w-xs">
                می‌توانید دارایی‌های طلا، سکه، تتر یا صندوق‌های سهامی خود را اضافه کنید تا ارزش روز آن‌ها به صورت زنده محاسبه شود.
              </p>
              <button
                onClick={() => onOpenQuickAdd('HOLDING')}
                className="px-4 py-2 rounded-full bg-primary text-on-primary text-label-md font-semibold"
                type="button"
              >
                + افزودن دارایی به سبد
              </button>
            </div>
          ) : (
            state.holdings.map((h) => {
              const q = quotes.find((item) => item.id === h.typeId);
              const valToman = q ? Math.round(h.amount * q.priceToman) : 0;
              return (
                <div
                  key={h.id}
                  className="bg-surface-container-lowest rounded-lg p-4 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-surface-container-low flex items-center justify-center text-primary">
                      <Icon name="diamond" size={20} />
                    </div>
                    <div>
                      <h4 className="text-body-lg text-primary">
                        {h.label || q?.fa || h.typeId}
                      </h4>
                      <span className="text-body-sm text-on-surface-variant">
                        {formatNumberWithDecimals(h.amount, 2, state.privacyMode)} {q?.unitFa || 'واحد'}
                      </span>
                    </div>
                  </div>
                  <div className="text-left">
                    <span className="block text-body-lg text-primary font-extrabold num-tabular">
                      {formatToman(valToman, state.privacyMode)} ت
                    </span>
                    {q && (
                      <span className="text-label-sm text-secondary">
                        {formatPercent(q.change24hPct)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      <section className="bg-surface-container-lowest rounded-lg p-5 shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="calculate" size={22} className="text-secondary" />
            <h3 className="text-headline-sm text-primary">شبیه‌ساز هوشمند پس‌انداز</h3>
          </div>
          <span className="text-label-sm text-outline">برآورد گرداول</span>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-label-md">
            <span className="text-on-surface-variant">مبلغ هدف جدید:</span>
            <span className="text-primary font-bold num-tabular">
              {toFaDigits(simTargetMillion)},۰۰۰,۰۰۰ تومان
            </span>
          </div>
          <input
            className="w-full h-2 bg-surface-container rounded-lg appearance-none cursor-pointer accent-primary"
            max={250}
            min={10}
            step={5}
            type="range"
            value={simTargetMillion}
            onChange={(e) => setSimTargetMillion(Number(e.target.value))}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-label-md">
            <span className="text-on-surface-variant">توان پس‌انداز ماهیانه:</span>
            <span className="text-secondary font-bold num-tabular">
              {toFaDigits(simMonthlyMillion)},۰۰۰,۰۰۰ تومان
            </span>
          </div>
          <input
            className="w-full h-2 bg-surface-container rounded-lg appearance-none cursor-pointer accent-secondary"
            max={40}
            min={2}
            step={1}
            type="range"
            value={simMonthlyMillion}
            onChange={(e) => setSimMonthlyMillion(Number(e.target.value))}
          />
        </div>

        <div className="bg-surface-container-low rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed-variant shrink-0">
            <Icon name="auto_awesome" size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-label-md text-primary">تخمین هوش مصنوعی:</div>
            <p className="text-body-sm text-on-surface-variant mt-0.5">
              با حفظ این ریتم، حدود {toFaDigits(simMonthsNeeded)} ماه دیگر به این هدف می‌رسید.
            </p>
          </div>
        </div>
      </section>

      <section className="pt-1 pb-4">
        <button
          onClick={() => onOpenQuickAdd('GOAL')}
          className="w-full py-4 rounded-full bg-primary hover:bg-primary-container text-on-primary text-body-lg flex items-center justify-center gap-2 shadow-[0_6px_16px_-4px_rgba(31,35,43,0.18)] active:scale-95 transition-all"
          type="button"
        >
          <Icon name="flag" size={22} />
          <span>تعریف هدف جدید پس‌انداز</span>
        </button>
      </section>
    </div>
  );
};
