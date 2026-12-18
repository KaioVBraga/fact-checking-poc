import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: 'Checagem ao Vivo — prova de conceito',
  description: 'Checagem de fatos em tempo real na segunda tela da TV 3.0 (DCC101, Seminário 3)',
};

export const viewport: Viewport = { themeColor: '#0f0f0f', colorScheme: 'dark' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
