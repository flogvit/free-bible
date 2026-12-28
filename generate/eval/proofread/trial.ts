#!/usr/bin/env bun
/**
 * Trial of proofreading methods without the API bill (#205): every call is a fresh `claude -p` with no
 * tools, no settings and no history, on the Claude subscription. Same frozen chapters and targets as run.ts.
 *
 *   bun generate/eval/proofread/trial.ts <method> <effort> [runs] [model]
 *   methods: retrans | compact | notes | pair        --report prints the table
 *
 *   retrans    the production method: translate afresh, blind judge
 *   compact    one review call per chapter; findings carry only the passage that changes; no version history
 *   notes      compact plus a short list of what goes wrong in that written standard
 *   pair       bokmål and nynorsk of the chapter in one compact review, the source sent once
 *
 * Cost is what the tokens would cost through the Message Batches API (half of list price), per verse of
 * one translation. Never writes Bible text.
 */
import fs from 'fs';
import path from 'path';
import {TRANSLATION_SCHEMA, JUDGE_SCHEMA, getTranslationPrompt, getJudgePrompt, readOriginalText} from '../../bible.js';
import {askClaude, usage, finding, NOTES, compactPrompt, pairPrompt} from '../../check-prompts.js';
import {bibles, getBibleStyle, anthropicPrices} from '../../constants.js';

const DIR = import.meta.dir;
const OUT = path.join(DIR, 'trial', process.env.SET ?? '');
const PARTNER_COMMIT = '246d9c39459c350ce79ea483fad000d492aca11e'; // before the known errors were fixed
const PRICE: Record<string, [number, number]> = {...anthropicPrices, 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5]};
// SET=ot: ten Old Testament chapters with planted errors (trial-ot.json), made by plant.ts.
const SET = process.env.SET ?? '';
const {targets, mustNotChange, frozen: planted} = JSON.parse(fs.readFileSync(path.join(DIR, SET ? `trial-${SET}.json` : 'targets.json'), 'utf8'));
const chapters = [...new Map<string, any>(targets.map((x: any) => [`${x.t}/${x.b}/${x.c}`, {t: x.t, b: x.b, c: x.c}])).values()] as {t: string; b: number; c: number}[];
type V = {verseId: number; text: string};
type Change = {t: string; b: number; c: number; v: number; before: string; after: string; reason: string};
const frozen = (t: string, b: number, c: number): V[] => planted ? structuredClone(planted[`${t}/${b}/${c}`]) : JSON.parse(fs.readFileSync(path.join(DIR, 'chapters', t, `${b}`, `${c}.json`), 'utf8'));
const partner = (t: string, b: number, c: number): V[] => planted ? JSON.parse(fs.readFileSync(path.join(DIR, `../../bibles_raw/${t}/${b}/${c}.json`), 'utf8')) : JSON.parse(Bun.spawnSync(['git', 'show', `${PARTNER_COMMIT}:generate/bibles_raw/${t}/${b}/${c}.json`], {cwd: DIR}).stdout.toString());
const source = (b: number, c: number) => readOriginalText(b, c, []) as unknown as V[];
const lines = (vs: V[]) => vs.map(v => `${v.verseId}: ${v.text.split('\n\n[^')[0]}`).join('\n');

let running = 0; const queue: (() => void)[] = [];
async function slot<T>(f: () => Promise<T>): Promise<T> {
    if (running >= 8) await new Promise<void>(r => queue.push(r));
    running++;
    try { return await f(); } finally { running--; queue.shift()?.(); }
}
const ask = (prompt: string, schema: object, model: string, effort: string) => slot(() => askClaude(prompt, schema, model, effort));

let unplaced = 0;
function apply(t: string, b: number, c: number, vs: V[], fs_: any[]): Change[] {
    const out = new Map<number, Change>();
    for (const f of fs_) {
        const v = vs.find(x => +x.verseId === +f.verseId); if (!v) continue;
        const now = out.get(+v.verseId)?.after ?? v.text;
        if (!f.quote || now.split(f.quote).length !== 2) { unplaced++; continue; }
        const after = now.replace(f.quote, () => f.replacement);
        if (after !== v.text) out.set(+v.verseId, {t, b, c, v: +v.verseId, before: v.text, after, reason: [out.get(+v.verseId)?.reason, f.reason].filter(Boolean).join(' | ')});
    }
    return [...out.values()];
}

