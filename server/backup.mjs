import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const dbPath = path.join(dataDir, 'fitjournal.db');
const backupDir = path.join(dataDir, 'backups');

if (!fs.existsSync(dbPath)) {
  console.log(`[FitJournal Backup] No database found at ${dbPath}, skipping.`);
  process.exit(0);
}

fs.mkdirSync(backupDir, { recursive: true });

const d = new Date();
const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
  d.getDate()
).padStart(2, '0')}`;
const targetFile = path.join(backupDir, `fitjournal-${stamp}.db`);

if (fs.existsSync(targetFile)) {
  fs.unlinkSync(targetFile);
}

const db = new DatabaseSync(dbPath);
db.exec(`VACUUM INTO '${targetFile.replace(/'/g, "''")}';`);
db.close();

// 保留最近 14 天备份
const cutoffMs = Date.now() - 14 * 24 * 60 * 60 * 1000;
for (const file of fs.readdirSync(backupDir)) {
  if (!file.endsWith('.db')) continue;
  const full = path.join(backupDir, file);
  const stat = fs.statSync(full);
  if (stat.mtimeMs < cutoffMs) {
    fs.unlinkSync(full);
  }
}

console.log(`[FitJournal Backup] Saved snapshot to ${targetFile}`);
