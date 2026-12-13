import { resolve } from 'node:path';

/** Runtime settings, read from the environment with local-demo defaults. */
export const config = {
  get port(): number {
    return Number(process.env.API_PORT ?? 3001);
  },
  /** Folder holding the demo video's subtitles (`legendas.vtt`). */
  get mediaDir(): string {
    return resolve(process.cwd(), process.env.MEDIA_DIR ?? '../web/public/media');
  },
  /** JSON file the store is saved to. */
  get dataFile(): string {
    return resolve(process.cwd(), process.env.DATA_FILE ?? 'data/store.json');
  },
};
