// The confessions of the churches (flogvit/bible.flogvit.com#668): the same in every language,
// every passage in the Bible, and the original beside each sentence, so a translation can be checked.
import {describe, expect, test} from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';

const GENERATE = path.join(import.meta.dir, '..', 'generate');
const LANGUAGES = fs.readdirSync(path.join(GENERATE, 'confessions')).sort();
/** What a sentence is about: the site puts the confessions side by side by these, in this order. */
const SUBJECTS = ['troen', 'treenigheten', 'gud', 'jesus', 'fodsel', 'dod', 'dodsriket', 'oppstandelse', 'himmelfart', 'gjenkomst', 'anden', 'kirken', 'tilgivelse', 'de-dodes-oppstandelse', 'evig-liv'];
interface Part {subject: string; text: string; west?: string; original: string; verses: {bookId: number; chapter: number; verses: number[]}[]}
interface Confession {title: string; tradition: string; year: number; when: string; original: {language: string; edition: string}; introduction: string; sections: {title: string; parts: Part[]}[]}
const read = (lang: string) => new Map(fs.readdirSync(path.join(GENERATE, 'confessions', lang)).filter((f) => f.endsWith('.json')).sort()
    .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(GENERATE, 'confessions', lang, f), 'utf8')) as Confession] as const));
const all = new Map(LANGUAGES.map((l) => [l, read(l)]));
const partsOf = (c: Confession) => c.sections.flatMap((s) => s.parts);

/** What does not change with the language. */
const fixed = (c: Confession) => JSON.stringify([c.tradition, c.year, c.original, c.sections.map((s) => s.parts.map((p) => [p.subject, p.original, p.verses, Boolean(p.west)]))]);

describe('the confessions', () => {
    test('there are some, in bokmål, nynorsk and English', () => expect(LANGUAGES).toEqual(expect.arrayContaining(['en', 'nb', 'nn'])));
    test('the same ones in every language, with the same original, parts and passages', () => {
        const nb = all.get('nb')!;
        for (const [lang, texts] of all) {
            expect([lang, ...texts.keys()]).toEqual([lang, ...nb.keys()]);
            expect([...texts].filter(([id, c]) => fixed(c) !== fixed(nb.get(id)!)).map(([id]) => `${lang}/${id}`)).toEqual([]);
        }
    });
    test('every sentence has its text, its original and a passage', () => {
        const thin = [...all].flatMap(([lang, texts]) => [...texts].flatMap(([id, c]) => partsOf(c).filter((p) => !p.text.trim() || !p.original.trim() || p.verses.length === 0).map((p) => `${lang}/${id}: ${p.text}`)));
        expect(thin).toEqual([]);
    });
    test('every sentence is about a subject the site knows', () => {
        expect([...all.get('nb')!].flatMap(([id, c]) => partsOf(c).filter((p) => !SUBJECTS.includes(p.subject)).map((p) => `${id}: ${p.subject}`))).toEqual([]);
    });
    test('the introduction tells when it was written, and how it came to be', () => {
        expect([...all].flatMap(([lang, texts]) => [...texts].filter(([, c]) => !c.when || c.introduction.split('\n\n').length < 3).map(([id]) => `${lang}/${id}`))).toEqual([]);
    });
    test('every passage is in the Bible', () => {
        const chapter = (book: number, n: number) => {
            const file = path.join(GENERATE, 'bibles_raw', 'osnb', String(book), `${n}.json`);
            return new Set(fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as {verseId: number}[]).map((v) => v.verseId) : []);
        };
        const wrong = [...all.get('nb')!].flatMap(([id, c]) => partsOf(c).flatMap((p) => p.verses.filter((r) => r.verses.length === 0 || r.verses.some((v) => !chapter(r.bookId, r.chapter).has(v))).map((r) => `${id} ${JSON.stringify(r)}`)));
        expect(wrong).toEqual([]);
    });
});
