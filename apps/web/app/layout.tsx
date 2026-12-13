import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Checagem ao Vivo — prova de conceito',
  description: 'Checagem de fatos em tempo real na segunda tela da TV 3.0 (DCC101, Seminário 3)',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
