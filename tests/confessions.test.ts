// The confessions of the churches (flogvit/bible.flogvit.com#668): the same in every language,
// every passage in the Bible, and the original beside each sentence, so a translation can be checked.
import {describe, expect, test} from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';

const GENERATE = path.join(import.meta.dir, '..', 'generate');
const LANGUAGES = fs.readdirSync(path.join(GENERATE, 'confessions')).sort();
/** What a sentence is about: the site puts the confessions side by side by these, in this order. */
const SUBJECTS = ['troen', 'skriften', 'treenigheten', 'gud', 'utvelgelsen', 'synden', 'frivilje', 'jesus', 'fodsel', 'dod', 'dodsriket', 'oppstandelse', 'himmelfart', 'gjenkomst', 'anden', 'rettferdig', 'gjerninger', 'kirken', 'embetet', 'skikker', 'helgener', 'tilgivelse', 'de-dodes-oppstandelse', 'evig-liv', 'budene', 'bonnen', 'sakramentene', 'dapen', 'omvendelse', 'skriftemal', 'nattverden', 'hverdagen', 'ekteskapet', 'klosterliv', 'dagen'];
const TRADITIONS = ['felles', 'katolsk', 'ortodoks', 'luthersk', 'reformert', 'anglikansk', 'metodistisk', 'baptistisk', 'mennonittisk', 'pinse'];
/** What git calls a file of 0 bytes. */
const EMPTY_BLOB = 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391';
interface Part {subject?: string; heading?: string; question?: string; text: string; west?: string; original: string; verses: {bookId: number; chapter: number; verses: number[]}[]}
interface Confession {title: string; tradition: string; year: number; when: string; original: {language: string; edition: string}; introduction: string; sections: {title: string; lead?: string; preface?: true; parts: Part[]}[]}
const read = (lang: string) => new Map(fs.readdirSync(path.join(GENERATE, 'confessions', lang)).filter((f) => f.endsWith('.json')).sort()
    .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(GENERATE, 'confessions', lang, f), 'utf8')) as Confession] as const));
const all = new Map(LANGUAGES.map((l) => [l, read(l)]));
const partsOf = (c: Confession) => c.sections.flatMap((s) => s.parts);

/** What does not change with the language. */
const fixed = (c: Confession) => JSON.stringify([c.tradition, c.year, c.original, c.sections.map((s) => [Boolean(s.lead), s.preface, s.parts.map((p) => [p.subject, p.original, p.verses, Boolean(p.west), Boolean(p.heading), Boolean(p.question)])])]);

describe('the confessions', () => {
    test('there are some, in bokmål, nynorsk and English', () => expect(LANGUAGES).toEqual(expect.arrayContaining(['en', 'nb', 'nn'])));
    test('every confession in git has something in it', () => {
        const sizes = Bun.spawnSync(['git', 'ls-files', '-s', 'generate/confessions'], {cwd: path.join(GENERATE, '..')}).stdout.toString().split('\n').filter(Boolean);
        expect(sizes.length).toBeGreaterThan(0);
        expect(sizes.filter((l) => l.includes(EMPTY_BLOB)).map((l) => l.split('\t')[1])).toEqual([]); // what is committed, not what lies on the disk
    });
    test('the same ones in every language, with the same original, parts and passages', () => {
        const nb = all.get('nb')!;
        for (const [lang, texts] of all) {
            expect([lang, ...texts.keys()]).toEqual([lang, ...nb.keys()]);
            expect([...texts].filter(([id, c]) => fixed(c) !== fixed(nb.get(id)!)).map(([id]) => `${lang}/${id}`)).toEqual([]);
        }
    });
    test('every sentence has its text, its original and a passage, and what is in a preface the first two', () => {
        const thin = [...all].flatMap(([lang, texts]) => [...texts].flatMap(([id, c]) => c.sections.flatMap((s) => s.parts.filter((p) => !p.text.trim() || !p.original.trim() || (!s.preface && p.verses.length === 0))).map((p) => `${lang}/${id}: ${p.text}`)));
        expect(thin).toEqual([]);
    });
    test('every sentence is about a subject the site knows', () => {
        expect([...all.get('nb')!].flatMap(([id, c]) => c.sections.flatMap((s) => s.parts.filter((p) => s.preface ? p.subject : !SUBJECTS.includes(p.subject!))).map((p) => `${id}: ${p.subject}`))).toEqual([]);
        expect([...all.get('nb')!].filter(([, c]) => !TRADITIONS.includes(c.tradition)).map(([id]) => id)).toEqual([]);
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
