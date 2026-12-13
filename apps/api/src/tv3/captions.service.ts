import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { cueAt, parseVtt, type Cue } from '@checagem/shared';
import { config } from '../config.js';

type CueListener = (cue: Cue) => void;

/**
 * Holds the demo video's real subtitles and turns the TV's playback position into
 * caption events: each time the position enters a new cue, listeners get it once.
 * This stands in for the receiver demultiplexing captions from the broadcast.
 */
@Injectable()
export class CaptionsService implements OnModuleInit {
  private readonly logger = new Logger(CaptionsService.name);
  private cues: Cue[] | null = null;
  private readonly listeners = new Set<CueListener>();
  private current: string | null = null;

  onModuleInit(): void {
    const file = join(config.mediaDir, 'legendas.vtt');
    if (!existsSync(file)) {
      this.logger.warn(`Sem legendas carregadas: ${file} não existe (veja public/media/LEIA-ME.md)`);
      return;
    }
    this.load(readFileSync(file, 'utf8'));
    this.logger.log(`${this.cues?.length ?? 0} legendas carregadas de ${file}`);
  }

  /** Loads subtitles from WebVTT text, replacing any loaded before. */
  load(vtt: string): void {
    this.cues = parseVtt(vtt).sort((a, b) => a.begin - b.begin);
    this.current = null;
  }

  unload(): void {
    this.cues = null;
    this.current = null;
  }

  get loaded(): boolean {
    return this.cues !== null;
  }

  get lastCueId(): string | null {
    return this.current;
  }

  onCue(listener: CueListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Called with the TV's playback time in seconds. */
  reportPosition(t: number): void {
    if (!this.cues || !Number.isFinite(t) || t < 0) return;
    const cue = cueAt(this.cues, t);
    if (!cue) {
      this.current = null;
      return;
    }
    if (cue.id === this.current) return;
    this.current = cue.id;
    for (const listener of this.listeners) listener(cue);
  }
}
