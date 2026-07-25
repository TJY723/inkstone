import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

const textExtensions = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".md", ".txt", ".css", ".scss",
  ".html", ".yml", ".yaml", ".toml", ".sql", ".example", ".gitignore"
]);

const contentTables = [
  "projects", "volumes", "chapters", "chapter_versions", "chapter_summaries", "world_entries", "characters",
  "character_states", "character_knowledge", "character_relationships", "abilities", "rule_nodes", "rule_relations",
  "locations", "organizations", "items", "timeline_events", "plotlines", "foreshadowing", "canon_facts", "secrets",
  "entity_links", "consistency_issues", "pending_extractions", "ai_request_logs", "prompt_compilations",
  "generator_sessions", "external_review_packages", "idea_inbox_entries", "idea_source_attachments", "idea_analyses",
  "idea_extracted_items", "idea_candidates", "idea_write_batches", "idea_processing_logs"
];

const forbiddenNovelTerms = [
  ["唯", "一", "法", "则"].join(""),
  ["唐", "玖", "廷"].join(""),
  ["唐", "玖", "延"].join(""),
  ["冷", "依", "依"].join(""),
  ["失", "声", "铜", "铃"].join("")
];

function walk(root) {
  const files = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...walk(target));
    else if (entry.isFile()) files.push(target);
  }
  return files;
}

export function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export function verifyEmptyDatabase(filePath) {
  const issues = [];
  const db = new Database(filePath, { readonly: true });
  try {
    const quick = db.pragma("quick_check", { simple: true });
    if (quick !== "ok") issues.push({ file: filePath, reason: `SQLite quick_check: ${quick}` });
    const available = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
    for (const table of contentTables) {
      if (!available.has(table)) continue;
      const count = db.prepare(`SELECT COUNT(*) count FROM "${table}"`).get().count;
      if (count > 0) issues.push({ file: filePath, reason: `空白数据库的 ${table} 含 ${count} 条用户内容` });
    }
    if (available.has("ai_connections")) {
      const unsafe = db.prepare(`
        SELECT id FROM ai_connections
        WHERE key_mask NOT IN ('','未设置') OR key_ref NOT IN ('','DEEPSEEK_API_KEY')
          OR last_error != '' OR last_connected_at IS NOT NULL
      `).all();
      if (unsafe.length) issues.push({ file: filePath, reason: "AI 连接包含密钥掩码、错误或历史连接时间" });
    }
    if (available.has("ai_request_logs")) {
      const count = db.prepare("SELECT COUNT(*) count FROM ai_request_logs").get().count;
      if (count) issues.push({ file: filePath, reason: "空白数据库包含 AI 调用日志" });
    }
    for (const table of available) {
      if (table.startsWith("sqlite_") || table === "__drizzle_migrations") continue;
      const textColumns = db.prepare(`PRAGMA table_info("${table}")`).all()
        .filter((column) => /TEXT/i.test(String(column.type || "")))
        .map((column) => String(column.name));
      for (const column of textColumns) {
        for (const term of forbiddenNovelTerms) {
          const row = db.prepare(`SELECT 1 FROM "${table}" WHERE "${column}" LIKE ? LIMIT 1`).get(`%${term}%`);
          if (row) issues.push({ file: filePath, reason: `系统模板含具体小说内容：${table}.${column}` });
        }
      }
    }
  } finally {
    db.close();
    if (path.basename(filePath) === "empty-system.sqlite") {
      for (const suffix of ["-wal", "-shm"]) {
        const sidecar = `${filePath}${suffix}`;
        if (fs.existsSync(sidecar)) fs.rmSync(sidecar, { force: false });
      }
    }
  }
  return issues;
}

