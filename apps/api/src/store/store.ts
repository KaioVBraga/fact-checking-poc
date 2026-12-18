import type { Claim, Verification, VerificationStatus, WindowStatus } from '@checagem/shared';

/** A caption window sent for checking: the cache entry of the hybrid architecture. */
export interface WindowRecord {
  /** Sorted, de-duplicated cue hashes joined with commas. */
  windowKey: string;
  serviceContextId: string;
  cueHashes: string[];
  text: string;
  /** Start (seconds) of the 30 s segment of the window's earliest cue (0 for older data). */
  segmentStart: number;
  status: WindowStatus;
  error: string | null;
  claimIds: string[];
  updatedAt: string;
}

/** Persistence port. The PoC binds `JsonFileStore`; a database would implement the same. */
export abstract class Store {
  abstract getWindow(windowKey: string): WindowRecord | undefined;
  abstract listWindows(): WindowRecord[];
  abstract windowsCovering(cueHash: string): WindowRecord[];
  abstract saveWindow(window: WindowRecord): void;

  abstract getClaim(id: string): Claim | undefined;
  abstract saveClaim(claim: Claim): void;

  abstract getVerification(id: string): Verification | undefined;
  abstract verificationOf(claimId: string): Verification | undefined;
  abstract saveVerification(verification: Verification): void;
  /** Deletes a verification and its claim; returns the claim, or undefined if unknown. */
  abstract deleteVerification(id: string): Claim | undefined;
  /** Newest first. */
  abstract listVerifications(status?: VerificationStatus): Verification[];

  /** Writes pending changes now. */
  abstract flush(): void;
}
