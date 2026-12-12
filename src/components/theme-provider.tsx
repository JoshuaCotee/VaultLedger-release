'use client';
import { ThemeProvider as NextThemeProvider, useTheme } from 'next-themes';
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { isDesktop } from '@/lib/desktop/native';
const PICKER_TYPES = new Set(['date', 'month', 'week', 'time', 'datetime-local']);
/** Clicking anywhere on a date field opens its calendar, not just the little icon. */
function useOpenPickersOnClick() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const input = event.target;
      if (
        !(input instanceof HTMLInputElement) ||
        !PICKER_TYPES.has(input.type) ||
        input.disabled ||
        input.readOnly
      )
        return;
      try {
        input.showPicker?.();
      } catch {
        // Already open, or the browser refuses: the field still works by typing.
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
}
function Notifications() {
  useOpenPickersOnClick();
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      position="bottom-right"
      richColors
      closeButton
    />
  );
}
export function ThemeProvider({ children, nonce }: { children: React.ReactNode; nonce: string }) {
  return (
    <NextThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      nonce={nonce}
      scriptProps={isDesktop() ? { type: 'application/json' } : undefined}
    >
      {children}
      <Notifications />
    </NextThemeProvider>
  );
}
