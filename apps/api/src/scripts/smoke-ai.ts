/**
 * One real extraction and one real verification against Claude, with timings.
 * Opt-in (`npm run smoke:ai`): it spends a little money on the API and web search.
 */
import { AiRefusalError } from '../ai/ai-client.js';
import { AnthropicAiClient } from '../ai/anthropic-ai.client.js';
import { AI_MODEL } from '../ai/ai.config.js';

const SAMPLE = 'O Brasil tem vinte e seis estados e um Distrito Federal, e a capital do país é Brasília.';

async function timed<T>(label: string, run: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const value = await run();
  console.log(`${label}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  return value;
}

async function main(): Promise<void> {
  console.log(`Modelo: ${AI_MODEL}\nTrecho: ${SAMPLE}\n`);
  const ai = new AnthropicAiClient();
  const claims = await timed('Extração', () => ai.extractClaims(SAMPLE));
  console.log('Afirmações:', claims);
  if (claims.length === 0) {
    console.log('Nenhuma afirmação extraída; nada a verificar.');
    return;
  }
  const result = await timed('Verificação', () => ai.verifyClaim(claims[0].text, SAMPLE));
  console.log(`\nVeredito: ${result.verdict}\nExplicação: ${result.explanation}`);
  console.log('Fontes:');
  for (const s of result.sources) console.log(`  - ${s.title} <${s.url}>`);
  if (result.sources.length === 0) console.log('  (nenhuma)');
}

main().catch((error: unknown) => {
  if (error instanceof AiRefusalError) console.error(`Recusado pelo modelo (categoria: ${error.category ?? 'nenhuma'})`);
  else console.error(`FALHOU: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
  process.exit(1);
});
