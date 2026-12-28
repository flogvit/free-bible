#!/usr/bin/env bun
/** Makes trial-ot.json: ten Old Testament chapters with four planted errors each, for trial.ts (SET=ot). */
import fs from 'fs';
import path from 'path';
const DIR = import.meta.dir;
const CH: [string, number, number][] = [['osnb', 2, 21], ['osnb', 9, 26], ['osnb', 18, 28], ['osnb', 20, 16], ['osnb', 26, 1], ['osnn', 4, 11], ['osnn', 10, 11], ['osnn', 23, 53], ['osnn', 19, 73], ['osnn', 28, 11]];
const read = (t: string, b: number, c: number) => JSON.parse(fs.readFileSync(path.join(DIR, `../../bibles_raw/${t}/${b}/${c}.json`), 'utf8'));
const schema = {type: 'object', properties: {errors: {type: 'array', items: {type: 'object', properties: {verseId: {type: 'integer'}, from: {type: 'string'}, to: {type: 'string'}, kind: {type: 'string', enum: ['meaning', 'omission', 'language']}}, required: ['verseId', 'from', 'to', 'kind'], additionalProperties: false}}}, required: ['errors'], additionalProperties: false};
const targets: any[] = [], frozen: any = {};
await Promise.all(CH.map(async ([t, b, c]) => {
    const src = read(b < 40 ? 'hebrew' : 'sblgnt', b, c), vs = read(t, b, c).map((v: any) => ({verseId: v.verseId, text: v.text.split('\n\n[^')[0]}));
    const prompt = `We test proofreaders of a Bible translation into Norwegian ${t === 'osnb' ? 'bokmål' : 'nynorsk'}. Plant four errors in this chapter, in four different verses, that a tired human translator or a language model could really have made and that are hard to spot because the sentence still reads naturally:
- two of kind meaning: who does what to whom, tense or mood, a number, a negation, a near-synonym that says something else, a wrong name, a wrong reference of a pronoun;
- one of kind omission: a phrase of the original left out so that the sentence still reads well;
- one of kind language: a form that is wrong in the official standard of ${t === 'osnb' ? 'bokmål' : 'nynorsk'} (gender, agreement, inflection, a form from the other Norwegian standard, a misspelling), not a matter of taste.
Each must be a clear error against the original or the standard. "from" is the exact passage as it stands, occurring once in the verse, "to" is the passage with the error. For the omission, let "from" include the words on both sides.

ORIGINAL:\n${src.map((v: any) => `${v.verseId}: ${v.text}`).join('\n')}\n\nTRANSLATION:\n${vs.map((v: any) => `${v.verseId}: ${v.text}`).join('\n')}`;
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC|DUX)_/.test(k)));
    const p = Bun.spawn(['claude', '-p', '--model', 'claude-opus-5-6', '--effort', 'medium', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--system-prompt', 'Answer the request.', '--output-format', 'json', '--json-schema', JSON.stringify(schema)], {stdin: new Blob([prompt]), stdout: 'pipe', env: env as any, cwd: '/private/tmp'});
    const r = JSON.parse(await new Response(p.stdout).text());
    for (const e of r.structured_output.errors) {
        const v = vs.find((x: any) => x.verseId === e.verseId);
        if (!v || v.text.split(e.from).length !== 2 || e.from === e.to) { console.log('skipped', t, b, c, e); continue; }
        v.text = v.text.replace(e.from, () => e.to);
        targets.push({t, b, c, v: e.verseId, kind: e.kind, real: false, bad: [e.to], need: [], from: e.from});
    }
    frozen[`${t}/${b}/${c}`] = vs;
}));
fs.writeFileSync(path.join(DIR, 'trial-ot.json'), JSON.stringify({targets, mustNotChange: [], frozen}, null, 1) + '\n');
for (const x of targets) console.log(x.t, `${x.b}:${x.c}:${x.v}`, x.kind, '|', x.from, '→', x.bad[0]);
