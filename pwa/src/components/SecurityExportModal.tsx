import React, { useEffect, useId, useRef, useState } from 'react';
import { normalizeReminderSettings } from '../domain/reminderPlanner';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { buildCommitmentsIcs, ICS_MIME } from '../platform/calendarIcs';
import {
  buildTransactionsCsv,
  buildWorkbookSheets,
  deliverFile,
  DeliveryResult,
  reportFileStamp,
} from '../platform/exportService';
import { buildXlsx, XLSX_MIME } from '../platform/xlsxWriter';
import {
  AppLockConfig,
  disableLock,
  enableLockWithPin,
  isPlatformAuthenticatorAvailable,
  isValidPin,
  LOCK_NOW_EVENT,
  normalizePin,
  readLockConfig,
  registerWebAuthn,
  RELOCK_OPTIONS_MS,
  removeWebAuthn,
  updateLockPreferences,
} from '../security/appLock';
import { AppPersistedState } from '../services/storageService';
import { Icon } from './Icon';

type ModalTab = 'LOCK' | 'EXPORT';

interface SecurityExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppPersistedState;
  onRequestPrint: () => void;
  onNotify: (msg: string) => void;
}

const RELOCK_LABELS: Record<number, string> = {
  0: 'فوری هنگام خروج',
  60000: 'پس از ۱ دقیقه',
  300000: 'پس از ۵ دقیقه',
};

