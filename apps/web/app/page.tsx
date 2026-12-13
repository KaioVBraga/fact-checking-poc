import Link from 'next/link';

export default function Home() {
  return (
    <main className="page narrow stack">
      <h1>Checagem ao Vivo</h1>
      <p className="muted">
        Prova de conceito de checagem de fatos em tempo real na segunda tela da TV 3.0 (DCC101 — Seminário 3).
      </p>
      <nav className="panel stack" aria-label="Telas da demonstração">
        <Link href="/tv">📺 TV — reproduz o vídeo com as legendas</Link>
        <Link href="/app">📱 Aplicativo complementar — legendas sincronizadas e “Verificar”</Link>
        <Link href="/admin">🧑‍⚖️ Painel do checador — revisar, editar, confirmar ou excluir</Link>
      </nav>
      <p className="mock">
        Partes simuladas: o receptor de TV, a transmissão, o pareamento e a permissão da emissora. O conteúdo (vídeo e
        legendas) e a análise por IA são reais.
      </p>
    </main>
  );
}
