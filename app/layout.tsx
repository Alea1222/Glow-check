import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ProfileProvider } from '@/components/ProfileProvider';
import { TabBar } from '@/components/TabBar';
import { ChatWidget } from '@/components/ChatWidget';
import { hasSupabase } from '@/lib/supabase/config';

export const metadata: Metadata = {
  title: 'Glow Check — every beauty review in one place',
  description: 'Compare beauty products by price, real reviews and expert opinion. No ads, no paid rankings.',
  // Demo: the site uses brands' product photos, so ask search engines not to list it.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <ProfileProvider>
          {!hasSupabase && (
            <div className="bg-soft px-4 py-1.5 text-center text-xs font-semibold text-muted">
              Demo mode · sample data · profile saved in this browser only
            </div>
          )}
          <TabBar />
          <main className="mx-auto w-full max-w-5xl pb-24 pt-14 md:pb-10 md:pt-28">{children}</main>
          <ChatWidget />
        </ProfileProvider>
      </body>
    </html>
  );
}