export const SecurityExportModal: React.FC<SecurityExportModalProps> = ({
  isOpen,
  onClose,
  state,
  onRequestPrint,
  onNotify,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const { keyboardInsetPx } = useVisualViewport();

  const [tab, setTab] = useState<ModalTab>('LOCK');
  const [lockConfig, setLockConfig] = useState<AppLockConfig>(() => readLockConfig());
  const [platformBioAvailable, setPlatformBioAvailable] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [currentPin, setCurrentPin] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [preparedXlsx, setPreparedXlsx] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLockConfig(readLockConfig());
      setErrorMsg(null);
      setPreparedXlsx(null);
      setPinInput('');
      setPinConfirm('');
      setCurrentPin('');
      void isPlatformAuthenticatorAvailable().then(setPlatformBioAvailable);
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore when top-layer promotion is unavailable in tests
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (isOpen) onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Light-dismiss fallback for Safari where `<dialog closedby>` is absent
    let pressedOutside = false;
    const isOutside = (e: PointerEvent): boolean => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = !('closedBy' in HTMLDialogElement.prototype) && isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [isOpen, onClose]);

  const notifyDelivery = (result: DeliveryResult) => {
    if (result === 'shared') {
      onNotify('فایل به اشتراک گذاشته شد');
    } else if (result === 'downloaded') {
      onNotify('فایل دانلود شد');
    }
  };

  const handleEnableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    const p1 = normalizePin(pinInput);
    const p2 = normalizePin(pinConfirm);
    if (!isValidPin(p1)) {
      setErrorMsg('رمز عبور باید بین ۴ تا ۸ رقم عددی باشد.');
      return;
    }
    if (p1 !== p2) {
      setErrorMsg('رمز عبور و تکرار آن یکسان نیستند.');
      return;
    }
    setIsBusy(true);
    try {
      const next = await enableLockWithPin(p1);
      setLockConfig(next);
      setPinInput('');
      setPinConfirm('');
      onNotify('قفل برنامه فعال شد');
    } catch (err) {
      setErrorMsg((err as Error).message || 'فعال‌سازی قفل ناموفق بود.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    setIsBusy(true);
    try {
      await disableLock(currentPin);
      setLockConfig(readLockConfig());
      setCurrentPin('');
      onNotify('قفل برنامه غیرفعال شد');
    } catch (err) {
      setErrorMsg((err as Error).message || 'غیرفعال‌سازی قفل ناموفق بود.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleWebAuthnToggle = async () => {
    if (isBusy) return;
    setErrorMsg(null);
    setIsBusy(true);
    try {
      if (lockConfig.credentialId) {
        const next = removeWebAuthn();
        setLockConfig(next);
        onNotify('ورود بیومتریک حذف شد');
      } else {
        await registerWebAuthn();
        setLockConfig(readLockConfig());
        onNotify('ورود بیومتریک با موفقیت ثبت شد');
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'ثبت بیومتریک ناموفق بود.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleLockNow = () => {
    dialogRef.current?.close();
    window.dispatchEvent(new Event(LOCK_NOW_EVENT));
  };

  const handleCsvExport = async () => {
    setErrorMsg(null);
    const csv = buildTransactionsCsv(state);
    const file = new File([csv], `zheton-transactions-${reportFileStamp(Date.now())}.csv`, {
      type: 'text/csv;charset=utf-8',
    });
    const res = await deliverFile(file, 'تراکنش‌های ژتون');
    notifyDelivery(res);
  };

  const handleXlsxPrepare = async () => {
    if (isBusy) return;
    setErrorMsg(null);
    setIsBusy(true);
    try {
      const nowMs = Date.now();
      const bytes = await buildXlsx(buildWorkbookSheets(state, nowMs));
      const buf = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(buf).set(bytes);
      const file = new File([buf], `zheton-report-${reportFileStamp(nowMs)}.xlsx`, {
        type: XLSX_MIME,
      });
      setPreparedXlsx(file);
    } catch (err) {
      setErrorMsg((err as Error).message || 'تولید فایل اکسل ناموفق بود.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleXlsxDeliver = async () => {
    if (!preparedXlsx) return;
    setErrorMsg(null);
    const res = await deliverFile(preparedXlsx, 'گزارش ژتون');
    notifyDelivery(res);
  };

  const handleIcsExport = async () => {
    setErrorMsg(null);
    const reminderPrefs = normalizeReminderSettings(state.reminderSettings);
    const ics = buildCommitmentsIcs(state.commitments, {
      nowMs: Date.now(),
      leadDays: reminderPrefs.leadDays,
      minuteOfDay: reminderPrefs.notifyMinuteOfDay,
    });
    if (!ics) {
      setErrorMsg('تعهد فعالی با سررسید ثبت نشده است.');
      return;
    }
    const file = new File([ics], 'zheton-due-dates.ics', { type: ICS_MIME });
    const res = await deliverFile(file, 'سررسیدهای ژتون');
    notifyDelivery(res);
  };

  const dialogProps = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      data-testid="security-export-modal"
      aria-labelledby={titleId}
      dir="rtl"
      {...dialogProps}
      style={{ paddingBottom: keyboardInsetPx > 0 ? keyboardInsetPx : undefined }}
      className="m-auto w-full max-w-md rounded-t-[32px] sm:rounded-[32px] bg-[#f8f9fc] p-0 shadow-2xl border border-white max-h-[88dvh] overflow-y-auto text-on-surface"
    >
      {isOpen && (
        <div className="flex flex-col pb-safe">
          <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100 sticky top-0 z-10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-gray-900 text-white flex items-center justify-center">
                <Icon name="lock" size={20} />
              </div>
              <div>
                <h1 id={titleId} className="text-[15px] font-black text-on-surface">
                  امنیت و خروجی گزارش
                </h1>
                <p className="text-[11px] text-on-surface-variant">
                  قفل صفحه، خروجی PDF / اکسل و تقویم سررسیدها
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="بستن امنیت و خروجی"
              onClick={() => dialogRef.current?.close()}
              className="w-9 h-9 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-gray-100">
              <button
                type="button"
                data-testid="tab-security-lock"
                onClick={() => {
                  setTab('LOCK');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-xl text-[12px] font-extrabold flex items-center justify-center gap-1.5 transition ${
                  tab === 'LOCK' ? 'bg-gray-900 text-white' : 'text-on-surface-variant'
                }`}
              >
                <Icon name="lock" size={15} />
                <span>قفل برنامه</span>
              </button>
              <button
                type="button"
                data-testid="tab-export-reports"
                onClick={() => {
                  setTab('EXPORT');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-xl text-[12px] font-extrabold flex items-center justify-center gap-1.5 transition ${
                  tab === 'EXPORT' ? 'bg-gray-900 text-white' : 'text-on-surface-variant'
                }`}
              >
                <Icon name="table_view" size={15} />
                <span>گزارش و خروجی</span>
              </button>
            </div>

            {errorMsg && (
              <div
                data-testid="security-export-error"
                role="alert"
                className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-[12px] font-bold flex items-start gap-2"
              >
                <Icon name="warning" size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {tab === 'LOCK' ? (
              <div className="space-y-3">
                {!lockConfig.enabled ? (
                  <form
                    onSubmit={(e) => void handleEnableLock(e)}
                    className="bg-white rounded-[24px] p-4 space-y-3 border border-gray-100"
                  >
                    <p className="text-[12px] text-on-surface-variant leading-relaxed">
                      برای جلوگیری از مشاهدهٔ ناخواستهٔ صفحه در مرورگر یا اپ نصب‌شده، یک رمز عبور عددی (۴ تا ۸ رقم) تنظیم کنید.
                    </p>
                    <div>
                      <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                        رمز عبور عددی (PIN)
                      </label>
                      <input
                        data-testid="lock-pin-input"
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        placeholder="••••"
                        className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-bold text-on-surface"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                        تکرار رمز عبور
                      </label>
                      <input
                        data-testid="lock-pin-confirm-input"
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={pinConfirm}
                        onChange={(e) => setPinConfirm(e.target.value)}
                        placeholder="••••"
                        className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-bold text-on-surface"
                      />
                    </div>
                    <button
                      type="submit"
                      data-testid="lock-enable-button"
                      disabled={isBusy}
                      className="w-full py-3 rounded-full bg-primary text-on-primary text-[13px] font-extrabold disabled:opacity-45"
                    >
                      {isBusy ? 'در حال فعال‌سازی...' : 'فعال‌سازی قفل'}
                    </button>
                  </form>
                ) : (
                  <div className="bg-white rounded-[24px] p-4 space-y-3.5 border border-gray-100">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-extrabold text-emerald-700">
                        قفل محلی برنامه فعال است
                      </span>
                      <button
                        type="button"
                        data-testid="lock-now-button"
                        onClick={handleLockNow}
                        className="px-3.5 py-1.5 rounded-full bg-gray-900 text-white text-[11px] font-extrabold"
                      >
                        قفل فوری
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                        قفل خودکار پس از خروج از صفحه
                      </label>
                      <select
                        data-testid="lock-relock-select"
                        value={lockConfig.relockAfterMs}
                        onChange={(e) => {
                          const next = updateLockPreferences({
                            relockAfterMs: Number(e.target.value),
                          });
                          setLockConfig(next);
                        }}
                        className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-bold text-on-surface"
                      >
                        {RELOCK_OPTIONS_MS.map((ms) => (
                          <option key={ms} value={ms}>
                            {RELOCK_LABELS[ms] ?? `${ms} ms`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                      <span className="text-[12px] font-bold text-on-surface">
                        پوشاندن صفحه هنگام خروج از برنامه
                      </span>
                      <input
                        data-testid="lock-curtain-toggle"
                        type="checkbox"
                        checked={lockConfig.curtainEnabled}
                        onChange={(e) => {
                          const next = updateLockPreferences({
                            curtainEnabled: e.target.checked,
                          });
                          setLockConfig(next);
                        }}
                        className="w-5 h-5 accent-gray-900"
                      />
                    </label>

                    {platformBioAvailable && (
                      <button
                        type="button"
                        data-testid="lock-webauthn-register-button"
                        disabled={isBusy}
                        onClick={() => void handleWebAuthnToggle()}
                        className="w-full py-2.5 rounded-full bg-surface-container-low text-on-surface text-[12px] font-extrabold flex items-center justify-center gap-2 border border-gray-200"
                      >
                        <Icon name="fingerprint" size={18} />
                        <span>
                          {lockConfig.credentialId
                            ? 'حذف Face ID'
                            : 'فعال‌سازی Face ID / Touch ID'}
                        </span>
                      </button>
                    )}

                    <form
                      onSubmit={(e) => void handleDisableLock(e)}
                      className="pt-2 border-t border-gray-100 space-y-2.5"
                    >
                      <label className="block text-[11px] font-bold text-on-surface-variant">
                        برای حذف قفل، رمز فعلی را وارد کنید
                      </label>
                      <input
                        data-testid="lock-current-pin-input"
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={currentPin}
                        onChange={(e) => setCurrentPin(e.target.value)}
                        placeholder="••••"
                        className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-bold text-on-surface"
                      />
                      <button
                        type="submit"
                        data-testid="lock-disable-button"
                        disabled={!currentPin.trim() || isBusy}
                        className="w-full py-2.5 rounded-full border border-rose-200 text-rose-700 text-[12px] font-bold disabled:opacity-45"
                      >
                        غیرفعال کردن قفل
                      </button>
                    </form>
                  </div>
                )}

                <p className="text-[11px] text-on-surface-variant px-2 leading-relaxed">
                  این قفل یک لایهٔ حریم خصوصی محلی در مرورگر است و داده‌های ذخیره‌شده را رمزنگاری نمی‌کند؛ برای رمزنگاری کامل از پشتیبان `.zheton` / `.mtbackup` استفاده کنید.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-[24px] p-4 space-y-3 border border-gray-100">
                <button
                  type="button"
                  data-testid="export-print-button"
                  onClick={onRequestPrint}
                  className="w-full py-3 px-4 rounded-2xl bg-gray-900 text-white text-[13px] font-extrabold flex items-center justify-center gap-2"
                >
                  <Icon name="print" size={18} />
                  <span>چاپ / ذخیره PDF</span>
                </button>

                <button
                  type="button"
                  data-testid="export-csv-button"
                  onClick={() => void handleCsvExport()}
                  className="w-full py-3 px-4 rounded-2xl bg-surface-container-low text-on-surface text-[13px] font-bold flex items-center justify-center gap-2"
                >
                  <Icon name="description" size={18} />
                  <span>خروجی CSV تراکنش‌ها</span>
                </button>

                <button
                  type="button"
                  data-testid="export-xlsx-prepare-button"
                  disabled={isBusy}
                  onClick={() => void handleXlsxPrepare()}
                  className="w-full py-3 px-4 rounded-2xl bg-surface-container-low text-on-surface text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-45"
                >
                  <Icon name="table_view" size={18} />
                  <span>{isBusy ? 'در حال ساخت فایل اکسل...' : 'ساخت گزارش اکسل (.xlsx)'}</span>
                </button>

                {preparedXlsx && (
                  <button
                    type="button"
                    data-testid="export-deliver-button"
                    onClick={() => void handleXlsxDeliver()}
                    className="w-full py-3 px-4 rounded-2xl bg-primary text-on-primary text-[13px] font-extrabold flex items-center justify-center gap-2"
                  >
                    <Icon name="share" size={18} />
                    <span>اشتراک‌گذاری / دانلود فایل اکسل</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="export-ics-button"
                  onClick={() => void handleIcsExport()}
                  className="w-full py-3 px-4 rounded-2xl bg-surface-container-low text-on-surface text-[13px] font-bold flex items-center justify-center gap-2"
                >
                  <Icon name="event" size={18} />
                  <span>افزودن سررسیدها به تقویم (.ics)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
};
