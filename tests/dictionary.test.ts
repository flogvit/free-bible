// The Bible dictionary (#302): whole articles, passages and quotations that are in our own
// Bible text, and the words beside the chapters that lead to an article.
import {bestSound, plainSound} from '../generate/dictionary-sounds';
import {describe, expect, test} from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {concepts, faults, type Article} from '../generate/dictionary.js';

const GENERATE = path.join(import.meta.dir, '..', 'generate');
const read = (...parts: string[]) => JSON.parse(fs.readFileSync(path.join(GENERATE, ...parts), 'utf8'));
const files = (...parts: string[]) => fs.readdirSync(path.join(GENERATE, ...parts)).filter((f) => f.endsWith('.json'));
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');

const all = concepts();
const articles = new Map<string, Article>(files('dictionary', 'nb').map((f) => [f.slice(0, -5), read('dictionary', 'nb', f)]));
const verses = new Map<string, string>();
for (let book = 1; book <= 66; book++) {
    for (const f of files('bibles_raw', 'osnb', String(book))) {
        for (const v of read('bibles_raw', 'osnb', String(book), f) as {verseId: number; text: string}[]) verses.set(`${book}:${f.slice(0, -5)}:${v.verseId}`, v.text);
    }
}
const bible = plain([...verses.values()].join(' '));

describe('the Bible dictionary', () => {
    test('every article has its concept, and every concept its own id and a pattern that can be read', () => {
        const ids = all.map((c) => c.id);
        expect([...articles.keys()].filter((id) => !ids.includes(id))).toEqual([]);
        expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
        for (const c of all) expect(() => new RegExp(c.stem, 'iu')).not.toThrow();
    });

    test('the articles are whole, and their passages are in the Bible', () => {
        const wrong = all.filter((c) => articles.has(c.id)).flatMap((c) => faults(articles.get(c.id)!, (b, ch, v) => verses.has(`${b}:${ch}:${v}`), c.strongs).map((f) => `${c.id}: ${f}`));
        expect(wrong).toEqual([]);
    });

    test('what an article leads to is there', () => {
        const wrong = [...articles].flatMap(([id, a]) => [
            ...a.related.filter((r) => r === id || !all.some((c) => c.id === r)).map((r) => `${id}: ${r}`),
            ...(a.theme && !fs.existsSync(path.join(GENERATE, 'themes', 'nb', `${a.theme}.json`)) ? [`${id}: the theme ${a.theme}`] : []),
        ]);
        expect(wrong).toEqual([]);
    });

    // A phrase in its dictionary form is not a quotation, and is written here.
    test('what is quoted stands so in our translation', () => {
        // Up to five words may also be what a Hebrew word means («paktens herre» for Baal-Berit).
        // A hymn, the creed, a saying, and what a word means.
        const OTHER = ['Vår Gud han er så fast en borg', 'de som gjør tjeneste i huset', 'Jeg tror på Gud Fader, den allmektige.', 'brønnen til Den levende som ser meg',
            'setter sitt lys under en skjeppe', 'unnfanget ved Den hellige ånd, født av jomfru Maria'];
        const wrong = [...articles].flatMap(([id, a]) => [a.introduction, ...a.sections.map((s) => s.description)]
            .flatMap((t) => [...t.matchAll(/«([^»]+)»/g)].map((m) => m[1]!))
            .filter((q) => q.split(' ').length > 5 && !OTHER.includes(q) && !bible.includes(plain(q).trim())).map((q) => `${id}: ${q}`));
        expect(wrong).toEqual([]);
    });

    test('a word sounds the same in every article', () => {
        expect(['ke-a-RA', 'giv-ON', 'TRY-bli-on', 'ruach', 'riv (med lang i)', "sja'ar"].map(plainSound)).toEqual(['keará', 'givón', 'trýblion', 'ruakh', 'riv', "sja'ar"]);
        expect(bestSound(['ruakh', 'rúakh', 'rúakh', 'ruakh'])).toBe('rúakh');
        const sounds = new Map<string, Set<string>>();
        for (const a of articles.values()) for (const o of a.original) {
            const k = `${o.strongs} ${o.word}`;
            sounds.set(k, (sounds.get(k) ?? new Set()).add(o.sound));
        }
        expect([...sounds].filter(([, s]) => s.size > 1).map(([k, s]) => `${k}: ${[...s].join(', ')}`)).toEqual([]);
    });

    test('a word that is a person leads to a person we have, the same one in every language', () => {
        const people = new Set(files('persons', 'nb').map((f) => f.slice(0, -5))), wrong: string[] = [];
        for (const f of files('important_words', 'nb')) {
            const [nb, ...others] = ['nb', 'nn', 'en'].map((l) => (read('important_words', l, f) as {person?: string; article?: string}[]));
            for (const w of nb!) if (w.person && (!people.has(w.person) || w.article)) wrong.push(`${f}: ${w.person}`);
            for (const o of others) if (o.some((w, i) => w.person !== nb![i]!.person)) wrong.push(`${f}: not the same in every language`);
        }
        expect(wrong).toEqual([]);
    });

    test('a word beside a chapter leads to an article that is there, the same one in every language', () => {
        const wrong: string[] = [], led = new Set<string>();
        for (const f of files('important_words', 'nb')) {
            const [nb, ...others] = ['nb', 'nn', 'en'].map((l) => (read('important_words', l, f) as {article?: string}[]).map((w) => w.article ?? null));
            for (const id of nb!) if (id) { led.add(id); if (!articles.has(id)) wrong.push(`${f}: ${id}`); }
            for (const o of others) if (JSON.stringify(o) !== JSON.stringify(nb)) wrong.push(`${f}: not the same in every language`);
        }
        expect(wrong).toEqual([]);
        expect([...articles.keys()].filter((id) => !led.has(id))).toEqual([]);
    });
});
