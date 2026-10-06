/**
 * One-shot: add .js to relative imports, point @prisma/client at generated client,
 * replace __dirname / jest.fn for ESM + Vitest.
 */
import fs from 'node:fs';
import path from 'node:path';

const roots = [
  path.resolve('src'),
  path.resolve('test'),
  path.resolve('prisma'),
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'generated' || entry.name === 'node_modules') continue;
      walk(full, out);
    } else if (entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

function prismaImportFrom(file) {
  const rel = path
    .relative(path.dirname(file), path.resolve('src/generated/prisma/client'))
    .replaceAll('\\', '/');
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function transform(content, file) {
  let next = content;

  // Relative imports/exports → add .js (skip ones that already have an extension)
  next = next.replace(
    /(from\s+|import\s*\(\s*|export\s+\*\s+from\s+)(['"])(\.[^'"]+)\2/g,
    (match, prefix, quote, spec) => {
      if (/\.(js|json|mjs|cjs|node|ts)$/.test(spec)) return match;
      return `${prefix}${quote}${spec}.js${quote}`;
    },
  );

  // @prisma/client → generated client (ESM path)
  const prismaPath = prismaImportFrom(file);
  next = next.replace(
    /from\s+['"]@prisma\/client['"]/g,
    `from '${prismaPath}.js'`,
  );

  next = next.replace(/\b__dirname\b/g, 'import.meta.dirname');
  next = next.replace(/\b__filename\b/g, 'import.meta.filename');
  next = next.replace(/\bjest\./g, 'vi.');

  return next;
}

const files = roots.flatMap((r) => walk(r));
let changed = 0;
for (const file of files) {
  const before = fs.readFileSync(file, 'utf8');
  const after = transform(before, file);
  if (after !== before) {
    fs.writeFileSync(file, after);
    changed++;
  }
}
console.log(`Updated ${changed}/${files.length} files`);
