import Link from 'next/link';
import { Gavel, ScanSearch, Smartphone, Tv } from 'lucide-react';

const SCREENS = [
  { href: '/tv', icon: Tv, title: 'TV', text: 'Reproduz o vídeo com as legendas reais, como o receptor TV 3.0.' },
  { href: '/app', icon: Smartphone, title: 'Aplicativo complementar', text: 'Legendas ao vivo; liste as afirmações e verifique a que quiser.' },
  { href: '/admin', icon: Gavel, title: 'Painel do checador', text: 'Revise, edite, confirme, rejeite ou exclua as checagens da IA.' },
] as const;

export default function Home() {
  return (
    <main className="landing">
      <header className="landing__hero">
        <span className="brand">
          <span className="brand__mark">
            <ScanSearch size={18} aria-hidden />
          </span>
          Checagem ao Vivo
        </span>
        <h1>Checagem de fatos na segunda tela da TV 3.0</h1>
        <p className="text-2">Prova de conceito — DCC101, Seminário 3.</p>
      </header>
      <nav className="shelf" aria-label="Telas da demonstração">
        {SCREENS.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="shelf-card">
            <span className="shelf-card__icon">
              <Icon size={24} aria-hidden />
            </span>
            <h2>{title}</h2>
            <p>{text}</p>
          </Link>
        ))}
      </nav>
      <p className="row small text-3" style={{ marginTop: 'var(--s-8)' }}>
        <span className="chip">Simulado</span>
        receptor de TV, transmissão, pareamento e permissão da emissora. Vídeo, legendas e IA são reais.
      </p>
    </main>
  );
}
