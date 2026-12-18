import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function checkIsIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function checkIsMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => checkIsStandalone());
  const [isMobile, setIsMobile] = useState<boolean>(() => checkIsMobileDevice());
  const [showInstructions, setShowInstructions] = useState(false);

  const isIos = checkIsIos();

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowInstructions(false);
    };

    const media = window.matchMedia('(display-mode: standalone)');
    const mobileMedia = window.matchMedia('(max-width: 900px), (pointer: coarse)');
    const onMediaChange = () => setIsStandalone(checkIsStandalone());
    const onMobileChange = () => setIsMobile(checkIsMobileDevice());

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    media.addEventListener('change', onMediaChange);
    mobileMedia.addEventListener('change', onMobileChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      media.removeEventListener('change', onMediaChange);
      mobileMedia.removeEventListener('change', onMobileChange);
    };
  }, []);

  const canInstall = !isStandalone && (Boolean(deferredPrompt) || isIos || isMobile);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowInstructions(true);
  }, [deferredPrompt]);

  return {
    canInstall,
    isIos,
    hasNativePrompt: Boolean(deferredPrompt),
    showInstructions,
    setShowInstructions,
    triggerInstall,
  };
}
