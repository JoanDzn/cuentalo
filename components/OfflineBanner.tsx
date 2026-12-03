import React, { useEffect, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

const OfflineBanner: React.FC = () => {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [justRestored, setJustRestored] = useState(false);

  useEffect(() => {
    let restoreTimer: ReturnType<typeof setTimeout> | null = null;

    const handleOffline = () => {
      if (restoreTimer) clearTimeout(restoreTimer);
      setJustRestored(false);
      setIsOffline(true);
    };

    const handleOnline = () => {
      setIsOffline(false);
      setJustRestored(true);
      restoreTimer = setTimeout(() => setJustRestored(false), 3000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (restoreTimer) clearTimeout(restoreTimer);
    };
  }, []);

  if (!isOffline && !justRestored) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[200] px-3.5 py-2 rounded-full shadow-lg border backdrop-blur-md flex items-center gap-2 text-xs font-medium pointer-events-none transition-all max-w-[92vw]"
      style={{
        backgroundColor: isOffline ? 'rgba(24, 24, 27, 0.92)' : 'rgba(6, 78, 59, 0.92)',
        borderColor: isOffline ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.4)',
        color: '#FFFFFF',
      }}
    >
      {isOffline ? (
        <>
          <WifiOff size={14} className="text-amber-400 shrink-0" />
          <span className="truncate">Sin conexión a internet. Revisa tu red para sincronizar.</span>
        </>
      ) : (
        <>
          <Wifi size={14} className="text-emerald-400 shrink-0" />
          <span className="truncate">Conexión restablecida.</span>
        </>
      )}
    </div>
  );
};

export default OfflineBanner;
