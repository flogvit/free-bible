/**
 * A mapping never points to a verse the translation does not have. Where the last two verses of a
 * chapter are joined in the text, both go to the one that is there, with `order` (free-bible#18).
 * And in the editions of the site no verse of the text is left without a verse in osmain: then the chapter
 * is one verse out before it.
 * Reads every mapping that has its text in `generate/bibles_raw`.
 */
import {existsSync, readdirSync, readFileSync} from 'fs';
import {join} from 'path';
import {expect, test} from 'bun:test';
import {listUkvnMappings, loadUkvnMapping} from '../src/ukvn-loader.js';
import {UkvnMapper} from '../src/ukvn-mapper.js';
import {ukvnDecode, ukvnEncode} from '../src/ukvn-types.js';

const RAW = join(import.meta.dirname, '../../generate/bibles_raw');
/** Protected in Norway and not on the site: whether it stays is free-bible#134. */
const LEFT_OUT = ['norwegian1921'];

for (const id of listUkvnMappings().filter((name) => !LEFT_OUT.includes(name) && existsSync(join(RAW, name)))) {
    test(`${id}: every verse the mapping points to is in the text`, () => {
        const chapters = new Map<string, Set<number>>(), missing: string[] = [];
        for (const entry of loadUkvnMapping(id).map) {
            const at = ukvnDecode(entry.tkvnFrom), file = join(RAW, id, `${at.book}`, `${at.chapter}.json`);
            if (!chapters.has(file)) chapters.set(file, new Set(existsSync(file) ? (JSON.parse(readFileSync(file, 'utf-8')) as {verseId: number}[]).map((v) => v.verseId) : []));
            if (!chapters.get(file)!.has(at.verse)) missing.push(`${entry.kvnRef} -> ${entry.tkvnRef}`);
        }
        expect(missing).toEqual([]);
    });
}

type Raw = {verseId: number; text: string}[];
function* versesOf(id: string): Generator<{book: number; chapter: number; verse: number; text: string}> {
    for (const book of readdirSync(join(RAW, id)).filter((name) => /^\d+$/.test(name))) for (const file of readdirSync(join(RAW, id, book)).filter((name) => /^\d+\.json$/.test(name)))
        for (const v of JSON.parse(readFileSync(join(RAW, id, book, file), 'utf-8')) as Raw) yield {book: Number(book), chapter: parseInt(file), verse: v.verseId, text: v.text};
}
/** Read in place 2026-12-29; a new edition is added when it is read. */
const READ = ['hebrew', 'wlc', 'tanach', 'martin', 'he_modern', 'elberfelder_1871', 'elberfelder_1905', 'dnb30', 'kjv', 'osnb', 'osnn', 'osen', 'oses', 'luther_1912', 'segond_1910', 'synodal', 'finn'];
test('every verse of the text has a verse in osmain', () => {
    const osmain = new Set([...versesOf('osmain')].map((v) => ukvnEncode(v.book, v.chapter, v.verse)));
    for (const id of READ) {
        const mapper = new UkvnMapper(loadUkvnMapping(id));
        const lost = [...versesOf(id)].filter((v) => v.text.trim() && !osmain.has(Math.floor(mapper.toKvn(ukvnEncode(v.book, v.chapter, v.verse)) / 16) * 16));
        expect({id, lost: lost.map((v) => `${v.book}:${v.chapter}:${v.verse}`)}).toEqual({id, lost: []});
    }
});
