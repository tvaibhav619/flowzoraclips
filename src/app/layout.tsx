import type { Metadata, Viewport } from 'next';
import GlobalAmbientBackground from '@/components/GlobalAmbientBackground';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#f4f4f3',
};

const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap';

export const metadata: Metadata = {
  metadataBase: new URL('https://flowzoraclips.com'),
  title: 'FLOWZORA Clips — AI Highlight Clipping for Hindi, Hinglish & English Creators',
  description:
    'Turn long podcasts and talk shows into ranked, ready-to-post 9:16 vertical clips. Genuine Hindi/Hinglish transcription accuracy with multi-dimensional transparent scoring.',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico' },
    ],
    apple: '/favicon.svg',
  },
  openGraph: {
    title: 'FLOWZORA Clips — AI Highlight Clipping for Hindi & Hinglish Creators',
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
    title: 'FLOWZORA Clips — AI Highlight Clipping for Hindi & Hinglish Creators',
    description:
      'Turn long podcasts into ranked, ready-to-post 9:16 vertical clips. Transparent 4-dimension scoring and scene-aware reframing.',
    images: ['/og-image.png'],
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('flowzora_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content','#0b0b10');}}catch(e){}})();`;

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
      <body className="bg-[#f4f4f3] text-[#141416] dark:bg-[#0b0b10] dark:text-[#f4f4f5] font-sans antialiased selection:bg-[#4822a5]/15 selection:text-[#141416] dark:selection:bg-[#a78bfa]/30 dark:selection:text-white relative min-h-screen transition-colors duration-200">
        <GlobalAmbientBackground />
        <div className="relative z-10 flex min-h-screen flex-col">{children}</div>
      </body>
    </html>
  );
}
