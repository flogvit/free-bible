/**
 * bun generate/extra-material.ts <language> <kind> [files…]
 *
 * The supporting material from bokmål to another language than nynorsk (that one has a word
 * list of its own, `nynorsk.ts`): from `generate/<kind>/nb` to `generate/<kind>/<language>`,
 * with Gemini through `agy` (the owner's subscription, no API key). For each batch:
 *   1. Helium (high) translates. The quotations and the names are those of our own Bible in that language.
 *   2. The code checks: every text is there, the same numbers, paragraphs, quotations and names.
 *   3. Helium (low) reads it against the bokmål, with what the code found.
 * `<language> names` makes the list of names first; every other run needs it.
 * Every answer is kept in ~/.cache/flogvit-extra/<language>, so a run that stops goes on where it was.
 * How-to: docs/extra-material.md
 */
import * as fs from 'fs';
import * as os from 'os';
import path from 'path';
import {ask} from './agy.js';
import {bible, digits, far, itemsOf, KINDS, marks, osnb, plain, quotes, withLeaves, withTexts, wordsOf, type Item, type Texts} from './nynorsk.js';

interface Language {
    name: string;
    /** Our own Bible in the language: the words of the quotations and the names come from it. */
    bible: string;
    rules: string;
    /** Names the count over the verses cannot find out. */
    names: Record<string, string>;
}
export const LANGUAGES: Record<string, Language> = {
    es: {
        name: 'Spanish', bible: 'oses',
        names: {Jesus: 'Jesús', Jesu: 'Jesús', Assur: 'Asiria / Asur', Babel: 'Babilonia / Babel', Kristus: 'Cristo', Noa: 'Noé / Noa (the daughter of Zelophehad)'},
        rules: `- Spanish as it is written in Latin America: ustedes for the plural (never vosotros), tú for one person, a neutral vocabulary that is understood everywhere.
- The divine name is «el Señor». «Espíritu Santo», «Hijo del Hombre», «evangelio», «discípulos», «sumo sacerdote», «el tabernáculo», «el arca del pacto», «Pascua», «iglesia».
- a. C. and d. C. for f.Kr. and e.Kr. Books: Génesis, Éxodo, Jueces, Salmos, Cantares, Hechos, Apocalipsis. A place in the Bible is written «Génesis 3:15» or, short, «Gn 3:15»: the comma between chapter and verse becomes a colon.
- Titles and headings have a capital only in the first word and in names.`,
    },
};
const PLAN: Record<string, string> = {
    persons: 'articles about people in the Bible', themes: 'articles about themes in the Bible', stories: 'titles, search words and short descriptions of stories in the Bible',
    chapter_summaries: 'summaries of chapters of the Bible', book_summaries: 'summaries of books of the Bible', chapter_context: 'background to chapters of the Bible', book_context: 'background to books of the Bible',
    important_words: 'explanations of important words in a chapter; "word" is the word as it stands in our Bible in the language', timeline: 'events on a timeline of the Bible and of world history',
    references: 'short explanations of how one verse is connected with another',
};

