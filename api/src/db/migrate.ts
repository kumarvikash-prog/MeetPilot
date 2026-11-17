import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../../../.env') });

const url = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL_DIRECT (or DATABASE_URL) is required for migrations');
  process.exit(1);
}

// max:1 — migrations must run on a single connection, not through the pooler
const sql = postgres(url, { max: 1 });
const db = drizzle(sql);

migrate(db, { migrationsFolder: resolve(__dirname, 'migrations') })
  .then(() => {
    console.log('Migrations applied successfully');
    return sql.end();
  })
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    console.error('Migration failed:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
