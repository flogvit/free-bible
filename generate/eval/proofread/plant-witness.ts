#!/usr/bin/env bun
/** Does check-text.ts find errors in osen (default) or oses? `bun plant-witness.ts oses`. Plants four in each of eight chapters and runs the two readings (#205). Writes nothing. */
import fs from 'fs';
import path from 'path';
import {askClaude, compactPrompt, witnessPrompt, finding, NOTES} from '../../check-prompts.js';
import {readOriginalText} from '../../bible.js';
const CH = [[1, 29], [5, 8], [9, 24], [19, 90], [23, 6], [24, 1], [42, 15], [52, 4]], M = 'claude-opus-5-6';
const T = process.argv[2] === 'oses' ? 'oses' : 'osen', L = T === 'oses' ? 'Spanish' : 'American English';
const read = (t: string, b: number, c: number) => JSON.parse(fs.readFileSync(path.join(import.meta.dir, `../../bibles_raw/${t}/${b}/${c}.json`), 'utf8'));
const schema = {type: 'object', properties: {errors: {type: 'array', items: {type: 'object', properties: {verseId: {type: 'integer'}, from: {type: 'string'}, to: {type: 'string'}, kind: {type: 'string'}}, required: ['verseId', 'from', 'to', 'kind'], additionalProperties: false}}}, required: ['errors'], additionalProperties: false};
const tally = {planted: 0, alone: 0, witness: 0, both: 0};
await Promise.all(CH.map(async ([b, c]) => {
    const src: any[] = readOriginalText(b, c, []) as any, vs = read(T, b, c), nb = read('osnb', b, c);
    const all = (v: any[]) => v.map(x => `${x.verseId}: ${x.text}`).join('\n');
    const {errors} = await askClaude(`We test proofreaders of a Bible translation in ${L}. Plant four errors in four different verses that a language model could really have made and that are hard to spot because the sentence still reads naturally: two of meaning (who does what to whom, tense, a number, a negation, a near-synonym that says something else, a wrong name or pronoun), one omission of a phrase of the original, one of language (agreement, a misspelling, a wrong form). Each must be a clear error. "from" is the exact passage as it stands, once in the verse; "to" is the passage with the error; for the omission let "from" include the words on both sides.\n\nORIGINAL:\n${all(src)}\n\nTRANSLATION:\n${all(vs)}`, schema, M, 'medium');
    const put = errors.filter((e: any) => { const v = vs.find((x: any) => x.verseId === e.verseId); if (!v || v.text.split(e.from).length !== 2 || e.from === e.to) return false; v.text = v.text.replace(e.from, () => e.to); return true; });
    const [a, w] = await Promise.all([compactPrompt(L, NOTES[T], b, c, src, vs), witnessPrompt(L, NOTES[T], b, c, src, vs, nb)].map(p => askClaude(p, finding({}, []), M, 'high')));
    for (const e of put) {
        const text = vs.find((x: any) => x.verseId === e.verseId).text;
        const hit = (r: any) => r.findings.some((f: any) => f.verseId === e.verseId && (() => { const t = text.replace(f.quote, () => f.replacement); return t !== text && (!t.includes(e.to) || t.includes(e.from)); })());
        const x = hit(a), y = hit(w); tally.planted++; tally.alone += +x; tally.witness += +y; tally.both += +(x || y);
        if (!x && !y) console.log(`missed ${b}:${c}:${e.verseId} [${e.kind}] ${e.from} → ${e.to}`);
    }
}));
console.log(tally);
