import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL || `postgres://${process.env.SQL_ADMIN_USER}:${process.env.SQL_ADMIN_PASSWORD}@localhost:5432/${process.env.SQL_DB_NAME}?host=${process.env.SQL_HOST}`,
  },
});
