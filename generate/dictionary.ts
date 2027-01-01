/**
 * The Bible dictionary (#302): one article for each concept in the lists of important words.
 *
 * `dictionary/concepts.json` says which concepts there are; `dictionary/<language>/<id>.json` is the article;
 * an entry in `important_words` that is the concept gets `"article": "<id>"` in every language.
 * Claude writes from the verses where the word stands in our own Bible, and reads what it wrote once more as
 * one who did not write it. It runs through `claude -p` on a subscription, with no API bill.
 */
import './env.js';
import * as fs from 'fs';
import path from 'path';
import {askClaude, usage, week} from './check-prompts.js';
import {COMMON_FLAGS, formatHelp, parseArgs, type FlagSpec} from './cli.js';
import {books, getBookName} from './constants.js';
import {fileExists, readRawChapter} from './lib.js';

export interface Concept {id: string; title: string; stem: string; strongs: string[]; theme?: string; words?: string[]}
export interface Passage {bookId: number; chapter: number; verses: number[]}
export interface Article {
    title: string;
    introduction: string;
    original: {language: 'hebrew' | 'aramaic' | 'greek'; word: string; sound: string; strongs: string; meaning: string}[];
    sections: {title: string; description: string; verses: Passage[]}[];
    /** A theme that says more about the same. */
    theme?: string;
    /** Other articles here that belong to it. */
    related: string[];
}
interface Entry {word: string; explanation: string; article?: string}

const MODEL = 'claude-opus-5-6', HERE = import.meta.dirname, WORDS = ['nb', 'nn', 'en'] as const;
const read = <T>(...at: string[]): T => JSON.parse(fs.readFileSync(path.join(HERE, ...at), 'utf8')) as T;
const write = (data: object, ...at: string[]) => fs.writeFileSync(path.join(HERE, ...at), JSON.stringify(data, null, 2) + '\n');
export const concepts = (): Concept[] => read('dictionary', 'concepts.json');
const keys = books.flatMap(b => Array.from({length: b.chapters}, (_, i) => [b.id, i + 1] as const));

interface Verse {bookId: number; chapter: number; verse: number; text: string}
const verses = (bible: string): Verse[] => keys.flatMap(([bookId, chapter]) =>
    (readRawChapter(bible, bookId, chapter) ?? []).map(v => ({bookId, chapter, verse: v.verseId, text: v.text.split('\n\n[^')[0]!})));
const at = (v: {bookId: number; chapter: number; verse: number}) => `${v.bookId}:${v.chapter}:${v.verse}`;

/** Evenly over the whole, so a word that stands 600 times is seen in every part of the Bible. */
export const spread = <T>(all: T[], most: number): T[] => all.length <= most ? all : Array.from({length: most}, (_, i) => all[Math.floor(i * all.length / most)]!);

export const str = {type: 'string'}, int = {type: 'integer'};
export const obj = (properties: Record<string, object>) => ({type: 'object', properties, required: Object.keys(properties), additionalProperties: false});
export const list = (items: object) => ({type: 'array', items});
const SCHEMA = obj({
    introduction: str,
    original: list(obj({language: {type: 'string', enum: ['hebrew', 'aramaic', 'greek']}, word: str, sound: str, strongs: str, meaning: str})),
    sections: list(obj({title: str, description: str, passages: list(obj({bookId: int, chapter: int, from: int, to: int}))})),
    related: list(str),
});
type Written = Omit<Article, 'title' | 'sections' | 'theme'> & {sections: {title: string; description: string; passages: {bookId: number; chapter: number; from: number; to: number}[]}[]};

export const FAITH = `- Written from the faith of the church, for people who read the Bible as God's word. What the Bible tells happened is told as something that happened: miracles, prophecies fulfilled, God who speaks and acts, Christ risen. Never at a distance ("according to the story", "the text claims", "is said to have").
- No historical-critical or secular views at all, not even as "some scholars think": nothing on sources, late dating, legends, several authors, or other religions' reading of the Bible. The Bible's own words on who wrote stand. Where two books tell the same thing, let them complete each other.
- True to the creeds: one God, Father, Son and Holy Spirit; Jesus Christ true God and true man, crucified for our sins, risen in the body, coming again; saved by grace through faith. What the Old Testament promises is fulfilled in Christ: say so where the New Testament does.
- Where Christian churches differ in doctrine (baptism, communion, Mary, the Sabbath and Sunday, Israel, the end times), use the Bible's own words and leave the matter there, without listing views.`;