const [language = '', kind = '', ...rest] = process.argv.slice(2);
const only = rest.filter((a) => !a.startsWith('--')), leftovers = rest.includes('--leftovers');
const L = LANGUAGES[language]!;
const WORK = path.join(process.env.EXTRA_WORK ?? path.join(os.homedir(), '.cache', 'flogvit-extra'), language);
const [TRANSLATOR, READER] = ['gemini-helium-high', 'gemini-helium-low'];
const PARALLEL = Number(process.env.EXTRA_PARALLEL ?? 6);
const BATCH = 9000; // characters of bokmål
const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf-8'));
/** `[ref:Jes 5:26|Isaías 5:26]`: what a reader sees is translated, the address is the site's own and stays as it is in bokmål. */
const withAddresses = (text: string, nb: string) => {
    const addresses = [...nb.matchAll(/\[ref:([^|\]]*)/g)].map((m) => m[1]!);
    let i = 0;
    return text.replace(/\[ref:([^|\]]*)(\|?)/g, (all, theirs: string, bar: string) => { const ours = addresses[i++]; return !ours || ours === theirs ? all : `[ref:${ours}${bar || `|${theirs}`}`; });
};
const write = (f: string, d: unknown) => { fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n'); };
const NAMES_FILE = path.join(WORK, 'names.json');

const pool = async <T>(jobs: T[], run: (job: T) => Promise<void>) => { let at = 0; await Promise.all(Array.from({length: PARALLEL}, async () => { for (let j = jobs[at++]; j; j = jobs[at++]) await run(j); })); };

/** Every name in osnb and what our Bible in the language calls it, found verse by verse. */
async function makeNames(theirs: Map<string, string>) {
    const small = new Set<string>(), at = new Map<string, string[]>();
    for (const [key, text] of osnb) {
        for (const w of wordsOf(text)) if (/^\p{Ll}/u.test(w)) small.add(w);
        for (const w of new Set(wordsOf(text))) if (/^\p{Lu}/u.test(w)) at.set(w, [...(at.get(w) ?? []), key]);
    }
    const have: Record<string, string> = fs.existsSync(NAMES_FILE) ? read(NAMES_FILE) : {};
    const words = [...at.keys()].filter((w) => !small.has(w.toLowerCase()) && !(w.endsWith('s') && at.has(w.slice(0, -1))) && !(w in have)).sort();
    const all = new Set([...theirs.values()].flatMap(wordsOf)), jobs: string[][] = [];
    for (let i = 0; i < words.length; i += 50) jobs.push(words.slice(i, i + 50));
    await pool(jobs, async (job) => {
        try {
            const items = await ask(READER, `For each capitalised word from a Norwegian Bible: which word or words stand for it in our ${L.name} Bible? A verse where it stands is given in both. "name" is the ${L.name} form as it stands in the verse, without article or preposition. It is empty when the word is no name of a person, a people or a place, or when the ${L.name} verse does not have it. Do not use tools. Answer every "k".\n\n${JSON.stringify(job.map((k) => { const v = at.get(k)!.find((x) => theirs.has(x)); return {k, norwegian: v && osnb.get(v), theirs: v && theirs.get(v)}; }), null, 1)}`, ['k', 'name']);
            for (const {k, name} of items) if (job.includes(k!)) have[k!] = wordsOf(name!).every((w) => all.has(w)) ? name!.trim() : '';
            write(NAMES_FILE, have);
            console.log('names', Object.keys(have).length);
        } catch (e) { console.log('FAILED', job[0], String(e).slice(0, 200)); }
    });
    // One verse can mislead (Jakob is Jacob, and in the letters Santiago), so all of them are counted.
    // Two forms are kept as «Jacob / Santiago».
    const verses = new Map<string, Set<string>>(), capitals = new Map([...theirs].map(([k, t]) => [k, new Set(wordsOf(t).filter((w) => /^\p{Lu}/u.test(w)))]));
    for (const [k, ws] of capitals) for (const w of ws) (verses.get(w) ?? verses.set(w, new Set()).get(w)!).add(k);
    const near = (a: string, b: string) => { const [x, y] = [a, b].map((w) => w.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '')) as [string, string]; return 1 - far(x, y) / Math.max(x.length, y.length, 1); };
    const best = (keys: string[], like: string[], asked?: string) => {
        const n = new Map<string, number>();
        for (const k of keys) for (const w of capitals.get(k) ?? []) n.set(w, (n.get(w) ?? 0) + 1);
        const [top] = [...n].filter(([w]) => like.some((l) => near(w, l) >= 0.5)).map(([w, c]) => ({w, share: c / keys.length, only: c / verses.get(w)!.size})).sort((x, y) => y.share * y.only - x.share * x.only);
        const mine = asked && n.has(asked) ? {w: asked, share: n.get(asked)! / keys.length, only: n.get(asked)! / verses.get(asked)!.size} : undefined;
        return mine && (!top || mine.share * mine.only >= top.share * top.only * 0.7) ? mine : top;
    };
    for (const [w, was] of Object.entries(have)) {
        const asked = was.split(' / ')[0]!, like = [w, asked], keys = (at.get(w) ?? []).filter((k) => theirs.has(k));
        if (!asked || keys.length < 4 || wordsOf(asked).length > 1) continue;
        const one = best(keys, like, asked), rest = keys.filter((k) => !capitals.get(k)!.has(one?.w ?? asked)), two = rest.length >= 4 ? best(rest, like, asked) : undefined;
        have[w] = [one && one.share >= 0.3 ? one.w : asked, ...(two && two.share >= 0.5 && two.only >= 0.25 ? [two.w] : [])].join(' / ');
        if (have[w] !== was) console.log(`${w}: ${was} → ${have[w]}`);
    }
    write(NAMES_FILE, have);
    console.log(`DONE names: ${Object.values(have).filter(Boolean).length} of ${Object.keys(have).length}`);
}

