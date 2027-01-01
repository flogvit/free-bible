/**
 * Which articles the Bible dictionary should have (#302): every word in the lists of important words,
 * put together into concepts.
 *
 * Adds to `dictionary/concepts.json`, the most used first, and writes `dictionary/people.json`: the words that
 * are a person with a page of their own. What is there already stays. Claude on a subscription, as in dictionary.ts.
 */
import './env.js';
import * as fs from 'fs';
import path from 'path';
import {askClaude, usage, week} from './check-prompts.js';
import {concepts, int, list, obj, str, type Concept} from './dictionary.js';

const HERE = path.join(import.meta.dirname), MODEL = 'claude-opus-5-6';
const read = <T>(...at: string[]): T => JSON.parse(fs.readFileSync(path.join(HERE, ...at), 'utf8')) as T;
const files = (...at: string[]) => fs.readdirSync(path.join(HERE, ...at)).filter(f => f.endsWith('.json'));
const WORK = path.join(HERE, '..', '.dictionary-work');
fs.mkdirSync(WORK, {recursive: true});

/** Each answer is kept, so a run that stops goes on from there. */
async function kept<T>(name: string, ask: () => Promise<T>): Promise<T> {
    const file = path.join(WORK, `${name}.json`);
    if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(await ask()));
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}
async function inParallel<A, B>(all: A[], jobs: number, run: (a: A, i: number) => Promise<B>): Promise<B[]> {
    const out: B[] = [];
    let next = 0;
    await Promise.all(Array.from({length: jobs}, async () => { while (next < all.length) { const i = next++; out[i] = await run(all[i]!, i); } }));
    return out;
}
const parts = <T>(all: T[], size: number): T[][] => Array.from({length: Math.ceil(all.length / size)}, (_, i) => all.slice(i * size, (i + 1) * size));
const slug = (title: string) => title.toLowerCase().replace(/[æä]/g, 'e').replace(/[øö]/g, 'o').replace(/å/g, 'a').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const words = new Map<string, {n: number; said: string[]}>();
for (const f of files('important_words', 'nb')) for (const w of read<{word: string; explanation: string; article?: string}[]>('important_words', 'nb', f)) {
    if (w.article) continue;
    const seen = words.get(w.word) ?? {n: 0, said: []};
    seen.n++;
    if (seen.said.length < 3) seen.said.push(w.explanation);
    words.set(w.word, seen);
}
const old = concepts(), all = [...words].sort((a, b) => a[0].localeCompare(b[0], 'nb'));
const line = ([word, {n, said}]: (typeof all)[number], i: number) => `${i + 1}. ${word} (${n}): ${said.join(' | ')}`;

// 1. What each word is, and the title of the article it belongs to.
const sorted = (await inParallel(parts(all, 150), 10, (part, i) => kept(`sort-${i}`, async () => {
    const {words: answer} = await askClaude(`A Bible site in Norwegian bokmål has a list of important words beside each chapter. Each word shall lead to an article in a Bible dictionary. Say for each word below what it is, and which article it belongs to.
- kind "person": one single person (or angel, or name of God) known by name. "title": the name, in the usual form in the Norwegian Bible, with the surname or descent only when it is needed to tell two apart.
- kind "article": everything else: things, offices, customs, places, peoples, rivers, mountains, feasts, measures, plants, words of faith, sayings. "title": the title of the article, the plainest form of the concept: a noun in the singular and without article («Hellig», «Profet», «Tiende»), a place or people by its name («Betel», «Moabittene»).
- One article per CONCEPT, not per word: forms, spellings, compounds and sayings that an article on the concept would explain get that concept's title («De eldste», «Byens eldste» → «Eldste»; «Kaste lodd» → «Lodd»; «Riv hjertet i stykker» → «Omvendelse» or «Sorg», by what its explanation says). A passing phrase never gets an article of its own: give it the concept it is about.
- Two things that only share a name get a title each, told apart in parentheses: «Hebron» the city.
- Titles of articles that are there already, use them when they fit: ${old.map(c => c.title).join(', ')}.
Every number once.

${part.map(line).join('\n')}`, obj({words: list(obj({n: int, kind: {type: 'string', enum: ['person', 'article']}, title: str}))}), MODEL, 'medium') as {words: {n: number; kind: string; title: string}[]};
    console.log(`sorted ${i}: ${answer.length} of ${part.length}, ${Math.round(week.used * 100)} % of the week`);
    return answer.filter(a => part[a.n - 1]).map(a => ({word: part[a.n - 1]![0], kind: a.kind, title: a.title.trim()}));
}))).flat();
const count = (ws: string[]) => ws.reduce((sum, w) => sum + words.get(w)!.n, 0);
const grouped = new Map<string, typeof sorted>();
for (const w of sorted) if (w.kind === 'article') grouped.set(w.title, [...(grouped.get(w.title) ?? []), w]);

