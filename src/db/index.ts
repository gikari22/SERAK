import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { isDemoMode } from "@/shared/lib/demo";
import { getDbEnv } from "@/shared/lib/env";

export type DbClient = NodePgDatabase<typeof schema>;
export type DbTransaction = Parameters<
  Parameters<DbClient["transaction"]>[0]
>[0];
export type DbOrTx = DbClient | DbTransaction;

let poolInstance: Pool | null = null;
let dbInstance: DbClient | null = null;

function shouldUseSsl(connectionString: string): boolean {
  return (
    connectionString.includes("sslmode=require") ||
    connectionString.includes("neon.tech")
  );
}

export function getDb(): DbClient {
  if (isDemoMode()) {
    throw new Error(
      "Koneksi PostgreSQL diblokir saat DEMO_MODE=true (0 kuota DB).",
    );
  }

  if (dbInstance) {
    return dbInstance;
  }

  const { DATABASE_URL } = getDbEnv();
  poolInstance = new Pool({
    connectionString: DATABASE_URL,
    ssl: shouldUseSsl(DATABASE_URL) ? { rejectUnauthorized: true } : undefined,
    max: 10,
  });

  dbInstance = drizzle(poolInstance, { schema });
  return dbInstance;
}

export async function closeDb(): Promise<void> {
  if (poolInstance) {
    const pool = poolInstance;
    poolInstance = null;
    dbInstance = null;
    await pool.end();
  }
}
