import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

@Catch()
export class ApiErrors implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrors.name);

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const requestId = response.locals.requestId as string | undefined;
    if (error instanceof HttpException) {
      const statusCode = error.getStatus();
      const payload = error.getResponse();
      const fields = typeof payload === 'string' ? { message: payload } :
        payload as { code?: string; message?: string; details?: unknown };
      if (statusCode >= 500) this.logger.warn({ requestId, statusCode, code: fields.code ?? 'HTTP_' + statusCode });
      response.status(statusCode).json({
        statusCode, code: fields.code ?? 'HTTP_' + statusCode, message: fields.message ?? error.message,
        ...(fields.details ? { details: fields.details } : {}),
      });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (['P1001', 'P1002', 'P1017', 'P2024'].includes(error.code)) {
        this.logUnavailable(response, error.code);
        return;
      }
      if (error.code === 'P2025') {
        response.status(404).json({ statusCode: 404, code: 'NOT_FOUND', message: 'This record no longer exists' });
        return;
      }
      if (['P2002', 'P2003', 'P2034'].includes(error.code)) {
        response.status(409).json({ statusCode: 409, code: 'CONFLICT', message: 'A record already exists or changed. Refresh and try again.' });
        return;
      }
    }
    if (error instanceof Prisma.PrismaClientInitializationError) {
      this.logUnavailable(response, error.errorCode ?? 'DB_INIT');
      return;
    }
    // Log only the error class/code. Drivers can include connection details in messages.
    this.logger.error({ requestId, statusCode: 500, code: error instanceof Prisma.PrismaClientKnownRequestError ? error.code :
      error instanceof Error ? error.name : 'UNKNOWN' });
    response.status(500).json({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong. Try again.' });
  }

  private logUnavailable(response: Response, driverCode: string) {
    this.logger.warn({ requestId: response.locals.requestId, statusCode: 503, code: driverCode });
    response.status(503).json({ statusCode: 503, code: 'DATABASE_UNAVAILABLE', message: 'Service temporarily unavailable. Try again.' });
  }
}
