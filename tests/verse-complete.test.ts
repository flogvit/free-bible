import { describe, it, expect } from 'bun:test';
import { readdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

/**
 * A verse keeps every sentence it has had (#192). A proofreading suggestion for one
 * sentence was written in as the whole verse in some 180 places, and the rest of the verse
 * was then only to be found in `versions`. So each sentence of the older readings must still
 * be recognisable in the text: a reworded sentence keeps some of its words, a lost one none.
 */

const rawDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'generate', 'bibles_raw');

/** Read by hand: the sentence is reworded, or was a note that has moved to `footnotes`,
 *  or it stands in the verse before. */
const READ_AND_COMPLETE = new Set<string>([
  'osnb 5:11:30',
  'osnb 14:34:29',
  'osnb 18:13:19',
  'osnb 26:8:14',
  'osnn 26:8:14',
  'osnb 43:5:4',
  'osnb 43:8:9',
  'osnn 2:34:19',
  'osnn 9:25:6',
  'osnn 18:16:20',
  'osnn 41:4:8',
  'osnn 42:11:41',
  'osnn 43:5:4',
  'osnn 43:21:13',
  'osnn 44:24:18',
  'osen 13:14:11',
  'osen 23:21:5',
  'osen 26:42:10',
  'osen 66:4:8',
]);

const words = (s: string) => (s.toLowerCase().match(/\p{L}+/gu) ?? []).filter((w) => w.length > 2);
/** The first letters are enough: «kalte» and «kalt» are the same word here. */
const stem = (w: string) => w.slice(0, 4);

/** Sentences of `older` that nothing in `text` answers to. */
export function lostSentences(text: string, older: string): string[] {
  const has = new Set(words(text).map(stem));
  const clean = older.replace(/\n\n\[\^[\s\S]*$/, '').replace(/\[\^[^\]]*\]/g, '');
  return clean
    .split(/(?<=[.!?:;,–])[»"'”’]*\s+/)
    .filter((s) => {
      const w = words(s);
      return w.length >= 4 && w.filter((x) => has.has(stem(x))).length / w.length < 0.3;
    })
    // Rewording keeps the length. A lost sentence makes the verse shorter.
    .filter((s) => clean.length - text.length > s.length * 0.6);
}

describe('own translations: no verse has lost a sentence', () => {
  for (const ed of ['osnb', 'osnn', 'osen', 'oses', 'ossv', 'osfi', 'osfr', 'osde']) {
    it(ed, () => {
      const books = readdirSync(join(rawDir, ed)).filter((b) => /^\d+$/.test(b));
      expect(books.length).toBe(66);
      const found: string[] = [];
      for (const b of books) {
        for (const f of readdirSync(join(rawDir, ed, b)).filter((f) => f.endsWith('.json'))) {
          for (const v of JSON.parse(readFileSync(join(rawDir, ed, b, f), 'utf8'))) {
            const at = `${ed} ${b}:${f.replace('.json', '')}:${v.verseId}`;
            if (READ_AND_COMPLETE.has(at)) continue;
            const lost = (v.versions ?? []).flatMap((o: { text?: string }) => lostSentences(v.text, o.text ?? ''));
            if (lost.length) found.push(`${at} «${lost[0]}»`);
          }
        }
      }
      expect(found).toEqual([]);
    }, 60_000);
  }

  it('sees the losses that were found', () => {
    const full = 'Men gjeterne fra Gerar kranglet med Isaks gjetere og sa: «Vannet er vårt!» Han kalte brønnen Esek, for der hadde de trengt seg på ham.';
    expect(lostSentences('Han kalte brønnen Esek, for de hadde kranglet med ham.', full)).toHaveLength(1);
    expect(lostSentences('Men gjeterne fra Gerar kranglet med Isaks gjetere og sa: «Vannet er vårt!» Han kalte brønnen Esek, for de hadde kranglet med ham.', full)).toEqual([]);
  });
});
