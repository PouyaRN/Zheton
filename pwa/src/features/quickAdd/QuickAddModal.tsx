import React, { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { readSmsFromClipboard } from '../../platform/smsBridge';
import {
  BankAccount,
  CommitmentKind,
  MarketQuote,
  NecessityTag,
  TxnDirection,
} from '../../types';
import { formatToman } from '../../utils/format';
import { detectBankByPan, isValidLuhn, isValidSheba } from '../../utils/shetabKit';
import { CATEGORIES, parseBankSms, SAMPLE_BANK_SMS } from '../../utils/smsParser';
import { QuickAddTab } from '../shared/types';

export interface NewTxnInput {
  amountToman: number;
  direction: TxnDirection;
  categoryFa: string;
  merchant: string;
  note: string;
  accountId: string;
  necessity: NecessityTag;
}

export interface NewHoldingInput {
  typeId: string;
  amount: number;
  label: string;
}

export interface NewCardInput {
  panDigits: string;
  sheba: string;
  balanceToman: number;
  nickname: string;
}

export interface NewCommitmentInput {
  title: string;
  provider: string;
  kind: CommitmentKind;
  totalAmountToman: number;
  installmentCount: number;
  dueDays: number;
}

export interface NewGoalInput {
  title: string;
  targetMillion: number;
  currentMillion: number;
  category: 'short' | 'long' | 'emergency';
}

interface QuickAddModalProps {
  isOpen: boolean;
  quickAddTab: QuickAddTab;
  initialDirection: TxnDirection;
  smsRaw: string;
  accounts: BankAccount[];
  quotes: MarketQuote[];
  onTabChange: (tab: QuickAddTab) => void;
  onSmsRawChange: (val: string) => void;
  onClose: () => void;
  onAddTransaction: (input: NewTxnInput) => void;
  onSaveParsedSms: () => void;
  onAddHolding: (input: NewHoldingInput) => void;
  onAddCard: (input: NewCardInput) => void;
  onAddCommitment: (input: NewCommitmentInput) => void;
  onAddGoal: (input: NewGoalInput) => void;
  onOpenIosShortcuts: () => void;
  onShowToast: (msg: string) => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  isOpen,
  quickAddTab,
  initialDirection,
  smsRaw,
  accounts,
  quotes,
  onTabChange,
  onSmsRawChange,
  onClose,
  onAddTransaction,
  onSaveParsedSms,
  onAddHolding,
  onAddCard,
  onAddCommitment,
  onAddGoal,
  onOpenIosShortcuts,
  onShowToast,
}) => {
  const { keyboardInsetPx } = useVisualViewport();

  const [txAmount, setTxAmount] = useState('');
  const [txDirection, setTxDirection] = useState<TxnDirection>(initialDirection);
  const [txMerchant, setTxMerchant] = useState('');
  const [txCategory, setTxCategory] = useState(CATEGORIES[0].nameFa);
  const [txNecessity] = useState<NecessityTag>('NEED');
  const [txNote, setTxNote] = useState('');
  const [txAccountId, setTxAccountId] = useState(accounts[0]?.id ?? '');

  const [holdTypeId, setHoldTypeId] = useState('gold18');
  const [holdAmount, setHoldAmount] = useState('');
  const [holdLabel, setHoldLabel] = useState('');

  const [cardPan, setCardPan] = useState('');
  const [cardSheba, setCardSheba] = useState('');
  const [cardBalance, setCardBalance] = useState('');
  const [cardNickname, setCardNickname] = useState('');

  const [cmTitle, setCmTitle] = useState('');
  const [cmProvider, setCmProvider] = useState('بانک مسکن');
  const [cmKind, setCmKind] = useState<CommitmentKind>('LOAN');
  const [cmTotal, setCmTotal] = useState('');
  const [cmInstallments, setCmInstallments] = useState('36');
  const [cmDueDays] = useState('12');

  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalTargetMillion, setNewGoalTargetMillion] = useState('50');
  const [newGoalCurrentMillion, setNewGoalCurrentMillion] = useState('10');
  const [newGoalCategory, setNewGoalCategory] = useState<'short' | 'long' | 'emergency'>('short');

  useEffect(() => {
    setTxDirection(initialDirection);
  }, [initialDirection]);

  useEffect(() => {
    if (!txAccountId && accounts[0]?.id) {
      setTxAccountId(accounts[0].id);
    }
  }, [accounts, txAccountId]);

  if (!isOpen) return null;

  const submitTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(txAmount);
    if (!amount || amount <= 0) return;
    onAddTransaction({
      amountToman: amount,
      direction: txDirection,
      categoryFa: txCategory,
      merchant: txMerchant.trim() || txCategory,
      note: txNote.trim(),
      accountId: txAccountId,
      necessity: txNecessity,
    });
    setTxAmount('');
    setTxMerchant('');
    setTxNote('');
    onClose();
  };

  const submitHolding = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(holdAmount);
    if (!amt || amt <= 0) return;
    onAddHolding({ typeId: holdTypeId, amount: amt, label: holdLabel.trim() });
    setHoldAmount('');
    setHoldLabel('');
    onClose();
  };

  const submitCard = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPan = cardPan.replace(/\D/g, '');
    if (cleanPan.length < 12) return;
    onAddCard({
      panDigits: cleanPan,
      sheba: cardSheba.trim(),
      balanceToman: Number(cardBalance) || 0,
      nickname: cardNickname.trim(),
    });
    setCardPan('');
    setCardSheba('');
    setCardBalance('');
    setCardNickname('');
    onClose();
  };

  const submitCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(cmTotal);
    const count = Math.max(1, Number(cmInstallments) || 1);
    const days = Math.max(1, Number(cmDueDays) || 7);
    if (!total || total <= 0) return;
    onAddCommitment({
      title: cmTitle.trim() || `تعهد ${cmProvider}`,
      provider: cmProvider,
      kind: cmKind,
      totalAmountToman: total,
      installmentCount: count,
      dueDays: days,
    });
    setCmTitle('');
    setCmTotal('');
    onClose();
  };

  const submitGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetM = Math.max(1, Number(newGoalTargetMillion) || 50);
    const currentM = Math.min(targetM, Math.max(0, Number(newGoalCurrentMillion) || 0));
    onAddGoal({
      title: newGoalTitle.trim() || 'هدف پس‌انداز جدید',
      targetMillion: targetM,
      currentMillion: currentM,
      category: newGoalCategory,
    });
    setNewGoalTitle('');
    onClose();
  };

  return (
    <div
      data-testid="quick-add-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4"
      style={{ paddingBottom: keyboardInsetPx > 0 ? keyboardInsetPx : undefined }}
    >
      <div className="w-full max-w-md bg-[#f8f9fc] rounded-t-[32px] sm:rounded-[32px] max-h-[88dvh] overflow-y-auto pb-safe shadow-2xl border border-white">
        <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100">
          <h3 className="text-[15px] font-extrabold text-primary">ثبت هوشمند در ژتون</h3>
          <button
            onClick={onClose}
            aria-label="بستن ثبت هوشمند"
            className="w-9 h-9 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface"
            type="button"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="flex gap-1.5 px-4 py-3 bg-[#f8f9fc] overflow-x-auto no-scrollbar">
          {[
            { id: 'TXN', label: 'تراکنش' },
            { id: 'SMS', label: 'اسکن پیامک' },
            { id: 'GOAL', label: 'هدف پس‌انداز' },
            { id: 'COMMITMENT', label: 'قسط و چک' },
            { id: 'HOLDING', label: 'دارایی' },
            { id: 'CARD', label: 'کارت بانکی' },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => onTabChange(m.id as QuickAddTab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                quickAddTab === m.id ? 'bg-primary text-white shadow-xs' : 'bg-white text-on-surface-variant'
              }`}
              type="button"
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="p-4 pt-1">
          {quickAddTab === 'TXN' && (
            <form
              onSubmit={submitTransaction}
              className="bg-white rounded-[24px] p-4 shadow-xs space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-2 p-1 bg-surface-container-low rounded-full">
                <button
                  type="button"
                  onClick={() => setTxDirection('DEBIT')}
                  className={`py-2 rounded-full font-bold transition ${
                    txDirection === 'DEBIT'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-on-surface-variant'
                  }`}
                >
                  برداشت / هزینه (−)
                </button>
                <button
                  type="button"
                  onClick={() => setTxDirection('CREDIT')}
                  className={`py-2 rounded-full font-bold transition ${
                    txDirection === 'CREDIT'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-on-surface-variant'
                  }`}
                >
                  واریز / درآمد (+)
                </button>
              </div>

              <div>
                <label className="block text-on-surface-variant font-bold mb-1">مبلغ (تومان)</label>
                <input
                  data-testid="quickadd-tx-amount"
                  type="number"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="مثلاً 350000"
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-extrabold text-sm focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">دسته‌بندی</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="w-full bg-surface-container-low rounded-2xl px-3 py-2.5 text-primary font-bold"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.nameFa} value={c.nameFa}>
                        {c.nameFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">حساب بانکی</label>
                  <select
                    value={txAccountId}
                    onChange={(e) => setTxAccountId(e.target.value)}
                    className="w-full bg-surface-container-low rounded-2xl px-3 py-2.5 text-primary font-bold"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankNameFa}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-on-surface-variant font-bold mb-1">عنوان / فروشگاه</label>
                <input
                  data-testid="quickadd-tx-merchant"
                  type="text"
                  value={txMerchant}
                  onChange={(e) => setTxMerchant(e.target.value)}
                  placeholder="مثلاً هایپراستار، کافه لمیز، اسنپ..."
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-medium"
                />
              </div>

              <button
                data-testid="quickadd-tx-submit"
                type="submit"
                className="w-full py-3.5 rounded-full bg-primary text-white font-extrabold text-sm shadow-md active:scale-95 transition"
              >
                ذخیره تراکنش
              </button>
            </form>
          )}

          {quickAddTab === 'SMS' && (
            <div className="bg-white rounded-[24px] p-4 shadow-xs space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="sms-smart-paste-button"
                  onClick={async () => {
                    const clip = await readSmsFromClipboard();
                    if (clip.ok) {
                      onSmsRawChange(clip.text);
                      onShowToast('متن پیامک از کلیپ‌بورد خوانده شد');
                    } else {
                      onShowToast('کلیپ‌بورد خالی است یا دسترسی تایید نشد');
                    }
                  }}
                  className="flex-1 py-2 px-3 rounded-xl bg-emerald-50 text-emerald-700 font-extrabold flex items-center justify-center gap-1.5 border border-emerald-200"
                >
                  <Icon name="content_copy" size={14} />
                  <span>چسباندن هوشمند از کلیپ‌بورد</span>
                </button>
                <button
                  type="button"
                  data-testid="sms-open-shortcuts-button"
                  onClick={() => {
                    onClose();
                    onOpenIosShortcuts();
                  }}
                  className="py-2 px-3 rounded-xl bg-surface-container-low text-on-surface font-bold flex items-center gap-1 shrink-0"
                >
                  <Icon name="sms" size={14} />
                  <span>اتوماسیون آیفون</span>
                </button>
              </div>
              <p className="text-on-surface-variant">
                متن پیامک بانک را وارد کنید یا یکی از نمونه‌های آماده را انتخاب نمایید:
              </p>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {SAMPLE_BANK_SMS.map((s: { label: string; text: string }, idx: number) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSmsRawChange(s.text)}
                    className="px-3 py-1.5 rounded-full bg-surface-container-low hover:bg-surface-container text-secondary whitespace-nowrap font-bold"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={4}
                value={smsRaw}
                onChange={(e) => onSmsRawChange(e.target.value)}
                className="w-full bg-surface-container-low rounded-2xl p-3 text-primary font-mono text-xs leading-relaxed focus:outline-none"
              />

              {(() => {
                const preview = parseBankSms(smsRaw);
                if (!preview) {
                  return (
                    <div className="p-3 rounded-2xl bg-error-container text-on-error-container font-bold">
                      پیامک معتبر بانکی تشخیص داده نشد.
                    </div>
                  );
                }
                return (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-100 space-y-1">
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>بانک: {preview.bankNameFa}</span>
                      <span>{preview.direction === 'DEBIT' ? 'برداشت' : 'واریز'}</span>
                    </div>
                    <div className="flex justify-between text-primary font-extrabold">
                      <span>مبلغ: {formatToman(preview.amountToman)} تومان</span>
                      <span>دسته: {preview.categoryFa}</span>
                    </div>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={onSaveParsedSms}
                className="w-full py-3.5 rounded-full bg-primary text-white font-extrabold text-sm shadow-md active:scale-95 transition"
              >
                استخراج و ثبت خودکار
              </button>
            </div>
          )}

          {quickAddTab === 'GOAL' && (
            <form
              onSubmit={submitGoal}
              className="bg-white rounded-[24px] p-4 shadow-xs space-y-3 text-xs"
            >
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">
                  عنوان هدف پس‌انداز
                </label>
                <input
                  type="text"
                  required
                  value={newGoalTitle}
                  onChange={(e) => setNewGoalTitle(e.target.value)}
                  placeholder="مثلاً خرید آیفون ۱۶ یا سفر شمال"
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">
                    مبلغ هدف (میلیون تومان)
                  </label>
                  <input
                    type="number"
                    required
                    value={newGoalTargetMillion}
                    onChange={(e) => setNewGoalTargetMillion(e.target.value)}
                    className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-extrabold"
                  />
                </div>
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">
                    پس‌انداز فعلی (میلیون)
                  </label>
                  <input
                    type="number"
                    value={newGoalCurrentMillion}
                    onChange={(e) => setNewGoalCurrentMillion(e.target.value)}
                    className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-extrabold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">نوع هدف</label>
                <select
                  value={newGoalCategory}
                  onChange={(e) =>
                    setNewGoalCategory(e.target.value as 'short' | 'long' | 'emergency')
                  }
                  className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary font-bold"
                >
                  <option value="short">کوتاه‌مدت</option>
                  <option value="long">بزرگ و آینده‌ساز</option>
                  <option value="emergency">صندوق اضطراری</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-primary text-white font-extrabold text-sm"
              >
                ایجاد هدف جدید
              </button>
            </form>
          )}

          {quickAddTab === 'COMMITMENT' && (
            <form
              onSubmit={submitCommitment}
              className="bg-white rounded-[24px] p-4 shadow-xs space-y-3 text-xs"
            >
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">
                  عنوان قسط یا چک
                </label>
                <input
                  type="text"
                  required
                  value={cmTitle}
                  onChange={(e) => setCmTitle(e.target.value)}
                  placeholder="مثلاً وام مسکن یا چک صیادی اجاره"
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">
                    بانک / سرویس
                  </label>
                  <input
                    type="text"
                    value={cmProvider}
                    onChange={(e) => setCmProvider(e.target.value)}
                    className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary font-bold"
                  />
                </div>
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">نوع تعهد</label>
                  <select
                    value={cmKind}
                    onChange={(e) => setCmKind(e.target.value as CommitmentKind)}
                    className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary font-bold"
                  >
                    <option value="LOAN">وام بانکی</option>
                    <option value="BNPL">خرید اقساطی (BNPL)</option>
                    <option value="CHECK">چک صیادی</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">
                    مبلغ کل (تومان)
                  </label>
                  <input
                    type="number"
                    required
                    value={cmTotal}
                    onChange={(e) => setCmTotal(e.target.value)}
                    placeholder="15000000"
                    className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary font-extrabold"
                  />
                </div>
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">
                    تعداد کل اقساط
                  </label>
                  <input
                    type="number"
                    value={cmInstallments}
                    onChange={(e) => setCmInstallments(e.target.value)}
                    className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary font-extrabold"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-primary text-white font-extrabold text-sm"
              >
                ثبت تعهد مالی
              </button>
            </form>
          )}

          {quickAddTab === 'HOLDING' && (
            <form
              onSubmit={submitHolding}
              className="bg-white rounded-[24px] p-4 shadow-xs space-y-3 text-xs"
            >
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">
                  انتخاب دارایی
                </label>
                <select
                  value={holdTypeId}
                  onChange={(e) => setHoldTypeId(e.target.value)}
                  className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary font-bold"
                >
                  {quotes.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.fa} ({formatToman(q.priceToman)} ت)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">
                  مقدار / تعداد
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={holdAmount}
                  onChange={(e) => setHoldAmount(e.target.value)}
                  placeholder="مثلاً 10 گرم یا 500 دلار"
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-extrabold"
                />
              </div>
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">عنوان دلخواه</label>
                <input
                  type="text"
                  value={holdLabel}
                  onChange={(e) => setHoldLabel(e.target.value)}
                  placeholder="مثلاً پس‌انداز طلای ۱۸ عیار"
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-primary text-white font-extrabold text-sm"
              >
                افزودن به سبد دارایی
              </button>
            </form>
          )}

          {quickAddTab === 'CARD' && (
            <form
              onSubmit={submitCard}
              className="bg-white rounded-[24px] p-4 shadow-xs space-y-3 text-xs"
            >
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">
                  شماره ۱۶ رقمی کارت شتاب
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  maxLength={16}
                  value={cardPan}
                  onChange={(e) => setCardPan(e.target.value)}
                  placeholder="62198619..."
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-mono font-bold"
                />
                {cardPan.length >= 6 && (
                  <span className="text-[11px] text-secondary mt-1 block font-bold">
                    {detectBankByPan(cardPan)?.fa ?? 'بانک عضو شتاب'}{' '}
                    {cardPan.length === 16 && isValidLuhn(cardPan) ? '• Luhn معتبر' : ''}
                  </span>
                )}
              </div>
              <div>
                <label className="block text-on-surface-variant font-bold mb-1">
                  شماره شبا (IR...)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={cardSheba}
                  onChange={(e) => setCardSheba(e.target.value)}
                  placeholder="IR420560..."
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-primary font-mono"
                />
                {cardSheba.length > 4 && isValidSheba(cardSheba) && (
                  <span className="text-[10px] text-emerald-600 mt-0.5 block font-bold">
                    شبا استاندارد ISO-7064
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">
                    موجودی (تومان)
                  </label>
                  <input
                    type="number"
                    value={cardBalance}
                    onChange={(e) => setCardBalance(e.target.value)}
                    placeholder="18500000"
                    className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary font-extrabold"
                  />
                </div>
                <div>
                  <label className="block text-on-surface-variant font-bold mb-1">
                    نام مستعار کارت
                  </label>
                  <input
                    type="text"
                    value={cardNickname}
                    onChange={(e) => setCardNickname(e.target.value)}
                    placeholder="حساب اصلی"
                    className="w-full bg-surface-container-low rounded-2xl px-3.5 py-2.5 text-primary"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-primary text-white font-extrabold text-sm"
              >
                افزودن کارت بانکی
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
