import React, { useState } from 'react';
import { Icon } from '../../components/Icon';
import { AppPersistedState } from '../../services/storageService';
import { Commitment, TxnDirection } from '../../types';
import { formatCardPan, formatSheba, formatToman, toFaDigits } from '../../utils/format';
import { QuickAddTab } from '../shared/types';

interface CommitmentsTabProps {
  state: AppPersistedState;
  totalCommitmentsToman: number;
  remainingCommitmentsToman: number;
  paidCommitmentsToman: number;
  commitmentsProgressPct: number;
  urgentCommitment: Commitment | null;
  copiedId: string | null;
  onCopy: (text: string, id: string, label: string) => void;
  onToggleCommitmentSettled: (id: string) => void;
  onOpenQuickAdd: (tab: QuickAddTab, dir?: TxnDirection) => void;
  onShowToast: (msg: string) => void;
}

export const CommitmentsTab: React.FC<CommitmentsTabProps> = ({
  state,
  totalCommitmentsToman,
  remainingCommitmentsToman,
  paidCommitmentsToman,
  commitmentsProgressPct,
  urgentCommitment,
  copiedId,
  onCopy,
  onToggleCommitmentSettled,
  onOpenQuickAdd,
  onShowToast,
}) => {
  const [commitmentFilter, setCommitmentFilter] = useState<'all' | 'bank' | 'cheque' | 'cards'>('all');
  const [smsReminder3Days, setSmsReminder3Days] = useState(true);
  const [voiceAlarmDueDay, setVoiceAlarmDueDay] = useState(false);
  const [selectedChequeModal, setSelectedChequeModal] = useState<Commitment | null>(null);

  return (
    <div className="flex flex-col w-full gap-5 pb-10">
      {urgentCommitment && (
        <aside
          aria-label="هشدار سررسید نزدیک"
          className="relative overflow-hidden flex items-center justify-between gap-3 p-3.5 bg-error-container/70 rounded-lg shadow-[0_4px_20px_-2px_rgba(186,26,26,0.06)] transition-transform"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-surface-container-lowest flex items-center justify-center shrink-0 shadow-sm text-error">
              <Icon name="notifications_active" size={20} />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-label-md text-on-error-container">
                  سررسید نزدیک: {urgentCommitment.title}
                </span>
              </div>
              <p className="text-body-sm text-on-error-container/80 truncate">
                {urgentCommitment.provider} • {formatToman(urgentCommitment.remainingAmountToman)} تومان
              </p>
            </div>
          </div>
          <button
            onClick={() => onToggleCommitmentSettled(urgentCommitment.id)}
            className="shrink-0 px-3.5 py-1.5 rounded-full bg-primary text-on-primary text-label-sm shadow-[0_4px_12px_rgba(9,13,21,0.18)] active:scale-95 transition-transform"
            type="button"
          >
            ثبت تسویه
          </button>
        </aside>
      )}

      <section className="bg-surface-container-lowest p-5 rounded-lg shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04),0_2px_6px_-1px_rgba(31,35,43,0.02)] flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col">
            <span className="text-label-md text-on-surface-variant">کل بدهی و تعهدات فعال</span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-display-hero-mobile text-on-surface tracking-tight num-tabular">
                {state.privacyMode ? '••••••••' : formatToman(remainingCommitmentsToman)}
              </span>
              <span className="text-label-md text-outline">تومان</span>
            </div>
          </div>
          <div className="w-11 h-11 rounded-full bg-surface-container-low flex items-center justify-center text-secondary">
            <Icon name="account_balance_wallet" size={24} />
          </div>
        </div>

        <div className="p-3.5 bg-surface-container-low rounded-[1.25rem] flex flex-col gap-2">
          <div className="flex items-center justify-between text-label-md">
            <span className="text-on-surface">وضعیت تسویه کل تعهدات</span>
            <span className="text-secondary font-bold">
              {totalCommitmentsToman > 0
                ? `${toFaDigits(commitmentsProgressPct)}٪ تسویه شده`
                : 'بدون تعهد فعال'}
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-surface-container-highest overflow-hidden p-0.5 flex">
            <div
              className="h-full rounded-full bg-secondary-container transition-all duration-500"
              style={{ width: `${Math.max(2, commitmentsProgressPct)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-label-sm text-outline pt-0.5">
            <span>پرداخت‌شده: {formatToman(paidCommitmentsToman)} ت</span>
            <span>باقی‌مانده: {formatToman(remainingCommitmentsToman)} ت</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col items-center justify-center p-2.5 rounded-DEFAULT bg-surface-container-low/70">
            <span className="text-headline-sm text-on-surface">
              {toFaDigits(state.commitments.filter((c) => !c.isSettled).length)}
            </span>
            <span className="text-label-sm text-on-surface-variant">تعهد فعال</span>
          </div>
          <div className="flex flex-col items-center justify-center p-2.5 rounded-DEFAULT bg-surface-container-low/70">
            <span className="text-headline-sm text-on-surface">
              {toFaDigits(state.commitments.filter((c) => !c.isSettled && c.kind === 'CHECK').length)}
            </span>
            <span className="text-label-sm text-on-surface-variant">فقره چک صیاد</span>
          </div>
          <div className="flex flex-col items-center justify-center p-2.5 rounded-DEFAULT bg-surface-container-low/70">
            <span className="text-headline-sm text-secondary">
              {state.commitments.length === 0 ? 'A+' : 'A'}
            </span>
            <span className="text-label-sm text-on-surface-variant">امتیاز خوش‌حسابی</span>
          </div>
        </div>
      </section>

      <nav
        aria-label="فیلتر دسته‌بندی تعهدات"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        {[
          { id: 'all', label: `همه تعهدات (${toFaDigits(state.commitments.length)})` },
          {
            id: 'bank',
            label: `اقساط بانکی (${toFaDigits(
              state.commitments.filter((c) => c.kind === 'LOAN' || c.kind === 'INSTALLMENT').length,
            )})`,
          },
          {
            id: 'cheque',
            label: `چک‌های صیادی (${toFaDigits(
              state.commitments.filter((c) => c.kind === 'CHECK').length,
            )})`,
          },
          { id: 'cards', label: `کارت‌های بانکی (${toFaDigits(state.accounts.length)})` },
        ].map((f) => {
          const active = commitmentFilter === f.id;
          return (
            <button
              key={f.id}
              onClick={() => setCommitmentFilter(f.id as 'all' | 'bank' | 'cheque' | 'cards')}
              className={`px-4 py-2 rounded-full text-label-md shrink-0 transition-all ${
                active
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface shadow-[0_2px_8px_rgba(0,0,0,0.03)]'
              }`}
              type="button"
            >
              {f.label}
            </button>
          );
        })}
      </nav>

      {commitmentFilter !== 'cards' ? (
        <section className="flex flex-col gap-3">
          {(() => {
            const filtered = state.commitments.filter((c) => {
              if (commitmentFilter === 'bank') return c.kind === 'LOAN' || c.kind === 'INSTALLMENT';
              if (commitmentFilter === 'cheque') return c.kind === 'CHECK';
              return true;
            });

            if (filtered.length === 0) {
              return (
                <div className="flex flex-col items-center justify-center p-8 bg-surface-container-lowest rounded-lg text-center gap-3">
                  <Icon name="description" size={36} className="text-outline" />
                  <h3 className="text-body-lg text-on-surface font-bold">هیچ تعهد یا قسطی یافت نشد</h3>
                  <p className="text-body-sm text-outline max-w-xs">
                    تعهدات و اقساط بانکی شما پس از دریافت پیامک‌های بانکی یا با ثبت دستی در این قسمت نمایش می‌یابند.
                  </p>
                  <button
                    onClick={() => onOpenQuickAdd('COMMITMENT')}
                    className="px-4 py-2 rounded-full bg-primary text-on-primary text-label-md font-semibold"
                    type="button"
                  >
                    + ثبت تعهد جدید
                  </button>
                </div>
              );
            }

            return filtered.map((c) => {
              const progress =
                c.totalAmountToman > 0
                  ? Math.min(
                      100,
                      Math.round(((c.totalAmountToman - c.remainingAmountToman) / c.totalAmountToman) * 100),
                    )
                  : 0;
              return (
                <article
                  key={c.id}
                  className="bg-surface-container-lowest p-4 rounded-lg shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                        <Icon
                          name={c.kind === 'CHECK' ? 'check_circle' : 'real_estate_agent'}
                          size={22}
                        />
                      </div>
                      <div className="flex flex-col">
                        <h2 className="text-body-lg text-on-surface">{c.title}</h2>
                        <span className="text-body-sm text-outline">{c.provider}</span>
                      </div>
                    </div>
                    <div className="text-left flex flex-col items-end">
                      <span className="text-headline-sm text-on-surface num-tabular">
                        {state.privacyMode ? '••••••' : formatToman(c.remainingAmountToman)}
                      </span>
                      <span className="text-label-sm text-outline">تومان باقیمانده</span>
                    </div>
                  </div>

                  <div className="p-3 bg-surface-container-low/60 rounded-DEFAULT flex flex-col gap-2">
                    <div className="flex items-center justify-between text-label-sm text-on-surface-variant">
                      <span>
                        {c.isSettled ? 'تسویه شده' : `پیشرفت تسویه (${toFaDigits(progress)}٪)`}
                      </span>
                      <span className="text-secondary font-semibold">
                        {c.isSettled ? 'تکمیل شد' : 'در جریان'}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                      <div
                        className="h-full rounded-full bg-secondary-container"
                        style={{ width: `${Math.max(2, progress)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      onClick={() => onToggleCommitmentSettled(c.id)}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary text-on-primary text-label-md shadow-sm active:scale-95 transition-transform"
                      type="button"
                    >
                      <span>{c.isSettled ? 'بازگردانی به فعال' : 'ثبت تسویه'}</span>
                    </button>
                    {c.kind === 'CHECK' && (
                      <button
                        onClick={() => setSelectedChequeModal(c)}
                        className="px-3 py-1.5 rounded-full bg-surface-container-low text-on-surface text-label-sm font-bold"
                        type="button"
                      >
                        مشاهده برگه چک
                      </button>
                    )}
                  </div>
                </article>
              );
            });
          })()}
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          {state.accounts.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 bg-surface-container-lowest rounded-lg text-center gap-3">
              <Icon name="credit_card" size={36} className="text-outline" />
              <h3 className="text-body-lg text-on-surface font-bold">هیچ کارت بانکی ثبت نشده است</h3>
              <p className="text-body-sm text-outline max-w-xs">
                کارت‌های بانکی به صورت خودکار از پیامک‌های واریز/برداشت استخراج شده یا می‌توانید به صورت دستی کارت خود را اضافه کنید.
              </p>
            </div>
          ) : (
            state.accounts.map((acc) => (
              <article
                key={acc.id}
                className="bg-surface-container-lowest p-4 rounded-lg shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-secondary-fixed flex items-center justify-center text-secondary font-black text-xs">
                      {acc.bankNameFa.slice(0, 2)}
                    </div>
                    <div>
                      <h3 className="text-body-lg text-on-surface">{acc.bankNameFa}</h3>
                      <span className="text-body-sm text-outline">{acc.nickname}</span>
                    </div>
                  </div>
                  <div className="text-left">
                    <span className="text-headline-sm text-on-surface num-tabular">
                      {formatToman(acc.balanceToman, state.privacyMode)}
                    </span>
                    <span className="block text-label-sm text-outline">تومان</span>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-surface-container-low flex items-center justify-between">
                  <span dir="ltr" className="font-mono text-sm font-bold text-on-surface">
                    {formatCardPan(acc.pan, false, state.privacyMode)}
                  </span>
                  <button
                    onClick={() => onCopy(acc.pan, `pan_${acc.id}`, 'شماره کارت')}
                    className="px-3 py-1 rounded-full bg-primary text-on-primary text-label-sm"
                    type="button"
                  >
                    {copiedId === `pan_${acc.id}` ? 'کپی شد' : 'کپی کارت'}
                  </button>
                </div>

                {acc.sheba && (
                  <div className="px-3 py-2 rounded-xl bg-surface-container-low/60 flex items-center justify-between text-xs">
                    <span dir="ltr" className="font-mono text-[11px] text-on-surface-variant">
                      {state.privacyMode ? 'IR••••••••••••••••••••••••' : formatSheba(acc.sheba)}
                    </span>
                    <button
                      onClick={() => onCopy(acc.sheba!, `sheba_${acc.id}`, 'شماره شبا')}
                      className="text-secondary font-bold text-label-sm"
                      type="button"
                    >
                      کپی شبا
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
          <button
            onClick={() => onOpenQuickAdd('CARD')}
            className="w-full py-3 rounded-full bg-surface-container-lowest border border-gray-200 text-on-surface font-bold text-xs"
            type="button"
          >
            + افزودن کارت بانکی جدید
          </button>
        </section>
      )}

      <section className="bg-surface-container-lowest p-5 rounded-lg shadow-[0_4px_20px_-2px_rgba(31,35,43,0.04)] flex flex-col gap-3.5">
        <div className="flex items-center gap-2">
          <Icon name="tune" size={20} className="text-secondary" />
          <h3 className="text-body-lg text-on-surface">تنظیمات یادآور و هشدارهای هوشمند</h3>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex flex-col">
            <span className="text-body-md text-on-surface">ارسال پیامک یادآوری ۳ روز قبل</span>
            <span className="text-body-sm text-outline">به شماره ثبت‌شده در سامانه بانکی</span>
          </div>
          <button
            onClick={() => setSmsReminder3Days((v) => !v)}
            aria-checked={smsReminder3Days}
            className={`w-12 h-7 rounded-full relative transition-colors cursor-pointer shrink-0 focus:outline-none ${
              smsReminder3Days ? 'bg-primary' : 'bg-surface-container-high'
            }`}
            role="switch"
            type="button"
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-surface-container-lowest shadow-sm transition-transform ${
                smsReminder3Days ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between py-2">
          <div className="flex flex-col">
            <span className="text-body-md text-on-surface">هشدار صوتی سررسید در روز موعد</span>
            <span className="text-body-sm text-outline">ساعت ۹:۰۰ صبح با اولویت بالا</span>
          </div>
          <button
            onClick={() => setVoiceAlarmDueDay((v) => !v)}
            aria-checked={voiceAlarmDueDay}
            className={`w-12 h-7 rounded-full relative transition-colors cursor-pointer shrink-0 focus:outline-none ${
              voiceAlarmDueDay ? 'bg-primary' : 'bg-surface-container-high'
            }`}
            role="switch"
            type="button"
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-surface-container-lowest shadow-sm transition-transform ${
                voiceAlarmDueDay ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      <section className="pt-2">
        <button
          onClick={() => onOpenQuickAdd('COMMITMENT')}
          className="w-full h-14 rounded-full bg-primary text-on-primary flex items-center justify-center gap-2 shadow-[0_8px_24px_-4px_rgba(9,13,21,0.28)] active:scale-[0.98] transition-all"
          type="button"
        >
          <Icon name="add_circle" size={22} />
          <span className="text-body-lg">ثبت قسط یا چک جدید</span>
        </button>
      </section>

      {selectedChequeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-[28px] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-full bg-secondary-fixed text-secondary flex items-center justify-center">
                  <Icon name="verified_user" size={20} />
                </span>
                <div>
                  <h3 className="text-body-lg text-primary">{selectedChequeModal.title}</h3>
                  <span className="text-label-sm text-secondary">{selectedChequeModal.provider}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedChequeModal(null)}
                className="w-8 h-8 rounded-full bg-surface-container-low flex items-center justify-center"
                type="button"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-low space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-outline">مبلغ چک:</span>
                <span className="font-black text-primary">
                  {formatToman(selectedChequeModal.totalAmountToman)} تومان
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-outline">در وجه:</span>
                <span className="font-bold text-on-surface">شرکت پیشگامان فناور</span>
              </div>
              <p className="text-on-surface-variant pt-2 border-t border-gray-200 leading-relaxed">
                {selectedChequeModal.note}
              </p>
            </div>
            <button
              onClick={() => {
                setSelectedChequeModal(null);
                onShowToast('استعلام صیاد با موفقیت تایید شد');
              }}
              className="w-full py-3 rounded-full bg-primary text-on-primary font-bold text-xs"
              type="button"
            >
              تایید و بستن برگه چک
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
