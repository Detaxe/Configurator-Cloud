import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { getEnv } from "./env";
import { ensurePlans } from "./plans";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: getEnv().databaseUrl }) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    await ensurePlans(this);
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
