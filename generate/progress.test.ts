import {describe, expect, test} from 'bun:test';
import {existsSync, readdirSync, readFileSync} from 'fs';
import {join} from 'path';
import {KINDS, measure, NOT_READ, PROGRESS_LANGUAGES, progressIn, progressTable, withProgress} from './progress.js';

const readme = readFileSync(join(import.meta.dir, '../README.md'), 'utf-8');
/** A percentage may be behind by a few files; what is started and what is finished may not. */
const states = (table: string) => table.replace(/\d+ %/g, 'some').replace(/\| [\d,]+ (\w+) \|$/gm, '| $1 |');

describe('the progress of each language in the README', () => {
    test('says what is started and what is finished', () => {
        const now = states(progressTable(measure(import.meta.dir)));
        if (states(progressIn(readme)) !== now) throw new Error('The README is behind: run `bun generate/build-status.ts` and commit README.md');
    }, 60_000);

    test('has every kind of material that is written per language', () => {
        const known = [...KINDS.flatMap(k => k.dirs ?? []), ...NOT_READ, 'commentary_work'];
        const found = readdirSync(import.meta.dir, {withFileTypes: true})
            .filter(e => e.isDirectory() && existsSync(join(import.meta.dir, e.name, 'nb'))).map(e => e.name);
        expect(found.filter(d => !known.includes(d))).toEqual([]);
    });

    test('calls nothing finished while a file is missing', () => {
        const row = (n: number) => progressTable([{title: 'x', unit: 'files', whole: 1000, have: PROGRESS_LANGUAGES.map(() => n)}]);
        expect(row(1000)).toContain('| ✓ |');
        expect(row(999)).toContain('| 99 % |');
        expect(row(1)).toContain('| 1 % |');
        expect(row(0)).toContain('| – |');
    });

    test('touches only what stands between the marks', () => {
        expect(withProgress(readme, progressIn(readme))).toBe(readme);
        expect(() => withProgress('no marks', 'x')).toThrow();
    });
});
