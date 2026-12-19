import { readFile } from "node:fs/promises";
import pool from "../src/config/db.js";

try {
  const migration = await readFile(new URL("../migrations/001_direct_chats.sql", import.meta.url), "utf8");
  await pool.query(migration);
  console.log("Direct chat migration applied.");
} catch (error) {
  console.error("Direct chat migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
