import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const G = join(import.meta.dir, '..', 'generate');
const DIR = join(G, 'how_are_you');

type Verse = { bookId: number; chapter: number; verseStart: number; verseEnd: number };
type Choice = { id: string; label: string; prayer: string; verses: Verse[]; themes: string[]; story: string | null; help: boolean };
type File = { bible: string; groups: { id: string; title: string; choices: Choice[] }[]; unsure: Choice };

describe('how are you', () => {
  for (const name of readdirSync(DIR).filter((f) => f.endsWith('.json'))) {
    const lang = name.replace('.json', '');
    const data = JSON.parse(readFileSync(join(DIR, name), 'utf8')) as File;
    const choices = [...data.groups.flatMap((g) => g.choices), data.unsure];

    test(`${lang}: ids are unique and every choice has label, prayer and a verse`, () => {
      expect(new Set(choices.map((c) => c.id)).size).toBe(choices.length);
      for (const c of choices) {
        expect(c.label.trim()).not.toBe('');
        expect(c.prayer.trim()).not.toBe('');
        expect(c.verses.length).toBeGreaterThan(0);
      }
    });

    test(`${lang}: every verse, theme and story exists`, () => {
      const missing: string[] = [];
      for (const c of choices) {
        for (const v of c.verses) {
          const file = join(G, 'bibles_raw', data.bible, String(v.bookId), `${v.chapter}.json`);
          const ids = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { verseId: number }[]).map((x) => Number(x.verseId)) : [];
          for (let i = v.verseStart; i <= v.verseEnd; i++) if (!ids.includes(i)) missing.push(`${c.id}: ${v.bookId} ${v.chapter},${i}`);
        }
        for (const t of c.themes) if (!existsSync(join(G, 'themes', lang, `${t}.json`))) missing.push(`${c.id}: theme ${t}`);
        if (c.story && !existsSync(join(G, 'stories', lang, `${c.story}.json`))) missing.push(`${c.id}: story ${c.story}`);
      }
      expect(missing).toEqual([]);
    });
  }
});
