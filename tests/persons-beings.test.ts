/**
 * bun test tests/persons-beings.test.ts
 *
 * God, the Holy Spirit, the angels, Satan and the idols are not people with a
 * role and a life (#216): `kind` says what the article is about.
 *   god    God and the Holy Spirit, and nobody else (Jesus is among the people)
 *   angel  created by God; never «eternal»
 *   satan  only Satan
 *   idol   no god
 * And a role is something the Bible says of somebody: a name in a list has none.
 */
import {test, expect} from 'bun:test';
import * as fs from 'fs';
import path from 'path';

const DIR = path.join(import.meta.dir, '..', 'generate', 'persons');
const read = (lang: string) => new Map(fs.readdirSync(path.join(DIR, lang)).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(DIR, lang, f), 'utf-8'))]));
const [nb, en] = [read('nb'), read('en')];
const of = (kind: string) => [...nb.values()].filter(p => p.kind === kind).map(p => p.id).sort();
const KINDS = [undefined, 'group', 'god', 'angel', 'satan', 'idol'];

test('every kind is known, and the same in both languages', () => {
    expect([...nb.values()].filter(p => !KINDS.includes(p.kind) || en.get(p.id).kind !== p.kind).map(p => p.id)).toEqual([]);
    expect(of('god')).toEqual(['den-hellige-and', 'gud']);
    expect(of('satan')).toEqual(['satan']);
    for (const id of ['gabriel', 'mikael', 'herrens-engel']) expect(of('angel')).toContain(id);
    for (const id of ['baal-sebub', 'molok', 'marduk', 'artemis']) expect(of('idol')).toContain(id);
    expect(nb.get('jesus').kind).toBeUndefined();
});

test('they have no roles and no lifespan: only God is eternal, and he is no leader', () => {
    const wrong = [nb, en].flatMap(all => [...all.values()]).filter(p => p.kind && p.kind !== 'group' && (p.roles.length || p.lifespan));
    expect(wrong.map(p => p.id)).toEqual([]);
});

test('the names of Satan are his, and not those of the idol of Ekron', () => {
    for (const all of [nb, en]) expect(all.get('baal-sebub').aliases.filter((a: string) => /djevel|devil|lucifer|onde|evil|frister|tempter/i.test(a))).toEqual([]);
    const at = (id: string) => nb.get(id).references.map((r: {bookId: number; chapterId: number; verseId: number}) => `${r.bookId}.${r.chapterId}.${r.verseId}`);
    expect(at('satan')).toEqual(expect.arrayContaining(['18.1.7', '40.4.1', '66.20.10']));
    expect(at('baal-sebub')).not.toContain('40.4.1');
});

test('a role is not filled in for the sake of the field, and nobody has one in only one language', () => {
    const roles = (p: {roles: string[]}) => p.roles.length;
    expect([...nb.values()].filter(p => roles(p) !== roles(en.get(p.id))).map(p => p.id)).toEqual([]);
    expect([...nb.values()].filter(p => p.roles.includes('leder')).length).toBeLessThan(40);
});
