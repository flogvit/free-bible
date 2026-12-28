/**
 * bun test tests/persons-groups.test.ts
 *
 * A group of people (the apostles, the Pharisees …) is a person file with
 * `kind: "group"` and `members`, the ids of those we know by name. Its verses are
 * tied to the group, not to the word: «disciples» are not always those of Jesus,
 * and «twelve» is not always the apostles.
 */
import {test, expect} from 'bun:test';
import * as fs from 'fs';
import path from 'path';

const GENERATE = path.join(import.meta.dir, '..', 'generate');
const json = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(GENERATE, ...p), 'utf-8'));
const files = fs.readdirSync(path.join(GENERATE, 'persons', 'nb'));
const people = new Map(files.map(f => [f.slice(0, -5), json('persons', 'nb', f)]));
const groups = [...people.values()].filter(p => p.kind === 'group');
const at = (id: string) => (people.get(id).references ?? []).map((r: {bookId: number; chapterId: number; verseId: number}) => `${r.bookId}.${r.chapterId}.${r.verseId}`);

test('every member and everybody beside a group is among the people', () => {
    expect(groups.length).toBeGreaterThan(25);
    const unknown = groups.flatMap(g => [...g.members, ...g.relatedPersons].filter((id: string) => !people.has(id)).map((id: string) => `${g.id}: ${id}`));
    expect(unknown).toEqual([]);
});

test('Norwegian and English have the same groups, members, verses and events', () => {
    for (const g of groups) {
        const en = json('persons', 'en', `${g.id}.json`);
        const ids = (p: typeof en) => [p.kind, p.members, p.relatedPersons, p.references, p.era, p.keyEvents.map((e: {verses: unknown}) => e.verses)];
        expect(ids(en)).toEqual(ids(g));
    }
});

test('every verse of a group is in the Bible', () => {
    const chapters = new Map<string, Set<number>>();
    const versesOf = (book: number, chapter: number) => {
        const key = `${book}/${chapter}`;
        if (!chapters.has(key)) chapters.set(key, new Set(json('bibles_raw', 'osnb', String(book), `${chapter}.json`).map((v: {verseId: number}) => v.verseId)));
        return chapters.get(key)!;
    };
    const gone = groups.flatMap(g => [
        ...(g.references ?? []).filter((r: any) => !versesOf(r.bookId, r.chapterId).has(r.verseId)),
        ...g.keyEvents.flatMap((e: any) => e.verses.flatMap((v: any) => v.verses.filter((n: number) => !versesOf(v.bookId, v.chapter).has(n)))),
    ].map(r => `${g.id}: ${JSON.stringify(r)}`));
    expect(gone).toEqual([]);
});

test('the word alone does not decide', () => {
    // Luke 17 has all three.
    expect(at('disiplene')).toEqual(expect.arrayContaining(['42.17.1', '42.17.22']));
    expect(at('de-tolv-apostlene')).toContain('42.17.5');
    expect(at('fariseerne')).toContain('42.17.20');
    // The disciples of John, of the Pharisees and of Moses are not those of Jesus.
    for (const verse of ['40.11.2', '42.7.18', '43.1.35', '40.22.16', '43.9.28']) expect(at('disiplene')).not.toContain(verse);
    expect(at('johannes-disipler')).toContain('43.1.35');
    // Twelve years, twelve baskets, and the apostles Barnabas and Paul.
    for (const verse of ['41.5.25', '41.6.43', '44.14.14']) expect(at('de-tolv-apostlene')).not.toContain(verse);
});
