# Mídia da demonstração

Coloque aqui **um vídeo real de interesse nacional com as suas legendas reais** (o enunciado exige conteúdo
real, nunca simulado):

| Arquivo | O quê |
|---|---|
| `video.mp4` | o vídeo (H.264/AAC em MP4 toca em qualquer navegador) |
| `legendas.vtt` | as legendas em WebVTT, em português |

- **Legendas em `.srt`?** Converta com `npm run srt-to-vtt -w api -- caminho/para/legendas.srt`, que grava
  `legendas.vtt` aqui.
- **Depois de trocar as legendas, reinicie a API** (`npm run dev`): ela lê `legendas.vtt` ao iniciar, para
  saber quais legendas entregar ao aplicativo complementar.
- **Cite a origem do vídeo e das legendas no README** do repositório, e confira que o uso em uma
  apresentação acadêmica é permitido.

Os arquivos de mídia não são versionados (veja `.gitignore`).
