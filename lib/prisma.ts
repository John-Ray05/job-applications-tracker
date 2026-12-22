import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaConnectionString: string | undefined;
};

function createPrismaClient(connectionString: string | undefined): PrismaClient {
  const adapter = new PrismaPg({
    connectionString,
    max: 10,
  });

  return new PrismaClient({ adapter });
}

const connectionString = process.env.DATABASE_URL;
const shouldReuse =
  globalForPrisma.prisma &&
  (process.env.NODE_ENV === "production" ||
    globalForPrisma.prismaConnectionString === connectionString);

export const prisma = shouldReuse
  ? globalForPrisma.prisma!
  : createPrismaClient(connectionString);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaConnectionString = connectionString;
}
