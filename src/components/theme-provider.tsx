'use client';
import { ThemeProvider as NextThemeProvider, useTheme } from 'next-themes';
import { Toaster } from 'sonner';
import { isDesktop } from '@/lib/desktop/native';
function Notifications() {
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
