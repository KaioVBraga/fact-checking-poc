# Checagem ao Vivo — prova de conceito

Checagem de fatos em tempo real na **segunda tela da TV 3.0** (ABNT NBR 25608). O telespectador assiste a
uma transmissão; o aplicativo complementar acompanha as legendas e, com **“Listar afirmações”**, mostra o que
foi dito de checável no último minuto. O telespectador toca na afirmação que quer checar e recebe um veredito
com fontes. Uma IA faz a primeira análise, e um checador humano confirma, corrige ou exclui.

Trabalho da disciplina **DCC101 — Seminário em Computação V (UFJF)**, Seminário 3: prova de conceito do
projeto apresentado no Seminário 2, sobre a arquitetura **híbrida** definida no Seminário 1.

## Arquitetura

```
┌───────────── apps/web (Next.js) ─────────────┐        ┌──────────────── apps/api (NestJS) ────────────────┐
│                                               │        │                                                    │
│  /tv     vídeo + legendas reais  ──posição──► │ ─ws──► │  tv3: mock da TV 3.0 WebServices (Anexo C)          │
│                                               │        │    GET    /tv3/current-service                      │
│  /app    aplicativo complementar ◄──legendas─ │ ◄─ws── │    GET    /tv3/current-service/stream/captions      │
│          (TV app ou celular)                  │        │           → {handle, url: ws://…/tv3/stream/<h>}    │
│          "Listar" ─── segmentos de 30 s ────► │ ─http─►│    DELETE /tv3/current-service/stream/<handle>      │
│          toque numa afirmação → verificar ──► │ ─http─►│                                                    │
│                                               │        │  provedor de checagem (cache por hash de legenda)   │
│  /admin  painel do checador (humano)          │ ─http─►│    GET  /v1/claims?cues=…   POST /v1/cues           │
│          editar · confirmar · rejeitar ·      │        │    GET  /v1/claims/:id  POST /v1/claims/:id/verify  │
│          excluir                              │        │    GET/PATCH/DELETE /v1/admin/verifications[/:id]   │
│                                               │        │    WS   /v1/live (mudanças ao vivo)                 │
└───────────────────────────────────────────────┘        │                                                    │
                                                         │  IA: Claude Sonnet 5.5 (extração + verificação      │
                                                         │      com busca na web e fontes citadas)              │
                                                         │  armazenamento: memória + arquivo JSON               │
                                                         └────────────────────────────────────────────────────┘
```

### O fluxo

1. **O vídeo toca no `/tv`**, com as legendas reais. A página envia a posição de reprodução à API, que faz
   o papel do receptor: a cada nova legenda, ela a entrega em **IMSC1** a todos os aplicativos pareados.
2. **O aplicativo `/app` conecta-se à TV pelas rotas da TV 3.0:**
   - `current-service` identifica o canal (`serviceContextId`);
   - `stream/captions` devolve um `handle` e o endereço do WebSocket das legendas;
   - ao sair, o aplicativo libera o `handle`.
3. **Ao tocar em “Listar afirmações”**, o aplicativo agrupa as legendas recebidas em **segmentos de 30 s**
   do relógio do vídeo e envia o segmento atual e o anterior (o último minuto).
   - **Todos veem os mesmos segmentos.** Quem assiste à mesma transmissão monta segmentos iguais, então o
     cache é compartilhado.
   - Cada legenda vai com seu hash: `SHA-256(serviceContextId + "\n" + texto normalizado)`.
   - Primeiro o aplicativo **consulta o cache** (`GET /v1/claims`).
   - Se o segmento nunca foi listado, **envia as legendas** (`POST /v1/cues`). A API confere cada hash
     contra o texto, o que impede o envenenamento do cache.
4. **A IA extrai as afirmações uma única vez por segmento**, mesmo com muitos pedidos simultâneos
   (*single-flight*).
   - São até 8 afirmações, cada uma com o trecho literal da fala. Inclui a premissa de perguntas retóricas.
   - Elas ficam na tela como **“não verificadas”**, e cada uma é clicável.
5. **Ao tocar numa afirmação**, o aplicativo pede a checagem (`POST /v1/claims/:id/verify`). A IA verifica
   **só aquela**:
   1. pesquisa na web, só em agências de checagem e fontes oficiais;
   2. dá o veredito: `verdadeiro`, `falso`, `impreciso` ou `sem_evidencia`.
   - **Cada afirmação é verificada uma vez para todos.** Quem toca depois recebe o resultado do cache.
6. **O veredito nasce “provisório”.** No `/admin`, um checador o edita, confirma, rejeita ou exclui. Cada
   mudança chega aos aplicativos na hora, pelo `/v1/live`.

