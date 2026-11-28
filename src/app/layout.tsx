import type { Metadata, Viewport } from 'next';
import './globals.css';
import './themes.css';

export const metadata: Metadata = {
  title: 'DeutschReel — Rebuild German from Zero for Hindi Speakers',
  description:
    'Full-stack persistent German learning platform powered by Next.js, Postgres, SM-2 spaced repetition, PDF syllabus ingestion, Hindi memory bridges, and Gemini AI tutors.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased selection:bg-[#2563EB]/20">
        {children}
      </body>
    </html>
  );
}
