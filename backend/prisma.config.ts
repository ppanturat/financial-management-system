import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Migrations use the direct connection (DIRECT_URL, port 5432).
// The app uses the pooled DATABASE_URL through the pg adapter in PrismaService.
// process.env (not env()) so `prisma generate` works without a database URL, e.g. on install.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DIRECT_URL ?? '',
  },
});
