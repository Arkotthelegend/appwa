import { ConflictException, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class Database extends PrismaClient implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.$disconnect();
  }

  async serializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>, retryUnique = false): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.$transaction(work, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
        // PostgreSQL can surface serialization failures on raw row locks through Prisma's SQL wrapper.
        const rawConflict = error.code === 'P2010' && ['40001', '40P01'].includes(String(error.meta?.code));
        if (error.code !== 'P2034' && !rawConflict && !(retryUnique && error.code === 'P2002')) throw error;
        if (attempt >= 3) throw new ConflictException('Concurrent change. Refresh and try again.');
        await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
      }
    }
  }
}