## O que é real e o que é simulado (limitações)

| Parte | Situação |
|---|---|
| Receptor TV 3.0, pareamento, `accessToken`, `bind-token` da emissora | **Simulado.** Valores fixos; a permissão da emissora é explicada, não verificada |
| Transmissão de radiodifusão | **Simulada** por uma página que toca um arquivo de vídeo |
| Vídeo e legendas | **Reais** (veja “Mídia”) |
| Extração e verificação das afirmações | **Reais**: chamadas ao Claude Sonnet 5.5 |
| Evidências e fontes | **Reais**: busca na web restrita às fontes permitidas; as URLs vêm das citações da API, nunca digitadas pelo modelo |
| Cache por hash de legenda, *single-flight*, provisório → confirmado, revisão humana | **Código real** |

**Outras limitações:**

- **Painel do checador:** não tem login.
- **API:** roda em um único processo; os dados ficam em memória e são salvos em `apps/api/data/store.json`.
- **Cache:** só existe a correspondência exata de legendas. A frase dita com outras palavras não reaproveita
  o veredito; a correspondência semântica fica para trabalho futuro.
- **Volume:** no máximo 8 afirmações por segmento de 30 s, e 3 buscas por afirmação verificada.
- **Sem IA:** se a IA estiver indisponível (sem credencial, sem rede), a checagem aparece como **erro**,
  nunca com um veredito inventado.

## Como rodar

Requisitos: **Node.js 20.9+** e npm.

```bash
npm install
```

**Credencial do Claude:** o projeto nunca guarda chaves. Faça login uma vez com o CLI da Anthropic:

```bash
ant auth login        # ou: export ANTHROPIC_API_KEY=...   (no seu terminal; nunca em arquivo versionado)
npm run smoke:ai      # opcional: uma extração e uma verificação reais, com tempos (custa centavos)
```

**Mídia:** coloque o vídeo e as legendas em `apps/web/public/media/` (veja o `LEIA-ME.md` da pasta). Depois:

```bash
npm run dev
```

| Tela | Endereço |
|---|---|
| TV | http://localhost:3000/tv |
| Aplicativo complementar | http://localhost:3000/app |
| Painel do checador | http://localhost:3000/admin |

**Roteiro da demonstração:**

1. Abra o `/app` e toque em **Conectar à TV**.
2. Dê play no `/tv`.
3. No `/app`, toque em **Listar afirmações** e depois na afirmação que quer checar.
4. No `/admin`, edite, confirme ou exclua a checagem, e veja o `/app` mudar na hora.

**Pelo celular:** com o computador e o celular na mesma rede, abra `http://<IP do computador>:3000/app`. O
aplicativo encontra a API sozinho, na porta 3001 do mesmo endereço.

## Mídia

**O vídeo de interesse nacional, com as legendas originais, ainda está por definir.** Quando for escolhido,
registre aqui a origem do vídeo e das legendas, e a permissão de uso.

## Testes e verificações

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

**O que os testes cobrem:**

- as rotas da TV 3.0 e o envelope de erro (HTTP 404 com `{error, description}`, §C.3.2.1);
- a entrega de legendas por WebSocket;
- o cache, o *single-flight* e a rejeição de hash forjado;
- as falhas da IA registradas como erro;
- o painel do checador;
- o cliente do Claude, com respostas simuladas apenas nos testes;
- a lógica das telas.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `apps/api/src/tv3` | Mock da TV 3.0 WebServices (`current-service`, `stream/captions`, liberação do handle) |
| `apps/api/src/provider` | Provedor de checagem: cache por hash, *single-flight*, `/v1/claims`, `/v1/cues`, `/v1/claims/:id/verify` |
| `apps/api/src/admin` | Revisão humana |
| `apps/api/src/ai` | Cliente do Claude (modelo, esforço, fontes permitidas, prompts) |
| `apps/api/src/store` | Porta de armazenamento + implementação em arquivo JSON |
| `apps/web/app` | Páginas `/tv`, `/app`, `/admin` |
| `packages/shared` | Tipos do contrato, hash de legenda, leitura de WebVTT/SRT, IMSC1 |

## Referências

- **ABNT NBR 25608**, Anexo C (TV 3.0 WebServices):
  - §C.3.2 e Tabela C.1: os erros;
  - §C.6.3.1: o serviço atual;
  - §C.6.6.5 e §C.6.6.7: o acesso ao stream de legendas e sua liberação.
- **Seminários 1 e 2 desta disciplina:** a arquitetura híbrida e o pitch “Checagem ao Vivo”.