const RULES = `It is an article in a Bible dictionary, for an ordinary reader who met the word in a chapter and wants to know more, or who asked «hva betyr … i Bibelen?».
${FAITH}
- introduction: two or three sentences. The first says straight out what the word means, so that one who reads no more has the answer. The next says why it matters.
- original: the one to four Hebrew and Greek words that stand behind it, the most important first. "word" in its dictionary form in Hebrew (with vowels) or Greek letters (with accents), "sound" a simple transcription a Norwegian can read aloud, "strongs" its number as given below, "meaning" one short sentence in bokmål on what the word says in itself. Only what is well established; no guessed roots and no word play that is not certain.
- Two to six sections; a weighty word of faith needs five or six, a thing, a place, a people or an office three or four, and what stands only once or twice in the Bible two: never fill out. Each has a short title in sentence case and a text of 70 to 160 words in one to three short paragraphs, parted by a blank line. Together they give: what it is, concretely (how it was done, what it looked like, who did it); the way through the Old Testament; the different senses when the Bible uses the word in several ways, said clearly; how it is fulfilled in Christ, where Scripture bears it; what it means for one who believes today. Of a place: where it lay, what happened there, in order. Of a people: who they were, and how they met Israel. A measure, a plant, a tool or a place need not end in Christ or in an application when Scripture does not go there itself. Let the word decide: nothing forced.
- It EXPLAINS the word. It is not a sermon and not a meditation: clear, concrete, warm, with facts a reader can use. It speaks to the reader at most once or twice, near the end.
- passages: for each section one to three, the ones that truly show it in their own context: book number 1-66, chapter, first and last verse in one chapter, at most eight verses each. They stand in full right below the text, so do not repeat them; a few telling words may be quoted exactly as in our translation below. No verse references in the texts. Not the same passage twice.
- Numbers, measures, dates and customs only when the Bible says them or they are well established; say «omtrent» where it is so.
- Natural modern bokmål, written as Norwegian and not translated. Short words, sentences of varied length, no academic words, no lists of adjectives, no «ikke X, men Y» for effect, no rhetorical questions in rows, no long dashes. Explain every hard word. God is «Herren» in the Old Testament. Quotation marks «». Write «tempelet» and «Det gamle testamentet». Never name Bible editions.
- related: ids of up to four of the other articles that truly belong to it; empty if none does.`;

const entries = (() => { let all: {key: string; n: number; e: Entry}[] | null = null; return () => all ??= keys.flatMap(([b, ch]) => read<Entry[]>('important_words', 'nb', `${b}-${ch}.json`).map((e, n) => ({key: `${b}-${ch}`, n, e}))); })();

/** The articles whose words stand beside the same chapters, most often together first. */
function near(c: Concept, all: Concept[]): string[] {
    const of = new Map(all.flatMap(x => (x.words ?? []).map(w => [w, x.id] as const))), chapters = new Map<string, Set<string>>(), total = new Map<string, number>();
    for (const {key, e} of entries()) {
        const id = e.article ?? of.get(e.word);
        if (!id) continue;
        chapters.set(key, (chapters.get(key) ?? new Set()).add(id));
        total.set(id, (total.get(id) ?? 0) + 1);
    }
    const score = new Map<string, number>();
    for (const ids of chapters.values()) if (ids.has(c.id)) for (const id of ids) if (id !== c.id) score.set(id, (score.get(id) ?? 0) + 1 / Math.sqrt(total.get(id)!));
    return [...score].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([id]) => id);
}

