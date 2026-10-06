import fs from 'node:fs';
import path from 'node:path';

const schemaPath = path.resolve('prisma/schema.prisma');
const outPath = path.resolve('src/prisma/contract.prisma');

let src = fs.readFileSync(schemaPath, 'utf8');

src = src
  .replace(/^generator client \{[\s\S]*?\}\r?\n\r?\n/m, '')
  .replace(/^datasource db \{[\s\S]*?\}\r?\n\r?\n/m, '');

// Doc comments unsupported in Prisma 8 PSL for SQLite emit
src = src.replace(/\/\*\*[\s\S]*?\*\//g, '');

// SQLite experimental: no boolean scalar — Int 0/1, never @default(false)
src = src.replace(/\bBoolean\b/g, 'Int');
src = src.replace(/@default\(false\)/g, '@default(0)');
src = src.replace(/@default\(true\)/g, '@default(1)');

// cuid defaults not applicable on sqlite/text — generate ids in app code
src = src.replace(/\s*@default\(cuid\(\)\)/g, '');

// Field type becomes temporal.updatedAt()
src = src.replace(
  /^(\s*)(\w+)\s+DateTime\s+@updatedAt\s*$/gm,
  '$1$2 temporal.updatedAt()',
);

// Disambiguate multi-FK back-relations (Prisma 8 stricter)
src = src.replace(
  'assignmentCompletions AssignmentCompletion[]',
  'assignmentCompletions AssignmentCompletion[] @relation("AssignmentStudent")',
);
src = src.replace(
  /student(\s+)User(\s+)@relation\(fields: \[studentId\], references: \[id\], onDelete: Cascade\)(\s+)answers(\s+)QuizAnswer\[\]/,
  'student$1User$2@relation("AssignmentStudent", fields: [studentId], references: [id], onDelete: Cascade)$3answers$4QuizAnswer[]',
);

src = src.replace(
  'messagesSent         Message[]',
  'messagesSent         Message[]           @relation("MessageSender")',
);
src = src.replace(
  'sender         User         @relation(fields: [senderId], references: [id], onDelete: Cascade)',
  'sender         User         @relation("MessageSender", fields: [senderId], references: [id], onDelete: Cascade)',
);

src = src.replace(
  'commentsAuthored     Comment[]',
  'commentsAuthored     Comment[]           @relation("CommentAuthor")',
);
src = src.replace(
  /author(\s+)User(\s+)@relation\(fields: \[authorId\], references: \[id\], onDelete: Cascade\)/,
  'author$1User$2@relation("CommentAuthor", fields: [authorId], references: [id], onDelete: Cascade)',
);
// Undo mistaken rename on Announcement.author (no onDelete)
src = src.replace(
  /model Announcement \{([\s\S]*?)author(\s+)User(\s+)@relation\("CommentAuthor", fields: \[authorId\], references: \[id\]\)/,
  'model Announcement {$1author$2User$3@relation(fields: [authorId], references: [id])',
);

// Collapse blank lines left by comment stripping
src = src.replace(/\n{3,}/g, '\n\n');

const out = `// use prisma-8\n\n${src.trim()}\n`;
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, out);
console.log('Wrote', outPath);
