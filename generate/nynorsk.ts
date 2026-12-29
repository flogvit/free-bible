/**
 * bun generate/nynorsk.ts <kind> [files…]
 *
 * The supporting material from bokmål to nynorsk: people, themes, stories, summaries and
 * the rest (`KINDS`), from `generate/<kind>/nb` to `generate/<kind>/nn`, with Gemini through `agy`
 * (Vegard's subscription, no API key). For each batch:
 *   1. Helium (high) translates; quotations get the words of osnn.
 *   2. The code checks: every text is there, the same numbers and paragraphs, quotations,
 *      and every word against Norsk ordbank.
 *   3. Helium (low) reads it against the bokmål, with what the code found.
 * What is still wrong after two readings is written to `todo-<kind>.json` in the work folder.
 *
 * Every answer is kept in the work folder (NYNORSK_WORK, or ~/.cache/flogvit-nynorsk), so a
 * run that stops goes on where it was. The word list is `fullformer_2012.txt` from
 * https://www.nb.no/sprakbanken/ (Norsk ordbank, nynorsk), in the same folder.
 * How-to: docs/nynorsk.md
 */
import * as fs from 'fs';
import * as os from 'os';
import path from 'path';

type Verses = {bookId: number; chapter: number; verses: number[]}[];
type Person = {id: string; name: string; title: string; lifespan?: string; summary: string; roles: string[]; aliases?: string[]; versions?: unknown;
    keyEvents: {title: string; description: string; verses: Verses}[]; article?: {title: string; text: string; verses: Verses}[]};
type Texts = Record<string, string>;

