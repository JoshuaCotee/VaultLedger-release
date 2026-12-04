'use client';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { createLockTimer } from '@/lib/vault/lock-timer';
import { isDesktop } from '@/lib/desktop/native';
let audio: AudioContext | undefined;
export function enableLockAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {}
}
function warningSound(force = false) {
  if (!force && localStorage.getItem('vaultledger.lockSound') === 'off') return;
  try {
    if (!audio) return;
    void audio.resume();
    const gain = audio.createGain();
    gain.gain.value = 0.035;
    gain.connect(audio.destination);
    for (const delay of [0, 0.22]) {
      const tone = audio.createOscillator();
      tone.type = 'sine';
      tone.frequency.value = 660;
      tone.connect(gain);
      tone.start(audio.currentTime + delay);
      tone.stop(audio.currentTime + delay + 0.12);
    }
  } catch {}
}
export function previewLockSound() {
  enableLockAudio();
  warningSound(true);
}
export function useVaultLock(enabled: boolean, onLock: () => void) {
  const latest = useRef(onLock);
  const [settingsRevision, setSettingsRevision] = useState(0);
  useEffect(() => {
    const changed = () => setSettingsRevision((n) => n + 1);
    window.addEventListener('vaultledger:lock-settings', changed);
    return () => window.removeEventListener('vaultledger:lock-settings', changed);
  }, []);
  useEffect(() => {
    latest.current = onLock;
  }, [onLock]);
  useEffect(() => {
    if (!enabled) return;
    const idle = Number(localStorage.getItem('vaultledger.idle') || 10);
    const timer = createLockTimer({
      onLock: () => latest.current(),
      onWarning: () => {
        warningSound();
        toast('Vault locks in 15 seconds. Return to keep it open.', {
          id: 'vault-lock-warning',
          duration: 15000,
        });
      },
      idleMs: Math.max(1, Math.min(30, Number.isFinite(idle) ? idle : 10)) * 60_000,
    });
    const activity = () => {
      if (document.hasFocus() && !document.hidden) {
        toast.dismiss('vault-lock-warning');
        timer.activity();
      }
    };
    const hidden = () => {
      if (document.hidden) timer.background();
      else {
        toast.dismiss('vault-lock-warning');
        timer.foreground();
      }
    };
    const blur = () => timer.background();
    const focus = () => {
      toast.dismiss('vault-lock-warning');
      timer.foreground();
    };
    for (const e of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(e, activity);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    const settings = () => {
      timer.dispose();
      latest.current();
    };
    window.addEventListener('vaultledger-lock-settings', settings);
    timer.start();
    if (document.hidden || !document.hasFocus()) timer.background();
    let unlisten: (() => void) | undefined;
    let disposed = false;
    if (isDesktop())
      void import('@tauri-apps/api/window')
        .then(({ getCurrentWindow }) =>
          getCurrentWindow().onFocusChanged(({ payload }) => (payload ? focus() : blur())),
        )
        .then((fn) => {
          if (disposed) fn();
          else unlisten = fn;
        });
    return () => {
      disposed = true;
      timer.dispose();
      unlisten?.();
      for (const e of ['pointerdown', 'keydown', 'touchstart'])
        window.removeEventListener(e, activity);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
      window.removeEventListener('vaultledger-lock-settings', settings);
      toast.dismiss('vault-lock-warning');
    };
  }, [enabled, settingsRevision]);
}
