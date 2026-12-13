import type { Metadata } from 'next';
import Companion from './companion';

export const metadata: Metadata = { title: 'Aplicativo complementar — Checagem ao Vivo' };

export default function CompanionPage() {
  return <Companion />;
}