const ROOT = path.join(import.meta.dir);
const WORK = process.env.NYNORSK_WORK ?? path.join(os.homedir(), '.cache', 'flogvit-nynorsk');
/** The Claude models of agy have a quota of their own: a second run with them, from the other end (docs/nynorsk.md). */
const [TRANSLATOR, READER] = (process.env.NYNORSK_MODELS ?? 'gemini-helium-high,gemini-helium-low').split(',') as [string, string];
const FROM_THE_END = process.env.NYNORSK_FROM === 'end';
const PARALLEL = Number(process.env.NYNORSK_PARALLEL ?? 6);
const BATCH = 9000; // characters of bokmål
const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf-8'));
const write = (f: string, d: unknown) => { fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n'); };

// ---- the Bible texts and the words ----

const bible = (name: string) => {
    const out = new Map<string, string>(), dir = path.join(ROOT, 'bibles_raw', name);
    for (const b of fs.readdirSync(dir)) if (/^\d+$/.test(b)) for (const c of fs.readdirSync(path.join(dir, b))) if (c.endsWith('.json'))
        for (const v of read(path.join(dir, b, c)) as {verseId: number; text: string}[]) out.set(`${b}:${c.slice(0, -5)}:${v.verseId}`, v.text);
    return out;
};
const [osnb, osnn] = [bible('osnb'), bible('osnn')];
const wordsOf = (s: string) => s.match(/[\p{L}]+(?:-[\p{L}]+)*/gu) ?? [];
const wordList = (file: string) => {
    const out = new Set<string>();
    for (const line of new TextDecoder('latin1').decode(fs.readFileSync(path.join(WORK, file))).split('\n')) {
        const [, , word, , , , , , norm] = line.trim().split('\t');
        if (word && norm === 'normert') out.add(word.toLowerCase());
    }
    return out;
};
const [known, bokmaal] = [wordList('fullformer_2012.txt'), wordList('fullformer_2005.txt')] as [Set<string>, Set<string>];
for (const t of osnn.values()) for (const w of wordsOf(t)) known.add(w.toLowerCase());
// Forms our text happens not to have.
for (const w of ['tilfluktsby', 'jebusitt', 'hetitt', 'hetittar', 'jebusittar', 'urkyrkja', 'urkyrkje']) known.add(w);
for (const t of osnb.values()) for (const w of wordsOf(t)) bokmaal.add(w.toLowerCase());
const whole = (w: string) => known.has(w) || (w.endsWith('s') && known.has(w.slice(0, -1)));
/** A word of the list, or two or three of them put together: «ørkenvandringa». */
const isWord = (w: string, deep = 2): boolean => whole(w) || w.split('-').length > 1 && w.split('-').every((p) => isWord(p, 0)) ||
    deep > 0 && [...w].some((_, i) => i >= 3 && w.length - i >= 3 && isWord(w.slice(i), deep - 1) && ['', 's', 'e'].some((j) => w.slice(0, i).endsWith(j) && w.slice(0, i - j.length).length >= 3 && known.has(w.slice(0, i - j.length))));
/** Common words of bokmål: with a capital they only begin a sentence. */
const small = new Set([...osnb.values()].flatMap(wordsOf).filter((w) => /^\p{Ll}/u.test(w)));
/** Right nynorsk, but not the form our own text has. */
const OURS: Record<string, string> = {gjeva: 'gje', hjå: 'hos', vert: 'blir', verta: 'bli', domen: 'dommen', domar: 'dommar', honom: 'han', disiplar: 'læresveinar', disiplane: 'læresveinane', kapitlet: 'kapittelet', me: 'vi', fyrste: 'første', rørde: 'rørte', arken: 'arka', trellkvinne: 'trælkvinne', trellkvinna: 'trælkvinna', trellkvinner: 'trælkvinner', trellkvinnene: 'trælkvinnene'};
/** The names our two texts spell in different ways: Ahasverus is Ahasveros in osnn. Found verse by verse, the most alike in the same verse. */
const far = (a: string, b: string) => {
    let row = Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((out, up, j) => [...out, j === 0 ? i : Math.min(up + 1, out[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))], []);
    return row[b.length]!;
};
const capital = (w: string) => /^\p{Lu}/u.test(w);
const NAMES: Map<string, string> = (() => {
    const inNn = new Set([...osnn.values()].flatMap(wordsOf)), common = new Set([...osnb.values()].flatMap(wordsOf).filter((w) => !capital(w)));
    const votes = new Map<string, Map<string, number>>();
    for (const [key, text] of osnb) for (const w of new Set(wordsOf(text))) {
        if (!capital(w) || inNn.has(w) || common.has(w.toLowerCase()) || (w.endsWith('s') && inNn.has(w.slice(0, -1)))) continue;
        const best = wordsOf(osnn.get(key) ?? '').filter((x) => capital(x) && !text.includes(x) && x[0] === w[0]).map((x) => [far(w, x), x] as const).sort((a, b) => a[0] - b[0])[0];
        if (!best || best[0] > Math.max(2, w.length / 3)) continue;
        const v = votes.get(w) ?? new Map<string, number>(); v.set(best[1], (v.get(best[1]) ?? 0) + 1); votes.set(w, v);
    }
    return new Map([...votes].map(([w, v]) => [w, [...v].sort((a, b) => b[1] - a[1])[0]![0]]));
})();
/** Most alike, but another name. */
for (const w of ['Tela', 'Anok', 'Magdala', 'Rafael']) NAMES.delete(w);
const nameOf = (w: string) => NAMES.get(w) ?? (w.endsWith('s') && NAMES.has(w.slice(0, -1)) && NAMES.get(w.slice(0, -1)) !== w ? `${NAMES.get(w.slice(0, -1))}s` : undefined);
/** What stands between « and », as the verses have it. */
const quotes = (s: string) => [...s.matchAll(/«([^«»]+)»/g)].map((m) => m[1]!);
const plain = (s: string) => wordsOf(s).join(' ').toLowerCase();

// ---- a person as texts, and back ----

function textsOf(p: Person): Texts {
    const t: Texts = {name: p.name, title: p.title, summary: p.summary};
    if (p.lifespan) t.lifespan = p.lifespan;
    p.roles.forEach((r, i) => (t[`role.${i}`] = r));
    p.aliases?.forEach((a, i) => (t[`alias.${i}`] = a));
    p.keyEvents.forEach((e, i) => { t[`event.${i}.title`] = e.title; t[`event.${i}.text`] = e.description; });
    p.article?.forEach((a, i) => { t[`article.${i}.title`] = a.title; t[`article.${i}.text`] = a.text; });
    return t;
}
function withTexts(p: Person, t: Texts): Person {
    const {versions: _, ...rest} = p;
    return {
        ...rest, name: t.name!, title: t.title!, summary: t.summary!, ...(p.lifespan ? {lifespan: t.lifespan!} : {}),
        roles: p.roles.map((_, i) => t[`role.${i}`]!),
        ...(p.aliases ? {aliases: p.aliases.map((a, i) => t[`alias.${i}`]!)} : {}),
        keyEvents: p.keyEvents.map((e, i) => ({...e, title: t[`event.${i}.title`]!, description: t[`event.${i}.text`]!})),
        ...(p.article ? {article: p.article.map((a, i) => ({...a, title: t[`article.${i}.title`]!, text: t[`article.${i}.text`]!}))} : {}),
    };
}

// ---- everything else as texts, and back ----

interface Kind {
    /** What the texts are, told to the translator. */
    what: string;
    /** The fields that are read by people: the path, with numbers as «0». The rest is left as it is. */
    fields?: RegExp;
}
const KINDS: Record<string, Kind> = {
    persons: {what: 'artiklar om personar i Bibelen'},
    themes: {what: 'temaartiklar til Bibelen', fields: /^(title|introduction|sections\.0\.(title|description))$/},
    stories: {what: 'titlar, stikkord og korte omtalar av forteljingar i Bibelen', fields: /^(title|description|keywords\.0)$/},
    chapter_summaries: {what: 'samandrag av kapittel i Bibelen'},
    book_summaries: {what: 'samandrag av bøker i Bibelen'},
    days: {what: 'tekstar om heilagdagane i kyrkjeåret', fields: /^(name|description|biblicalBasis|significance|liturgicalContext|history|otConnections|references\.0\.reason)$/},
    gospel_parallels: {what: 'titlar og merknader til parallelltekstar i evangelia', fields: /^(description|sections\.0\.(name|description)|parallels\.0\.(title|notes))$/},
    prophecies: {what: 'tekstar om profetiar og korleis dei vart oppfylte', fields: /^(categories\.0\.(name|description)|prophecies\.0\.(title|explanation))$/},
    timeline: {what: 'hendingar på ei tidslinje over Bibelen og verdshistoria', fields: /^(periods\.0\.(name|description)|events\.0\.(title|description|year_display)|book_name|sections\.0\.(title|description))$/},
    reading_plans: {what: 'namn på og omtalar av leseplanar', fields: /^(0\.)?(name|description|readings\.0\.label)$/},
    chapter_insights: {what: 'oversikter til kapittel i Bibelen', fields: /(^|\.)(title|buttonText|hint|intro|text|note|content|leftTitle|rightTitle|description|deed|name|years|created\.0|footer)$/},
    number_symbolism: {what: 'tekstar om tal i Bibelen', fields: /^(meaning|description|footnotes\.0\.text)$/},
    daily_verse: {what: 'korte stikkord til dagens vers', fields: /^(description|verses\.0\.note)$/},
    important_words: {what: 'forklaringar av viktige ord i eit kapittel. "word" er ordet slik det står i den nynorske Bibelteksten', fields: /^0\.(word|explanation)$/},
    book_context: {what: 'historisk og kulturell bakgrunn til bøkene i Bibelen'},
    chapter_context: {what: 'bakgrunn til kapittel i Bibelen'},
    verse_prayer: {what: 'bøner til bibelvers'},
    verse_sermon: {what: 'korte preiker til bibelvers'},
};

/** A text can be a part of a file: `keys` are its texts, `near` the verses it is about. */
interface Item { id: string; file: string; nb: Texts; near: string[] }

function leaves(o: unknown, fields: RegExp, at = '', out: Texts = {}): Texts {
    if (typeof o === 'string') { if (o.trim() && fields.test(at.replace(/\d+/g, '0'))) out[at] = o; }
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!/^_?versions$/.test(k)) leaves(v, fields, at ? `${at}.${k}` : k, out);
    return out;
}
function withLeaves(o: unknown, t: Texts, at = ''): unknown {
    if (typeof o === 'string') return t[at] ?? o;
    const to = (k: string) => (at ? `${at}.${k}` : k);
    if (Array.isArray(o)) return o.map((v, i) => withLeaves(v, t, to(String(i))));
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).filter(([k]) => !/^_?versions$/.test(k)).map(([k, v]) => [k, withLeaves(v, t, to(k))]));
    return o;
}
/** The verses a file is about: those it points to, and the chapter in its name. */
function versesOf(file: string, o: unknown): string[] {
    const out = new Set<string>(), chapter = /(?:^|\/)(\d+)-(\d+)\.(md|json)$/.exec(file), verse = /^(\d+)-(\d+)-(\d+)\.txt$/.exec(file);
    if (verse) out.add(verse.slice(1).join(':'));
    if (chapter) for (const k of osnb.keys()) if (k.startsWith(`${chapter[1]}:${chapter[2]}:`)) out.add(k);
    (function walk(x: unknown): void {
        if (!x || typeof x !== 'object') return;
        const v = x as {bookId?: number; chapter?: number; verses?: number[]};
        if (v.bookId && v.chapter && Array.isArray(v.verses)) for (const n of v.verses) out.add(`${v.bookId}:${v.chapter}:${n}`);
        Object.values(x).forEach(walk);
    })(o);
    return [...out];
}
const source = (kind: string, file: string) => path.join(ROOT, kind, 'nb', file);
const isJson = (file: string) => file.endsWith('.json');
function itemsOf(kind: string, file: string): Item[] {
    const raw = fs.readFileSync(source(kind, file), 'utf-8'), doc = isJson(file) ? JSON.parse(raw) : null;
    const nb: Texts = kind === 'persons' ? textsOf(doc) : doc ? leaves(doc, KINDS[kind]!.fields!) : {text: raw.trim()};
    const near = versesOf(file, doc), id = file.replace(/\.\w+$/, '').replaceAll('/', '~');
    if (kind === 'persons') return [{id, file, nb, near}];
    const parts: Texts[] = [{}];
    let n = 0;
    for (const [k, t] of Object.entries(nb)) {
        if (n && n + t.length > BATCH) { parts.push({}); n = 0; }
        parts.at(-1)![k] = t; n += t.length + 20;
    }
    return parts.map((part, i) => ({id: parts.length > 1 ? `${id}#${i}` : id, file, nb: part, near}));
}

