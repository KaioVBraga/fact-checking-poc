import { HttpException, HttpStatus } from '@nestjs/common';
import type { Tv3Error } from '@checagem/shared';

/** Descriptions of the Table C.1 codes this mock returns. */
export const TV3_ERRORS = {
  101: 'Valor de argumento ilegal',
  200: 'Recurso da plataforma indisponível',
  300: 'Nenhum serviço DTV em uso atualmente',
  305: 'Recurso de DTV não encontrado',
} as const;

/**
 * A TV 3.0 WebServices failure: always HTTP 404 with `{error, description}`
 * (ABNT NBR 25608 §C.3.2.1).
 */
export class Tv3Exception extends HttpException {
  constructor(code: keyof typeof TV3_ERRORS, argument?: string) {
    const body: Tv3Error = {
      error: code,
      description: argument ? `${TV3_ERRORS[code]}: ${argument}` : TV3_ERRORS[code],
    };
    super(body, HttpStatus.NOT_FOUND);
  }
}
