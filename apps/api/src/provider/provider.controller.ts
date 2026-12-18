import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import type { VerificationStatus } from '@checagem/shared';
import { z } from 'zod';
import { cueHash, type ClaimsResponse, type ClaimWithVerification, type CuesAccepted } from '@checagem/shared';
import { parseOrThrow } from '../common/validation.js';
import { ProviderService } from './provider.service.js';

const HASH = /^[0-9a-f]{64}$/;

/** Cues per caption window: a 30 s segment of fast speech, on POST and on the cache lookup alike. */
const MAX_CUES_PER_WINDOW = 40;

const CuesBody = z.object({
  serviceContextId: z.string().min(1).max(200),
  cues: z
    .array(
      z.object({
        hash: z.string().regex(HASH),
        text: z.string().trim().min(1).max(500),
        begin: z.number().nonnegative(),
      }),
    )
    .min(1)
    .max(MAX_CUES_PER_WINDOW),
});

/** The fact-checking provider's public API (hybrid architecture, Seminário 1). */
@Controller('v1')
export class ProviderController {
  constructor(private readonly provider: ProviderService) {}

  /** Cache lookup by cue hashes: 200 when every cue was already checked, else 404. */
  @Get('claims')
  claims(@Query('cues') cues?: string): ClaimsResponse {
    const hashes = (cues ?? '').split(',').filter(Boolean);
    if (hashes.length === 0 || hashes.length > MAX_CUES_PER_WINDOW || !hashes.every((h) => HASH.test(h))) {
      throw new BadRequestException(`Parâmetro "cues" inválido: de 1 a ${MAX_CUES_PER_WINDOW} hashes SHA-256 separados por vírgula`);
    }
    const result = this.provider.lookup(hashes);
    if (!result) throw new NotFoundException('Trecho ainda não verificado');
    return result;
  }

  @Get('claims/:id')
  claim(@Param('id') id: string): ClaimWithVerification {
    const found = this.provider.getClaim(id);
    if (!found) throw new NotFoundException('Afirmação não encontrada');
    return found;
  }

  /** Verifies one listed claim on demand (single-flight per claim; a verified claim is not re-run). */
  @Post('claims/:id/verify')
  @HttpCode(202)
  verify(@Param('id') id: string): { status: VerificationStatus } {
    const status = this.provider.requestVerification(id);
    if (!status) throw new NotFoundException('Afirmação não encontrada');
    return { status };
  }

  /** Submits a caption window to list its claims. Each hash must match its text. */
  @Post('cues')
  @HttpCode(202)
  async submit(@Body() body: unknown): Promise<CuesAccepted> {
    const { serviceContextId, cues } = parseOrThrow(CuesBody, body);
    for (const cue of cues) {
      if ((await cueHash(serviceContextId, cue.text)) !== cue.hash) {
        throw new BadRequestException('O hash de uma legenda não corresponde ao texto enviado');
      }
    }
    return this.provider.submit(serviceContextId, cues);
  }
}
