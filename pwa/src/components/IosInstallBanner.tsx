import React, { useState } from 'react';
import { Icon } from './Icon';
import { isIosSafari, isStandalonePwa } from '../storage/persistenceGuard';

const DISMISS_KEY = 'zheton_ios_install_dismissed_v1';

interface IosInstallBannerProps {
  forceVisible?: boolean;
}

function readDismissedFlag(): boolean {
  try {
    if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
      return false;
    }
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export const IosInstallBanner: React.FC<IosInstallBannerProps> = ({ forceVisible = false }) => {
  const [dismissed, setDismissed] = useState<boolean>(() => !forceVisible && readDismissedFlag());

  const shouldShow = forceVisible || (!dismissed && isIosSafari() && !isStandalonePwa());
  if (!shouldShow || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
        localStorage.setItem(DISMISS_KEY, '1');
      }
    } catch {
      // Ignore quota errors
    }
  };

  return (
    <div
      data-testid="ios-install-banner"
      role="region"
      aria-label="راهنمای نصب در آیفون"
      className="mb-3 flex items-center justify-between gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/90 px-3.5 py-2.5 text-[12px] font-bold text-blue-950"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="shrink-0 mt-0.5 text-blue-600">
          <Icon name="verified_user" size={18} />
        </span>
        <span className="leading-relaxed">
          برای جلوگیری از پاک‌شدن داده‌ها پس از ۷ روز در Safari، دکمه Share و سپس Add to Home Screen را بزنید.
        </span>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="بستن راهنمای نصب"
        className="shrink-0 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-blue-700 hover:bg-blue-100/80 transition-colors"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
};