// 2. The same concept under two titles.
const titles = [...grouped.keys()].sort((a, b) => a.localeCompare(b, 'nb'));
const {merge} = await kept('merge', async () => await askClaude(`These are the titles of articles in a Bible dictionary in Norwegian, each with how often its words are used. Several people made the list, so the same concept is there under more than one title, far apart in the alphabet too. Say which titles belong in another one: the same concept, another form or spelling, a verb beside its noun, a small part that the larger article explains in a paragraph and nobody would look up by itself. Keep apart what a reader would look up by itself, and two different places or peoples. "into" must be a title in the list that is not itself merged into another.\n\n${titles.map(t => `${t} (${count(grouped.get(t)!.map(w => w.word))})`).join('\n')}`, obj({merge: list(obj({title: str, into: str}))}), MODEL, 'high') as {merge: {title: string; into: string}[]});
const into = new Map(merge.filter(m => grouped.has(m.title) && grouped.has(m.into) && m.title !== m.into).map(m => [m.title, m.into]));
const end = (t: string): string => { const seen = new Set<string>(); while (into.has(t) && !seen.has(t)) { seen.add(t); t = into.get(t)!; } return t; };
const final = new Map<string, string[]>();
for (const [t, ws] of grouped) final.set(end(t), [...(final.get(end(t)) ?? []), ...ws.map(w => w.word)]);

// 3. How to find each one in the Bible.
const themes = files('themes', 'nb').map(f => `${f.slice(0, -5)}: ${(read<{title: string}>('themes', 'nb', f)).title}`);
const rest = [...final].filter(([t]) => !old.some(c => c.title === t)).sort((a, b) => count(b[1]) - count(a[1]));
const found = (await inParallel(parts(rest, 50), 10, (part, i) => kept(`find-${i}`, async () => {
    const {concepts: answer} = await askClaude(`For each article in a Bible dictionary in Norwegian bokmål, give what finds it in the Bible.
- "stem": a short regular expression, in small letters, for the Norwegian word and its forms as they stand in a Norwegian Bible («profet», «tiend», «hellig(?!dom)»). It must not match other words. Without (, ) groups that capture, other than (?! and (?:.
- "strongs": the one to five Strong's numbers of the Hebrew and Greek words behind it, as H1285 or G1242, the most important first. Only those you are sure of.
- "theme": the id of a theme below that teaches just this, else empty.
THEMES:\n${themes.join('\n')}\n\nTHE ARTICLES:\n${part.map(([t, ws], i) => `${i + 1}. ${t}: ${ws.slice(0, 8).join(', ')}. ${words.get(ws[0]!)!.said[0]}`).join('\n')}`, obj({concepts: list(obj({n: int, stem: str, strongs: list(str), theme: str}))}), MODEL, 'medium') as {concepts: {n: number; stem: string; strongs: string[]; theme: string}[]};
    console.log(`found ${i}: ${answer.length} of ${part.length}, ${Math.round(week.used * 100)} % of the week`);
    return answer.filter(a => part[a.n - 1]).map(a => ({title: part[a.n - 1]![0], stem: a.stem, strongs: a.strongs, theme: a.theme}));
}))).flat();

const ids = new Set(old.map(c => c.id)), known = new Set(themes.map(t => t.split(':')[0]!)), by = new Map(found.map(f => [f.title, f]));
const made: Concept[] = [];
for (const [title, ws] of rest) {
    const f = by.get(title);
    if (!f) { console.log(`no way to find ${title}`); continue; }
    let id = slug(title);
    for (let n = 2; ids.has(id); n++) id = `${slug(title)}-${n}`;
    ids.add(id);
    made.push({id, title, stem: f.stem, strongs: f.strongs.filter(s => /^[HG]\d+$/.test(s)), words: ws, ...(known.has(f.theme) ? {theme: f.theme} : {})});
}
const kept_ = old.map(c => (final.has(c.title) ? {...c, words: [...new Set([...(c.words ?? []), ...final.get(c.title)!])]} : c));
fs.writeFileSync(path.join(HERE, 'dictionary', 'concepts.json'), `[\n${[...kept_, ...made].map(c => `  ${JSON.stringify(c)}`).join(',\n')}\n]\n`);
fs.writeFileSync(path.join(HERE, 'dictionary', 'people.json'), `${JSON.stringify(Object.fromEntries(sorted.filter(w => w.kind === 'person').map(w => [w.word, w.title])), null, 1)}\n`);
console.log(`${made.length} new articles, ${sorted.filter(w => w.kind === 'person').length} words for people, ${words.size - sorted.length} words without an answer, ${usage.calls} calls, ${Math.round(week.used * 100)} % of the week`);
