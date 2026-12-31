import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const G = join(import.meta.dir, '..', 'generate');
const DIR = join(G, 'how_are_you');
// Verse numbers are those of this edition.
const BIBLE = 'osnb';

/** [book, chapter, from?, to?] */
type Ref = [number, number, number?, number?];
type Answer = {
  sky: string; title: string; picture: string; drawnFrom?: Ref; who: string; verse: Ref; prayer: string[];
  talk: string; more: { theme?: string; story?: string; chapter?: Ref; song?: string }[];
};
type File = { skies: Record<string, { name: string; week: Ref[] }>; answers: Record<string, Answer> };

describe('how are you', () => {
  for (const name of readdirSync(DIR).filter((f) => f.endsWith('.json'))) {
    const lang = name.replace('.json', '');
    const data = JSON.parse(readFileSync(join(DIR, name), 'utf8')) as File;

    const lost = (at: string, [book, chapter, from, to = from]: Ref): string[] => {
      const file = join(G, 'bibles_raw', BIBLE, String(book), `${chapter}.json`);
      if (!existsSync(file)) return [`${at}: ${book} ${chapter}`];
      if (from === undefined) return [];
      const ids = new Set((JSON.parse(readFileSync(file, 'utf8')) as { verseId: number }[]).map((x) => Number(x.verseId)));
      return Array.from({ length: to! - from + 1 }, (_, i) => from + i).filter((v) => !ids.has(v)).map((v) => `${at}: ${book} ${chapter},${v}`);
    };
    const gone = (at: string, kind: 'themes' | 'stories', id: string): string[] =>
      existsSync(join(G, kind, lang, `${id}.json`)) ? [] : [`${at}: ${kind} ${id}`];

    test(`${lang}: every answer has its sky, texts and a week has seven days`, () => {
      for (const [id, a] of Object.entries(data.answers)) {
        expect(data.skies[a.sky], id).toBeDefined();
        for (const text of [a.title, a.who, ...a.prayer]) expect(text.trim(), id).not.toBe('');
        expect(a.prayer.length, id).toBeGreaterThan(0);
      }
      for (const [id, sky] of Object.entries(data.skies)) expect(sky.week.length, id).toBe(7);
    });

    test(`${lang}: every verse, theme and story exists`, () => {
      const missing: string[] = [];
      for (const [id, sky] of Object.entries(data.skies)) for (const ref of sky.week) missing.push(...lost(id, ref));
      for (const [id, a] of Object.entries(data.answers)) {
        missing.push(...lost(id, a.verse));
        if (a.drawnFrom) missing.push(...lost(id, a.drawnFrom));
        const [kind, target] = a.picture.split(':') as [string, string];
        if (kind === 'story') missing.push(...gone(id, 'stories', target));
        if (kind === 'theme') missing.push(...gone(id, 'themes', target));
        for (const more of a.more) {
          if (more.theme) missing.push(...gone(id, 'themes', more.theme));
          if (more.story) missing.push(...gone(id, 'stories', more.story));
          if (more.chapter) missing.push(...lost(id, more.chapter));
        }
      }
      expect(missing).toEqual([]);
    });
  }
});