export function scanDirectory(root) {
  const resolved = path.resolve(root);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    return [{ file: resolved, reason: "扫描目标不是目录" }];
  }
  const issues = [];
  const username = os.userInfo().username;
  const forbiddenDirectories = new Set(["node_modules", ".next", ".next-build", "backups", "uploads", "logs", "cache", "tmp", ".playwright-cli"]);
  const forbiddenFiles = new Set([".env", ".env.local"]);
  const secretPatterns = [
    { label: "疑似 API Key", pattern: /\bsk-[A-Za-z0-9_-]{12,}\b/g },
    { label: "疑似 Bearer Token", pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}\b/gi },
    { label: "疑似私钥", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
    { label: "Windows 用户绝对路径", pattern: /\b[A-Za-z]:\\Users\\[^\\\r\n"']+/g },
    { label: "macOS 用户绝对路径", pattern: /\/Users\/[^/\s"']+/g },
    { label: "Linux 用户绝对路径", pattern: /\/home\/[^/\s"']+/g }
  ];
  for (const filePath of walk(resolved)) {
    const relative = path.relative(resolved, filePath).replaceAll("\\", "/");
    const parts = relative.split("/");
    if (parts.some((part) => forbiddenDirectories.has(part))) issues.push({ file: relative, reason: "包含禁止发布的运行目录" });
    if (forbiddenFiles.has(path.basename(filePath)) || /^\.env\.(?!example$)/i.test(path.basename(filePath))) issues.push({ file: relative, reason: "包含环境密钥文件" });
    if (/\.(sqlite|db)(?:-journal|-wal|-shm)?$/i.test(filePath)) {
      if (relative !== "templates/empty-system.sqlite") issues.push({ file: relative, reason: "发布包包含非模板数据库" });
      else issues.push(...verifyEmptyDatabase(filePath).map((item) => ({ ...item, file: relative })));
      continue;
    }
    const extension = path.extname(filePath).toLowerCase();
    if (!textExtensions.has(extension) && ![".gitignore", "LICENSE"].includes(path.basename(filePath))) continue;
    if (fs.statSync(filePath).size > 4 * 1024 * 1024) continue;
    const content = fs.readFileSync(filePath, "utf8");
    for (const term of forbiddenNovelTerms) {
      if (content.includes(term)) {
        issues.push({ file: relative, reason: "包含当前小说或旧演示项目的专有内容" });
        break;
      }
    }
    for (const rule of secretPatterns) {
      rule.pattern.lastIndex = 0;
      const match = rule.pattern.exec(content);
      if (match) issues.push({ file: relative, reason: `${rule.label}：${match[0].slice(0, 80)}` });
    }
    if (username && username.length > 2 && new RegExp(`(?:Users|home)[\\\\/]${username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(content)) {
      issues.push({ file: relative, reason: "包含当前本地用户名路径" });
    }
  }
  return issues;
}

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  };
}

export function createZipFromDirectory(directory, topLevelName = path.basename(directory)) {
  const files = Object.fromEntries(walk(directory).map((filePath) => [
    `${topLevelName}/${path.relative(directory, filePath).replaceAll("\\", "/")}`,
    fs.readFileSync(filePath)
  ]));
  const localParts = [];
  const entries = [];
  const stamp = dosDateTime();
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const nameBuffer = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt16LE(stamp.time, 10);
    header.writeUInt16LE(stamp.date, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuffer.length, 26);
    localParts.push(header, nameBuffer, data);
    entries.push({ name, data, crc, offset });
    offset += header.length + nameBuffer.length + data.length;
  }
  const centralParts = [];
  let centralSize = 0;
  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name, "utf8");
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(stamp.time, 12);
    header.writeUInt16LE(stamp.date, 14);
    header.writeUInt32LE(entry.crc, 16);
    header.writeUInt32LE(entry.data.length, 20);
    header.writeUInt32LE(entry.data.length, 24);
    header.writeUInt16LE(nameBuffer.length, 28);
    header.writeUInt32LE(entry.offset, 42);
    centralParts.push(header, nameBuffer);
    centralSize += header.length + nameBuffer.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, ...centralParts, end]);
}
