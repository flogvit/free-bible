import {describe, expect, test} from 'bun:test';
import * as fs from 'fs';
import path from 'path';
import {rows} from '../generate/bibel2026.js';
import {books} from '../generate/constants.js';

const RAW = path.join(import.meta.dirname, '..', 'generate', 'bibles_raw');
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(RAW, file), 'utf8'));

test('a row of the spreadsheet is read as it stands', () => {
    expect(rows('<row r="2"><c r="A2" t="inlineStr"><is><t>F&#248;rste &amp;lt;</t></is></c><c r="B2"/><c r="C2" t="n"><v>1</v></c></row>'))
        .toEqual([{A: 'Første &lt;', B: '', C: '1'}]);
});

describe('the Kingdom Holding translation (#309)', () => {
    const chapters = books.flatMap(b => Array.from({length: b.chapters}, (_, i) => `${b.id}/${i + 1}`));
    test('has every chapter, and as many verses as the publisher says', () => {
        const verses = chapters.flatMap(c => read(`bibel2026/${c}.json`));
        expect(verses.length).toBe(31155);
        expect(verses.filter(v => !v.text.trim())).toEqual([]);
    });
    test('has a link to the audiobook for every chapter', () => {
        expect(Object.keys(read('bibel2026/audio.json').chapters)).toEqual(chapters.map(c => c.replace('/', '-')));
    });
    test('has the verse numbers of osnb: an Old Testament with others would be shown beside the wrong verses', () => {
        const numbers = (id: string, c: string) => read(`${id}/${c}.json`).map((v: {verseId: number}) => v.verseId).join();
        expect(chapters.filter(c => Number(c.split('/')[0]) < 40 && numbers('bibel2026', c) !== numbers('osnb', c))).toEqual([]);
    });
});

describe('audio.json', () => {
    for (const id of fs.readdirSync(RAW).filter(d => fs.existsSync(path.join(RAW, d, 'audio.json')))) {
        test(`${id}: links to Spotify, each chapter once`, () => {
            const audio = read(`${id}/audio.json`), links = Object.entries<string>(audio.chapters);
            expect(audio.provider).toBe('spotify');
            expect(audio.url).toMatch(/^https:\/\/open\.spotify\.com\/show\/\w{22}$/);
            for (const [key, url] of links) {
                expect(key).toMatch(/^\d+-\d+$/);
                expect(fs.existsSync(path.join(RAW, id, `${key.replace('-', '/')}.json`))).toBe(true);
                expect(url).toMatch(/^https:\/\/open\.spotify\.com\/episode\/\w{22}$/);
            }
            expect(new Set(links.map(l => l[1])).size).toBe(links.length);
        });
    }
});