const plainOsnb = [...osnb].map(([k, t]) => [k, plain(t)] as const);
const plainOf = new Map(plainOsnb);
/** Bokmål quotation → the verse it is from, in both. A long one is found wherever it stands. */
const found = new WeakMap<Item, {quote: string; nb: string; nn: string}[]>();
function quoted(p: Item): {quote: string; nb: string; nn: string}[] {
    const have = found.get(p);
    if (have) return have;
    const out: {quote: string; nb: string; nn: string}[] = [];
    for (const text of Object.values(p.nb)) for (const q of quotes(text)) {
        const words = wordsOf(q).length;
        if (words < (p.near.length > 12 ? 3 : 2) || out.some((o) => o.quote === q)) continue;
        const key = p.near.find((k) => plainOf.get(k)?.includes(plain(q))) ?? (words > 3 ? plainOsnb.find(([, t]) => t.includes(plain(q)))?.[0] : undefined);
        if (key && osnn.has(key)) out.push({quote: q, nb: osnb.get(key)!, nn: osnn.get(key)!});
    }
    found.set(p, out);
    return out;
}

// ---- the checks ----

const digits = (s: string) => (s.match(/\d+/g) ?? []).sort().join(' ');
/** What is not words: headings, bold, lists, places to fill in, and Hebrew and Greek. */
const marks = (s: string) => (s.match(/\{\{[^}]*\}\}|^#+ |^[-*] |\*\*|[\u0370-\u05ff\u1f00-\u1fff]+/gmu) ?? []).join(' ');
/** How a Hebrew or Greek word is said: no nynorsk, and right. */
const said = (s: string) => [...s.matchAll(/[\u0370-\u05ff\u1f00-\u1fff][^()\n]{0,4}\(([^)]*)\)|\*([^*\n]+)\*|«([^«»]+)» \([\u0370-\u05ff\u1f00-\u1fff]|(?:gresk|hebraisk|arameisk|latin)[^\s]*:? «?([\p{L}-]+)/giu)].flatMap((m) => wordsOf(m[1] ?? m[2] ?? m[3] ?? m[4]!)).map((w) => w.toLowerCase()).filter((w) => !small.has(w));
const ABBREVIATIONS = new Set(['kap', 'ca', 'jf', 'osv', 'dvs', 'bl', 'pga', 'vv', 'ff', 'kr', 'fkr', 'ekr', 'mos', 'nr', 'st', 'bla', 'mm']);
function faults(p: Item, nn: Texts): Record<string, string[]> {
    const nb = p.nb, out: Record<string, string[]> = {}, from = quoted(p);
    const same = new Set(Object.values(nb).flatMap(wordsOf).map((w) => w.toLowerCase()));
    const names = new Set(Object.values(nb).flatMap(wordsOf).filter((w) => capital(w) && !small.has(w.toLowerCase())).flatMap((w) => [w, ...w.split('-')]).map((w) => w.toLowerCase()).concat(Object.values(nb).flatMap(said)));
    for (const [k, b] of Object.entries(nb)) {
        const n = nn[k], f: string[] = [], add = (s: string) => f.push(s);
        if (!n?.trim()) { out[k] = ['the text is missing']; continue; }
        if (digits(b) !== digits(n)) add(`numbers differ: bokmål has ${digits(b) || 'none'}, nynorsk has ${digits(n) || 'none'}`);
        if (marks(b) !== marks(n)) add('headings, bold, lists, {{…}} or Hebrew and Greek words differ');
        if (b.split('\n\n').length !== n.split('\n\n').length) add('the number of paragraphs differs');
        if (quotes(b).length !== quotes(n).length) add('the number of quotations «…» differs');
        if (b.length > 60 && (n.length < b.length * 0.8 || n.length > b.length * 1.25)) add('the length differs much: is something left out or added?');
        const outside = n.replace(/«[^«»]*»/g, ' ');
        for (const w of new Set(wordsOf(n))) {
            const low = w.toLowerCase();
            if (!/^[\p{Script=Latin}-]+$/u.test(low) || ABBREVIATIONS.has(low) || names.has(low) || names.has(low.replace(/s$/, ''))) continue;
            // In neither list and the same in both: «glossolali», «mechollal».
            if (same.has(low) && !bokmaal.has(low) && !/(ene|ede|else|het|sjon[a-z]+)$/.test(low)) continue;
            if (!isWord(low)) add(`«${w}» is not in the nynorsk dictionary`);
        }
        if (!k.startsWith('alias')) for (const w of new Set(wordsOf(n))) if (nameOf(w)) add(`the name is «${nameOf(w)}» in our nynorsk Bible, not «${w}»`);
        for (const w of new Set(wordsOf(outside))) if (OURS[w.toLowerCase()] && !(w.toLowerCase() === 'fyrste' && !/første/i.test(b))) add(`we write «${OURS[w.toLowerCase()]}», not «${w}»`);
        quotes(b).forEach((q, i) => {
            const v = from.find((x) => x.quote === q), mine = quotes(n)[i];
            if (v && mine && !plain(v.nn).includes(plain(mine))) add(`the quotation «${mine}» must have the exact words of our nynorsk verse: ${v.nn}`);
        });
        if (f.length) out[k] = f;
    }
    return out;
}

// ---- agy ----

const EMPTY = path.join(WORK, 'empty');
const schema = (item: string[]) => JSON.stringify({type: 'object', required: ['items'], properties: {items: {type: 'array', items: {type: 'object', required: item, properties: Object.fromEntries(item.map((k) => [k, {type: 'string'}]))}}}});
async function ask(model: string, prompt: string, item: string[]): Promise<Record<string, string>[]> {
    for (let turn = 1; ; turn++) {
        const proc = Bun.spawn(['agy', '-p', prompt, '--model', model, '--mode', 'plan', '--sandbox', '--print-timeout', '280s', '--output-format', 'json', '--json-schema', schema(item)], {cwd: EMPTY, stdout: 'pipe', stderr: 'pipe'});
        const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
        try {
            const d = JSON.parse(out), r = d.structured_output ?? d.response, items = (typeof r === 'string' ? JSON.parse(r) : r).items;
            if (Array.isArray(items)) return items;
        } catch { /* told below */ }
        const quota = /quota|exhausted|limit reached|429/i.test(out + err);
        console.log(`${new Date().toTimeString().slice(0, 5)} ${model} ${quota ? 'quota is used up, waits 15 min' : `no answer (${turn})`}: ${(err || out).slice(0, 160).replaceAll('\n', ' ')}`);
        if (!quota && turn >= 4) throw new Error('no answer');
        await Bun.sleep(quota ? 15 * 60_000 : 20_000 * turn);
        if (quota) turn = 0;
    }
}

const STYLE = `- Gjeldande rettskriving for nynorsk, i forma til Bibelteksten vår: a-infinitiv (vera, skilja, bera, koma), eg, dei, ho/henne, han, dykk, ikkje, berre, noko, korleis, kva, kven.
- Vi skriv: blir og bli (ikkje vert/verta) i notid og infinitiv, vart i fortid; gje, gjev, gav (ikkje gjeva); hos (ikkje hjå); læresvein; dommen og dommar; øvsteprest; born; skaparverket; himmellekam; kapittelet; trælkvinne; arka (ho); f.Kr. og e.Kr.
- Bøkene heiter mellom anna Domarane, Salmane, Ordtøka, Forkynnaren, Høgsongen, Klagesongane, Apostelgjerningane, Romarane, Korintarane, Galatarane, Efesarane, Filipparane, Kolossarane, Tessalonikarane, Hebrearane og Openberringa. Forkortingar med tal (1 Mos 3,15) står som dei er.
- Naturleg, god nynorsk med eiga setningsrytme, ikkje bokmål ord for ord med nynorske endingar. Unngå tunge genitivar og opphoping av substantiv.`;
const PERSONS = `- "alias" er andre namn: skrivemåtar av eit namn står som dei er, men vanlege ord blir omsette («Menneskesønnen» → «Menneskesonen», «kongen» → «kongen»).
- "role" er eit yrke eller ei rolle i eintal med liten forbokstav (dommer → dommar, øversteprest → øvsteprest, hærfører → hærførar, stamfar → stamfar).
`;
const FAITH = 'Teksten er skriven frå kyrkja si tru. Det Bibelen fortel at skjedde, blir fortalt som noko som skjedde. Ikkje legg inn atterhald, og ikkje endra kva som blir sagt om Gud, Jesus eller Den heilage ande.';

const renamed = (batch: Item[]) => [...new Set(batch.flatMap((p) => Object.values(p.nb).flatMap(wordsOf)))].flatMap((w) => { const n = nameOf(w); return n ? [`${w} → ${n}`] : []; }).join(', ');

async function translate(batch: Item[], kind: string): Promise<Record<string, Texts>> {
    const input = batch.flatMap((p) => Object.entries(p.nb).map(([k, t]) => ({k: `${p.id}|${k}`, t})));
    const verses = batch.flatMap(quoted);
    const items = await ask(TRANSLATOR, `Du set om ${KINDS[kind]!.what} frå bokmål til nynorsk.

${STYLE}
- Alt innhald skal med. Ikkje legg til, forklar eller utelat noko. Tal, årstal, avsnitt (tom linje mellom) og hermeteikn «…» står som i bokmålsteksten.
- Eigennamn står som dei er, også i "name", så nær som desse, som heiter noko anna i den nynorske Bibelen vår: ${renamed(batch) || '(ingen)'}. Forklaringa i parentes blir omsett («Josjafats sønn» → «Josjafats son»).
${kind === 'persons' ? PERSONS : ''}- Overskrifter (#), feit skrift (**), lister, {{…}}, skriftstader og hebraiske og greske ord med uttale står nøyaktig som i bokmålsteksten.
- ${FAITH}
- Når ein tekst siterer Bibelen, skal sitatet ha nøyaktig dei orda verset har i den nynorske Bibelteksten vår. Versa står under.
- Bruk ikkje verktøy. Svar med alle tekstane, kvar med same "k" som han kom med.

=== VERS SOM BLIR SITERTE ===
${verses.map((v) => `Sitat: «${v.quote}»\nBokmål: ${v.nb}\nNynorsk: ${v.nn}`).join('\n\n') || '(ingen)'}

=== TEKSTANE ===
${JSON.stringify(input, null, 1)}`, ['k', 't']);
    const out: Record<string, Texts> = Object.fromEntries(batch.map((p) => [p.id, {}]));
    for (const {k, t} of items) { const i = k!.indexOf('|'); const o = out[k!.slice(0, i)]; if (o) o[k!.slice(i + 1)] = t!; }
    return out;
}

/** One reading against the bokmål. Gives how many places it changed. */
async function proofread(batch: Item[], nn: Record<string, Texts>, model: string, only: boolean): Promise<number> {
    const rows = batch.flatMap((p) => { const f = faults(p, nn[p.id]!); return Object.entries(p.nb).filter(([k]) => !only || f[k]).map(([k, nb]) => ({k: `${p.id}|${k}`, nb, nn: nn[p.id]![k] ?? '', ...(f[k] ? {check: f[k]} : {})})); });
    if (!rows.length) return 0;
    const fixes = await ask(model, `Du les korrektur på ei omsetjing frå bokmål til nynorsk. Ein annan har omsett. Samanlikn setning for setning med bokmålsteksten og finn:
- alt som er utelate, lagt til eller har fått ei anna meining (òg tal, namn og nektingar)
- ord og former som ikkje er rett nynorsk, og bokmålsord som har vorte ståande
- det som står i "check": det har eit program funne. Rett det, om det ikkje openbert er rett slik det står (eit eigennamn, eit samansett ord).
Rett berre det som er gale, ikkje smak. Slik skriv vi:
${STYLE}
- Namn som heiter noko anna i den nynorske Bibelen vår: ${renamed(batch) || '(ingen)'}.
- ${FAITH}
"find" er ordrett frå "nn" og står berre éin gong i den teksten; er heile teksten gal eller tom, er "find" tom og "replace" er heile den nye teksten. "replace" er det som skal stå i staden. Er alt rett, svarar du med ei tom liste. Bruk ikkje verktøy.

${JSON.stringify(rows, null, 1)}`, ['k', 'find', 'replace', 'why']);
    let done = 0;
    for (const f of fixes) {
        const i = f.k!.indexOf('|'), t = nn[f.k!.slice(0, i)], k = f.k!.slice(i + 1);
        if (!t || !(k in batch.find((p) => p.id === f.k!.slice(0, i))!.nb) || f.find === f.replace) continue;
        if (!f.find) { t[k] = f.replace!; done++; }
        else if ((t[k] ?? '').split(f.find).length === 2) { t[k] = t[k]!.split(f.find).join(f.replace!); done++; }
    }
    return done;
}

// ---- the run ----

/** What the checks find, but for what a last reading has seen and let stand. */
function stillWrong(p: Item, d: {texts: Texts; read?: string[]}): Record<string, string[]> {
    return Object.fromEntries(Object.entries(faults(p, d.texts)).map(([k, v]) => [k, v.filter((f) => !d.read?.includes(f))] as const).filter(([, v]) => v.length));
}

async function main() {
    const args = process.argv.slice(2), leftovers = args.includes('--leftovers'), [kind = '', ...only] = args.filter((a) => !a.startsWith('--'));
    if (kind === 'names') return console.log([...NAMES].map(([a, b]) => `${a} → ${b}`).join(', '));
    if (!KINDS[kind]) throw new Error(`which kind? ${Object.keys(KINDS).join(', ')}`);
    fs.mkdirSync(EMPTY, {recursive: true});
    const from = path.join(ROOT, kind, 'nb'), done = path.join(WORK, kind), kept = (id: string) => path.join(done, `${id}.json`);
    const files = (fs.readdirSync(from, {recursive: true}) as string[]).filter((f) => /\.(json|md|txt)$/.test(f) && !path.basename(f).startsWith('.')).sort();
    const all = files.flatMap((f) => itemsOf(kind, f));
    const left = all.filter((p) => (!only.length || only.includes(p.id) || only.includes(p.file)) && !fs.existsSync(kept(p.id)));
    const size = (p: Item) => Object.values(p.nb).join('').length;
    left.sort((a, b) => size(b) - size(a));
    const batches: Item[][] = [];
    for (let batch: Item[] = [], n = 0; left.length || batch.length; ) {
        const next = left[0];
        if (!next || (batch.length && n + size(next) > BATCH)) { batches.push(batch); batch = []; n = 0; }
        else { batch.push(left.shift()!); n += size(next); }
    }
    if (leftovers) {
        // A last reading of what the checks still find. What it leaves as it is, is right.
        batches.length = 0;
        const wrong = all.filter((p) => fs.existsSync(kept(p.id)) && Object.keys(stillWrong(p, read(kept(p.id)))).length);
        console.log(kind, 'leftovers', wrong.length);
        for (let i = 0; i < wrong.length; i += 8) {
            const batch = wrong.slice(i, i + 8), nn = Object.fromEntries(batch.map((p) => [p.id, read(kept(p.id)).texts as Texts]));
            const changed = await proofread(batch, nn, TRANSLATOR, true);
            for (const p of batch) write(kept(p.id), {...read(kept(p.id)), texts: nn[p.id], read: Object.values(faults(p, nn[p.id]!)).flat()});
            console.log(batch[0]!.id, `+${batch.length - 1}, corrected ${changed}`);
        }
    }
    console.log(kind, 'batches', batches.length);
    if (FROM_THE_END) batches.reverse();
    let at = 0;
    await Promise.all(Array.from({length: PARALLEL}, async () => {
        for (let next = batches[at++]; next; next = batches[at++]) {
            const batch = next.filter((p) => !fs.existsSync(kept(p.id))); // The other run can have been here.
            if (!batch.length) continue;
            try {
                const nn = await translate(batch, kind), first = structuredClone(nn);
                const changed = [await proofread(batch, nn, READER, false)];
                if (batch.some((p) => Object.keys(faults(p, nn[p.id]!)).length)) changed.push(await proofread(batch, nn, TRANSLATOR, true));
                for (const p of batch) if (!fs.existsSync(kept(p.id))) write(kept(p.id), {by: TRANSLATOR, first: first[p.id], texts: nn[p.id], faults: faults(p, nn[p.id]!)});
                console.log(`${new Date().toTimeString().slice(0, 5)} ${batch[0]!.id} +${batch.length - 1}, corrected ${changed.join('+')}`);
            } catch (e) { console.log('FAILED', batch.map((p) => p.id).join(' '), String(e).slice(0, 200)); }
        }
    }));
    // Into generate/, and what is left for a person to look at.
    const todo: Record<string, unknown> = {};
    let written = 0;
    for (const file of files) {
        const texts: Texts = {}, parts = all.filter((p) => p.file === file);
        for (const p of parts) {
            if (!fs.existsSync(kept(p.id))) continue;
            const d = read(kept(p.id)), t = d.texts as Texts, wrong = stillWrong(p, d);
            if (Object.keys(wrong).length) todo[p.id] = Object.fromEntries(Object.entries(wrong).map(([k, v]) => [k, {faults: v, nb: p.nb[k], nn: t[k]}]));
            Object.assign(texts, t);
        }
        if (!parts.every((p) => Object.keys(p.nb).every((k) => texts[k]?.trim()))) continue;
        const to = path.join(ROOT, kind, 'nn', file);
        if (kind === 'persons') write(to, withTexts(read(source(kind, file)), texts));
        else if (isJson(file)) write(to, withLeaves(read(source(kind, file)), texts));
        else { fs.mkdirSync(path.dirname(to), {recursive: true}); fs.writeFileSync(to, `${texts.text!.trim()}\n`); }
        written++;
    }
    write(path.join(WORK, `todo-${kind}.json`), todo);
    console.log(`DONE ${kind}: written ${written} of ${files.length}, to look at ${Object.keys(todo).length}`);
}
if (import.meta.main) await main();
