import BetterSqlite3 from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "@/db/schema";

const databasePath = path.resolve(
  process.env.LAW_STUDY_DATABASE_PATH || path.join(process.cwd(), "data", "fazeshufang.db"),
);
const databaseDirectory = path.dirname(databasePath);
const migrationsPath = path.join(process.cwd(), "drizzle");

declare global {
  var __lawStudyDb: BetterSqlite3.Database | undefined;
}

export function getDatabase() {
  if (global.__lawStudyDb) return global.__lawStudyDb;
  fs.mkdirSync(databaseDirectory, { recursive: true });
  const sqlite = new BetterSqlite3(databasePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("synchronous = NORMAL");
  const integrity = sqlite.pragma("quick_check") as Array<{ quick_check?: string }>;
  if (!integrity.every((row) => row.quick_check === "ok")) {
    sqlite.close();
    throw new Error("数据库完整性检查失败。请勿继续写入，并从“项目与备份”恢复最近有效备份。");
  }
  migrate(drizzle(sqlite, { schema }), { migrationsFolder: migrationsPath });
  global.__lawStudyDb = sqlite;
  return sqlite;
}

export function closeDatabase() {
  global.__lawStudyDb?.close();
  global.__lawStudyDb = undefined;
}

export function getDatabasePath() {
  return databasePath;
}

export function nowIso() {
  return new Date().toISOString();
}

export function stableId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 18)}`;
}
