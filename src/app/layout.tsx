import type { Metadata, Viewport } from 'next';
import './ui.css';

export const metadata: Metadata = {
  title: 'Controle Financeiro',
  description: 'Controle financeiro pessoal — cartões, contas fixas, entradas e gastos.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icone.svg' }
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
