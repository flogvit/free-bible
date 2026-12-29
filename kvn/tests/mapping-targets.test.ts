/**
 * A mapping never points to a verse the translation does not have. Where the last two verses of a
 * chapter are joined in the text, both go to the one that is there, with `order` (free-bible#18).
 * Reads every mapping that has its text in `generate/bibles_raw`.
 */
import {existsSync, readFileSync} from 'fs';
import {join} from 'path';
import {expect, test} from 'bun:test';
import {listUkvnMappings, loadUkvnMapping} from '../src/ukvn-loader.js';
import {ukvnDecode} from '../src/ukvn-types.js';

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
