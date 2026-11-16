import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

@Injectable()
export class LearningClock {
  async now(tx: Prisma.TransactionClient) {
    const [row] = await tx.$queryRaw<{ now: Date }[]>`
      SELECT date_trunc('milliseconds', clock_timestamp() AT TIME ZONE 'UTC') AS now
    `;
    return row!.now;
  }
}
