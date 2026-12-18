import type {
  ClaimsResponse,
  ClaimWithVerification,
  CueRef,
  CuesAccepted,
  CurrentService,
  Source,
  StreamHandle,
  Verdict,
  VerificationStatus,
} from '@checagem/shared';
import { apiUrl } from './api-url';

/** An API failure with the server's pt-BR message (or a connection message). */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly tv3Code?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl() + path, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError('Não foi possível conectar à API', 0);
  }
  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const b = (body ?? {}) as { message?: unknown; error?: unknown; description?: unknown };
    // TV 3.0 errors are {error, description} (NBR 25608 §C.3.2.1); Nest errors are {message}.
    if (typeof b.error === 'number' && typeof b.description === 'string') {
      throw new ApiError(`${b.description} (código ${b.error})`, response.status, b.error);
    }
    const message = Array.isArray(b.message) ? b.message.join('; ') : typeof b.message === 'string' ? b.message : `Erro ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return body as T;
}

// --- Mock TV 3.0 WebServices -------------------------------------------------
export const getCurrentService = () => call<CurrentService>('/tv3/current-service');
export const openCaptionStream = () => call<StreamHandle>('/tv3/current-service/stream/captions');
export const releaseStream = (handle: string, keepalive = false) =>
  call<Record<string, never>>(`/tv3/current-service/stream/${encodeURIComponent(handle)}`, { method: 'DELETE', keepalive });

// --- Fact-checking provider --------------------------------------------------
/** Null when the window was never checked (404). */
export async function lookupClaims(hashes: string[]): Promise<ClaimsResponse | null> {
  try {
    return await call<ClaimsResponse>(`/v1/claims?cues=${hashes.join(',')}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
export const submitCues = (serviceContextId: string, cues: CueRef[]) =>
  call<CuesAccepted>('/v1/cues', { method: 'POST', body: JSON.stringify({ serviceContextId, cues }) });

/** Asks the provider to verify one listed claim (it is verified once for every viewer). */
export const verifyClaim = (id: string) =>
  call<{ status: VerificationStatus }>(`/v1/claims/${encodeURIComponent(id)}/verify`, { method: 'POST' });

// --- Admin -------------------------------------------------------------------
export const listVerifications = (status?: VerificationStatus) =>
  call<ClaimWithVerification[]>(`/v1/admin/verifications${status ? `?status=${status}` : ''}`);
export const editVerification = (
  id: string,
  edit: { verdict?: Verdict; explanation?: string; sources?: Source[]; status?: 'provisorio' | 'confirmado' | 'rejeitado' },
) => call<ClaimWithVerification>(`/v1/admin/verifications/${id}`, { method: 'PATCH', body: JSON.stringify(edit) });
export const deleteVerification = (id: string) => call<void>(`/v1/admin/verifications/${id}`, { method: 'DELETE' });
