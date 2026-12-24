import { migrate } from "drizzle-orm/mysql2/migrator";
import { db, pool } from "../src/lib/db/index.ts";

await migrate(db(), { migrationsFolder: "./drizzle" });
await pool().end();
console.log("Base à jour.");