if (import.meta.main) {
    if (!L || (kind !== 'names' && !KINDS[kind])) throw new Error(`bun generate/extra-material.ts <${Object.keys(LANGUAGES).join('|')}> <names|${Object.keys(KINDS).join('|')}>`);
    const theirs = bible(L.bible);
    if (kind === 'names') await makeNames(theirs); else await run(theirs);
}

async function run(theirs: Map<string, string>) {
    if (!fs.existsSync(NAMES_FILE)) throw new Error(`make the names first: bun generate/extra-material.ts ${language} names`);
    const NAMES: Record<string, string> = {...read(NAMES_FILE), ...L.names};
    const nameOf = (w: string) => (NAMES[w] || (w.endsWith('s') && NAMES[w.slice(0, -1)]) || '') as string;
    const namesIn = (texts: Texts) => new Map([...new Set(Object.values(texts).flatMap(wordsOf))].flatMap((w) => (nameOf(w) ? [[w, nameOf(w)] as const] : [])));
    const plainOf = new Map([...osnb].map(([k, t]) => [k, plain(t)]));
    const found = new WeakMap<Item, {quote: string; verse: string}[]>();
    /** The quotations of a text, with the verse in our Bible in the language. */
    const quoted = (p: Item) => {
        const have = found.get(p);
        if (have) return have;
        const out: {quote: string; verse: string}[] = [];
        for (const q of new Set(Object.values(p.nb).flatMap(quotes))) {
            const n = wordsOf(q).length;
            if (n < 3) continue;
            const key = p.near.find((k) => plainOf.get(k)?.includes(plain(q))) ?? (n > 3 ? [...plainOf].find(([, t]) => t.includes(plain(q)))?.[0] : undefined);
            if (key && theirs.has(key)) out.push({quote: q, verse: theirs.get(key)!});
        }
        found.set(p, out);
        return out;
    };
    const faults = (p: Item, t: Texts): Record<string, string[]> => {
        const out: Record<string, string[]> = {}, from = quoted(p);
        for (const [k, b] of Object.entries(p.nb)) {
            const n = t[k], f: string[] = [];
            if (!n?.trim()) { out[k] = ['the text is missing']; continue; }
            if (digits(b) !== digits(n)) f.push(`numbers differ: ${digits(b) || 'none'} / ${digits(n) || 'none'}`);
            if (marks(b) !== marks(n)) f.push('headings, bold, lists, {{…}} or Hebrew and Greek words differ');
            if (b.split('\n\n').length !== n.split('\n\n').length) f.push('the number of paragraphs differs');
            if (quotes(b).length !== quotes(n).length) f.push('the number of quotations «…» differs');
            if (b.length > 60 && (n.length < b.length * 0.8 || n.length > b.length * 1.5)) f.push('the length differs much: is something left out or added?');
            const odd = wordsOf(n).filter((w) => /[æøå]/i.test(w) && !b.includes(`*${w}`));
            if (odd.length) f.push(`Norwegian letters: ${odd.join(', ')}`);
            if (!k.startsWith('alias') && !k.startsWith('keywords')) for (const [w, name] of namesIn({k: b})) if (!name.split(' / ').some((x) => plain(n).includes(plain(x)))) f.push(`«${w}» is «${name}» in our Bible, and the text does not have it`);
            quotes(b).forEach((q, i) => { const v = from.find((x) => x.quote === q), mine = quotes(n)[i]; if (v && mine && !plain(v.verse).includes(plain(mine))) f.push(`the quotation «${mine}» must have the exact words of our verse: ${v.verse}`); });
            if (f.length) out[k] = f;
        }
        return out;
    };
    const RULES = (batch: Item[]) => `${L.rules}
- Good, natural ${L.name} with a sentence rhythm of its own, not the Norwegian word for word. Everything is to be there: nothing added, explained or left out.
- Numbers, years, paragraphs (an empty line between), quotation marks «…», headings (#), bold (**), lists, {{…}} and Hebrew and Greek words stand as in the Norwegian.
- Names are those of our ${L.name} Bible (where two are given, the one of the person or place meant): ${[...namesIn(Object.assign({}, ...batch.map((p, i) => Object.fromEntries(Object.entries(p.nb).map(([k, t]) => [`${i}${k}`, t])))))].map(([a, b]) => `${a} = ${b}`).join('; ') || '(none)'}.
- The text is written from the faith of the Church. What the Bible tells happened is told as something that happened. Put in no reservations, and change nothing of what is said about God, Jesus or the Holy Spirit.`;
    const translate = async (batch: Item[]): Promise<Record<string, Texts>> => {
        const items = await ask(TRANSLATOR, `Translate ${PLAN[kind] ?? `texts for readers of the Bible (${kind.replaceAll('_', ' ')})`} from Norwegian into ${L.name}.

${RULES(batch)}
- A quotation from the Bible has exactly the words of the verse in our ${L.name} Bible. The verses are below.
- Do not use tools. Answer with every text, each with the "k" it came with.

=== QUOTED VERSES ===
${batch.flatMap(quoted).map((v) => `Norwegian quotation: «${v.quote}»\n${L.name} verse: ${v.verse}`).join('\n\n') || '(none)'}

=== THE TEXTS ===
${JSON.stringify(batch.flatMap((p) => Object.entries(p.nb).map(([k, t]) => ({k: `${p.id}|${k}`, t}))), null, 1)}`, ['k', 't']);
        const out: Record<string, Texts> = Object.fromEntries(batch.map((p) => [p.id, {}]));
        for (const {k, t} of items) { const i = k!.indexOf('|'), o = out[k!.slice(0, i)]; if (o) o[k!.slice(i + 1)] = t!; }
        return out;
    };
    const proofread = async (batch: Item[], done: Record<string, Texts>, model: string, onlyFaults: boolean): Promise<number> => {
        const rows = batch.flatMap((p) => { const f = faults(p, done[p.id]!); return Object.entries(p.nb).filter(([k]) => !onlyFaults || f[k]).map(([k, nb]) => ({k: `${p.id}|${k}`, norwegian: nb, translation: done[p.id]![k] ?? '', ...(f[k] ? {check: f[k]} : {})})); });
        if (!rows.length) return 0;
        const fixes = await ask(model, `Proofread a translation from Norwegian into ${L.name}, made by another. Compare sentence by sentence and find:
- what is left out, added or has another meaning (also numbers, names and negations)
- what is not correct ${L.name}, and Norwegian words left standing
- what stands in "check": a program found it. Correct it, unless it is plainly right as it stands (a name that the sentence rightly gives with a pronoun, another inflection).
Correct only what is wrong, not taste. The rules it was made by:
${RULES(batch)}
"find" is verbatim from "translation" and stands only once in it; if the whole text is wrong or empty, "find" is empty and "replace" is the whole new text. If all is right, answer with an empty list. Do not use tools.

${JSON.stringify(rows, null, 1)}`, ['k', 'find', 'replace', 'why']);
        let n = 0;
        for (const f of fixes) {
            const i = f.k!.indexOf('|'), id = f.k!.slice(0, i), k = f.k!.slice(i + 1), t = done[id];
            if (!t || !(k in batch.find((p) => p.id === id)!.nb) || f.find === f.replace) continue;
            if (!f.find) { if (f.replace) { t[k] = f.replace; n++; } }
            else if ((t[k] ?? '').split(f.find).length === 2) { t[k] = t[k]!.split(f.find).join(f.replace!); n++; }
        }
        return n;
    };

    const from = path.join(import.meta.dir, kind, 'nb'), kept = (id: string) => path.join(WORK, kind, `${id}.json`);
    const files = (fs.readdirSync(from, {recursive: true}) as string[]).filter((f) => /\.(json|md|txt)$/.test(f) && !path.basename(f).startsWith('.')).sort();
    const all = files.flatMap((f) => itemsOf(kind, f)), size = (p: Item) => Object.values(p.nb).join('').length;
    // What the checks find, but for what a last reading has seen and let stand.
    const stillWrong = (p: Item) => { const d = read(kept(p.id)); return Object.entries(faults(p, d.texts)).map(([k, v]) => [k, v.filter((f) => !d.read?.includes(f))] as const).filter(([, v]) => v.length); };
    if (leftovers) {
        const wrong = all.filter((p) => fs.existsSync(kept(p.id)) && stillWrong(p).length), jobs: Item[][] = [];
        console.log(kind, 'leftovers', wrong.length);
        for (let i = 0; i < wrong.length; i += 6) jobs.push(wrong.slice(i, i + 6));
        await pool(jobs, async (batch) => { try {
            const texts = Object.fromEntries(batch.map((p) => [p.id, read(kept(p.id)).texts as Texts])), n = await proofread(batch, texts, 'gemini-4-hydrogen-high', true);
            for (const p of batch) write(kept(p.id), {...read(kept(p.id)), texts: texts[p.id], read: Object.values(faults(p, texts[p.id]!)).flat()});
            console.log(batch[0]!.id, `+${batch.length - 1}, corrected ${n}`);
        } catch (e) { console.log('FAILED', batch[0]!.id, String(e).slice(0, 200)); } });
    } else {
        const left = all.filter((p) => (!only.length || only.includes(p.id) || only.includes(p.file)) && !fs.existsSync(kept(p.id))).sort((a, b) => size(b) - size(a)), batches: Item[][] = [];
        for (const p of left) { const last = batches.at(-1); if (last && last.reduce((n, x) => n + size(x), size(p)) <= BATCH) last.push(p); else batches.push([p]); }
        console.log(kind, 'batches', batches.length);
        await pool(batches, async (batch) => { try {
            const texts = await translate(batch), changed = [await proofread(batch, texts, READER, false)];
            if (batch.some((p) => Object.keys(faults(p, texts[p.id]!)).length)) changed.push(await proofread(batch, texts, TRANSLATOR, true));
            for (const p of batch) if (Object.keys(p.nb).every((k) => texts[p.id]![k]?.trim())) write(kept(p.id), {by: TRANSLATOR, texts: texts[p.id]});
            console.log(`${new Date().toTimeString().slice(0, 5)} ${batch[0]!.id} +${batch.length - 1}, corrected ${changed.join('+')}`);
        } catch (e) { console.log('FAILED', batch.map((p) => p.id).join(' ').slice(0, 200), String(e).slice(0, 200)); } });
    }
    // Into generate/. A file with a fault left waits for the last reading.
    const parts = new Map<string, Item[]>(), todo: Record<string, unknown> = {};
    for (const p of all) parts.set(p.file, [...(parts.get(p.file) ?? []), p]);
    let written = 0;
    for (const [file, items] of parts) {
        if (!items.every((p) => fs.existsSync(kept(p.id)))) continue;
        const wrong = items.flatMap((p) => stillWrong(p).map(([k, v]) => ({k, v, nb: p.nb[k], text: read(kept(p.id)).texts[k]})));
        if (wrong.length) { todo[file] = wrong; continue; }
        const texts: Texts = Object.assign({}, ...items.map((p) => Object.fromEntries(Object.entries(read(kept(p.id)).texts as Texts).map(([k, v]) => [k, withAddresses(v, p.nb[k] ?? '')])))), to = path.join(import.meta.dir, kind, language, file);
        if (kind === 'persons') write(to, withTexts(read(path.join(from, file)), texts));
        else if (file.endsWith('.json')) write(to, withLeaves(read(path.join(from, file)), texts));
        else { fs.mkdirSync(path.dirname(to), {recursive: true}); fs.writeFileSync(to, `${texts.text!.trim()}\n`); }
        written++;
    }
    write(path.join(WORK, `todo-${kind}.json`), todo);
    console.log(`DONE ${kind}: written ${written} of ${parts.size}, to look at ${Object.keys(todo).length}`);
}
