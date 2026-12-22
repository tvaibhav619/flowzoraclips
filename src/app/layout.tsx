import type { Metadata, Viewport } from 'next';
import GlobalAmbientBackground from '@/components/GlobalAmbientBackground';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#f8f8fa',
};

const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap';

export const metadata: Metadata = {
  metadataBase: new URL('https://flowzoraclips.com'),
  title: 'FLOWZORA Clips — Ranked Vertical Clips for Hindi, Hinglish & English Creators',
  description:
    'Turn long podcasts and talk shows into ranked, ready-to-post 9:16 vertical clips. Genuine Hindi/Hinglish transcription accuracy with transparent 4-dimension scoring.',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico' },
    ],
    apple: '/favicon.svg',
  },
  openGraph: {
    title: 'FLOWZORA Clips — Ranked Vertical Clips for Hindi & Hinglish Creators',
    description:
      'Turn long podcasts into ranked, ready-to-post 9:16 vertical clips. Transparent 4-dimension scoring, scene-aware reframing, and dual-script captions.',
    url: 'https://flowzoraclips.com',
    siteName: 'FLOWZORA Clips',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FLOWZORA Clips — Ranked Vertical Clips for Hindi & Hinglish Creators',
    description:
      'Turn long podcasts into ranked, ready-to-post 9:16 vertical clips. Transparent 4-dimension scoring and scene-aware reframing.',
    images: ['/og-image.png'],
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('flowzora_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#0a0b10');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-[var(--fz-canvas)] text-[var(--fz-ink)] font-sans antialiased relative min-h-screen transition-colors duration-200">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-[var(--fz-accent)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[var(--fz-accent-ink)] focus:shadow-lg"
        >
          Skip to main content
        </a>
        <GlobalAmbientBackground />
        <div className="relative z-10 flex min-h-screen flex-col">{children}</div>
      </body>
    </html>
  );
}
