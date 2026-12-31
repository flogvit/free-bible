#!/usr/bin/env bun
/**
 * Check osnb, osnn, osen and oses against the source on the owner's Claude subscription, not the API (#205).
 *
 * Every question is a fresh `claude -p` without tools, settings or history. Per chapter:
 *   1. three readings: bokmål alone, nynorsk alone, and the two side by side
 *   2. one ruling on every finding, with the forms looked up in Norsk Ordbank, which also writes the
 *      corrected verse
 *   (osen, oses, ossv, osfi, osfr and osde: alone, and beside the checked osnb; no word bank)
 *   3. the confirmed corrections go into the text; the old reading goes to `versions`
 * The findings, the rulings and the refused findings are kept in proofread/check/<book>/<chapter>.json (check-osen/, check-oses/), so
 * a chapter is never checked twice for the same text. Chosen from the trial in eval/proofread/trial.ts.
 *
 *   bun generate/check-text.ts --book 1-39 --max-week 75
 *   bun generate/check-text.ts --book 8 --dry-run       # rulings only, nothing written into the text
 *   bun generate/check-text.ts --book 8                 # writes the rulings already made
 *
 * Runbook: docs/running-jobs.md → «Checking osnb, osnn, osen and oses on the subscription».
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import {createHash} from 'crypto';
import {parseArgs, formatHelp, COMMON_FLAGS} from './cli.js';
import type {FlagSpec} from './cli.js';
import {quoteTrouble, readOriginalText} from './bible.js';
import {NOTES, compactPrompt, pairPrompt, witnessPrompt, finding, askClaude, usage, week} from './check-prompts.js';

const GEN = import.meta.dir;
const RAW = path.join(GEN, 'bibles_raw');
const ORDBANK = process.env.ORDBANK_DIR ?? path.join(os.homedir(), '.cache', 'flogvit-ordbank');
export const TEXTS = {nb: 'osnb', nn: 'osnn', en: 'osen', es: 'oses', sv: 'ossv', fi: 'osfi', fr: 'osfr', de: 'osde'} as const;
export type Lang = keyof typeof TEXTS;
/** What --text checks: the two Norwegian texts against each other, or the English or Spanish beside the checked osnb. */
const RUNS: Record<string, {langs: Lang[]; dir: string}> = {
    norwegian: {langs: ['nb', 'nn'], dir: 'check'},
    osen: {langs: ['en'], dir: 'check-osen'},
    oses: {langs: ['es'], dir: 'check-oses'},
    ossv: {langs: ['sv'], dir: 'check-ossv'},
    osfi: {langs: ['fi'], dir: 'check-osfi'},
    osfr: {langs: ['fr'], dir: 'check-osfr'},
    osde: {langs: ['de'], dir: 'check-osde'},
};
export interface TextVerse {verseId: number; text: string; versions?: any[]}
export interface Finding {verseId: number; quote: string; replacement: string; type: 'error' | 'grammar'; reason: string}
export interface Ruling {text: Lang; verseId: number; confirmed: number[]; verse: string; type: 'error' | 'grammar'; reason: string; oldDefensible: boolean}
const LANGUAGE: Record<Lang, string> = {nb: 'Norwegian bokmål', nn: 'Norwegian nynorsk', en: 'American English', es: 'Spanish', sv: 'Swedish', fi: 'Finnish', fr: 'French', de: 'German'};
interface Record_ {model: string; at: string; signature: string; findings: Partial<Record<Lang, Finding[]>>; rulings: Ruling[]; refused: string[]; appliedAt?: string; appliedSignature?: string}

const read = (t: string, b: number, c: number): TextVerse[] => JSON.parse(fs.readFileSync(path.join(RAW, t, `${b}`, `${c}.json`), 'utf8'));
export const signature = (...texts: TextVerse[][]) => createHash('sha256').update(JSON.stringify(texts.map(vs => vs.map(v => [v.verseId, v.text])))).digest('hex').slice(0, 16);