async function chapter(method: string, model: string, effort: string, {t, b, c}: {t: string; b: number; c: number}): Promise<Change[]> {
    const cur = frozen(t, b, c), src = source(b, c), language = bibles[t], style = getBibleStyle(t);
    if (method === 'retrans') {
        const tr = await ask(getTranslationPrompt(style, language, b, c, lines(src)), TRANSLATION_SCHEMA, model, effort);
        const fresh = new Map<number, string>(tr.verses.map((v: any) => [+v.verseId, v.text.trim()]));
        const pairs = src.map(o => ({o, cur: cur.find(v => +v.verseId === +o.verseId)?.text ?? '', nw: fresh.get(+o.verseId) ?? '', a: Math.random() < 0.5})).filter(p => p.cur && p.nw && p.cur !== p.nw);
        const j = await ask(getJudgePrompt(language, style, pairs.map(p => `${p.o.verseId}\nORIGINAL: ${p.o.text}\nA: ${p.a ? p.cur : p.nw}\nB: ${p.a ? p.nw : p.cur}`).join('\n\n')), JUDGE_SCHEMA, model, effort);
        return j.verdicts.flatMap((d: any) => { const p = pairs.find(x => +x.o.verseId === +d.verseId); return p && (d.better === 'A') !== p.a ? [{t, b, c, v: +d.verseId, before: p.cur, after: p.nw, reason: d.reason}] : []; });
    }
    if (method === 'compact' || method === 'notes') return apply(t, b, c, cur, (await ask(compactPrompt(language, method === 'notes' ? NOTES[t] : '', b, c, src, cur), finding({}, []), model, effort)).findings);
    const o = t === 'osnb' ? 'osnn' : 'osnb', other = partner(o, b, c);
    const r = await ask(pairPrompt(b, c, src, t === 'osnb' ? cur : other, t === 'osnb' ? other : cur), finding({text: {type: 'string', enum: ['nb', 'nn']}}, ['text']), model, effort);
    const of = (x: string) => r.findings.filter((f: any) => f.text === (x === 'osnb' ? 'nb' : 'nn'));
    return [...apply(t, b, c, cur, of(t)), ...apply(o, b, c, other, of(o))];
}

const isFixed = (x: any, text: string) => !x.bad.some((s: string) => text.includes(s)) && x.need.every((alts: string[]) => alts.some(s => text.includes(s)));
const [method, effort, runs = '2', model = 'claude-opus-5-6'] = process.argv.slice(2);
fs.mkdirSync(OUT, {recursive: true});
if (method !== '--report') await Promise.all(Array.from({length: +runs}, async (_, i) => {
    const changes = (await Promise.all(chapters.map(ch => chapter(method, model, effort, ch)))).flat();
    fs.writeFileSync(path.join(OUT, `${method}-${model}-${effort}-${Date.now()}-${i}.json`), JSON.stringify({method, model, effort, changes}, null, 1) + '\n');
})).then(() => {
    const verses = chapters.reduce((n, ch) => n + frozen(ch.t, ch.b, ch.c).length, 0) * +runs * (method.startsWith('pair') ? 2 : 1);
    const usd = 0.5 * (usage.in * PRICE[model][0] + usage.out * PRICE[model][1]) / 1e6;
    fs.appendFileSync(path.join(OUT, 'cost.jsonl'), JSON.stringify({method, model, effort, runs: +runs, ...usage, verses, perVerse: +(usd / verses).toFixed(6), unplaced}) + '\n');
});
const cost = fs.readFileSync(path.join(OUT, 'cost.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const groups = new Map<string, any[]>();
for (const f of fs.readdirSync(OUT).filter(f => f.endsWith('.json')).sort()) { const r = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); const k = `${r.method} ${r.model} ${r.effort}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
for (const [k, rs] of groups) {
    const score = rs.map(r => { const at = (x: any) => r.changes.find((c: any) => c.t === x.t && c.b === x.b && c.c === x.c && c.v === x.v);
        const missed = targets.filter((x: any) => !(at(x) && isFixed(x, at(x).after)));
        const tested = r.changes.filter((c: any) => chapters.some(h => h.t === c.t && h.b === c.b && h.c === c.c));
        return {fixed: targets.length - missed.length, missed, other: tested.filter((c: any) => !targets.some((x: any) => x.t === c.t && x.b === c.b && x.c === c.c && x.v === c.v)).length, partner: r.changes.length - tested.length, trap: mustNotChange.some((m: any) => at(m))}; });
    const c = cost.filter(x => `${x.method} ${x.model} ${x.effort}` === k), pv = c.reduce((n, x) => n + x.perVerse * x.verses, 0) / c.reduce((n, x) => n + x.verses, 0);
    console.log(`${k.padEnd(38)} fixed ${score.map(s => s.fixed).join(',')}/${targets.length}  other ${score.map(s => s.other).join(',')}  partner ${score.map(s => s.partner).join(',')}  trap ${score.filter(s => s.trap).length}  $/verse ${pv.toFixed(5)}  OT $${(pv * 23213).toFixed(0)}`);
    const always = targets.filter((x: any) => score.every(s => s.missed.includes(x))).map((x: any) => `${x.t} ${x.b}:${x.c}:${x.v} ${x.kind}`);
    if (always.length) console.log(`   missed every run: ${always.join('; ')}`);
}
