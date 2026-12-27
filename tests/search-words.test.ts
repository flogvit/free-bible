/**
 * bun test
 *
 * `generate/search_words/` is written by hand (docs/supporting-material.md), so
 * nothing but this notices a verse or a story that does not exist, or a passage
 * that lacks its name in one language.
 */
import {describe, expect, test} from 'bun:test';
import {existsSync, readdirSync, readFileSync} from 'fs';
import path from 'path';

const GENERATE = path.join(import.meta.dir, '..', 'generate');
const DIR = path.join(GENERATE, 'search_words');
const read = <T>(...file: string[]): T => JSON.parse(readFileSync(path.join(...file), 'utf-8')) as T;

interface Passage { book: number; chapter: number; from?: number; to?: number; story?: string }
interface Words { endings: string[]; common: string[]; same: string[][]; names: Record<string, string[]> }

const passages = read<Record<string, Passage>>(DIR, 'passages.json');
const languages = readdirSync(DIR).filter(f => f !== 'passages.json').map(f => path.basename(f, '.json')).sort();

test('the eight languages of the site', () => {
    expect(languages).toEqual(['de', 'en', 'es', 'fi', 'fr', 'nb', 'nn', 'sv']);
});

test('every passage is in the Bible, and its story is about it', () => {
    const wrong: string[] = [];
    for (const [id, p] of Object.entries(passages)) {
        const file = path.join(GENERATE, 'bibles_raw', 'osnb', String(p.book), `${p.chapter}.json`);
        if (!existsSync(file)) { wrong.push(`${id}: no chapter ${p.book}:${p.chapter}`); continue; }
        const last = read<unknown[]>(file).length;
        if (p.from !== undefined && !(p.from >= 1 && p.to! >= p.from && p.to! <= last)) wrong.push(`${id}: ${p.from}-${p.to} of ${last}`);
        if (!p.story) continue;
        const story = path.join(GENERATE, 'stories', 'nb', `${p.story}.json`);
        if (!existsSync(story)) { wrong.push(`${id}: no story ${p.story}`); continue; }
        const about = read<{references: {bookId: number; chapterId?: number; startChapter?: number}[]}>(story).references;
        if (!about.some(r => r.bookId === p.book)) wrong.push(`${id}: ${p.story} is about ${JSON.stringify(about)}`);
    }
    expect(wrong).toEqual([]);
});

describe.each(languages)('%s', lang => {
    const words = read<Words>(DIR, `${lang}.json`);

    test('a name for every passage, and none for another', () => {
        expect(Object.keys(words.names)).toEqual(Object.keys(passages));
        expect(Object.entries(words.names).filter(([, n]) => !n.length || n.some(x => !x.trim() || x !== x.trim()))).toEqual([]);
    });

    test('a name belongs to one passage', () => {
        const owner = new Map<string, string>();
        const twice: string[] = [];
        for (const [id, names] of Object.entries(words.names)) {
            for (const name of names.map(n => n.toLowerCase())) {
                if (owner.has(name)) twice.push(`${name}: ${owner.get(name)} and ${id}`);
                owner.set(name, id);
            }
        }
        expect(twice).toEqual([]);
    });

    test('the words are single words in small letters, two or more that mean the same', () => {
        const wrong = [...words.same.flat(), ...words.common, ...words.endings].filter(w => /\s/.test(w) || w !== w.toLowerCase() || !w);
        expect(wrong).toEqual([]);
        expect(words.same.filter(g => g.length < 2 || new Set(g).size < g.length)).toEqual([]);
        // A word that says nothing about what is looked for cannot mean the same as one that does.
        expect(words.same.flat().filter(w => words.common.includes(w))).toEqual([]);
    });
});
