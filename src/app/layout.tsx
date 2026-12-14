import type { Metadata, Viewport } from 'next';
import './ui.css';

export const metadata: Metadata = {
  title: 'Controle Financeiro',
  description: 'Controle financeiro pessoal — cartões, contas fixas, entradas e gastos.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icone-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icone-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icone.ico', sizes: 'any' }
    ],
    apple: [{ url: '/icone-180.png', sizes: '180x180', type: 'image/png' }],
    shortcut: '/icone.ico'
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b2a50'
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
