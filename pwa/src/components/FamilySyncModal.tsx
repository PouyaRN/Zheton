import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Pairing } from '../crypto';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { renderQrSvgData, startCameraQrScan } from '../platform/qrScanner';
import {
  buildShortcutUrlTemplate,
  copyTextWithFallback,
  readSmsFromClipboard,
} from '../platform/smsBridge';
import {
  createFamilyHousehold,
  createFamilyInvite,
  disconnectFamilySession,
  FamilyInviteBundle,
  joinFamilyHousehold,
  LoadedFamilySession,
  parsePairingInput,
  runFamilySync,
} from '../security/syncClient';
import {
  deleteVaultBackup,
  downloadVaultBackup,
  generateRecoveryCode,
  parseRecoveryCode,
  uploadVaultBackup,
} from '../security/vaultClient';
import { MIN_PASSPHRASE_LENGTH } from '../services/backupService';
import { AppPersistedState } from '../services/storageService';
import { Transaction } from '../types';
import { toFaDigits } from '../utils/format';
import { Icon } from './Icon';

export type FamilySyncTab = 'FAMILY' | 'VAULT' | 'IOS_SMS';

interface FamilySyncModalProps {
  isOpen: boolean;
  initialTab?: FamilySyncTab;
  state: AppPersistedState;
  session: LoadedFamilySession | null;
  pendingPairing: Pairing | null;
  onClose: () => void;
  onSessionChange: (next: LoadedFamilySession | null) => void;
  onClearPendingPairing: () => void;
  onMergedSyncedTransactions: (synced: Transaction[], sent: number, received: number) => void;
  onRestoreState: (next: AppPersistedState) => void;
  onOpenSmsText: (smsText: string) => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_SYNC_ORIGIN = 'https://sync.muchtoman.com';

export const FamilySyncModal: React.FC<FamilySyncModalProps> = ({
  isOpen,
  initialTab = 'FAMILY',
  state,
  session,
  pendingPairing,
  onClose,
  onSessionChange,
  onClearPendingPairing,
  onMergedSyncedTransactions,
  onRestoreState,
  onOpenSmsText,
  onNotify,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stopCameraRef = useRef<(() => void) | null>(null);
  const lastAnnouncementRef = useRef<string>('');
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { keyboardInsetPx } = useVisualViewport();

  const [tab, setTab] = useState<FamilySyncTab>(initialTab);
  const [serverUrl, setServerUrl] = useState(session?.base || DEFAULT_SYNC_ORIGIN);
  const [memberName, setMemberName] = useState(session?.name || '');
  const [pairingText, setPairingText] = useState('');
  const [inviteBundle, setInviteBundle] = useState<FamilyInviteBundle | null>(null);
  const [isScanningQr, setIsScanningQr] = useState(false);

  const [recoveryCode, setRecoveryCode] = useState('');
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [vaultConfirmWord, setVaultConfirmWord] = useState(false);

  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyStatusText, setCopyStatusText] = useState('');

  const shortcutTemplate = useMemo(() => {
    if (typeof window === 'undefined') return 'https://pouyarn.github.io/Zheton/?sms=';
    return buildShortcutUrlTemplate(window.location.origin, window.location.pathname);
  }, []);

  const qrSvg = useMemo(() => {
    if (!inviteBundle?.pairingUrl) return null;
    try {
      return renderQrSvgData(inviteBundle.pairingUrl, 4);
    } catch {
      return null;
    }
  }, [inviteBundle]);

  const stopQrCamera = () => {
    if (stopCameraRef.current) {
      stopCameraRef.current();
      stopCameraRef.current = null;
    }
    setIsScanningQr(false);
  };

  useEffect(() => {
    if (isOpen) {
      setTab(pendingPairing ? 'FAMILY' : initialTab);
      setErrorMsg(null);
      if (session?.base) setServerUrl(session.base);
      if (session?.name && !memberName) setMemberName(session.name);
    } else {
      stopQrCamera();
    }
  }, [isOpen, initialTab, pendingPairing, session?.base, session?.name]);

  useEffect(() => {
    if (tab !== 'FAMILY') {
      stopQrCamera();
    }
  }, [tab]);

  // Synchronize React `isOpen` prop with native top-layer `<dialog>.showModal()` / `.close()`.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Safe fallback for environments where top-layer promotion is unavailable.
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
      stopQrCamera();
      if (isOpen) onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Light-dismiss fallback for Safari where `<dialog closedby>` is absent.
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

  useEffect(() => {
    return () => {
      stopQrCamera();
      if (copyResetTimerRef.current) clearTimeout(copyResetTimerRef.current);
    };
  }, []);

  const announceCopy = (key: string, label: string) => {
    if (copyResetTimerRef.current) clearTimeout(copyResetTimerRef.current);
    setCopiedKey(key);
    let msg = `${label} کپی شد`;
    if (msg === lastAnnouncementRef.current) {
      msg += '\u00A0';
    }
    lastAnnouncementRef.current = msg;
    setCopyStatusText('');
    requestAnimationFrame(() => setCopyStatusText(msg));
    copyResetTimerRef.current = setTimeout(() => {
      setCopiedKey(null);
      setCopyStatusText('');
    }, 2000);
  };

  const handleCopy = async (key: string, value: string, label: string) => {
    const ok = await copyTextWithFallback(value);
    if (ok) {
      announceCopy(key, label);
      onNotify(`${label} در حافظه کپی شد`);
    } else {
      setErrorMsg('دسترسی کلیپ‌بورد مسدود است؛ متن را دستی انتخاب و کپی کنید.');
    }
  };

  const handleCreateHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyMsg) return;
    setErrorMsg(null);
    setBusyMsg('در حال ایجاد خانواده و تولید کلید رمزنگاری...');
    try {
      const next = await createFamilyHousehold(serverUrl, memberName);
      onSessionChange(next);
      onNotify('فضای خانواده با رمزنگاری سرتاسری ایجاد شد');
    } catch (err) {
      setErrorMsg((err as Error).message || 'خطا در ایجاد خانواده');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleJoinPairing = async (e: React.FormEvent, pairingObj: Pairing) => {
    e.preventDefault();
    if (busyMsg) return;
    setErrorMsg(null);
    setBusyMsg('در حال عضویت و دریافت کلید همگام‌سازی...');
    try {
      const next = await joinFamilyHousehold(pairingObj, memberName);
      onSessionChange(next);
      onClearPendingPairing();
      setPairingText('');
      onNotify('با موفقیت به خانواده متصل شدید');
      const outcome = await runFamilySync(next);
      onMergedSyncedTransactions(outcome.transactions, outcome.sent, outcome.received);
    } catch (err) {
      setErrorMsg((err as Error).message || 'اتصال با کد دعوت ناموفق بود');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleJoinManualLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePairingInput(
      pairingText,
      typeof window !== 'undefined' ? window.location.origin : DEFAULT_SYNC_ORIGIN,
    );
    if (!parsed) {
      setErrorMsg('لینک یا کد دعوت معتبر نیست. نشانی باید شامل بخش‌های #url، hid، pair و k باشد.');
      return;
    }
    await handleJoinPairing(e, parsed);
  };

  const handleToggleQrScan = () => {
    if (isScanningQr) {
      stopQrCamera();
      return;
    }
    if (!videoRef.current || !canvasRef.current) return;
    setErrorMsg(null);
    setIsScanningQr(true);
    stopCameraRef.current = startCameraQrScan(
      videoRef.current,
      canvasRef.current,
      (decoded) => {
        setIsScanningQr(false);
        const parsed = parsePairingInput(
          decoded,
          typeof window !== 'undefined' ? window.location.origin : DEFAULT_SYNC_ORIGIN,
        );
        if (parsed) {
          setPairingText(decoded);
          onNotify('کد QR دعوت خانواده اسکن شد؛ نام خود را وارد و تایید کنید.');
        } else {
          setPairingText(decoded);
          setErrorMsg('QR اسکن‌شده متعلق به دعوت ژتون نیست.');
        }
      },
      (camErr) => {
        setIsScanningQr(false);
        setErrorMsg(camErr);
      },
    );
  };

  const handleCreateInvite = async () => {
    if (!session || busyMsg) return;
    setErrorMsg(null);
    setBusyMsg('در حال ساخت دعوت‌نامه ۱۰ دقیقه‌ای...');
    try {
      const pwaBase =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : 'https://pouyarn.github.io/Zheton/';
      const bundle = await createFamilyInvite(session, pwaBase);
      setInviteBundle(bundle);
      onNotify('دعوت‌نامه یک‌بارمصرف ساخته شد');
    } catch (err) {
      setErrorMsg((err as Error).message || 'ساخت کد دعوت ناموفق بود');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSyncNow = async () => {
    if (!session || busyMsg) return;
    setErrorMsg(null);
    setBusyMsg('در حال همگام‌سازی رمزنگاری‌شده...');
    try {
      const outcome = await runFamilySync(session);
      onMergedSyncedTransactions(outcome.transactions, outcome.sent, outcome.received);
    } catch (err) {
      setErrorMsg((err as Error).message || 'همگام‌سازی ناموفق بود؛ آفلاین ذخیره شد.');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDisconnect = async () => {
    if (busyMsg) return;
    setErrorMsg(null);
    setBusyMsg('در حال قطع اتصال...');
    try {
      await disconnectFamilySession(false);
      setInviteBundle(null);
      onSessionChange(null);
      onNotify('اتصال خانواده در این دستگاه لغو شد');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleGenerateVaultCode = async () => {
    setErrorMsg(null);
    const code = await generateRecoveryCode();
    setRecoveryCode(code);
    setVaultConfirmWord(true);
  };

  const handleVaultUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyMsg) return;
    setErrorMsg(null);
    const parsedKey = await parseRecoveryCode(recoveryCode);
    if (!parsedKey) {
      setErrorMsg('کد بازیابی ۱۲ کلمه‌ای معتبر نیست یا یک کلمه اشتباه تایپ شده است.');
      return;
    }
    if (vaultPassphrase.length < MIN_PASSPHRASE_LENGTH) {
      setErrorMsg(`رمز عبور باید دست‌کم ${toFaDigits(MIN_PASSPHRASE_LENGTH)} کاراکتر باشد.`);
      return;
    }
    setBusyMsg('در حال رمزنگاری MTBK و آپلود به Vault...');
    try {
      const res = await uploadVaultBackup(serverUrl, parsedKey, state, vaultPassphrase);
      onNotify(`بکاپ (${toFaDigits(Math.ceil(res.bytesUploaded / 1024))} کیلوبایت) در Vault ذخیره شد`);
    } catch (err) {
      setErrorMsg((err as Error).message || 'خطا در آپلود Vault');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleVaultDownload = async () => {
    if (busyMsg) return;
    setErrorMsg(null);
    const parsedKey = await parseRecoveryCode(recoveryCode);
    if (!parsedKey) {
      setErrorMsg('کد بازیابی ۱۲ کلمه‌ای معتبر نیست.');
      return;
    }
    if (vaultPassphrase.length < MIN_PASSPHRASE_LENGTH) {
      setErrorMsg(`رمز عبور باید دست‌کم ${toFaDigits(MIN_PASSPHRASE_LENGTH)} کاراکتر باشد.`);
      return;
    }
    setBusyMsg('در حال دریافت و رمزگشایی از Vault...');
    try {
      const restored = await downloadVaultBackup(serverUrl, parsedKey, vaultPassphrase);
      onRestoreState(restored);
      onNotify('داده‌ها از Vault ابری بازیابی شدند');
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message || 'بازیابی از Vault ناموفق بود');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleVaultDelete = async () => {
    if (busyMsg) return;
    setErrorMsg(null);
    const parsedKey = await parseRecoveryCode(recoveryCode);
    if (!parsedKey) {
      setErrorMsg('برای حذف باید کد بازیابی ۱۲ کلمه‌ای معتبر وارد شود.');
      return;
    }
    setBusyMsg('در حال حذف نسخه Vault...');
    try {
      await deleteVaultBackup(serverUrl, parsedKey);
      onNotify('بکاپ ابری این کد بازیابی پاک شد');
    } catch (err) {
      setErrorMsg((err as Error).message || 'حذف نسخه Vault ناموفق بود');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleClipboardTest = async () => {
    setErrorMsg(null);
    const clip = await readSmsFromClipboard();
    if (!clip.ok) {
      setErrorMsg(
        clip.reason === 'empty'
          ? 'کلیپ‌بورد خالی است؛ ابتدا یک پیامک بانکی را کپی کنید.'
          : 'مرورگر دسترسی خواندن کلیپ‌بورد را نداد؛ می‌توانید داخل باکس پیامک به‌صورت دستی Paste کنید.',
      );
      return;
    }
    onClose();
    onOpenSmsText(clip.text);
  };

  const dialogProps = {
    closedby: 'any',
  } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      data-testid="family-sync-modal"
      aria-labelledby={titleId}
      dir="rtl"
      {...dialogProps}
      style={{ paddingBottom: keyboardInsetPx > 0 ? keyboardInsetPx : undefined }}
      className="m-auto w-full max-w-md rounded-t-[32px] sm:rounded-[32px] bg-[#f8f9fc] p-0 shadow-2xl border border-white max-h-[88dvh] overflow-y-auto text-on-surface"
    >
      {isOpen && (
        <div className="flex flex-col pb-safe">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100 sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gray-900 text-white flex items-center justify-center">
              <Icon name="sync" size={20} />
            </div>
            <div>
              <h1 id={titleId} className="text-[15px] font-black text-on-surface">
                همگام‌سازی E2EE و آیفون
              </h1>
              <p className="text-[11px] text-on-surface-variant">
                اتصال خانواده، فضای Vault و اتوماسیون پیامک iOS
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="بستن همگام‌سازی و فضای ابری"
            onClick={() => dialogRef.current?.close()}
            className="w-9 h-9 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <span role="status" className="sr-only">
          {copyStatusText}
        </span>

        <div className="p-4 space-y-4">
          {/* 3-Tab Switcher */}
          <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-100">
            <button
              type="button"
              data-testid="tab-family-sync"
              onClick={() => {
                setTab('FAMILY');
                setErrorMsg(null);
              }}
              className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition ${
                tab === 'FAMILY' ? 'bg-gray-900 text-white' : 'text-on-surface-variant'
              }`}
            >
              <Icon name="group" size={14} />
              <span>خانواده (QR)</span>
            </button>
            <button
              type="button"
              data-testid="tab-vault-sync"
              onClick={() => {
                setTab('VAULT');
                setErrorMsg(null);
              }}
              className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition ${
                tab === 'VAULT' ? 'bg-gray-900 text-white' : 'text-on-surface-variant'
              }`}
            >
              <Icon name="shield_lock" size={14} />
              <span>Vault ابری</span>
            </button>
            <button
              type="button"
              data-testid="tab-ios-sms"
              onClick={() => {
                setTab('IOS_SMS');
                setErrorMsg(null);
              }}
              className={`py-2 px-1 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition ${
                tab === 'IOS_SMS' ? 'bg-gray-900 text-white' : 'text-on-surface-variant'
              }`}
            >
              <Icon name="sms" size={14} />
              <span>پیامک آیفون</span>
            </button>
          </div>

          {errorMsg && (
            <div
              data-testid="family-sync-error"
              role="alert"
              className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-[12px] font-bold flex items-start gap-2"
            >
              <Icon name="warning" size={16} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {busyMsg && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-bold">
              {busyMsg}
            </div>
          )}

          {/* TAB 1: FAMILY E2EE SYNC */}
          {tab === 'FAMILY' && (
            <div className="space-y-3">
              {pendingPairing ? (
                <form
                  data-testid="family-join-form"
                  onSubmit={(e) => void handleJoinPairing(e, pendingPairing)}
                  className="bg-white rounded-[24px] p-4 space-y-3 border border-emerald-200"
                >
                  <div className="flex items-center gap-2 text-emerald-700 font-extrabold text-[13px]">
                    <Icon name="verified_user" size={18} />
                    <span>دعوت‌نامه معتبر خانواده شناسایی شد</span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant leading-relaxed">
                    سرور همگام‌سازی: <span dir="ltr" className="font-mono font-bold">{pendingPairing.url}</span>
                  </p>
                  <div>
                    <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                      نام نمایشی شما در خانواده
                    </label>
                    <input
                      type="text"
                      required
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                      placeholder="مثلاً پویا یا آیفون شخصی"
                      className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-bold text-on-surface"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      data-testid="family-join-submit"
                      disabled={Boolean(busyMsg)}
                      className="flex-1 py-3 rounded-full bg-primary text-on-primary text-[13px] font-extrabold disabled:opacity-45"
                    >
                      تایید و اتصال امن
                    </button>
                    <button
                      type="button"
                      onClick={onClearPendingPairing}
                      className="px-4 py-3 rounded-full bg-surface-container-low text-on-surface text-[12px] font-bold"
                    >
                      انصراف
                    </button>
                  </div>
                </form>
              ) : session ? (
                <div className="bg-white rounded-[24px] p-4 space-y-3 border border-gray-100">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-emerald-600 block">
                        متصل به همگام‌سازی سرتاسری (AES-256-GCM)
                      </span>
                      <span className="text-[14px] font-black text-on-surface">{session.name}</span>
                    </div>
                    <span
                      dir="ltr"
                      className="px-2.5 py-1 rounded-full bg-surface-container-low text-[10px] font-mono text-on-surface-variant"
                    >
                      {session.scope.slice(0, 14)}...
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="family-sync-now-button"
                      disabled={Boolean(busyMsg)}
                      onClick={() => void handleSyncNow()}
                      className="py-2.5 px-3 rounded-full bg-primary text-on-primary text-[12px] font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <Icon name="sync" size={16} />
                      <span>همگام‌سازی اکنون</span>
                    </button>
                    <button
                      type="button"
                      data-testid="family-invite-button"
                      disabled={Boolean(busyMsg)}
                      onClick={() => void handleCreateInvite()}
                      className="py-2.5 px-3 rounded-full bg-gray-900 text-white text-[12px] font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <Icon name="qr_code" size={16} />
                      <span>ساخت کد دعوت QR</span>
                    </button>
                  </div>

                  {inviteBundle && qrSvg && (
                    <div className="p-3.5 rounded-2xl bg-surface-container-low space-y-2.5 text-center">
                      <div className="mx-auto w-44 h-44 bg-white p-2.5 rounded-2xl border border-gray-200 flex items-center justify-center">
                        <svg
                          role="img"
                          aria-label="کد QR دعوت خانواده"
                          viewBox={`0 0 ${qrSvg.viewBoxSize} ${qrSvg.viewBoxSize}`}
                          className="w-full h-full text-gray-950"
                          shapeRendering="crispEdges"
                        >
                          <path d={qrSvg.pathD} fill="currentColor" />
                        </svg>
                      </div>
                      <p className="text-[11px] text-on-surface-variant leading-relaxed">
                        این کد فقط ۱۰ دقیقه معتبر است و کلید رمزنگاری داخل Fragment URL قرار دارد (هرگز به سرور ارسال نمی‌شود).
                      </p>
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopy('invite-link', inviteBundle.pairingUrl, 'لینک دعوت وب')}
                          className="min-w-[40px] min-h-[40px] px-3.5 py-2 rounded-full bg-white border border-gray-200 text-[11px] font-bold flex items-center gap-1.5"
                        >
                          <Icon
                            name={copiedKey === 'invite-link' ? 'check_circle' : 'content_copy'}
                            size={15}
                          />
                          <span>{copiedKey === 'invite-link' ? 'کپی شد' : 'کپی لینک دعوت'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(busyMsg)}
                    onClick={() => void handleDisconnect()}
                    className="w-full py-2.5 rounded-full border border-rose-200 text-rose-700 text-[12px] font-bold"
                  >
                    خروج از خانواده در این دستگاه
                  </button>
                </div>
              ) : (
                <>
                  <form
                    onSubmit={(e) => void handleCreateHousehold(e)}
                    className="bg-white rounded-[24px] p-4 space-y-3 border border-gray-100"
                  >
                    <p className="text-[12px] text-on-surface-variant leading-relaxed">
                      اگر گوشی دوم شما اندرویدی است یا می‌خواهید با اعضای خانواده همگام شوید، یک خانواده بسازید یا کد QR دعوت اندروید را اسکن کنید.
                    </p>
                    <div>
                      <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                        نشانی سرور Sync Worker (HTTPS)
                      </label>
                      <input
                        type="url"
                        dir="ltr"
                        required
                        value={serverUrl}
                        onChange={(e) => setServerUrl(e.target.value)}
                        className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-mono font-bold text-on-surface"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                        نام دستگاه یا عضو
                      </label>
                      <input
                        type="text"
                        required
                        value={memberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        placeholder="مثلاً آیفون پویا"
                        className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-bold text-on-surface"
                      />
                    </div>
                    <button
                      type="submit"
                      data-testid="family-create-button"
                      disabled={Boolean(busyMsg)}
                      className="w-full py-3 rounded-full bg-primary text-on-primary text-[13px] font-extrabold disabled:opacity-45"
                    >
                      ایجاد گروه خانواده جدید
                    </button>
                  </form>

                  <form
                    onSubmit={(e) => void handleJoinManualLink(e)}
                    className="bg-white rounded-[24px] p-4 space-y-3 border border-gray-100"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-extrabold text-on-surface">
                        اتصال با کد QR یا لینک دعوت (#url=...)
                      </span>
                      <button
                        type="button"
                        data-testid="family-scan-qr-button"
                        onClick={handleToggleQrScan}
                        className="px-3 py-1.5 rounded-full bg-surface-container-low text-[11px] font-bold flex items-center gap-1"
                      >
                        <Icon name="photo_camera" size={14} />
                        <span>{isScanningQr ? 'توقف دوربین' : 'اسکن QR'}</span>
                      </button>
                    </div>

                    <div className={isScanningQr ? 'space-y-2' : 'hidden'}>
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className="w-full h-44 object-cover rounded-2xl bg-black"
                      />
                      <canvas ref={canvasRef} className="hidden" />
                    </div>

                    <input
                      type="text"
                      dir="ltr"
                      data-testid="family-pairing-input"
                      value={pairingText}
                      onChange={(e) => setPairingText(e.target.value)}
                      placeholder="https://.../#url=...&hid=...&pair=...&k=..."
                      className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-mono text-on-surface"
                    />
                    <button
                      type="submit"
                      data-testid="family-join-link-submit"
                      disabled={!pairingText.trim() || Boolean(busyMsg)}
                      className="w-full py-2.5 rounded-full bg-gray-900 text-white text-[12px] font-extrabold disabled:opacity-45"
                    >
                      بررسی و پیوستن با لینک
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* TAB 2: CLOUD VAULT */}
          {tab === 'VAULT' && (
            <form
              onSubmit={(e) => void handleVaultUpload(e)}
              className="bg-white rounded-[24px] p-4 space-y-3 border border-gray-100"
            >
              <p className="text-[12px] text-on-surface-variant leading-relaxed">
                بکاپ رمزنگاری‌شدهٔ `MTBK` با یک کد بازیابی ۱۲ کلمه‌ای روی سرور ذخیره می‌شود؛ سرور فقط هش `SHA-256` شناسه را می‌بیند و بدون رمز عبور قادر به خواندن داده‌ها نیست.
              </p>

              <div>
                <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                  نشانی سرور Vault (HTTPS)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  required
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-mono font-bold text-on-surface"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-on-surface-variant">
                    کد بازیابی ۱۲ کلمه‌ای
                  </label>
                  <button
                    type="button"
                    data-testid="vault-generate-code-button"
                    onClick={() => void handleGenerateVaultCode()}
                    className="text-[11px] font-extrabold text-primary underline"
                  >
                    تولید کد جدید
                  </button>
                </div>
                <textarea
                  rows={2}
                  dir="ltr"
                  data-testid="vault-recovery-input"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="acorn actor adapt ..."
                  className="w-full bg-surface-container-low rounded-2xl p-3 text-base font-mono text-on-surface"
                />
                {vaultConfirmWord && recoveryCode && (
                  <div className="mt-2 flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900">
                    <span>این ۱۲ کلمه را در جای امن یادداشت کنید.</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('vault-code', recoveryCode, 'کد ۱۲ کلمه‌ای')}
                      className="min-w-[40px] min-h-[40px] px-2.5 py-1 rounded-lg bg-white border border-amber-300 font-bold flex items-center gap-1 shrink-0"
                    >
                      <Icon
                        name={copiedKey === 'vault-code' ? 'check_circle' : 'content_copy'}
                        size={14}
                      />
                      <span>{copiedKey === 'vault-code' ? 'کپی شد' : 'کپی'}</span>
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-on-surface-variant mb-1">
                  رمز عبور فایل پشتیبان (حداقل {toFaDigits(MIN_PASSPHRASE_LENGTH)} کاراکتر)
                </label>
                <input
                  type="password"
                  data-testid="vault-passphrase-input"
                  value={vaultPassphrase}
                  onChange={(e) => setVaultPassphrase(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-surface-container-low rounded-2xl px-4 py-2.5 text-base font-bold text-on-surface"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="submit"
                  data-testid="vault-upload-button"
                  disabled={Boolean(busyMsg)}
                  className="py-3 rounded-full bg-primary text-on-primary text-[12px] font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Icon name="upload" size={16} />
                  <span>ذخیره در Vault</span>
                </button>
                <button
                  type="button"
                  data-testid="vault-download-button"
                  disabled={Boolean(busyMsg)}
                  onClick={() => void handleVaultDownload()}
                  className="py-3 rounded-full bg-gray-900 text-white text-[12px] font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Icon name="download" size={16} />
                  <span>بازیابی از Vault</span>
                </button>
              </div>
              <button
                type="button"
                disabled={Boolean(busyMsg)}
                onClick={() => void handleVaultDelete()}
                className="w-full py-2 text-[11px] font-bold text-rose-700"
              >
                حذف بکاپ ابری این کد بازیابی
              </button>
            </form>
          )}

          {/* TAB 3: IOS SHORTCUTS SMS BRIDGE */}
          {tab === 'IOS_SMS' && (
            <div className="bg-white rounded-[24px] p-4 space-y-3 border border-gray-100">
              <p className="text-[12px] text-on-surface-variant leading-relaxed">
                در آیفون به دلیل محدودیت `Safari` امکان خواندن مستقیم صندوق پیامک وجود ندارد، اما با یک اتوماسیون ۳۰ ثانیه‌ای در برنامه `Shortcuts`، هر پیامک بانکی با یک لمس مستقیم داخل ژتون ثبت می‌شود.
              </p>

              <div className="p-3 rounded-2xl bg-surface-container-low space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-on-surface">
                    الگوی نشانی اتوماسیون (`URL`)
                  </span>
                  <button
                    type="button"
                    data-testid="ios-shortcut-copy-button"
                    onClick={() => void handleCopy('ios-url', shortcutTemplate, 'لینک اتوماسیون آیفون')}
                    className="min-w-[40px] min-h-[40px] px-3 py-1.5 rounded-full bg-white border border-gray-200 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Icon
                      name={copiedKey === 'ios-url' ? 'check_circle' : 'content_copy'}
                      size={14}
                    />
                    <span>{copiedKey === 'ios-url' ? 'کپی شد' : 'کپی لینک'}</span>
                  </button>
                </div>
                <code
                  dir="ltr"
                  data-testid="ios-shortcut-url-preview"
                  className="block w-full overflow-x-auto text-[11px] font-mono bg-white rounded-xl p-2.5 border border-gray-200 text-on-surface"
                >
                  {shortcutTemplate}
                </code>
              </div>

              <ol className="space-y-2 text-[11px] text-on-surface-variant leading-relaxed list-decimal pr-4">
                <li>اپ `Shortcuts` را باز کنید، در تب `Automation` گزینه `+` و سپس `Message` را بزنید.</li>
                <li>در بخش `Message Contains` عبارت «تومان» یا «ریال» یا «مانده» را وارد کرده و روی `Run Immediately` بگذارید.</li>
                <li>اکشن `URL Encode` را با ورودی `Shortcut Input` اضافه کنید.</li>
                <li>اکشن `Open URLs` را اضافه کرده، لینک بالا را بچسبانید و خروجی `URL Encoded Text` را بلافاصله بعد از `?sms=` قرار دهید.</li>
              </ol>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  data-testid="ios-shortcut-clipboard-button"
                  onClick={() => void handleClipboardTest()}
                  className="py-3 rounded-full bg-primary text-on-primary text-[12px] font-extrabold"
                >
                  خواندن از کلیپ‌بورد
                </button>
                <button
                  type="button"
                  data-testid="ios-shortcut-test-button"
                  onClick={() => {
                    onClose();
                    onOpenSmsText('برداشت از حساب بلو مبلغ 1,250,000 ریال - کافه لمیز - مانده: 84,500,000 ریال');
                  }}
                  className="py-3 rounded-full bg-surface-container-low text-on-surface text-[12px] font-bold"
                >
                  تست پیامک نمونه
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      )}
    </dialog>
  );
};
