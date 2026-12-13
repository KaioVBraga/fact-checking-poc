import type { CurrentService } from '@checagem/shared';

/**
 * The DTV service the mock receiver is "tuned" to. Hard-coded: there is no real
 * receiver or broadcast signal in this proof of concept.
 */
export const CURRENT_SERVICE: CurrentService = {
  serviceContextId: 'urn:tv3:service:checagem-ao-vivo-poc',
  serviceName: 'Canal Demonstração (simulado)',
  serviceId: 1,
};

/** Media aliases of ABNT NBR 25608 Table C.30. Only `captions` is relayed here. */
export const MEDIA_ALIASES = [
  'video',
  'audio',
  'audiodescription',
  'videosignlanguage',
  'glosssignlanguage',
  'motionsignlanguage',
  'captions',
  'emergency',
] as const;