/** What the code can see is wrong. */
export function faults(a: Article, has: (bookId: number, chapter: number, verse: number) => boolean, numbers: string[]): string[] {
    const out: string[] = [], seen = new Set<string>();
    if (a.introduction.length < 120 || a.introduction.length > 700) out.push(`introduction of ${a.introduction.length} signs`);
    if (a.sections.length < 2 || a.sections.length > 6) out.push(`${a.sections.length} sections`);
    if (!a.original.length) out.push('no Hebrew or Greek word');
    for (const o of a.original) {
        if (!numbers.includes(o.strongs)) out.push(`${o.strongs} is not one of its numbers`);
        if (!(o.language === 'greek' ? /^[\p{Script=Greek}\p{M} ]+$/u : /^[\p{Script=Hebrew}\p{M} ]+$/u).test(o.word.normalize('NFC'))) out.push(`«${o.word}» is not in ${o.language} letters`);
    }
    for (const s of a.sections) {
        const words = s.description.split(/\s+/).length;
        if (words < 55 || words > 190) out.push(`«${s.title}» has ${words} words`);
        if (!s.verses.length) out.push(`«${s.title}» has no passage`);
        for (const p of s.verses) {
            const ref = `${p.bookId}:${p.chapter}:${p.verses[0]}-${p.verses.at(-1)}`;
            if (!p.verses.length || p.verses.length > 10 || !p.verses.every(v => has(p.bookId, p.chapter, v))) out.push(`${ref} is not a passage in the Bible`);
            if (seen.has(ref)) out.push(`${ref} twice`);
            seen.add(ref);
        }
    }
    const all = JSON.stringify(a);
    if (/["“”]/.test([a.introduction, ...a.sections.map(s => s.title + s.description)].join(' '))) out.push('wrong quotation marks');
    if (/—|\b(forskere|bibelforsk\w*|ifølge tradisjonen|kildekriti\w*)\b/i.test(all)) out.push('a long dash, or a word from outside the faith');
    return out;
}

const article = (c: Concept, w: Written): Article => ({
    title: c.title, introduction: w.introduction, original: w.original,
    sections: w.sections.map(s => ({title: s.title, description: s.description, verses: s.passages.map(p => ({bookId: p.bookId, chapter: p.chapter, verses: Array.from({length: Math.max(0, p.to - p.from + 1)}, (_, i) => p.from + i)}))})),
    ...(c.theme ? {theme: c.theme} : {}), related: w.related,
});

async function make(c: Concept, all: Concept[], own: Verse[], numbered: Verse[]): Promise<string[]> {
    const stem = new RegExp(`${c.stem.replaceAll('\\b', '(?:(?<=\\p{L})(?!\\p{L})|(?<!\\p{L})(?=\\p{L}))')}`, 'iu'), bible = new Map(own.map(v => [at(v), v.text]));
    const where = own.filter(v => stem.test(v.text));
    const counts = c.strongs.map(n => {
        const hits = numbered.filter(v => v.text.includes(`{${n}}`)), per = new Map<number, number>();
        for (const v of hits) per.set(v.bookId, (per.get(v.bookId) ?? 0) + 1);
        const english = new Map<string, number>();
        for (const v of hits) for (const m of v.text.matchAll(new RegExp(`([\\p{L}' -]+?)(?:\\{[HG]\\d+\\})*\\{${n}\\}`, 'gu'))) { const w = m[1]!.trim().toLowerCase(); if (w) english.set(w, (english.get(w) ?? 0) + 1); }
        const said = [...english].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w]) => `«${w}»`).join(', ');
        return `${n}: ${said ? `in the King James ${said}; ` : ''}in ${hits.length} verses (${[...per].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([b, n]) => `${getBookName(b, 'nb')} ${n}`).join(', ')})`;
    });
    const said = spread(entries().filter(e => c.words?.includes(e.e.word)).map(e => `${e.e.word} (${e.key}): ${e.e.explanation}`), 12);
    const theme = c.theme ? read<{title: string; introduction: string; sections: {title: string}[]}>('themes', 'nb', `${c.theme}.json`) : null;
    const facts = `THE WORD: ${c.title} (id ${c.id})
THE NUMBERS OF THE HEBREW AND GREEK WORDS (Strong), and how often they stand in the Bible:\n${counts.join('\n')}
HOW THE LISTS BESIDE THE CHAPTERS EXPLAIN IT, each for its own chapter: ${said.join(' | ')}
OTHER ARTICLES (ids) that may belong to it: ${near(c, all).join(', ')}
${theme ? `A THEME PAGE «${theme.title}» is linked from the article and teaches the matter at length (${theme.sections.map(s => s.title).join('; ')}). Keep to the word itself here: what it means, where it comes from, how it is used.\n` : ''}
WHERE THE WORD STANDS IN OUR TRANSLATION (${where.length} verses${where.length > 220 ? ', 220 of them' : ''}; book:chapter:verse):\n${spread(where, 220).map(v => `${at(v)} ${v.text}`).join('\n')}`;
    const first = await askClaude(`Write one article, in Norwegian bokmål.\n${RULES}\n\n${facts}`, SCHEMA, MODEL, 'high') as Written;
    const has = (b: number, ch: number, v: number) => bible.has(`${b}:${ch}:${v}`);
    const shown = first.sections.flatMap(s => s.passages).flatMap(p => Array.from({length: Math.min(12, Math.max(0, p.to - p.from + 1))}, (_, i) => `${p.bookId}:${p.chapter}:${p.from + i}`)).filter(k => bible.has(k)).map(k => `${k} ${bible.get(k)}`);
    const seen = faults(article(c, first), has, c.strongs);
    const second = await askClaude(`Check this article in a Bible dictionary, sentence by sentence, as a pastor and teacher of Hebrew and Greek who did not write it. Is each thing true, and said in the Bible or well established? Is every number, name, order of events and custom right? Do the Hebrew and Greek words mean what it says, and have they the right number, vowels and accents? Is it sound in doctrine? Do the passages speak of what the text says? Are the quoted words exactly our translation? Is the bokmål good, and is it clear to one who knows nothing beforehand? Take out what is not certain. Return the whole, with what is wrong put right and the rest unchanged.\n${RULES}\n\nTHE ARTICLE:\n${JSON.stringify(first)}\n\nITS PASSAGES IN OUR TRANSLATION:\n${shown.join('\n')}\n${seen.length ? `\nTHE CODE SAW THIS, mend it:\n${seen.join('\n')}\n` : ''}\n${facts}`, SCHEMA, MODEL, 'high') as Written;
    const ids = new Set(all.map(x => x.id)), done = article(c, {...second, related: second.related.filter(r => ids.has(r) && r !== c.id)});
    write(done, 'dictionary', 'nb', `${c.id}.json`);
    return faults(done, has, c.strongs);
}

