import type { Metadata } from 'next';
import AdminPanel from './admin-panel';

export const metadata: Metadata = { title: 'Painel do checador — Checagem ao Vivo' };

export default function AdminPage() {
  return <AdminPanel />;
}
