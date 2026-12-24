import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql, { type Pool } from "mysql2/promise";
import * as schema from "./schema.ts";

const store = globalThis as unknown as { montagnePool?: Pool };

export function pool(): Pool {
  if (!store.montagnePool) {
    const uri = process.env.DATABASE_URL;
    if (!uri) throw new Error("DATABASE_URL n'est pas définie (voir .env.example).");
    store.montagnePool = mysql.createPool({ uri, connectionLimit: 5, timezone: "Z", charset: "utf8mb4" });
  }
  return store.montagnePool;
}

export function db(): MySql2Database<typeof schema> {
  return drizzle({ client: pool(), schema, mode: "default" });
}
