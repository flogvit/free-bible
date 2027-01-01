/**
 * The important words of each chapter, explained for an ordinary reader, in bokmål, nynorsk and English at once.
 *
 * Writes `important_words/<language>/<book>-<chapter>.json`, an array of `{word, explanation}`.
 * Claude reads the chapter in the three languages, chooses the words and explains them; the code
 * checks that each word stands in the chapter; Claude reads every explanation against the chapter
 * once more and corrects it. It runs through `claude -p` on a subscription, with no API bill.
 * On 2026-12-31 the second reading found all of nine mistakes put in on purpose.
 */
import './env.js';
import * as fs from 'fs';
import path from 'path';
import {askClaude, usage, week} from './check-prompts.js';
import {COMMON_FLAGS, formatHelp, parseArgs, type FlagSpec, type Range} from './cli.js';
import {books, getBookName} from './constants.js';
import {fileExists, readChapterText} from './lib.js';

const LANGUAGES = {nb: 'osnb', nn: 'osnn', en: 'osen'} as const;
type Language = keyof typeof LANGUAGES;
const languages = Object.keys(LANGUAGES) as Language[];
interface Entry {word: string; explanation: string}
export type Word = Record<Language, Entry>;
interface Correction {chapter: string; number: number; language: Language; why: string; word: string; explanation: string}

const MODEL = 'claude-opus-5-6';
const text = (language: Language, key: string): string => {
    const [book, chapter] = key.split('-').map(Number);
    return readChapterText(LANGUAGES[language], book!, chapter!) ?? '';
};
const target = (language: Language, key: string) => path.join(import.meta.dirname, 'important_words', language, `${key}.json`);

const str = {type: 'string'};
const obj = (properties: Record<string, object>) => ({type: 'object', properties, required: Object.keys(properties), additionalProperties: false});
const list = (properties: Record<string, object>) => ({type: 'array', items: obj(properties)});
const pair = obj({word: str, explanation: str});

const RULES = `The words stand in a list beside the chapter on a Bible site for ordinary readers.
- Pick 6 to 10 for each chapter (4 or 5 when it has fewer than 8 verses): the words, names, places, objects and customs a reader today needs explained to follow THIS chapter. Not words everyone knows (father, water, bread) unless the chapter gives them a meaning of their own, and not a well-known person only because he is there. In the order of the chapter. Every word must stand in the chapter text, in all three languages.
- "word": as it stands in the text of that language, in its dictionary form (or the short phrase as it stands), with a capital first letter. nb from the bokmål text, nn from the nynorsk, en from the English.
- "explanation": one sentence, 12 to 32 words, that says what it is and what it means HERE. True to this chapter: who does what to whom, where and when must agree with the text. Do not repeat the word as its own explanation, and do not name the chapter. The three languages say the same.
- What is not in the text (history, geography, the meaning of a Hebrew or Greek name) only when it is well established; when it is not sure, leave it out.
- Written from the faith of the church, a Lutheran one, that the Bible is the word of God: no reservations about what it tells ("according to tradition", "in Jewish and Christian belief", "is said to have"), no source criticism. Old Testament promises are fulfilled in Christ; say so only where the chapter bears it, and not in every line. Miracles, angels and demons are told as they are told.
- God is «Herren» in nb and nn, "the LORD" in English in the Old Testament. Never name Bible editions or publishers.
- Bokmål: natural, modern, moderate. Nynorsk: real nynorsk and not bokmål respelled, with infinitives in -a (vera, koma, gjera), «blir/vart», «ikkje», «frå», «dei», «kapittelet», short genitives without -s where it is natural («folket til Gud», «Guds folk» is fine). English: plain, American spelling. Quotation marks «» in nb and nn, "" in English.`;

const chapters = (keys: string[]) => keys.map(key => {
    const [book, chapter] = key.split('-').map(Number);
    return `### ${key} (${getBookName(book!, 'nb')} ${chapter})\n` + languages.map(l => `[${LANGUAGES[l]}]\n${text(l, key)}`).join('\n');
}).join('\n\n');