/** The entries beside the chapters that lead to this article: those with one of its words. The same word may be another thing in another chapter. */
async function link(c: Concept): Promise<number> {
    const stem = new RegExp(c.stem, 'iu'), found = entries().filter(({e}) => c.words?.includes(e.word) || (e.article === c.id) || (!c.words && stem.test(e.word)));
    const often = new Map<string, number>();
    for (const {e} of found) often.set(e.word, (often.get(e.word) ?? 0) + 1);
    const doubt = found.filter(({e}) => !e.article && (!c.words || often.get(e.word)! > 3)), no = new Set<(typeof found)[number]>();
    if (doubt.length) {
        const {introduction} = read<Article>('dictionary', 'nb', `${c.id}.json`);
        const answer = await askClaude(`A Bible site has an article on «${c.title}»: ${introduction}\nBelow are words from lists beside the chapters, each with its explanation there. Which of them are ANOTHER thing that only has the same name or the same letters, so the article would not help? Give their numbers; none is the usual answer.\n\n${doubt.map((f, i) => `${i + 1}. ${f.e.word} (${f.key}): ${f.e.explanation}`).join('\n')}`, obj({other: list(int)}), MODEL, 'low') as {other: number[]};
        for (const n of answer.other) if (doubt[n - 1]) no.add(doubt[n - 1]!);
    }
    for (const f of found) if (!no.has(f)) {
        f.e.article = c.id;
        for (const language of WORDS) {
            const words = read<Entry[]>('important_words', language, `${f.key}.json`);
            words[f.n] = {...words[f.n]!, article: c.id};
            write(words, 'important_words', language, `${f.key}.json`);
        }
    }
    if (no.size) console.log(`  ${c.id}, not linked: ${[...no].map(f => `${f.e.word} (${f.key})`).join(', ')}`);
    return found.length - no.size;
}

const SPEC: Record<string, FlagSpec> = {
    id: {kind: 'string', help: 'one concept only'},
    force: COMMON_FLAGS.force,
    'links-only': {kind: 'boolean', help: 'only find the entries in the lists again'},
    jobs: {kind: 'number', default: 5, help: 'how many articles at a time'},
    most: {kind: 'number', default: 5000, help: 'write no more than this many, the most used first'},
    'max-week': {kind: 'number', default: 70, help: "stop when this much of the subscription's week is used, in per cent"},
    help: COMMON_FLAGS.help,
};

async function main(): Promise<void> {
    const {flags} = parseArgs(process.argv.slice(2), SPEC);
    if (flags.help) {
        console.log(formatHelp('generate/dictionary.ts', 'the articles of the Bible dictionary, and the links to them from the chapters', SPEC, [
            'bun generate/dictionary.ts                       # every concept in dictionary/concepts.json that lacks an article',
            'bun generate/dictionary.ts --id pakt --force     # one again',
        ]));
        return;
    }
    const all = concepts(), onlyLinks = Boolean(flags['links-only']);
    const queue = all.filter(c => (!flags.id || c.id === flags.id) && (onlyLinks || flags.force || !fileExists(path.join(HERE, 'dictionary', 'nb', `${c.id}.json`)))).slice(0, flags.most as number);
    const own = verses('osnb'), numbered = verses('kjv_strongs');
    let stopped = '';
    await Promise.all(Array.from({length: flags.jobs as number}, async () => {
        while (queue.length && !stopped && week.used * 100 < (flags['max-week'] as number)) {
            const c = queue.shift()!;
            try {
                if (!onlyLinks) for (const f of await make(c, all, own, numbered)) console.log(`  look at ${c.id}: ${f}`);
                console.log(`${c.id}: ${await link(c)} words lead to it, ${Math.round(week.used * 1000) / 10} % of the week`);
            } catch (e) {
                const why = (e as Error).message;
                console.log(`FAILED ${c.id}: ${why.slice(0, 200)}`);
                if (/limit/i.test(why)) stopped = why;
            }
        }
    }));
    console.log(`Done: ${usage.calls} calls, ${queue.length} left`);
}

if (import.meta.main) await main();
