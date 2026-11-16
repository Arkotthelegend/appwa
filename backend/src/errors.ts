import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

@Catch()
export class ApiErrors implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrors.name);

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const statusCode = error.getStatus();
      const payload = error.getResponse();
      const fields = typeof payload === 'string' ? { message: payload } :
        payload as { code?: string; message?: string; details?: unknown };
      response.status(statusCode).json({
        statusCode, code: fields.code ?? 'HTTP_' + statusCode, message: fields.message ?? error.message,
        ...(fields.details ? { details: fields.details } : {}),
      });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        response.status(404).json({ statusCode: 404, code: 'NOT_FOUND', message: 'This record no longer exists' });
        return;
      }
      if (['P2002', 'P2003', 'P2034'].includes(error.code)) {
        response.status(409).json({ statusCode: 409, code: 'CONFLICT', message: 'A record already exists or changed. Refresh and try again.' });
        return;
      }
    }
    // Log only the error class/code. Drivers can include connection details in messages.
    this.logger.error(error instanceof Prisma.PrismaClientKnownRequestError ? error.code :
      error instanceof Error ? error.name : 'Unknown error');
    response.status(500).json({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong. Try again.' });
  }
}
