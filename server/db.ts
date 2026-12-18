import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@shared/schema";

const dbUrl = process.env.DATABASE_URL;

if (!dbUrl) {
  throw new Error("[db] DATABASE_URL is not set — cannot start without a database.");
}

const isRemote =
  dbUrl.includes("supabase.co") ||
  dbUrl.includes("supabase.com") ||
  dbUrl.includes("neon.tech") ||
  dbUrl.includes("sslmode=require");

export const pool = new pg.Pool({
  connectionString: dbUrl,
  connectionTimeoutMillis: 5000,
  // Each serverless instance should keep a small pool to avoid exhausting
  // the managed PostgreSQL connection limit across concurrent instances.
  max: process.env.VERCEL ? 2 : 10,
  idleTimeoutMillis: 10000,
  ...(isRemote ? { ssl: { rejectUnauthorized: false } } : {}),
});

export const db = drizzle(pool, { schema });