/** form → what Norsk Ordbank says of it: the valid entries only. */
const bank: Record<'nb' | 'nn', Map<string, Set<string>>> = {nb: new Map(), nn: new Map()};
export function loadWordBank(): void {
    for (const [lang, file] of [['nb', 'nob/fullformsliste.txt'], ['nn', 'nno/fullformer_2012.txt']] as const) {
        const today = new Date().toISOString().slice(0, 10).replaceAll('-', '.');
        for (const line of new TextDecoder('latin1').decode(fs.readFileSync(path.join(ORDBANK, file))).split('\n')) {
            const [, , form, tag, , , , to, norm] = line.split('\t');
            if (!form || !norm?.startsWith('normert') || (to && to !== '4000' && to < today)) continue;
            const key = form.toLowerCase(), short = tag.replace(/<[^>]*>/g, m => m === '<perf-part>' ? 'perf-part' : '').replace(/\b(normert|appell)\b/g, '').replace(/\s+/g, ' ').trim();
            (bank[lang].get(key) ?? bank[lang].set(key, new Set()).get(key)!).add(short);
        }
    }
}
export function wordFacts(lang: 'nb' | 'nn', before: string, after: string): string {
    const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}-]+/gu) ?? []);
    return [...new Set([...words(before), ...words(after)])].slice(0, 14)
        .map(w => `${w}: ${[...(bank[lang].get(w) ?? [])].slice(0, 6).join(' / ') || 'not in the word bank'}`).join('; ');
}

const RULING_SCHEMA = {type: 'object', properties: {rulings: {type: 'array', items: {type: 'object', properties: {
    text: {type: 'string', enum: ['nb', 'nn', 'en', 'es', 'sv', 'fi', 'fr', 'de']}, verseId: {type: 'integer'}, confirmed: {type: 'array', items: {type: 'integer'}}, verse: {type: 'string'},
    type: {type: 'string', enum: ['error', 'grammar']}, reason: {type: 'string'}, oldDefensible: {type: 'boolean'},
}, required: ['text', 'verseId', 'confirmed', 'verse', 'type', 'reason', 'oldDefensible'], additionalProperties: false}}}, required: ['rulings'], additionalProperties: false};

const rulingPrompt = (lang: Lang, b: number, c: number, body: string, chapter: string) => `Proofreaders have reported errors in ${lang === 'nb' ? 'two Norwegian Bible translations, bokmål (nb) and nynorsk (nn)' : `a Bible translation in ${LANGUAGE[lang]} (${lang})`}. About one report in four is wrong. You decide which are right. What you confirm is written straight into the published text, so confirm a report only when you are sure of it.

Rules:
- Meaning ("error"): confirm only when the current wording says something else than the original, leaves out something the original says, or adds something it does not say. A free, natural rendering is intended and is not an error. Where the original can be read in more than one way and the current wording follows one of them, refuse. Where the current text follows a well-known variant or emendation (Septuagint, Qumran, qere), refuse.
${lang === 'nb' ? `- Language ("grammar"): the word bank lines are from Norsk Ordbank and decide which forms exist and which gender a noun has. A form that is in the word bank with the right gender and inflection is allowed, also when another form is more common: refuse the report. "Not in the word bank" proves nothing for names and compounds. A noun that has two genders may use either, but not both in the same verse.` : `- Language ("grammar"): confirm only what a standard ${lang === 'en' ? 'American' : LANGUAGE[lang]} dictionary or grammar calls wrong, not what is merely old-fashioned or less common.`} Quotation marks: read the whole chapter, and confirm what makes each speech open and close exactly once.
- Style and taste: refuse.

For every verse where you confirm at least one report, return one ruling: "confirmed" lists the numbers of the reports you confirm in that verse; "verse" is the ENTIRE verse with those corrections and nothing else changed, letter for letter, including any footnote marks such as [^1]; make sure the sentence is good ${lang === 'nb' ? 'Norwegian' : LANGUAGE[lang]} after the correction, and mend the proposed wording if it is not. The text is read aloud in church and at home: choose plain, dignified words, never a clinical or clumsy one. "type" is error if any confirmed report is about meaning, else grammar. "reason" is one or two short sentences in the language of that translation that say what was wrong in the old wording and quote the words; readers see it. "oldDefensible" is true only if the old wording was still a possible rendering. Leave out verses where every report is refused.

Book ID: ${b}, Chapter: ${c}

THE WHOLE CHAPTER, for context:
${chapter}

REPORTS:
${body}`;

/** Quotation marks that do not pair: «» by nesting; straight ones, which look alike, by an odd number in the chapter. */
const trouble = (verses: TextVerse[]) => quoteTrouble(verses as any) + verses.reduce((n, v) => n + v.text.split('"').length - 1, 0) % 2;

