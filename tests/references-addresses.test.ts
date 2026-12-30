/**
 * bun test tests/references-addresses.test.ts
 *
 * Every cross reference points to a verse we have, in our numbering (#26, #40). Correct with
 * `bun generate/references.ts --validate --fix --language <lang>`.
 */
import {test, expect, describe} from 'bun:test';
import * as fs from 'fs';
import path from 'path';
import {checkTarget, textToOwnNumbering} from '../generate/references.js';

const ROOT = path.join(import.meta.dir, '..', 'generate', 'references');

describe.each(fs.readdirSync(ROOT).filter((l) => !l.startsWith('.')))('%s', (lang) => {
    test('every address exists here', () => {
        const wrong: string[] = [];
        for (const file of fs.readdirSync(path.join(ROOT, lang), {recursive: true}) as string[]) {
            if (!file.endsWith('.json')) continue;
            const {references} = JSON.parse(fs.readFileSync(path.join(ROOT, lang, file), 'utf-8'));
            for (const r of references ?? []) {
                const {verdict, reason} = checkTarget(r);
                if (verdict !== 'ok') wrong.push(`${file}: ${reason}`);
                if (r.text && textToOwnNumbering(r.text) !== r.text) wrong.push(`${file}: ${r.text}`);
            }
        }
        expect(wrong).toEqual([]);
    }, 60_000);
});
