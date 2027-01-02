/**
 * bun generate/words-in-the-text.ts <language>
 *
 * The important words beside a chapter are there for one who met them in the text, so each has
 * to stand as our Bible in that language has it. A translation from bokmål gives another word
 * for it in a tenth of them («Anatema» where the verse says «consagrado al exterminio»). This
 * finds those and asks Gemini for the words of the verse. Run it after `extra-material.ts <language> important_words`.
 */
import * as fs from 'fs';
import path from 'path';
import {ask} from './agy.js';
import {LANGUAGES} from './extra-material.js';
import {bible, osnb} from './nynorsk.js';

interface Word { word: string; explanation: string }
const FOLDER = path.join(import.meta.dirname, 'important_words');
const bare = (s: string) => (s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}+/gu) ?? []);
const stem = (w: string) => w.slice(0, Math.max(4, w.length - 3));

/** Does a word of it, in any inflection, stand in the chapter? */
export const standsIn = (word: string, chapter: string): boolean => {
    const long = bare(word).filter((w) => w.length > 3), text = bare(chapter), its = long.length ? long : bare(word);
    return its.some((w) => text.some((t) => t.startsWith(stem(w))));
};
export const chaptersOf = (verses: Map<string, string>) => {
    const out = new Map<string, string>();
    for (const [key, text] of verses) { const k = key.split(':').slice(0, 2).join('-'); out.set(k, `${out.get(k) ?? ''} ${text}`); }
    return out;
};
export const wordsOfChapter = (language: string, key: string): Word[] => JSON.parse(fs.readFileSync(path.join(FOLDER, language, `${key}.json`), 'utf8'));

if (import.meta.main) {
    const language = process.argv[2]!, {name, bible: id} = LANGUAGES[language]!, theirs = bible(id), chapters = chaptersOf(theirs);
    const lost = [...chapters].flatMap(([key, text]) => wordsOfChapter(language, key).flatMap((w, i) => standsIn(w.word, text) ? [] : [{key, i, w, nb: wordsOfChapter('nb', key)[i]!.word}]));
    console.log(`${lost.length} words do not stand in their chapter`);
    const jobs: (typeof lost)[] = [];
    for (let i = 0; i < lost.length; i += 25) jobs.push(lost.slice(i, i + 25));
    let at = 0, put = 0;
    await Promise.all(Array.from({length: 6}, async () => { for (let job = jobs[at++]; job; job = jobs[at++]) {
        const asked = job.map(({key, w, nb}, n) => {
            const mine = [...osnb].filter(([k, t]) => k.startsWith(`${key.replace('-', ':')}:`) && standsIn(nb, t)).map(([k]) => k).filter((k) => theirs.has(k)).slice(0, 3);
            const verses = mine.length ? mine : [...theirs.keys()].filter((k) => k.startsWith(`${key.replace('-', ':')}:`));
            return {k: String(n), norwegian: nb, now: w.word, explanation: w.explanation, verses: verses.map((v) => theirs.get(v)).join('\n')};
        });
        const items = await ask('gemini-helium-high', `Beside a chapter of our ${name} Bible stands a list of words with an explanation of each. The list was translated from Norwegian, and the word "now" is not the one our ${name} Bible has, so the reader does not find it. For each: which word or words of "verses" stand for the Norwegian one? "word" is copied letter for letter from the verses, as short as it can be and still be what the explanation is about, without the article in front. Where the verses say it in a way that gives no such word, "word" is empty. Do not use tools.\n\n${JSON.stringify(asked, null, 1)}`, ['k', 'word']).catch(() => []);
        for (const {k, word} of items) {
            const it = job[Number(k)], text = chapters.get(it?.key ?? '');
            if (!it || !word?.trim() || !text!.toLowerCase().includes(word.trim().toLowerCase())) continue;
            const file = path.join(FOLDER, language, `${it.key}.json`), list = wordsOfChapter(language, it.key), fresh = word.trim();
            list[it.i]!.word = fresh[0]!.toUpperCase() + fresh.slice(1);
            fs.writeFileSync(file, JSON.stringify(list, null, 2) + '\n');
            put++; console.log(`${it.key} ${it.nb}: ${it.w.word} → ${list[it.i]!.word}`);
        }
    } }));
    console.log(`DONE ${put} of ${lost.length}`);
}
