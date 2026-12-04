import localFont from 'next/font/local';

export const plexArabic = localFont({
  src: [
    { path: './IBM-Plex-Sans-Arabic-400.woff2', weight: '400', style: 'normal' },
    { path: './IBM-Plex-Sans-Arabic-500.woff2', weight: '500', style: 'normal' },
    { path: './IBM-Plex-Sans-Arabic-600.woff2', weight: '600', style: 'normal' },
    { path: './IBM-Plex-Sans-Arabic-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--ocoda-font-arabic',
  adjustFontFallback: false,
  preload: false,
});
