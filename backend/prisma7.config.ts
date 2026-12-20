import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.js',
  },
  datasource: {
    // Prisma CLI menggunakan koneksi langsung untuk migration.
    // Jika DIRECT_URL tidak tersedia, gunakan DATABASE_URL lokal.
    url: process.env.DIRECT_URL?.trim() || env('DATABASE_URL'),
  },
});
