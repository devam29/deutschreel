import type { Metadata, Viewport } from 'next';
import { Fredoka, Noto_Sans_Devanagari, Nunito } from 'next/font/google';
import './globals.css';
import './tokens.css';
import './legacy-dark.css';
import { AppShell } from '@/components/app/AppShell';

// next/font downloads the fonts at build time and serves them from this app,
// so there is no request to Google when Dev opens the page.
const fredoka = Fredoka({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-fredoka',
  display: 'swap',
});

const nunito = Nunito({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-nunito',
  display: 'swap',
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-devanagari',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'DeutschReel',
  description: 'Your personal German tutor: one clear mission a day, from A1 to B1.',
  applicationName: 'DeutschReel',
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
  // iPhone: open full screen from the Home Screen, content reaching under the status bar.
  appleWebApp: { capable: true, title: 'Deutsch', statusBarStyle: 'black-translucent' },
  other: { 'apple-mobile-web-app-capable': 'yes' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0D0F1E',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fredoka.variable} ${nunito.variable} ${devanagari.variable}`}
    >
      <body className="antialiased selection:bg-[#EDC85E]/30">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
