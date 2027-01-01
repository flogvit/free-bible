import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// The devotional series: reading plans of ours with a word, a devotion and a prayer for each day.
const G = join(import.meta.dir, '..', 'generate');
const DIR = join(G, 'reading_plans');
type Place = { bookId: number; chapter: number; start: number; end: number };
type Series = { id: string; name: string; description: string; category: string; days: number; themes: string[]; readings: { day: number; title: string; chapters: Place[]; text: string; prayer: string }[] };

const plan = (lang: string, file: string) => JSON.parse(readFileSync(join(DIR, lang, file), 'utf8')) as Series;
const files = readdirSync(join(DIR, 'nb')).filter((f) => f !== 'index.json' && f.endsWith('.json') && plan('nb', f).category === 'andakter');

describe('devotional series', () => {
  test('there are some', () => expect(files.length).toBeGreaterThan(0));

  for (const file of files) {
    test(`${file}: whole in nb, nn and en, with the same verses`, () => {
      const nb = plan('nb', file);
      for (const lang of ['nb', 'nn', 'en']) {
        const one = plan(lang, file);
        expect(`${one.id}.json`).toBe(file);
        expect(one.category).toBe('andakter');
        expect(one.themes.filter((id) => !existsSync(join(G, 'themes', lang, `${id}.json`)))).toEqual([]);
        expect(one.readings.map((d) => d.day)).toEqual(Array.from({ length: one.days }, (_, i) => i + 1));
        for (const text of [one.name, one.description, ...one.readings.flatMap((d) => [d.title, d.text, d.prayer])]) expect(text.trim()).not.toBe('');
        expect(one.readings.map((d) => [d.chapters, d.text.split('\n\n').length])).toEqual(nb.readings.map((d) => [d.chapters, d.text.split('\n\n').length]));
      }
    });

    test(`${file}: every verse is in osnb`, () => {
      const lost = plan('nb', file).readings.flatMap((d) => d.chapters.flatMap(({ bookId, chapter, start, end }) => {
        const path = join(G, 'bibles_raw', 'osnb', String(bookId), `${chapter}.json`);
        const ids = new Set(existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as { verseId: number }[]).map((v) => Number(v.verseId)) : []);
        return start >= 1 && end >= start && ids.has(start) && ids.has(end) ? [] : [`day ${d.day}: ${bookId} ${chapter},${start}-${end}`];
      }));
      expect(lost).toEqual([]);
    });
  }
});
