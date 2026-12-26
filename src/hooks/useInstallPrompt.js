// "Install the app", for browsers that offer it.
//
// Chrome and Edge fire `beforeinstallprompt` when the site can be installed
// and has not been. The event is kept so the site menu can show its own
// Install item and open the browser's prompt from a tap. Safari and Firefox
// never fire it, so there the item never shows (the About page carries the
// iPhone hint).
//
// Returns [canInstall, install]. install() opens the browser's prompt; the
// event works once, so the item hides again until the browser offers another.
import { useCallback, useEffect, useRef, useState } from 'react';

export function useInstallPrompt(target = typeof window === 'undefined' ? null : window) {
  const promptRef = useRef(null);
  const [canInstall, setCanInstall] = useState(false);

  useEffect(() => {
    if (!target?.addEventListener) return undefined;
    const onOffer = (e) => {
      // Keep the browser's own banner back: the menu item is the way in.
      e.preventDefault?.();
      promptRef.current = e;
      setCanInstall(true);
    };
    const onInstalled = () => {
      promptRef.current = null;
      setCanInstall(false);
    };
    target.addEventListener('beforeinstallprompt', onOffer);
    target.addEventListener('appinstalled', onInstalled);
    return () => {
      target.removeEventListener('beforeinstallprompt', onOffer);
      target.removeEventListener('appinstalled', onInstalled);
    };
  }, [target]);

  const install = useCallback(async () => {
    const offer = promptRef.current;
    if (!offer) return;
    promptRef.current = null;
    setCanInstall(false);
    try { await offer.prompt(); } catch { /* the browser refused: nothing to show */ }
  }, []);

  return [canInstall, install];
}
