import { promises as fs } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { readEnvFile } from "./env.mjs";

const env = await readEnvFile();
const connectionString = process.env.DATABASE_URL || env.DATABASE_URL;

if (!connectionString) {
  console.log("DATABASE_URL is empty. ClaimReady will use the local .data/claimready.json store.");
  process.exit(0);
}

const schemaPath = path.join(process.cwd(), "scripts", "schema.sql");
const sql = await fs.readFile(schemaPath, "utf8");

const client = new Client({ connectionString });
try {
  await client.connect();
  await client.query(sql);
  const tables = await client.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
  );
  console.log(`Schema applied. ${tables.rowCount} public tables:`);
  for (const row of tables.rows) console.log(`  - ${row.table_name}`);
} catch (error) {
  console.error(`Schema setup failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
