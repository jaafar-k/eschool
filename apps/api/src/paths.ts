import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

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

/** Seeded schema+demo DB shipped with the API (must travel with the serverless bundle). */
const BUNDLED_BOOTSTRAP = fileURLToPath(
  new URL('./data/bootstrap.db', import.meta.url),
);

function bootstrapTemplate(): string | undefined {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    BUNDLED_BOOTSTRAP,
    path.join(here, 'data', 'bootstrap.db'),
    path.join(process.cwd(), 'src', 'data', 'bootstrap.db'),
    path.join(process.cwd(), 'prisma', 'bootstrap.db'),
    path.join(process.cwd(), 'dist', 'data', 'bootstrap.db'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

/** Empty / cold-start DBs are tiny; seeded bootstrap is ~900KB. */
function dbNeedsBootstrap(dbPath: string): boolean {
  if (!fs.existsSync(dbPath)) return true;
  try {
    return fs.statSync(dbPath).size < 50_000;
  } catch {
    return true;
  }
}

/** Ensure upload dirs exist; seed /tmp SQLite from bundled bootstrap when missing/empty. */
export function ensureRuntimePaths(): void {
  fs.mkdirSync(uploadsDir(), { recursive: true });
  fs.mkdirSync(logosDir(), { recursive: true });

  const db = sqlitePath();
  fs.mkdirSync(path.dirname(db), { recursive: true });
  if (!dbNeedsBootstrap(db)) return;

  const template = bootstrapTemplate();
  if (!template) {
    console.error(
      '[eschool] bootstrap.db not found — DB will have no tables. Bundle src/data/bootstrap.db.',
    );
    return;
  }
  fs.copyFileSync(template, db);
  console.log(`[eschool] seeded SQLite from ${template} → ${db}`);
}
