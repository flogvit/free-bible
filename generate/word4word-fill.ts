/**
 * Word for word in the source texts: explains the verses whose words are not the words of the
 * verse (#179). They had no file, were empty, had lost words, or had the words of another book.
 *
 * The code divides the verse, and the model only explains, so no word can be left out.
 * Gemini (`agy`, the subscription) writes, and reads its own answer once more.
 *
 *   bun generate/word4word-fill.ts --list     # which verses
 *   bun generate/word4word-fill.ts            # explain them; goes on where it was when started again
 *   bun test tests/word4word-whole.test.ts
 */
import * as fs from 'fs';
import path from 'path';
import {ask} from './agy.js';
import {books} from './constants.js';
import {detectHallucinations} from './lib.js';

const [WRITER, READER] = ['gemini-helium-high', 'gemini-helium-low'];
const BATCH = 80; // words in one question
const PARALLEL = 4;

/**
 * The words of a Greek or Hebrew verse as they stand, without the punctuation. Hebrew words
 * joined by a maqqef are one. Where the Hebrew has two readings (*written **read), the one that is read.
 */
export const wordsOf = (text: string): string[] => text.replace(/[\u200e\u200f\u202a-\u202e\u034f]|\[[a-z0-9]\]/g, '')
    .split(/[\s—–׀]+/).filter((w) => !/^\*[^*]/.test(w) && !/^[ספ]$/.test(w))
    .map((w) => w.replace(/^[^\p{L}]+|[^\p{L}\p{M}’ʼ]+$/gu, '').replace(/[׃׀]/g, '')).filter((w) => /\p{L}/u.test(w));
const plain = (w: string) => w.normalize('NFD').toLowerCase().replace(/[^\p{L}]|\p{M}|ʼ/gu, '');
/** Hebrew has been divided in more than one way (a prefix, a maqqef), so there the letters are counted, not the words. */
const bag = (words: string[]) => { const w = words.flatMap(wordsOf).map(plain); return /[א-ת]/.test(w.join('')) ? [...w.join('')] : w; };
const lost = (verse: string[], words: string[]) => {
    const left = [...words]; let n = 0;
    for (const w of verse) { const i = left.indexOf(w); if (i < 0) n++; else left.splice(i, 1); }
    return n;
};

export interface Verse {bookId: number; chapterId: number; verseId: number; text: string}
const sourceOf = (bookId: number) => (bookId < 40 ? 'tanach' : 'sblgnt');
const fileOf = (v: Verse) => path.join(import.meta.dir, 'word4word', sourceOf(v.bookId), 'nb', `${v.bookId}`, `${v.chapterId}`, `${v.verseId}.json`);

/** Every verse whose file does not have the words of the verse. */
export function incomplete(): Verse[] {
    const out: Verse[] = [];
    for (let b = 1; b <= 66; b++) {
        const root = path.join(import.meta.dir, 'bibles_raw', sourceOf(b), `${b}`);
        for (const c of fs.readdirSync(root).map((f) => parseInt(f)).sort((x, y) => x - y)) for (const v of JSON.parse(fs.readFileSync(path.join(root, `${c}.json`), 'utf-8')) as Verse[]) {
            const words = fs.existsSync(fileOf(v)) ? JSON.parse(fs.readFileSync(fileOf(v), 'utf-8'))[0].words as {word: string}[] : [];
            const verse = bag([v.text]), has = bag(words.map((w) => w.word));
            // A few letters of the Hebrew differ in how the two readings were written down.
            if (b < 40 ? lost(verse, has) > verse.length * 0.1 : lost(verse, has) + lost(has, verse) > 0) out.push(v);
        }
    }
    return out;
}

const RULES = `- Norsk bokmål, 1-2 korte setninger per ord. Si hva ordet betyr her, og grammatikken når den hjelper (kasus, tid, modus).
- Forklar akkurat det ordet, slik det står i dette verset. Et ord som kommer flere ganger, forklares hver gang ut fra stedet det står på.
- Varier åpningen. Ikke begynn med «Det greske ordet …» eller «Det hebraiske ordet …».
- Skriv fra kirkens tro, uten forbehold om det Bibelen forteller. Nevn aldri bibelutgaver, forlag eller ordbøker.
- Sitat med «». Ingen engelske ord.`;

