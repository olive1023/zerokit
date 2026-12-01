import { useEffect, useState } from 'react';
import { Button } from './kit';

/** Registers the service worker (self-hosted build only) and shows a reload prompt on updates. */
export function UpdateToast() {
  const [update, setUpdate] = useState<null | (() => void)>(null);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator) || import.meta.env.MODE === 'single') return;
    import('virtual:pwa-register').then(({ registerSW }) => {
      const updateSW = registerSW({ onNeedRefresh: () => setUpdate(() => () => updateSW(true)) });
    }).catch(() => { /* not available */ });
  }, []);
  if (!update) return null;
  return (
    <div className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-50 bg-ink-800 border border-amber-500 rounded-lg p-3 flex items-center gap-3 shadow-2xl">
      <span className="text-sm">Update available.</span>
      <Button small variant="primary" onClick={update}>Reload</Button>
    </div>
  );
}
