// The themes and the longer articles (#225, #226): real text, the same in both
// languages, every passage in the Bible, and written from the faith of the church.
import {describe, expect, test} from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';

const GENERATE = path.join(import.meta.dir, '..', 'generate');
const GROUPS = ['gud', 'jesus', 'frelse', 'menigheten', 'liv-med-gud', 'hverdag', 'vanskelig', 'siste-tid', 'personer'];
type Verses = {bookId: number; chapter: number; verses: number[]}[];
const read = (kind: string, lang: string) => new Map(fs.readdirSync(path.join(GENERATE, kind, lang)).filter((f) => f.endsWith('.json'))
    .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(GENERATE, kind, lang, f), 'utf8'))] as const));
const chapters = new Map<string, Set<number>>();
const inBible = ({bookId, chapter, verses}: Verses[number]) => {
    const key = `${bookId}/${chapter}`;
    if (!chapters.has(key)) {
        const file = path.join(GENERATE, 'bibles_raw', 'osnb', `${key}.json`);
        chapters.set(key, new Set(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).map((v: {verseId: number}) => v.verseId) : []));
    }
    return verses.length > 0 && verses.every((v) => chapters.get(key)!.has(v));
};
// Views from outside the faith do not belong here (Vegard 2026-12-28).
const OUTSIDE = /\b(mange|noen|flere|de fleste) (forskere|bibelforskere)\b|\bforskere (er|mener|tror|regner)\b|\b(many|some|most) (critical )?scholars\b|\bscholars (are|believe|think|disagree)\b|kildekriti|source criticism/i;

const [nb, en] = [read('themes', 'nb'), read('themes', 'en')];
const [personsNb, personsEn] = [read('persons', 'nb'), read('persons', 'en')];

describe('themes', () => {
    test('the same ones in both languages, with the same passages', () => {
        expect([...en.keys()].sort()).toEqual([...nb.keys()].sort());
        const passages = (t: {sections: {verses: Verses}[]}) => t.sections.map((s) => s.verses);
        expect([...nb].filter(([id, t]) => JSON.stringify(passages(t)) !== JSON.stringify(passages(en.get(id)))).map(([id]) => id)).toEqual([]);
    });
    test('each is in a group the site knows, and has text to read in every section', () => {
        const thin = [...nb, ...en].filter(([, t]) => !GROUPS.includes(t.group) || t.introduction.length < 120 || t.sections.length < 5 || t.sections.some((s: {description: string}) => s.description.length < 300));
        expect(thin.map(([id]) => id)).toEqual([]);
    });
    test('every passage is in the Bible', () => {
        expect([...nb].flatMap(([id, t]) => t.sections.flatMap((s: {verses: Verses}) => s.verses.filter((v) => !inBible(v)).map((v) => `${id} ${JSON.stringify(v)}`)))).toEqual([]);
    });
});

describe('the longer articles about people', () => {
    /** His life is told in the books of the Maccabees, which are not among the 66: some parts have no passage here. */
    const OUTSIDE = 'simeon-makkabeus';
    const long = [...personsNb].filter(([, p]) => p.article);
    test('those the Bible tells most about have one', () => {
        expect(['david', 'moses', 'jesus', 'paulus', 'abraham', 'peter', 'josef-gt'].filter((id) => !personsNb.get(id)?.article)).toEqual([]);
    });
    test('the same in both languages, and every passage is in the Bible', () => {
        const wrong = long.filter(([id, p]) => JSON.stringify(p.article.map((s: {verses: Verses}) => s.verses)) !== JSON.stringify(personsEn.get(id)?.article?.map((s: {verses: Verses}) => s.verses))
            || p.article.some((s: {verses: Verses}) => (s.verses.length === 0 && id !== OUTSIDE) || s.verses.some((v) => !inBible(v))));
        expect(wrong.map(([id]) => id)).toEqual([]);
    });
    test('Jesus has no roles', () => {
        expect([personsNb.get('jesus').roles, personsEn.get('jesus').roles]).toEqual([[], []]);
    });
});

test('nothing is told from outside the faith', () => {
    const text = (d: object) => JSON.stringify({...d, versions: undefined});
    expect([...nb, ...en, ...personsNb, ...personsEn].filter(([, d]) => OUTSIDE.test(text(d))).map(([id]) => id)).toEqual([]);
});

// The bokmål themes send the reader to Norwegian helplines. A translation has to give one the reader can call.
const NORWEGIAN_HELP = /Mental Helse|Kirkens SOS|Kreftforeningen|RUSinfo|\bNav\b|\bLEVE\b|gjeldsordning|116 123|116 006|55 55 33 39|22 40 00 40|21 49 49 21|22 36 17 00|90 90 48 48|915 08 588/;
test.each(fs.readdirSync(path.join(GENERATE, 'themes')).filter((l) => !['nb', 'nn', 'en'].includes(l)))('themes in %s give no Norwegian helpline and have search words of their own', (lang) => {
    const themes = read('themes', lang);
    expect([...themes].filter(([, t]) => NORWEGIAN_HELP.test(JSON.stringify(t))).map(([id]) => id)).toEqual([]);
    expect([...themes].filter(([id, t]) => t.alsoCalled && t.alsoCalled.join() === nb.get(id).alsoCalled?.join()).map(([id]) => id)).toEqual([]);
});
