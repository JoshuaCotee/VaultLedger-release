import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/theme-provider';
import { headers } from 'next/headers';
import '@fontsource-variable/geist';
import '@fontsource/instrument-serif/latin-400.css';
import './globals.css';
export const metadata: Metadata = {
  title: { default: 'VaultLedger', template: '%s · VaultLedger' },
  description: 'Your Money. Your Records. Your Control.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    nosnippet: true,
    noimageindex: true,
    noarchive: true,
  },
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get('x-nonce') || '';
  return (
    <html lang="en-US" suppressHydrationWarning>
      <body>
        <ThemeProvider nonce={nonce}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