/** What the code can see: that the word is in the chapter, the length, the marks. */
export function faults(words: Word[], texts: Record<Language, string>): string[] {
    const out: string[] = [];
    if (words.length < (texts.nb.split('\n').length < 8 ? 3 : 5) || words.length > 11) out.push(`${words.length} words`);
    for (const language of languages) {
        const chapter = texts[language].toLowerCase();
        const seen = new Set<string>();
        const stands = (part: string) => chapter.includes(part) || (part.length > 4 && chapter.includes(part.slice(0, Math.max(4, Math.ceil(part.length * .6)))));
        for (const [i, w] of words.entries()) {
            const {word, explanation} = w[language];
            const say = (what: string) => out.push(`${i + 1} ${language}: ${what}`);
            const parts: string[] = word.toLowerCase().match(/[\p{L}\d]{2,}/gu) ?? [];
            if (!parts.some(p => (p.length > 2 || parts.length === 1) && stands(p))) say(`«${word}» does not stand in the text of the chapter`);
            const length = explanation.split(/\s+/).length;
            if (length < 8 || length > 40) say(`${length} words long`);
            if (!/[.!?»"]$/.test(explanation)) say('no full stop');
            if (language === 'en' ? /[«»]/.test(explanation) : /["“”]/.test(explanation)) say('wrong quotation marks');
            if (seen.has(word.toLowerCase())) say(`«${word}» twice`);
            seen.add(word.toLowerCase());
        }
    }
    return out;
}
const faultsOf = (key: string, words: Word[]) => faults(words, {nb: text('nb', key), nn: text('nn', key), en: text('en', key)});

async function write(keys: string[]): Promise<Record<string, Word[]>> {
    const answer = await askClaude(`Choose and explain the key words of ${keys.length > 1 ? 'each of these chapters' : 'this chapter'} of the Bible, in bokmål (nb), nynorsk (nn) and English (en).\n${RULES}\n\n${chapters(keys)}`,
        obj({chapters: list({chapter: str, words: list({nb: pair, nn: pair, en: pair})})}), MODEL, 'medium');
    const written: Record<string, Word[]> = {};
    // The order says which chapter it is: now and then the answer gives a chapter another name than its key.
    for (const [i, c] of answer.chapters.entries()) written[answer.chapters.length === keys.length ? keys[i]! : c.chapter] = c.words;
    for (const key of keys) if (!written[key]?.length) throw new Error(`no words for ${key}`);
    return written;
}

async function check(keys: string[], written: Record<string, Word[]>): Promise<Correction[]> {
    const seen = keys.flatMap(key => faultsOf(key, written[key]!).map(f => `${key}: ${f}`));
    const shown = keys.map(key => `### ${key}\n` + written[key]!.map((w, i) => `${i + 1}. ` + languages.map(l => `${l}: ${w[l].word} = ${w[l].explanation}`).join('\n   ')).join('\n')).join('\n\n');
    const answer = await askClaude(`Another writer has explained the key words of these chapters of the Bible. Read every explanation against the chapter, slowly, in all three languages, and report only real errors: something that disagrees with the chapter (who, whom, where, when, how many), a wrong meaning of the word, a wrong fact of history, geography or language, a claim that is not certain, wrong doctrine or a secular reservation, languages that say different things, wrong or clumsy bokmål, nynorsk or English, a word that does not stand in the chapter. Not taste. "number" is the number of the word in its chapter, "why" in few words, "word" and "explanation" whole and corrected in that language; one line for each language that needs it.\n\nTHE RULES OF THE WRITER:\n${RULES}\n\nTHE CHAPTERS:\n${chapters(keys)}\n\nTHE EXPLANATIONS:\n${shown}${seen.length ? `\n\nTHE CODE SAW THIS (mend it, or leave out what is right as it stands):\n${seen.join('\n')}` : ''}`,
        obj({errors: list({chapter: str, number: {type: 'integer'}, language: {type: 'string', enum: languages}, why: str, word: str, explanation: str})}), MODEL, 'high');
    return answer.errors;
}

/** Chapters of one book that stand together, so a call has enough to read and not too much. */
export function batches(keys: string[], length: (key: string) => number): string[][] {
    const out: string[][] = [];
    let size = 0;
    for (const key of keys) {
        const last = out.at(-1), n = length(key);
        if (last && last[0]!.split('-')[0] === key.split('-')[0] && last.length < 5 && size + n < 9000) { last.push(key); size += n; } else { out.push([key]); size = n; }
    }
    return out;
}

const SPEC: Record<string, FlagSpec> = {
    book: COMMON_FLAGS.book,
    chapter: COMMON_FLAGS.chapter,
    force: COMMON_FLAGS.force,
    jobs: {kind: 'number', default: 6, help: 'how many calls at a time'},
    'max-week': {kind: 'number', default: 70, help: "stop when this much of the subscription's week is used, in per cent"},
    help: COMMON_FLAGS.help,
};

async function main(): Promise<void> {
    const {flags} = parseArgs(process.argv.slice(2), SPEC);
    if (flags.help) {
        console.log(formatHelp('generate/important-words-chapter.ts', 'the important words of each chapter, explained in three languages', SPEC, [
            'bun generate/important-words-chapter.ts                          # every chapter that lacks them',
            'bun generate/important-words-chapter.ts --book 19 --chapter 23 --force',
        ]));
        return;
    }
    const book = flags.book as Range | undefined, chapter = flags.chapter as Range | undefined;
    const keys = books.filter(b => !book || (b.id >= book.start && b.id <= book.end))
        .flatMap(b => Array.from({length: b.chapters}, (_, i) => i + 1).filter(c => !chapter || (c >= chapter.start && c <= chapter.end)).map(c => `${b.id}-${c}`))
        .filter(key => text('nb', key) && (flags.force || !languages.every(l => fileExists(target(l, key)))));
    const queue = batches(keys, key => text('nb', key).length);
    console.log(`${keys.length} chapters, ${queue.length} calls to write and as many to check`);
    let failed = 0;
    await Promise.all(Array.from({length: flags.jobs as number}, async () => {
        while (queue.length && week.used * 100 < (flags['max-week'] as number)) {
            const batch = queue.shift()!;
            try {
                const written = await write(batch), errors = await check(batch, written);
                for (const e of errors) {
                    const word = written[e.chapter]?.[e.number - 1];
                    if (word && e.word.trim() && e.explanation.trim()) word[e.language] = {word: e.word.trim(), explanation: e.explanation.trim()};
                }
                for (const key of batch) {
                    for (const language of languages) fs.writeFileSync(target(language, key), JSON.stringify(written[key]!.map(w => w[language]), null, 2) + '\n');
                    for (const f of faultsOf(key, written[key]!)) console.log(`  look at ${key}: ${f}`);
                }
                console.log(`${batch.join(' ')}: ${errors.length} corrected, ${Math.round(week.used * 100)} % of the week`);
            } catch (e) {
                failed++;
                console.log(`FAILED ${batch.join(' ')}: ${(e as Error).message.slice(0, 200)}`);
            }
        }
    }));
    console.log(`Done: ${usage.calls} calls, ${failed} failed, ${queue.length} left. Run it again for what is missing.`);
}

if (import.meta.main) await main();
