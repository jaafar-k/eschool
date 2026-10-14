import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { newId } from '../prisma/ids.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  blockedWordsByLang,
  flattenBlockedCatalog,
  type BlockedLang,
  type BlockedWordsByLang,
  normalizeForBlocklist,
} from './blocked-words.js';

const LANGS: BlockedLang[] = ['en', 'fr', 'ar'];

function isLang(v: string): v is BlockedLang {
  return (LANGS as string[]).includes(v);
}

@Injectable()
export class BlockedWordsService {
  constructor(private prisma: PrismaService) {}

  /** Effective catalog for a school (defaults ± overrides). */
  async catalogForSchool(schoolId: string): Promise<BlockedWordsByLang> {
    const defaults = blockedWordsByLang();
    const overrides = await this.prisma.orm.SchoolBlockedWord.where({
      schoolId,
    })
      .select('lang', 'word', 'action')
      .all();

    const result: BlockedWordsByLang = {
      en: [...defaults.en],
      fr: [...defaults.fr],
      ar: [...defaults.ar],
    };

    for (const row of overrides) {
      if (!isLang(row.lang)) continue;
      const list = result[row.lang];
      const key = normalizeForBlocklist(row.word);
      const idx = list.findIndex((w) => normalizeForBlocklist(w) === key);
      if (row.action === 'REMOVE') {
        if (idx >= 0) list.splice(idx, 1);
      } else if (row.action === 'ADD') {
        if (idx < 0) list.push(row.word.trim());
      }
    }

    for (const lang of LANGS) {
      result[lang].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    }
    return result;
  }

  async flatDictionary(schoolId: string): Promise<string[]> {
    return flattenBlockedCatalog(await this.catalogForSchool(schoolId));
  }

  async addWord(schoolId: string, langRaw: string, wordRaw: string) {
    const lang = langRaw?.trim().toLowerCase();
    if (!isLang(lang)) {
      throw new BadRequestException('lang must be en, fr, or ar');
    }
    const word = wordRaw?.trim();
    if (!word || word.length > 64) {
      throw new BadRequestException('word required (max 64 chars)');
    }
    const key = normalizeForBlocklist(word);
    if (!key) throw new BadRequestException('word required');

    const catalog = await this.catalogForSchool(schoolId);
    if (catalog[lang].some((w) => normalizeForBlocklist(w) === key)) {
      return this.catalogForSchool(schoolId);
    }

    const existing = await this.prisma.orm.SchoolBlockedWord.where({
      schoolId,
      lang,
    })
      .all()
      .then((rows) =>
        rows.find((r) => normalizeForBlocklist(r.word) === key) ?? null,
      );

    if (existing?.action === 'REMOVE') {
      await this.prisma.orm.SchoolBlockedWord.where({ id: existing.id }).delete();
    } else if (!existing) {
      await this.prisma.orm.SchoolBlockedWord.create({
        id: newId(),
        schoolId,
        lang,
        word,
        action: 'ADD',
        createdAt: new Date(),
      });
    }

    return this.catalogForSchool(schoolId);
  }

  async removeWord(schoolId: string, langRaw: string, wordRaw: string) {
    const lang = langRaw?.trim().toLowerCase();
    if (!isLang(lang)) {
      throw new BadRequestException('lang must be en, fr, or ar');
    }
    const word = wordRaw?.trim();
    if (!word) throw new BadRequestException('word required');
    const key = normalizeForBlocklist(word);

    const defaults = blockedWordsByLang()[lang];
    const isBuiltIn = defaults.some((w) => normalizeForBlocklist(w) === key);

    const existing = await this.prisma.orm.SchoolBlockedWord.where({
      schoolId,
      lang,
    })
      .all()
      .then((rows) =>
        rows.find((r) => normalizeForBlocklist(r.word) === key) ?? null,
      );

    if (existing?.action === 'ADD') {
      await this.prisma.orm.SchoolBlockedWord.where({ id: existing.id }).delete();
    } else if (isBuiltIn && existing?.action !== 'REMOVE') {
      if (existing) {
        await this.prisma.orm.SchoolBlockedWord.where({ id: existing.id }).update({
          action: 'REMOVE',
        });
      } else {
        // Store the canonical built-in spelling when excluding.
        const canonical =
          defaults.find((w) => normalizeForBlocklist(w) === key) ?? word;
        await this.prisma.orm.SchoolBlockedWord.create({
          id: newId(),
          schoolId,
          lang,
          word: canonical,
          action: 'REMOVE',
          createdAt: new Date(),
        });
      }
    } else if (!isBuiltIn && !existing) {
      throw new NotFoundException('Word not on blocklist');
    }

    return this.catalogForSchool(schoolId);
  }
}
