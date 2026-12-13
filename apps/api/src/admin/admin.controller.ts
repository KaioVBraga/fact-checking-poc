import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Query } from '@nestjs/common';
import { z } from 'zod';
import { VERDICTS, VERIFICATION_STATUSES, type ClaimWithVerification } from '@checagem/shared';
import { parseOrThrow } from '../common/validation.js';
import { AdminService } from './admin.service.js';

const httpUrl = z
  .string()
  .max(2000)
  .refine((value) => {
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, 'a URL deve começar com http:// ou https://');

const EditBody = z
  .object({
    verdict: z.enum(VERDICTS).optional(),
    explanation: z.string().trim().max(1000).optional(),
    sources: z.array(z.object({ title: z.string().trim().min(1).max(200), url: httpUrl })).max(10).optional(),
    status: z.enum(['provisorio', 'confirmado', 'rejeitado']).optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'nada para alterar');

const StatusQuery = z.enum(VERIFICATION_STATUSES).optional();

/** Admin endpoints for the human review. No login: a documented mock of the PoC. */
@Controller('v1/admin/verifications')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  list(@Query('status') status?: string): ClaimWithVerification[] {
    return this.admin.list(parseOrThrow(StatusQuery, status || undefined));
  }

  @Patch(':id')
  edit(@Param('id') id: string, @Body() body: unknown): ClaimWithVerification {
    return this.admin.edit(id, parseOrThrow(EditBody, body));
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): void {
    this.admin.remove(id);
  }
}
