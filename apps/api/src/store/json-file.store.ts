import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { OnApplicationShutdown } from '@nestjs/common';
import type { Claim, Verification, VerificationStatus } from '@checagem/shared';
import { Store, type WindowRecord } from './store.js';

interface FileShape {
  version: 1;
  windows: Record<string, WindowRecord>;
  claims: Record<string, Claim>;
  verifications: Record<string, Verification>;
}

/**
 * In-memory store saved to one JSON file (debounced). Enough for a single-process
 * demo; it is listed among the PoC's limitations.
 */
export class JsonFileStore extends Store implements OnApplicationShutdown {
  private data: FileShape = { version: 1, windows: {}, claims: {}, verifications: {} };
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly file: string) {
    super();
    if (existsSync(file)) this.data = JSON.parse(readFileSync(file, 'utf8')) as FileShape;
    for (const w of Object.values(this.data.windows)) w.segmentStart ??= 0;
    for (const c of Object.values(this.data.claims)) {
      c.quote ??= '';
      c.segmentStart ??= 0;
    }
  }

  getWindow(windowKey: string): WindowRecord | undefined {
    return this.data.windows[windowKey];
  }

  listWindows(): WindowRecord[] {
    return Object.values(this.data.windows);
  }

  windowsCovering(cueHash: string): WindowRecord[] {
    return this.listWindows().filter((w) => w.cueHashes.includes(cueHash));
  }

  saveWindow(window: WindowRecord): void {
    this.data.windows[window.windowKey] = window;
    this.changed();
  }

  getClaim(id: string): Claim | undefined {
    return this.data.claims[id];
  }

  saveClaim(claim: Claim): void {
    this.data.claims[claim.id] = claim;
    this.changed();
  }

  getVerification(id: string): Verification | undefined {
    return this.data.verifications[id];
  }

  verificationOf(claimId: string): Verification | undefined {
    return Object.values(this.data.verifications).find((v) => v.claimId === claimId);
  }

  saveVerification(verification: Verification): void {
    this.data.verifications[verification.id] = verification;
    this.changed();
  }

  deleteVerification(id: string): Claim | undefined {
    const verification = this.data.verifications[id];
    if (!verification) return undefined;
    const claim = this.data.claims[verification.claimId];
    delete this.data.verifications[id];
    delete this.data.claims[verification.claimId];
    for (const window of Object.values(this.data.windows)) {
      window.claimIds = window.claimIds.filter((c) => c !== verification.claimId);
    }
    this.changed();
    return claim;
  }

  listVerifications(status?: VerificationStatus): Verification[] {
    return Object.values(this.data.verifications)
      .filter((v) => !status || v.status === status)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    renameSync(tmp, this.file);
  }

  onApplicationShutdown(): void {
    if (this.timer) this.flush();
  }

  private changed(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 200);
    this.timer.unref();
  }
}
