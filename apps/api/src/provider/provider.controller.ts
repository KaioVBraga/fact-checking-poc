import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { cueHash, type ClaimsResponse, type ClaimWithVerification, type CuesAccepted } from '@checagem/shared';
import { ProviderService } from './provider.service.js';

const HASH = /^[0-9a-f]{64}$/;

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
    .max(5),
});

function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new BadRequestException(`Requisição inválida: ${issue.path.join('.') || 'corpo'} — ${issue.message}`);
  }
  return result.data;
}

/** The fact-checking provider's public API (hybrid architecture, Seminário 1). */
@Controller('v1')
export class ProviderController {
  constructor(private readonly provider: ProviderService) {}

  /** Cache lookup by cue hashes: 200 when every cue was already checked, else 404. */
  @Get('claims')
  claims(@Query('cues') cues?: string): ClaimsResponse {
    const hashes = (cues ?? '').split(',').filter(Boolean);
    if (hashes.length === 0 || hashes.length > 10 || !hashes.every((h) => HASH.test(h))) {
      throw new BadRequestException('Parâmetro "cues" inválido: de 1 a 10 hashes SHA-256 separados por vírgula');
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

  /** Submits a caption window for checking. Each hash must match its text. */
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
