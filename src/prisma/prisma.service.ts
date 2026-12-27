import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../generated/prisma/client.js';

export const DEFAULT_DATABASE_URL = 'file:./data/inventory.db';

// Every write must run in `$transaction`, a single one too. All queries share
// one SQLite connection, and the adapter queues only transactions. A write
// outside a transaction can land inside the open transaction of another request
// and is lost when that one rolls back. Give a single write as a callback:
// Prisma opens no transaction for an array of one query.
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    const url = config.get<string>('DATABASE_URL', DEFAULT_DATABASE_URL);
    super({ adapter: new PrismaBetterSqlite3({ url }) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
