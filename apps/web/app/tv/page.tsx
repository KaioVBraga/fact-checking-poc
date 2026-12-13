import type { Metadata } from 'next';
import TvPlayer from './tv-player';

export const metadata: Metadata = { title: 'TV — Checagem ao Vivo' };

export default function TvPage() {
  return <TvPlayer />;
}
