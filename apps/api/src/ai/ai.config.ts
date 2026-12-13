/** Claude Sonnet 5.5, chosen by Kaio for cost (2026-12-13). */
export const AI_MODEL = 'claude-sonnet-5-5';

/** Server-side refusal fallback; the "default" form routes by refusal category. */
export const AI_BETAS = ['server-side-fallback-2026-07-01'] as const;

/** Per-call effort. Starting points, to tune on the real video. */
export const EFFORT = {
  extract: 'low',
  research: 'medium',
  judge: 'low',
} as const;

/** Web searches allowed per claim, and how often a paused research turn is resumed. */
export const MAX_SEARCHES = 3;
export const MAX_RESUMES = 3;