/** Put the rulings into the verses. Returns what was not written, and why. */
export function applyRulings(verses: TextVerse[], rulings: Ruling[]): {applied: number; held: string[]} {
    const held: string[] = [];
    const swaps = rulings.flatMap(r => {
        const v = verses.find(x => +x.verseId === +r.verseId), text = r.verse.trim();
        const marks = (s: string) => (s.match(/\[\^[^\]]+\]/g) ?? []).sort().join();
        if (!v || !text || text === v.text) return [];
        if (marks(text) !== marks(v.text)) { held.push(`${r.verseId}: a footnote mark would be lost`); return []; }
        if (text.length < v.text.length * 0.6 || text.length > v.text.length * 1.8) { held.push(`${r.verseId}: the length changes too much`); return []; }
        return [{v, r, old: v.text, text}];
    });
    // Quotation marks are mended over several verses at once, so the chapter is judged as a whole first.
    const before = trouble(verses);
    for (const s of swaps) s.v.text = s.text;
    if (trouble(verses) > before) {
        for (const s of swaps) s.v.text = s.old;
        for (const s of [...swaps]) {
            const now = trouble(verses);
            s.v.text = s.text;
            if (trouble(verses) > now) { s.v.text = s.old; swaps.splice(swaps.indexOf(s), 1); held.push(`${s.r.verseId}: the «» would no longer pair`); }
        }
    }
    for (const {v, r, old} of swaps) (v.versions ??= []).push({text: old, type: r.type, severity: r.type === 'error' ? 'major' : 'minor', explanation: r.reason, alternative: r.oldDefensible});
    return {applied: swaps.length, held};
}

async function check(langs: Lang[], b: number, c: number, model: string, effort: string): Promise<Record_> {
    const src = readOriginalText(b, c, []) as unknown as TextVerse[], text = new Map(langs.map(l => [l, read(TEXTS[l], b, c)]));
    const norwegian = langs.includes('nb'), of = (l: Lang) => text.get(l)!;
    const alone = async (l: Lang) => (await askClaude(compactPrompt(LANGUAGE[l], NOTES[TEXTS[l]], b, c, src, of(l)), finding({}, []), model, effort)).findings as Finding[];
    const beside = async (): Promise<(Finding & {text: Lang})[]> => norwegian
        ? (await askClaude(pairPrompt(b, c, src, of('nb'), of('nn')), finding({text: {type: 'string', enum: ['nb', 'nn']}}, ['text']), model, effort)).findings
        : (await askClaude(witnessPrompt(LANGUAGE[langs[0]], NOTES[TEXTS[langs[0]]], b, c, src, of(langs[0]), read('osnb', b, c)), finding({}, []), model, effort)).findings.map((f: Finding) => ({...f, text: langs[0]}));
    const [together, ...single] = await Promise.all([beside(), ...langs.map(alone)]);
    const findings = Object.fromEntries(langs.map((l, i) => [l, [...single[i], ...together.filter(f => f.text === l)]])) as Partial<Record<Lang, Finding[]>>;
    let n = 0; const numbered = new Map<number, string>();
    const body = langs.flatMap(lang => {
        const mine = findings[lang]!;
        return [...new Set(mine.map(f => +f.verseId))].sort((x, y) => x - y).flatMap(id => {
            const v = of(lang).find(x => +x.verseId === id); if (!v) return [];
            const reports = mine.filter(f => +f.verseId === id).map(f => {
                numbered.set(++n, `${lang} ${id}: «${f.quote}» → «${f.replacement}»: ${f.reason}`);
                return `  ${n}. [${f.type}] «${f.quote}» → «${f.replacement}». ${f.reason}${lang !== 'nb' && lang !== 'nn' ? '' : `\n     Word bank: ${wordFacts(lang, f.quote, f.replacement)}`}`;
            });
            return [`${lang} verse ${id}\n  ORIGINAL: ${src.find(x => +x.verseId === id)?.text ?? ''}\n  NOW: ${v.text}\n${reports.join('\n')}`];
        });
    }).join('\n\n');
    const chapter = langs.map(l => `${l}:\n${of(l).map(v => `${v.verseId}: ${v.text.split('\n\n[^')[0]}`).join('\n')}`).join('\n\n');
    const rulings: Ruling[] = n ? (await askClaude(rulingPrompt(langs[0], b, c, body, chapter), RULING_SCHEMA, model, effort)).rulings : [];
    const ok = new Set(rulings.flatMap(r => r.confirmed));
    return {model, at: new Date().toISOString(), signature: signature(...langs.map(of)), findings, rulings, refused: [...numbered].filter(([k]) => !ok.has(k)).map(([, v]) => v)};
}

