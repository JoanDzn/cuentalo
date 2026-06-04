import { useState, useEffect } from 'react';

export type AppMode = 'app' | 'software';

export function useAppMode() {
  const [appMode, setAppMode] = useState<AppMode>(() => {
    return (localStorage.getItem('cuentalo_app_mode') as AppMode) || 'app';
  });

  const setMode = (mode: AppMode) => {
    setAppMode(mode);
    localStorage.setItem('cuentalo_app_mode', mode);
  };

  const toggleMode = () => {
    setMode(appMode === 'app' ? 'software' : 'app');
  };

  return { appMode, setAppMode: setMode, toggleMode };
}
