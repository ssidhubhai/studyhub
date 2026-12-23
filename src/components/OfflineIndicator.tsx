import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed z-[130] flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-md dark:border-amber-700/80 dark:bg-amber-950/95 dark:text-amber-200"
      style={{
        left: 'max(14px, env(safe-area-inset-left))',
        bottom: 'max(14px, env(safe-area-inset-bottom))',
      }}
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
    >
      <WifiOff size={13} aria-hidden="true" />
      <span>Offline — using cached decks &amp; tests</span>
    </div>
  );
};
