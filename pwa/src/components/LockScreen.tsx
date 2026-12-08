import React, { useState } from 'react';
import { readLockConfig, verifyPin, verifyWebAuthn } from '../security/appLock';
import { toFaDigits } from '../utils/format';
import { Icon } from './Icon';

interface LockScreenProps {
  onUnlocked: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const hasWebAuthn = Boolean(readLockConfig().credentialId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    setIsBusy(true);
    try {
      const result = await verifyPin(pin);
      setPin('');
      if (result.ok) {
        onUnlocked();
      } else if (result.reason === 'locked_out') {
        const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
        setErrorMsg(`به دلیل تلاش‌های ناموفق، ${toFaDigits(seconds)} ثانیه صبر کنید.`);
      } else {
        setErrorMsg('رمز اشتباه است.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleWebAuthn = async () => {
    if (isBusy) return;
    setErrorMsg(null);
    setIsBusy(true);
    try {
      const ok = await verifyWebAuthn();
      if (ok) {
        onUnlocked();
      } else {
        setErrorMsg('احراز هویت بیومتریک ناموفق بود یا لغو شد.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <main
      data-testid="app-lock-screen"
      dir="rtl"
      className="min-h-[100dvh] bg-[#f8f9fc] text-on-surface flex flex-col items-center justify-center p-6"
    >
      <div className="w-full max-w-sm bg-white rounded-[32px] p-6 shadow-xl border border-gray-100 space-y-5 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-gray-900 text-white flex items-center justify-center">
          <Icon name="lock" size={36} />
        </div>

        <div className="space-y-1">
          <h1 className="text-[18px] font-black text-on-surface">ژتون قفل است</h1>
          <p className="text-[12px] text-on-surface-variant leading-relaxed">
            برای مشاهدهٔ اطلاعات مالی، رمز عبور (PIN) را وارد کنید.
          </p>
        </div>

        {errorMsg && (
          <p
            data-testid="app-lock-error"
            role="alert"
            className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-[12px] font-bold"
          >
            {errorMsg}
          </p>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-right">
          <div>
            <label
              htmlFor="app-lock-pin"
              className="block text-[11px] font-bold text-on-surface-variant mb-1"
            >
              رمز عبور (۴ تا ۸ رقم)
            </label>
            <input
              id="app-lock-pin"
              data-testid="app-lock-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full bg-surface-container-low rounded-2xl px-4 py-3 text-base font-bold text-center tracking-widest text-on-surface"
            />
          </div>

          <button
            data-testid="app-lock-submit"
            type="submit"
            disabled={!pin.trim() || isBusy}
            className="w-full py-3 rounded-full bg-primary text-on-primary text-[13px] font-extrabold disabled:opacity-45 transition"
          >
            {isBusy ? 'در حال بررسی...' : 'باز کردن'}
          </button>
        </form>

        {hasWebAuthn && (
          <button
            type="button"
            data-testid="app-lock-webauthn-button"
            disabled={isBusy}
            onClick={() => void handleWebAuthn()}
            className="w-full py-3 rounded-full bg-gray-900 text-white text-[12px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-45"
          >
            <Icon name="fingerprint" size={18} />
            <span>باز کردن با Face ID / Touch ID</span>
          </button>
        )}

        <p className="text-[11px] text-on-surface-variant leading-relaxed pt-1">
          این قفل یک لایهٔ حریم خصوصی محلی است و داده‌های ذخیره‌شده را رمزنگاری نمی‌کند.
        </p>
      </div>
    </main>
  );
};
