import React, { useEffect, useRef, useState } from 'react';
import {
  LOCK_NOW_EVENT,
  readLockConfig,
  shouldRelock,
} from '../security/appLock';
import { LockScreen } from './LockScreen';

interface AppLockGateProps {
  children: React.ReactNode;
}

export const AppLockGate: React.FC<AppLockGateProps> = ({ children }) => {
  const [locked, setLocked] = useState<boolean>(() => readLockConfig().enabled);
  const [curtain, setCurtain] = useState<boolean>(false);
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        if (readLockConfig().curtainEnabled) {
          setCurtain(true);
        }
      } else {
        setCurtain(false);
        const cfg = readLockConfig();
        if (cfg.enabled && shouldRelock(hiddenAtRef.current, Date.now(), cfg.relockAfterMs)) {
          setLocked(true);
        }
        hiddenAtRef.current = null;
      }
    };

    const handlePageHide = () => {
      if (readLockConfig().curtainEnabled) {
        setCurtain(true);
      }
    };

    const handleLockNow = () => {
      if (readLockConfig().enabled) {
        setLocked(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener(LOCK_NOW_EVENT, handleLockNow);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener(LOCK_NOW_EVENT, handleLockNow);
    };
  }, []);

  if (locked) {
    return <LockScreen onUnlocked={() => setLocked(false)} />;
  }

  return (
    <>
      {children}
      {curtain && (
        <div
          data-testid="privacy-curtain"
          aria-hidden="true"
          className="fixed inset-0 z-[200] bg-[#070a0f] flex items-center justify-center text-white text-2xl font-black"
        >
          ژتون
        </div>
      )}
    </>
  );
};
