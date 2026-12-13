/** Converts an SRT subtitle file into the demo's legendas.vtt (in MEDIA_DIR). */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseVtt, srtToVtt } from '@checagem/shared';
import { config } from '../config.js';

const input = process.argv[2];
if (!input) {
  console.error('Uso: npm run srt-to-vtt -w api -- caminho/para/legendas.srt');
  process.exit(2);
}
const vtt = srtToVtt(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), input), 'utf8'));
const cues = parseVtt(vtt);
const output = join(config.mediaDir, 'legendas.vtt');
writeFileSync(output, vtt);
console.log(`${cues.length} legendas gravadas em ${output}`);
