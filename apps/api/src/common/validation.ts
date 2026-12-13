import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

/** Validates with zod; a failure becomes a 400 with a pt-BR message naming the field. */
export function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new BadRequestException(`Requisição inválida: ${issue.path.join('.') || 'corpo'} — ${issue.message}`);
  }
  return result.data;
}
