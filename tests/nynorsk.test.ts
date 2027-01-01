/**
 * bun test tests/nynorsk.test.ts
 *
 * The supporting material in nynorsk (#229). It comes step by step: the site has bokmål
 * for what is not there (bible.flogvit.com#467). What is there has the same structure, passages, numbers and ids as in bokmål, and no bokmål left.
 */
import {test, expect, describe} from 'bun:test';
import * as fs from 'fs';
import path from 'path';

const ROOT = path.join(import.meta.dir, '..', 'generate');
const filesOf = (dir: string) => fs.existsSync(dir)
    ? (fs.readdirSync(dir, {recursive: true}) as string[]).filter((f) => /\.(json|md|txt)$/.test(f) && !path.basename(f).startsWith('.')).sort() : [];
/** What the site does not read is not translated. */
const KINDS = [...fs.readdirSync(ROOT), 'word4word/sblgnt', 'word4word/tanach'].filter((k) => fs.existsSync(path.join(ROOT, k, 'nn')) && fs.existsSync(path.join(ROOT, k, 'nb')));

/** The site reads these in one language at a time. */
const WHOLE = ['timeline', 'daily_verse', 'reading_plans', 'gospel_parallels', 'prophecies'];

const BOKMAAL = /(?<![\p{L}-])(ikke|jeg|hun|hva|hvem|hvor|hvordan|noe|noen|fra|være|ble|deres|sønn|sønnen|sønner|datter|øverstepresten|disiplene|kjærlighet|menneskesønnen|kapitlet)(?![\p{L}-])/iu;
/** Everything but the words: ids, passages, numbers, and which texts there are. What people search for (`alsoCalled`) is its own list in each language. */
const shape = (o: unknown): unknown => typeof o === 'string' ? [(o.match(/\d+/g) ?? []).sort().join(' '), o.split('\n\n').length, o.trim() !== '']
    : Array.isArray(o) ? o.map(shape)
    : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([k]) => !/^(_?versions|alsoCalled)$/.test(k)).map(([k, v]) => [k, /^(id|slug|category|group|section|personId|date|ref|source)$/.test(k) ? v : shape(v)])) : o;

test('the people are there', () => expect(KINDS).toContain('persons'));
describe.each(KINDS)('%s', (kind) => {
    const [nb, nn] = ['nb', 'nn'].map((l) => path.join(ROOT, kind, l)) as [string, string];
    const read = (dir: string, f: string) => fs.readFileSync(path.join(dir, f), 'utf-8').trim();
    const open = (dir: string, f: string) => (f.endsWith('.json') ? JSON.parse(read(dir, f)) : read(dir, f));
    test('no file that bokmål does not have', () => { const bokmaal = new Set(filesOf(nb)); expect(filesOf(nn).filter((f) => !bokmaal.has(f))).toEqual([]); });
    if (WHOLE.includes(kind)) test('all of it, or nothing', () => expect(filesOf(nn)).toEqual(filesOf(nb)));
    test('what is not words is the same', () => {
        // An important word stands as in our Bible in the language: «666» in osnb is «seks hundre og sekstiseks» in osnn.
        const compared = (dir: string, f: string) => { const o = open(dir, f); return JSON.stringify(shape(kind === 'important_words' ? o.map((w: {explanation: string}) => w.explanation) : o)); };
        expect(filesOf(nn).filter((f) => compared(nn, f) !== compared(nb, f))).toEqual([]);
    });
    test('no bokmål is left', () => {
        // An id is not a text: «disiplene». Nor is the original of a confession nynorsk: «datter» is Dutch for «that there».
        const textsIn = (o: unknown): string[] => typeof o === 'string' ? (/^[a-z0-9-]+$/.test(o) ? [] : [o]) : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => k === 'original' ? [] : textsIn(v)) : [];
        const found = filesOf(nn).flatMap((f) => textsIn(open(nn, f)).flatMap((t) => { const m = BOKMAAL.exec(t); return m ? [`${f}: ${t.slice(Math.max(0, m.index - 30), m.index + 30)}`] : []; }));
        expect(found).toEqual([]);
    });
});
