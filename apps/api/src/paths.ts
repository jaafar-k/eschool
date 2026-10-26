import * as fs from 'fs';
import * as path from 'path';

/** Writable root: /tmp on Vercel (ephemeral), else cwd or DATA_DIR. */
export function dataRoot(): string {
  if (process.env.DATA_DIR?.trim()) return process.env.DATA_DIR.trim();
  if (process.env.VERCEL) return '/tmp/eschool-data';
  return process.cwd();
}

export function uploadsDir(): string {
  return path.join(dataRoot(), 'uploads');
}

export function logosDir(): string {
  return path.join(uploadsDir(), 'logos');
}

/** SQLite file path (no `file:` prefix). */
export function sqlitePath(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (raw) return raw.replace(/^file:/, '');
  if (process.env.VERCEL) return path.join(dataRoot(), 'eschool.db');
  return path.join(process.cwd(), 'prisma', 'dev.db');
}

/** Ensure upload dirs exist; on Vercel copy bootstrap DB once into /tmp. */
export function ensureRuntimePaths(): void {
  const uploads = uploadsDir();
  const logos = logosDir();
  fs.mkdirSync(uploads, { recursive: true });
  fs.mkdirSync(logos, { recursive: true });

  const db = sqlitePath();
  fs.mkdirSync(path.dirname(db), { recursive: true });
  if (fs.existsSync(db)) return;

  const template = path.join(process.cwd(), 'prisma', 'bootstrap.db');
  if (fs.existsSync(template)) {
    fs.copyFileSync(template, db);
  }
}