function write(langs: Lang[], b: number, c: number, rec: Record_): string {
    const notes: string[] = [];
    const before = read('osnb', b, c);
    for (const lang of langs) {
        const vs = read(TEXTS[lang], b, c), {applied, held} = applyRulings(vs, rec.rulings.filter(r => r.text === lang));
        if (applied) fs.writeFileSync(path.join(RAW, TEXTS[lang], `${b}`, `${c}.json`), JSON.stringify(vs, null, 2));
        notes.push(`${lang} ${applied} corrected${held.length ? `, held ${held.join('; ')}` : ''}`);
    }
    // osmain carries osnb's wording where the two number the verse alike.
    const mainFile = path.join(RAW, 'osmain', `${b}`, `${c}.json`), after = read('osnb', b, c);
    if (fs.existsSync(mainFile)) {
        const main: TextVerse[] = JSON.parse(fs.readFileSync(mainFile, 'utf8')); let n = 0;
        for (const o of before) {
            const now = after.find(v => v.verseId === o.verseId)!.text, m = main.find(v => v.verseId === o.verseId);
            if (now !== o.text && m?.text === o.text) { m.text = now; n++; }
        }
        if (n) fs.writeFileSync(mainFile, JSON.stringify(main, null, 2));
    }
    rec.appliedAt = new Date().toISOString(); rec.appliedSignature = signature(...langs.map(l => read(TEXTS[l], b, c)));
    return notes.join(' | ');
}

const SPEC: Record<string, FlagSpec> = {
    text: {kind: 'string', default: 'norwegian', help: 'norwegian (osnb and osnn together), osen or oses'},
    book: {kind: 'string', help: 'book or range, 1-66'},
    chapter: {kind: 'number', help: 'one chapter only'},
    parallel: {kind: 'number', default: 4, help: 'chapters at the same time (three calls each)'},
    'max-week': {kind: 'number', default: 75, help: 'stop when this much of the weekly subscription limit is used, in percent'},
    model: {kind: 'string', default: 'claude-opus-5-6', help: 'Claude model'},
    effort: {kind: 'string', default: 'high', help: 'effort'},
    'dry-run': {kind: 'boolean', help: 'save the rulings, write nothing into the text'},
    help: COMMON_FLAGS.help,
};
if (import.meta.main) {
    const {flags} = parseArgs(process.argv.slice(2), SPEC);
    if (flags.help || !flags.book) { console.log(formatHelp('generate/check-text.ts', 'Check osnb and osnn, osen or oses, against the source on the Claude subscription.', SPEC)); process.exit(flags.help ? 0 : 1); }
    const run = RUNS[String(flags.text)];
    if (!run) { console.error(`--text must be ${Object.keys(RUNS).join(' or ')}`); process.exit(1); }
    if (run.langs.includes('nb')) loadWordBank();
    const [from, to = from] = String(flags.book).split('-').map(Number), todo: [number, number][] = [];
    for (let b = from; b <= to; b++) for (const c of fs.readdirSync(path.join(RAW, 'osnb', `${b}`)).map(f => parseInt(f)).sort((x, y) => x - y)) if (!flags.chapter || flags.chapter === c) todo.push([b, c]);
    const max = Number(flags['max-week']) / 100; let done = 0, stop = '';
    await Promise.all(Array.from({length: Number(flags.parallel)}, async () => {
        for (let next = todo.shift(); next && !stop; next = todo.shift()) {
            const [b, c] = next, file = path.join(GEN, 'proofread', run.dir, `${b}`, `${c}.json`);
            try {
                let rec: Record_ | null = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
                const now = signature(...run.langs.map(l => read(TEXTS[l], b, c)));
                if (rec?.appliedSignature === now) continue;
                if (!rec || rec.appliedAt || rec.signature !== now) {
                    if (week.used >= max) { stop = `${Math.round(week.used * 100)} % of the week is used`; break; }
                    rec = await check(run.langs, b, c, String(flags.model), String(flags.effort));
                }
                const note = flags['dry-run'] ? `${rec.rulings.length} verses to correct, ${rec.refused.length} reports refused` : write(run.langs, b, c, rec);
                fs.mkdirSync(path.dirname(file), {recursive: true});
                fs.writeFileSync(file, JSON.stringify(rec, null, 1) + '\n');
                console.log(`${new Date().toISOString().slice(11, 16)} ${b}:${c} ${note} [week ${Math.round(week.used * 100)} %, ${++done} done]`);
            } catch (e) {
                const m = (e as Error).message;
                if (/limit/i.test(m)) stop = m; else console.log(`${b}:${c} FAILED: ${m.slice(0, 200)}`);
            }
        }
    }));
    console.log(`${stop ? `STOPPED: ${stop}. The same command goes on from here.` : 'DONE.'} ${done} chapters, ${usage.calls} calls, ${usage.in} in / ${usage.out} out`);
    process.exit(stop ? 75 : 0);
}
