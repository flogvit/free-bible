// Four series of devotions had fields the translation did not know, and their text went into the
// Spanish files as it was, in Norwegian. A text that is the same in both languages is one nobody translated.
import {expect, test} from 'bun:test';
import * as fs from 'fs';
import * as path from 'path';

const GENERATE = path.join(import.meta.dir, '../generate');
/** Two small Norwegian words, and a space between: a sentence, not a name or an address. */
const NORWEGIAN = /(?<!\p{L})(og|ikke|som|det|til|jeg|han|av|på|er|med|har)(?!\p{L}).*\s.*(?<!\p{L})(og|ikke|som|det|til|jeg|han|av|på|er|med|har)(?!\p{L})/iu;
const sentences = (o: unknown): string[] => typeof o === 'string' ? (NORWEGIAN.test(o) && !/\b(el|la|los|de|que)\b/.test(o) && o.includes(' ') ? [o] : []) : o && typeof o === 'object' ? Object.values(o).flatMap(sentences) : [];

test('no Norwegian sentence stands in the Spanish files', () => {
    const wrong: string[] = [];
    for (const kind of fs.readdirSync(GENERATE)) {
        const folder = path.join(GENERATE, kind, 'es');
        if (!fs.existsSync(folder)) continue;
        for (const file of (fs.readdirSync(folder, {recursive: true}) as string[]).filter((name) => name.endsWith('.json')))
            for (const text of sentences(JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8')))) wrong.push(`${kind}/${file}: ${text.slice(0, 80)}`);
    }
    expect(wrong).toEqual([]);
});