async function explain(verses: Verse[]): Promise<void> {
    const hebrew = verses[0]!.bookId < 40, language = hebrew ? 'hebraisk' : 'gresk';
    const fields = ['id', 'explanation', ...(hebrew ? ['pronunciation'] : [])];
    const said = hebrew ? '\n- "pronunciation" er uttalen med latinske bokstaver, lest av en nordmann.\n- Ord med ־ forklares samlet, begge deler.' : '';
    const words = verses.flatMap((v) => wordsOf(v.text).map((word, i) => ({id: `${v.bookId}:${v.chapterId}:${v.verseId}:${i + 1}`, word})));
    const text = verses.map((v) => `${books.find((b) => b.id === v.bookId)!.name} ${v.chapterId}:${v.verseId}: ${v.text}`).join('\n');
    const answers = new Map<string, string>(), sounds = new Map<string, string>();
    for (let turn = 1; turn <= 3 && answers.size < words.length; turn++) {
        const left = words.filter((w) => !answers.has(w.id));
        for (const a of await ask(WRITER!, `Forklar hvert ${language} ord for en som leser Bibelen på norsk.\n${RULES}${said}\n\nVersene:\n${text}\n\nOrdene. Svar med ett element for hver id, med samme id:\n${left.map((w) => `${w.id} ${w.word}`).join('\n')}`, fields)) {
            if (left.some((w) => w.id === a.id) && a.explanation?.trim() && (!hebrew || a.pronunciation?.trim()) && !detectHallucinations(a.explanation).length) {
                answers.set(a.id!, a.explanation.trim());
                if (hebrew) sounds.set(a.id!, a.pronunciation!.trim());
            }
        }
    }
    if (answers.size < words.length) throw new Error(`${words.length - answers.size} words were not explained`);
    const wrong = await ask(READER!, `Les forklaringene til ordene, som er ${language}. Svar bare med dem som er gale: feil betydning, feil kasus, tid, person eller modus, eller feil norsk. Er alt riktig, svar med en tom liste.\n${RULES}\n\nVersene:\n${text}\n\nForklaringene:\n${words.map((w) => `${w.id} ${w.word}: ${answers.get(w.id)}`).join('\n')}\n\n"explanation" er hele den rettede forklaringen.`, ['id', 'explanation']);
    for (const w of wrong) if (answers.has(w.id!) && w.explanation?.trim() && !detectHallucinations(w.explanation).length) answers.set(w.id!, w.explanation.trim());
    for (const v of verses) {
        const {bookId, chapterId, verseId} = v;
        fs.mkdirSync(path.dirname(fileOf(v)), {recursive: true});
        fs.writeFileSync(fileOf(v), JSON.stringify([{bookId, chapterId, verseId, words: wordsOf(v.text).map((word, i) => {
            const id = `${bookId}:${chapterId}:${verseId}:${i + 1}`;
            return hebrew ? {word, pronunciation: sounds.get(id)!, wordId: i + 1, explanation: answers.get(id)!}
                : {word, wordId: i + 1, original: word, explanation: answers.get(id)!};
        })}], null, 2));
    }
    console.log(`${new Date().toTimeString().slice(0, 5)} ${words[0]!.id} … ${words.at(-1)!.id}: ${words.length} words, ${wrong.length} corrected`);
}

if (import.meta.main) {
    const todo = incomplete();
    if (process.argv.includes('--list')) { console.log(todo.map((v) => `${v.bookId}:${v.chapterId}:${v.verseId}`).join('\n')); process.exit(0); }
    const batches: Verse[][] = [];
    let size = Infinity;
    for (const v of todo) {
        const n = wordsOf(v.text).length;
        if (size + n > BATCH || (v.bookId === 40 && batches.at(-1)?.[0]?.bookId! < 40)) { batches.push([]); size = 0; }
        batches.at(-1)!.push(v); size += n;
    }
    console.log(`${todo.length} verses, ${batches.length} questions`);
    let failed = 0;
    await Promise.all(Array.from({length: PARALLEL}, async () => {
        for (let b = batches.shift(); b; b = batches.shift()) await explain(b).catch((e) => { failed++; console.log(`FAILED ${b![0]!.bookId}:${b![0]!.chapterId}:${b![0]!.verseId}: ${e.message}`); });
    }));
    console.log(failed ? `${failed} questions failed; the same command takes them again` : 'DONE');
    process.exit(failed ? 1 : 0);
}
