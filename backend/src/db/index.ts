import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface DbClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

let pgPool: Pool | null = null;
let pgliteInstance: PGlite | null = null;

export async function initDatabase(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl) {
    pgPool = new Pool({ connectionString: databaseUrl });
    await pgPool.query('SELECT 1');
    console.log('Connected to PostgreSQL via DATABASE_URL');
  } else {
    pgliteInstance = new PGlite();
    await pgliteInstance.waitReady;
    console.log('Connected to embedded PGlite PostgreSQL (in-memory dev mode)');
  }

  await runMigrations();
}

export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  if (pgPool) {
    const res = await pgPool.query(text, params);
    return { rows: res.rows as T[], rowCount: res.rowCount };
  }
  if (pgliteInstance) {
    const res = await pgliteInstance.query(text, params);
    return { rows: res.rows as T[], rowCount: res.affectedRows ?? res.rows.length };
  }
  throw new Error('Database not initialized');
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn({
        query: async <R = Record<string, unknown>>(text: string, params: unknown[] = []) => {
          const res = await client.query(text, params);
          return { rows: res.rows as R[], rowCount: res.rowCount };
        },
      });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  if (pgliteInstance) {
    return pgliteInstance.transaction(async (tx) => {
      return fn({
        query: async <R = Record<string, unknown>>(text: string, params: unknown[] = []) => {
          const res = await tx.query(text, params);
          return { rows: res.rows as R[], rowCount: res.affectedRows ?? res.rows.length };
        },
      });
    });
  }

  throw new Error('Database not initialized');
}

async function runMigrations(): Promise<void> {
  const migrationsDir = path.resolve(process.cwd(), '..', 'database', 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    console.warn(`Migrations directory not found at ${migrationsDir}`);
    return;
  }

  await query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const existing = await query('SELECT 1 FROM _migrations WHERE filename = $1', [file]);
    if (existing.rows.length > 0) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    if (pgliteInstance) {
      await pgliteInstance.exec(sql);
    } else if (pgPool) {
      await pgPool.query(sql);
    }
    await query('INSERT INTO _migrations (filename) VALUES ($1)', [file]);
    console.log(`Applied migration: ${file}`);
  }
}
